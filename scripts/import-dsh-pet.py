"""Import the dsh-pet animation library from a local checkout (FFmpeg and Pillow)."""

import argparse
import io
import json
import re
import subprocess
from concurrent.futures import ThreadPoolExecutor
from functools import partial
from pathlib import Path
from tempfile import TemporaryDirectory

from PIL import Image


ROOT = Path(__file__).resolve().parents[1]
MEDIA = ROOT / 'public' / 'dsh-pet-media'


def read_catalog(assets):
    text = (assets / 'config.jsonc').read_text(encoding='utf-8')
    # The pinned config uses line comments, including after values. Keep quoted URLs intact.
    text = re.sub(r'"(?:\\.|[^"\\])*"|//[^\r\n]*',
                  lambda match: '' if match[0].startswith('//') else match[0], text)
    pools = json.loads(text)['animations']
    groups = {group['id']: group['actions'] for group in pools['categories']}
    groups.update({
        '待机与移动': pools['idle'] + pools['turn'] + [move['name'] for move in pools['moves']['actions']],
        '点击回应': pools['clicks'],
        '拖拽与碰撞': pools['drag'] + pools['impacts'],
        '睡觉': [clip for pose in pools['sleep'] for phase in ('start', 'loop', 'end') for clip in pose[phase]],
        '工作状态': pools['events']['workStatus'],
        '碎碎念': pools['events']['whisper'],
        '余额': pools['events']['balance'],
        '吃白饭': pools['baifan'],
    })
    names = {name for group in groups.values() for name in group}
    files = {path.stem for path in (assets / 'webm').glob('*.webm')}
    if names != files:
        raise ValueError(f'Catalog and media disagree: {names ^ files}')
    return groups


def convert(source, output):
    ffmpeg = ['ffmpeg', '-v', 'error', '-nostdin', '-y', '-threads', '2', '-c:v', 'libvpx-vp9']
    # H.264 decodes on WebKit as well as Chromium. Keep color and its alpha matte
    # in the same frame so they stay synchronized when playing, pausing or seeking.
    graph = ('[0:v]split[color][mask];[color]format=yuv420p[top];'
             '[mask]alphaextract,scale=in_range=full:out_range=limited,format=yuv420p[bottom];'
             '[top][bottom]vstack[packed]')
    target = output / 'clips' / (source.stem + '.mp4')
    subprocess.run(ffmpeg + ['-i', str(source), '-filter_complex', graph, '-map', '[packed]', '-an',
                             '-c:v', 'libx264', '-threads', '2', '-crf', '21', '-preset', 'fast',
                             '-movflags', '+faststart', str(target)], check=True)
    duration = subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration',
                                        '-of', 'csv=p=0', str(source)], text=True)
    frame = subprocess.check_output(ffmpeg + ['-ss', str(float(duration) * 0.45), '-i', str(source),
                                              '-frames:v', '1', '-f', 'image2pipe', '-c:v', 'png', '-'])
    with Image.open(io.BytesIO(frame)) as image:
        image.thumbnail((448, 252), Image.Resampling.LANCZOS)
        image.save(output / 'previews' / (source.stem + '.webp'), quality=85)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('checkout', type=Path)
    assets = parser.parse_args().checkout / 'dsh-pet' / 'assets'
    catalog = read_catalog(assets)
    # Complete the conversion before replacing any media currently served by the app.
    with TemporaryDirectory(prefix='.dsh-import-', dir=ROOT) as temporary:
        staging = Path(temporary)
        folders = ('clips', 'previews')
        for folder in folders:
            (staging / folder).mkdir()
        with ThreadPoolExecutor(max_workers=3) as pool:
            list(pool.map(partial(convert, output=staging), sorted((assets / 'webm').glob('*.webm'))))
        manifest = staging / 'actions.json'
        manifest.write_text(json.dumps(catalog, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
        for folder in folders:
            (MEDIA / folder).mkdir(parents=True, exist_ok=True)
            for media_file in (staging / folder).iterdir():
                media_file.replace(MEDIA / folder / media_file.name)
        catalog_path = ROOT / 'src' / 'pet' / 'actions.json'
        catalog_path.parent.mkdir(parents=True, exist_ok=True)
        manifest.replace(catalog_path)
    print(f'Imported {sum(map(len, catalog.values()))} clips.')

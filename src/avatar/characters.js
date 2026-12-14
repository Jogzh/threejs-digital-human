import lumaSample from '../assets/luma-lip-sync.json'
import lumaAudio from '../assets/luma-lip-sync.wav?url'
import whaleSample from '../assets/whale-lip-sync.json'
import whaleAudio from '../assets/whale-lip-sync.mp3?url'
import lumaPoster from '../assets/luma-portrait.webp'
import whalePoster from '../assets/whale-portrait.webp'

export const characters = {
  luma: {
    id: 'luma', name: 'Luma', href: '/', edgeVoice: '云夏',
    introduction: '你好，我是 Luma。很高兴见到你，今天想聊些什么？',
    lipSample: { ...lumaSample, audio: lumaAudio, engine: 'piper' },
    poster: lumaPoster, view: '半身像',
    description: '黑色侧分短发，穿带有淡紫色星球图案的奶白色连帽衫',
    // Luma's outstretched hands span up to 5.53 units during a gesture.
    framing: { width: 5.8, height: 4.93, bottom: -2.56 }, closeUp: { width: 2.25, height: 2.52, centerY: 1.01 },
  },
  whale: {
    id: 'whale', name: '鲸鱼娘', href: '/?character=whale', edgeVoice: '晓伊', restYaw: -0.10,
    introduction: '你好呀，我是鲸鱼娘。今天想和我聊些什么？',
    lipSample: { ...whaleSample, audio: whaleAudio, engine: 'edge' },
    poster: whalePoster, view: '全身像',
    description: '海蓝色长发，穿白围裙和深蓝女仆裙，身后有一条鲸尾',
    // Turning mid-gesture sweeps the fins and curls out to 1.66 units from the axis.
    framing: { width: 3.43, height: 3.9, centerY: 1.82 }, closeUp: { width: 2.84, height: 2.42, centerY: 2.39 },
  },
}

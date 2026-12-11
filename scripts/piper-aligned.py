"""Serve Piper audio and the phoneme durations produced by the same inference."""

import argparse
import base64
import io
import json
import wave
from pathlib import Path

import onnx
import onnxruntime
from flask import Flask, Response, jsonify, request
from piper import PiperVoice
from piper.config import PiperConfig
from piper.const import PAD


def load_voice(model_path):
    model = onnx.load(model_path)
    if len(model.graph.output) == 1:
        # In the Huayan VITS export this Ceil is the token-duration vector used
        # to expand the same phonemes into the spectrogram sent to the vocoder.
        duration = "/Ceil_output_0"
        if not any(n.op_type == "Ceil" and duration in n.output for n in model.graph.node):
            raise ValueError("This Huayan export does not expose the expected duration tensor")
        model.graph.output.append(
            onnx.helper.make_tensor_value_info(duration, onnx.TensorProto.FLOAT, [1, 1, "phoneme_count"])
        )

    options = onnxruntime.SessionOptions()
    options.intra_op_num_threads = 2
    session = onnxruntime.InferenceSession(
        model.SerializeToString(), sess_options=options, providers=["CPUExecutionProvider"]
    )
    config = PiperConfig.from_dict(json.loads(Path(f"{model_path}.json").read_text(encoding="utf-8")))
    return PiperVoice(session=session, config=config, download_dir=model_path.parent)


def synthesize(voice, text, aligned):
    sample_rate = voice.config.sample_rate
    padding_count = len(voice.config.phoneme_id_map.get(PAD, []))
    audio = io.BytesIO()
    phonemes = []
    offset = 0
    with wave.open(audio, "wb") as wav:
        wav.setparams((1, 2, sample_rate, 0, "NONE", "not compressed"))
        for chunk in voice.synthesize(text, include_alignments=aligned):
            pcm = chunk.audio_int16_bytes
            sample_count = len(pcm) // 2
            if not sample_count:
                continue
            if aligned:
                alignment = chunk.phoneme_alignments
                if not alignment or sum(a.num_samples for a in alignment) != sample_count:
                    raise ValueError("The voice returned incomplete phoneme timings")
                token_start = 0
                for item in alignment:
                    token_end = token_start + len(item.phoneme_ids)
                    end = offset + int(item.num_samples)
                    if end > offset:
                        entry = [round(end / sample_rate, 6), item.phoneme]
                        if item.phoneme in ("p", "b") and padding_count:
                            # Piper includes the following PAD in each phone's duration.
                            # Start releasing the lips before that padding has elapsed.
                            held = int(chunk.phoneme_id_samples[token_start:token_end - padding_count].sum())
                            if 0 < held < item.num_samples:
                                entry.append(round((offset + held) / sample_rate, 6))
                        phonemes.append(entry)
                    offset = end
                    token_start = token_end
            if audio.tell() + len(pcm) > 48 * 1024 * 1024:
                raise ValueError("Audio exceeds the synthesis size limit")
            wav.writeframesraw(pcm)
    if len(audio.getbuffer()) <= 44:
        raise ValueError("The voice returned empty audio")
    return audio.getvalue(), phonemes


def create_app(voice):
    app = Flask(__name__)
    app.config["MAX_CONTENT_LENGTH"] = 1024 * 1024

    @app.post("/")
    @app.post("/aligned")
    def speech():
        body = request.get_json(silent=True)
        text = body.get("text") if isinstance(body, dict) else None
        if not isinstance(text, str) or not text.strip() or len(text) > 8000:
            return jsonify(error="请输入 1 至 8000 字符的文本。"), 400

        aligned = request.path == "/aligned"
        try:
            audio, phonemes = synthesize(voice, text.strip(), aligned)
        except ValueError as error:
            app.logger.warning("Piper synthesis failed: %s", error)
            return jsonify(error="语音或音素时间生成失败。"), 422
        if aligned:
            return jsonify(wav=base64.b64encode(audio).decode("ascii"), phonemes=phonemes)
        return Response(audio, mimetype="audio/wav")

    return app


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("model", type=Path)
    parser.add_argument("--port", type=int, default=5000)
    args = parser.parse_args()
    create_app(load_voice(args.model)).run(host="127.0.0.1", port=args.port)

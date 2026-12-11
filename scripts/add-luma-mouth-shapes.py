"""Bake Luma's speech shapes into the existing GLB without changing its neutral pose."""

import json
import struct
from pathlib import Path


MODEL = Path(__file__).resolve().parents[1] / "src/assets/luma-upper-body.glb"
SHAPES = (
    "JawOpen", "MouthClose", "MouthFunnel", "MouthPucker", "MouthStretch",
    "MouthSmile", "UpperLipRaise", "LowerLipDrop", "LipBite",
)


def smoothstep(low, high, value):
    unit = max(0, min(1, (value - low) / (high - low)))
    return unit * unit * (3 - 2 * unit)


def mouth_deltas(position, speak, inner):
    x, y, z = position
    x += 0.002  # Center of the authored mouth opening.
    width = abs(x)
    lip_line = 0.2355 + 0.023 * min(1, width / 0.168) ** 2 + x * 0.005
    lip_distance = y - lip_line
    front = smoothstep(0.46, 0.58, z)
    around_lips = (1 - smoothstep(0.025, 0.135, abs(lip_distance))) * front
    around_lips *= 1 - smoothstep(0.175, 0.34, width)
    center = (1 - smoothstep(0.045, 0.174, width)) * around_lips
    corner = smoothstep(0.035, 0.166, width) * around_lips
    # On the face, Speak separates the two lip rims. The inner strip also has
    # intermediate rows, so use a smooth gradient across its center line.
    if inner:
        upper = smoothstep(-0.007, 0.006, lip_distance)
    else:
        upper = float(speak[1] > 0)
    lower = 1 - upper

    return (
        (0, speak[1] * 1.42, speak[2] * 1.42),                         # JawOpen
        (0, (lower - upper) * 0.005 * center, 0.012 * center),           # MouthClose
        (-0.32 * x * around_lips, (0.023 * upper - 0.014 * lower) * center - 0.018 * corner,
         0.036 * around_lips),                                          # MouthFunnel
        (-0.49 * x * around_lips, (0.010 * upper - 0.008 * lower) * center - 0.023 * corner,
         0.055 * around_lips),                                          # MouthPucker
        (0.36 * x * around_lips, 0.006 * corner, -0.011 * around_lips),  # MouthStretch
        (0.19 * x * around_lips, 0.040 * corner, 0.010 * corner),         # MouthSmile
        (0, 0.024 * upper * center, -0.004 * upper * center),            # UpperLipRaise
        (0, -0.030 * lower * center, -0.009 * lower * center),           # LowerLipDrop
        (0, 0.018 * lower * center, -0.021 * lower * center),            # LipBite
    )


def read_positions(gltf, binary, accessor_index):
    accessor = gltf["accessors"][accessor_index]
    view = gltf["bufferViews"][accessor["bufferView"]]
    offset = view["byteOffset"] + accessor.get("byteOffset", 0)
    if (accessor["componentType"], accessor["type"], view.get("byteStride", 12)) != (5126, "VEC3", 12):
        raise ValueError("Expected tightly packed float32 positions in the source rig")
    return struct.iter_unpack("<3f", memoryview(binary)[offset:offset + 12 * accessor["count"]])


def append_buffer_view(gltf, binary, data):
    binary.extend(b"\0" * (-len(binary) % 4))
    index = len(gltf["bufferViews"])
    gltf["bufferViews"].append({"buffer": 0, "byteOffset": len(binary), "byteLength": len(data)})
    binary.extend(data)
    return index


def add_target(gltf, binary, deltas):
    # Only keep vertices moved by the morph. Four-byte-aligned sparse data is
    # expanded by GLTFLoader, and keeps the downloaded asset close to its old size.
    moved = [(i, delta) for i, delta in enumerate(deltas) if max(map(abs, delta)) >= 0.00004]
    indices = b"".join(struct.pack("<H", index) for index, _ in moved)
    values = b"".join(struct.pack("<3f", *delta) for _, delta in moved)
    stored = list(struct.iter_unpack("<3f", values))
    index_view = append_buffer_view(gltf, binary, indices)
    value_view = append_buffer_view(gltf, binary, values)
    accessor_index = len(gltf["accessors"])
    gltf["accessors"].append({
        "componentType": 5126, "count": len(deltas), "type": "VEC3",
        "min": [min(0, *(delta[axis] for delta in stored)) for axis in range(3)],
        "max": [max(0, *(delta[axis] for delta in stored)) for axis in range(3)],
        "sparse": {
            "count": len(stored),
            "indices": {"bufferView": index_view, "componentType": 5123},
            "values": {"bufferView": value_view},
        },
    })
    return {"POSITION": accessor_index}


def bake_mouth_shapes(source):
    magic, version, _, json_size, json_type = struct.unpack_from("<4sIII4s", source)
    binary_size, binary_type = struct.unpack_from("<I4s", source, 20 + json_size)
    if (magic, version, json_type, binary_type) != (b"glTF", 2, b"JSON", b"BIN\0"):
        raise ValueError("Expected a glTF 2.0 binary model")
    gltf = json.loads(source[20:20 + json_size])
    binary = bytearray(source[28 + json_size:28 + json_size + binary_size])
    mouth_meshes = {node["name"]: gltf["meshes"][node["mesh"]] for node in gltf["nodes"]
                    if node["name"] in {"Face", "InnerMouth"}}
    if len(mouth_meshes) != 2:
        raise ValueError("Expected Luma's Face and InnerMouth meshes")
    if all(mesh["extras"]["targetNames"] == ["Speak", *SHAPES] for mesh in mouth_meshes.values()):
        return source

    for name, mesh in mouth_meshes.items():
        if mesh["extras"]["targetNames"] != ["Speak"]:
            raise ValueError("Expected the original Luma rig with a single Speak target")
        primitive, = mesh["primitives"]
        positions = read_positions(gltf, binary, primitive["attributes"]["POSITION"])
        speak = read_positions(gltf, binary, primitive["targets"][0]["POSITION"])
        deltas_by_vertex = [mouth_deltas(pos, jaw, name == "InnerMouth") for pos, jaw in zip(positions, speak, strict=True)]
        for deltas in zip(*deltas_by_vertex):
            primitive["targets"].append(add_target(gltf, binary, deltas))
        mesh["weights"].extend([0] * len(SHAPES))
        mesh["extras"]["targetNames"].extend(SHAPES)

    binary.extend(b"\0" * (-len(binary) % 4))
    gltf["buffers"][0]["byteLength"] = len(binary)
    json_data = json.dumps(gltf, separators=(",", ":"), ensure_ascii=False).encode()
    json_data += b" " * (-len(json_data) % 4)
    return b"".join((struct.pack("<4sIII4s", magic, version, 28 + len(json_data) + len(binary), len(json_data), json_type),
                     json_data, struct.pack("<I4s", len(binary), binary_type), binary))


if __name__ == "__main__":
    original = MODEL.read_bytes()
    baked = bake_mouth_shapes(original)
    if original != baked:
        MODEL.write_bytes(baked)

"""Export the project's trusted Ultralytics classification checkpoint for the web."""

import argparse
import hashlib
import json
import os
import shutil
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
os.environ.setdefault("YOLO_CONFIG_DIR", str(ROOT / ".tooling" / "ultralytics"))
os.environ.setdefault("MPLCONFIGDIR", str(ROOT / ".tooling" / "matplotlib"))
os.environ.setdefault("YOLO_AUTOINSTALL", "false")

import numpy as np
import onnxruntime as ort
import torch
from PIL import Image, ImageOps
from ultralytics import YOLO


def model_metadata(model):
    if model.task != "classify":
        raise ValueError("The checkpoint must be an Ultralytics classification model.")

    transforms = model.model.transforms.transforms
    expected = ["Resize", "CenterCrop", "ToTensor", "Normalize"]
    if [type(transform).__name__ for transform in transforms] != expected:
        raise ValueError("The checkpoint uses image transforms the browser does not support.")

    resize, crop, _, normalize = transforms
    size = resize.size
    if not isinstance(size, int) or tuple(crop.size) != (size, size) or resize.interpolation.value != "bilinear":
        raise ValueError("Expected a bilinear shortest-edge resize and a square center crop of the same size.")

    mean = [float(value) for value in normalize.mean]
    std = [float(value) for value in normalize.std]
    if len(mean) != 3 or len(std) != 3 or any(value <= 0 for value in std):
        raise ValueError("Expected three RGB normalization channels with positive standard deviations.")

    return {
        "imageSize": size,
        "mean": mean,
        "std": std,
        "labels": [model.names[index] for index in range(len(model.names))],
    }


def verify_export(model, onnx_path, metadata, samples):
    options = ort.SessionOptions()
    options.intra_op_num_threads = 1
    session = ort.InferenceSession(str(onnx_path), options, providers=["CPUExecutionProvider"])
    input_info, = session.get_inputs()
    output_info, = session.get_outputs()
    size = metadata["imageSize"]
    labels = metadata["labels"]

    if input_info.type != "tensor(float)" or input_info.shape != [1, 3, size, size]:
        raise ValueError(f"Unexpected ONNX input: {input_info.type} {input_info.shape}.")
    if output_info.type != "tensor(float)" or output_info.shape != [1, len(labels)]:
        raise ValueError(f"Unexpected ONNX output: {output_info.type} {output_info.shape}.")

    torch.set_num_threads(1)
    network = model.model.cpu().float().eval()
    for path in samples:
        with Image.open(path) as image:
            tensor = network.transforms(ImageOps.exif_transpose(image).convert("RGB")).unsqueeze(0)

        with torch.inference_mode():
            expected, _ = network(tensor)
        actual, = session.run([output_info.name], {input_info.name: tensor.numpy()})
        np.testing.assert_allclose(actual, expected.numpy(), atol=1e-4, rtol=1e-3, err_msg=path.name)
        np.testing.assert_allclose(actual.sum(), 1.0, atol=1e-4, err_msg=path.name)

        top_index = int(actual.argmax())
        if top_index != int(expected.argmax()):
            raise ValueError(f"The top prediction changed for {path.name}.")
        print(f"{path.name}: {labels[top_index]} ({actual[0, top_index]:.2%})")

    metadata["inputName"] = input_info.name
    metadata["outputName"] = output_info.name


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--checkpoint", type=Path, default=ROOT / "best.pt")
    parser.add_argument("--output-dir", type=Path, default=ROOT / ".tooling" / "yolov8-export")
    parser.add_argument("--samples", type=Path, default=ROOT / "src" / "assets" / "samples")
    args = parser.parse_args()

    checkpoint = args.checkpoint.resolve(strict=True)
    if not checkpoint.is_file() or checkpoint.suffix.lower() != ".pt":
        parser.error("--checkpoint must point to a trusted .pt file.")
    samples = sorted(args.samples.glob("*.jpg"))
    if not samples:
        parser.error("--samples must contain JPEG images for the export parity check.")

    output_dir = args.output_dir.resolve()
    output_dir.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=output_dir) as temporary_dir:
        checkpoint_copy = Path(temporary_dir) / "tomato.pt"
        shutil.copyfile(checkpoint, checkpoint_copy)
        model = YOLO(str(checkpoint_copy))
        metadata = model_metadata(model)
        onnx_path = Path(model.export(
            format="onnx",
            imgsz=metadata["imageSize"],
            batch=1,
            device="cpu",
            opset=13,
            dynamic=False,
            simplify=False,
        ))
        verify_export(model, onnx_path, metadata, samples)

        with onnx_path.open("rb") as model_file:
            digest = hashlib.file_digest(model_file, "sha256").hexdigest()
        metadata["file"] = f"tomato-{digest[:12]}.onnx"
        metadata_path = Path(temporary_dir) / "metadata.json"
        metadata_path.write_text(json.dumps(metadata, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

        onnx_path.replace(output_dir / metadata["file"])
        metadata_path.replace(output_dir / "metadata.json")

    print(f"Exported {len(metadata['labels'])} classes to {output_dir / metadata['file']}")


if __name__ == "__main__":
    main()

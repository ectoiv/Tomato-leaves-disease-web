import * as ort from 'onnxruntime-web/wasm';
import wasmModuleUrl from 'onnxruntime-web/ort-wasm-simd-threaded.mjs?url';
import wasmBinaryUrl from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';

// A single thread works on static hosting without cross-origin isolation headers.
ort.env.wasm.numThreads = 1;
ort.env.wasm.wasmPaths = { mjs: wasmModuleUrl, wasm: wasmBinaryUrl };

let model;

async function loadModel(directory) {
  const response = await fetch(new URL('metadata.json', directory), { cache: 'no-cache' });
  if (!response.ok) throw new Error(`Could not load model metadata (${response.status})`);
  const metadata = await response.json();
  const { imageSize, cropSize = imageSize } = metadata;
  if (!Number.isInteger(imageSize) || !Number.isInteger(cropSize) || cropSize < 1 || cropSize > imageSize) {
    throw new Error('Invalid model crop dimensions');
  }
  const modelUrl = new URL(metadata.file, directory).href;
  const session = await ort.InferenceSession.create(modelUrl, { executionProviders: ['wasm'] });
  if (!session.inputNames.includes(metadata.inputName) || !session.outputNames.includes(metadata.outputName)) {
    throw new Error('The model and metadata do not match');
  }
  return { metadata, session, cropRatio: cropSize / imageSize };
}

function centerOffset(length, cropSize) {
  const offset = (length - cropSize) / 2;
  const lower = Math.floor(offset);
  // Match the ties-to-even rounding used by torchvision CenterCrop.
  return offset === lower + 0.5 && lower % 2 === 0 ? lower : Math.round(offset);
}

function imageTensor(bitmap, { imageSize: size, mean, std }) {
  const canvas = new OffscreenCanvas(size, size);
  const context = canvas.getContext('2d', { alpha: false, willReadFrequently: true });
  const area = size * size;
  const pixels = new Float32Array(3 * area);

  const scale = size / Math.min(bitmap.width, bitmap.height);
  const width = Math.max(size, Math.floor(bitmap.width * scale));
  const height = Math.max(size, Math.floor(bitmap.height * scale));
  context.imageSmoothingQuality = 'medium';
  context.drawImage(bitmap, -centerOffset(width, size), -centerOffset(height, size), width, height);
  const { data } = context.getImageData(0, 0, size, size);
  for (let channel = 0; channel < 3; channel++) {
    for (let pixel = 0; pixel < area; pixel++) {
      pixels[channel * area + pixel] = (data[pixel * 4 + channel] / 255 - mean[channel]) / std[channel];
    }
  }

  return new ort.Tensor('float32', pixels, [1, 3, size, size]);
}

self.onmessage = async ({ data: { type, file, frame, modelDirectory } }) => {
  let stage = 'loading';
  let bitmap = frame;
  try {
    model ??= await loadModel(modelDirectory);
    if (type === 'prepare') {
      self.postMessage({ phase: 'ready', cropRatio: model.cropRatio });
      return;
    }

    const { metadata, session } = model;
    stage = 'running';
    bitmap ??= await createImageBitmap(file);
    const tensor = imageTensor(bitmap, metadata);
    const outputs = await session.run({ [metadata.inputName]: tensor });
    const output = outputs[metadata.outputName];
    const probabilities = output.data;
    if (probabilities.length < 2 || probabilities.length !== metadata.labels.length
      || probabilities.some((value) => !Number.isFinite(value) || value < 0 || value > 1)) {
      throw new Error('Invalid classification scores');
    }
    const predictions = metadata.labels
      .map((label, index) => ({ label, probability: probabilities[index] }))
      .sort((first, second) => second.probability - first.probability)
      .slice(0, 2);
    self.postMessage({ phase: 'done', predictions });
  } catch (error) {
    console.error('Leaf classification failed:', error);
    self.postMessage({ phase: 'error', stage });
  } finally {
    bitmap?.close();
  }
};

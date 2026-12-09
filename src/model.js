const modelDirectory = new URL('model/', document.baseURI).href;

let worker;
let preparedModel;
let activePrediction;

class ModelError extends Error {
  constructor(stage) {
    super(`Model failed during ${stage}`);
    this.stage = stage;
  }
}

function sendToWorker(message) {
  const { frame, type } = message;
  const stage = type === 'prepare' ? 'loading' : 'running';
  try {
    worker ??= new Worker(new URL('./inference.worker.js', import.meta.url), { type: 'module' });
  } catch {
    frame?.close();
    throw new ModelError(stage);
  }
  const activeWorker = worker;

  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => fail(stage === 'loading' ? 'timeout' : stage), 120_000);

    function cleanup() {
      clearTimeout(timeout);
      activeWorker.onmessage = null;
      activeWorker.onerror = null;
      activeWorker.onmessageerror = null;
    }

    function fail(failedStage) {
      cleanup();
      activeWorker.terminate();
      worker = null;
      preparedModel = null;
      reject(new ModelError(failedStage));
    }

    activeWorker.onmessage = ({ data }) => {
      if (data.phase === 'error') {
        fail(data.stage);
      } else if (data.phase === 'ready' || data.phase === 'done') {
        cleanup();
        resolve(data);
      }
    };
    activeWorker.onerror = () => fail(stage);
    activeWorker.onmessageerror = () => fail(stage);

    try {
      activeWorker.postMessage({ ...message, modelDirectory }, frame ? [frame] : []);
    } catch {
      frame?.close();
      fail(stage);
    }
  });
}

export async function predictImage(getSource, { isCurrent, onProgress, onModelReady }) {
  if (!isCurrent()) return null;
  onProgress(preparedModel ? 'running' : 'loading');

  // A mode switch can leave one request finishing in the shared worker.
  while (activePrediction) {
    await activePrediction.catch(() => {});
    if (!isCurrent()) return null;
  }

  const prediction = (async () => {
    if (!preparedModel) {
      onProgress('loading');
      preparedModel = await sendToWorker({ type: 'prepare' });
    }
    if (!isCurrent()) return null;
    onModelReady?.(preparedModel.cropRatio);

    // Capture live video only after the model and the worker are ready.
    const source = await getSource();
    if (!source) return null;
    if (!isCurrent()) {
      source.frame?.close();
      return null;
    }
    onProgress('running');
    return sendToWorker({ type: 'predict', ...source });
  })();
  activePrediction = prediction;

  try {
    return await prediction;
  } finally {
    activePrediction = null;
  }
}

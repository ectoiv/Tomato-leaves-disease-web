import '@fontsource/be-vietnam-pro/400.css';
import '@fontsource/be-vietnam-pro/500.css';
import '@fontsource/be-vietnam-pro/600.css';
import '@fontsource/be-vietnam-pro/700.css';
import '@fontsource-variable/fraunces/wght.css';
import '@fontsource-variable/fraunces/wght-italic.css';
import chevronDownIcon from 'lucide-static/icons/chevron-down.svg?raw';
import alertIcon from 'lucide-static/icons/circle-alert.svg?raw';
import codeIcon from 'lucide-static/icons/code-xml.svg?raw';
import uploadIcon from 'lucide-static/icons/image-up.svg?raw';
import infoIcon from 'lucide-static/icons/info.svg?raw';
import leafIcon from 'lucide-static/icons/leaf.svg?raw';
import lockIcon from 'lucide-static/icons/lock-keyhole.svg?raw';
import scanIcon from 'lucide-static/icons/scan-line.svg?raw';
import sproutIcon from 'lucide-static/icons/sprout.svg?raw';
import removeIcon from 'lucide-static/icons/x.svg?raw';
import earlyBlightSample from './assets/samples/early-blight.jpg';
import healthySample from './assets/samples/healthy.jpg';
import leafCurlSample from './assets/samples/leaf-curl.jpg';
import './styles.css';

const icons = {
  'chevron-down': chevronDownIcon,
  'circle-alert': alertIcon,
  'code-xml': codeIcon,
  'image-up': uploadIcon,
  info: infoIcon,
  leaf: leafIcon,
  'lock-keyhole': lockIcon,
  'scan-line': scanIcon,
  sprout: sproutIcon,
  x: removeIcon,
};

for (const icon of document.querySelectorAll('[data-icon]')) {
  icon.innerHTML = icons[icon.dataset.icon];
  icon.setAttribute('aria-hidden', 'true');
}

const labels = new Map([
  ['Tomato___healthy', ['Lá khỏe', 'Healthy', 'Tình trạng lá']],
  ['Tomato___Bacterial_spot', ['Đốm vi khuẩn', 'Bacterial spot', 'Bệnh trên lá']],
  ['Tomato___Early_blight', ['Cháy lá sớm', 'Early blight', 'Bệnh trên lá']],
  ['Tomato___Late_blight', ['Mốc sương', 'Late blight', 'Bệnh trên lá']],
  ['Tomato___Leaf_Mold', ['Mốc lá', 'Leaf mold', 'Bệnh trên lá']],
  ['Tomato___Septoria_leaf_spot', ['Đốm lá Septoria', 'Septoria leaf spot', 'Bệnh trên lá']],
  ['Tomato___Spider_mites Two-spotted_spider_mite', ['Nhện đỏ hai chấm', 'Two-spotted spider mite', 'Dấu hiệu sâu hại']],
  ['Tomato___Target_Spot', ['Đốm lá Target Spot', 'Target spot', 'Bệnh trên lá']],
  ['Tomato___Tomato_Yellow_Leaf_Curl_Virus', ['Xoăn vàng lá', 'Tomato yellow leaf curl virus', 'Bệnh trên lá']],
  ['Tomato___Tomato_mosaic_virus', ['Khảm lá cà chua', 'Tomato mosaic virus', 'Bệnh trên lá']],
]);

const sampleUrls = {
  'early-blight.jpg': earlyBlightSample,
  'healthy.jpg': healthySample,
  'leaf-curl.jpg': leafCurlSample,
};

const byId = (id) => document.getElementById(id);
const form = byId('image-form');
const input = byId('image-input');
const zone = byId('upload-zone');
const preview = byId('image-preview');
const choose = byId('choose-image');
const change = byId('change-image');
const remove = byId('remove-image');
const uploadError = byId('upload-error');
const selectionStatus = byId('selection-status');
const predict = byId('predict-button');
const sampleButtons = [...document.querySelectorAll('.sample-button')];
const modelDirectory = new URL('model/', document.baseURI).href;
const formatConfidence = new Intl.NumberFormat('vi-VN', { style: 'percent', maximumFractionDigits: 1 });
const resultViews = {
  empty: byId('result-empty'),
  working: byId('result-working'),
  error: byId('result-error'),
  prediction: byId('prediction'),
};

for (const [name] of labels.values()) {
  const item = document.createElement('li');
  item.textContent = name;
  byId('class-list').append(item);
}

let selection = null;
let selecting = false;
let predicting = false;
let worker = null;

class ImageError extends Error {}
class ModelError extends Error {
  constructor(stage) {
    super(`Model failed during ${stage}`);
    this.stage = stage;
  }
}

function syncControls() {
  const busy = selecting || predicting;
  for (const button of [choose, change, remove, ...sampleButtons]) button.disabled = busy;
  predict.disabled = !selection || busy;
  byId('predict-label').textContent = predicting ? 'Đang nhận diện…' : 'Nhận diện ảnh';
}

function showView(view) {
  for (const [name, element] of Object.entries(resultViews)) element.hidden = name !== view;
}

function showUploadError(message = '') {
  uploadError.textContent = message;
  uploadError.hidden = !message;
}

function showSelection(next) {
  if (selection) URL.revokeObjectURL(selection.url);
  selection = next;
  const hasImage = Boolean(selection);
  zone.classList.toggle('has-image', hasImage);
  byId('upload-prompt').hidden = hasImage;
  byId('selection').hidden = !hasImage;
  preview.hidden = !hasImage;

  if (selection) {
    preview.src = selection.url;
  } else {
    preview.removeAttribute('src');
  }
  byId('file-name').textContent = selection?.file.name ?? '';
  selectionStatus.textContent = hasImage ? `Đã chọn ${selection.file.name}.` : 'Đã xóa ảnh.';
  showView('empty');
}

async function validateImage(file) {
  if (!file.size) throw new ImageError('Tệp ảnh trống. Hãy chọn ảnh khác.');
  if (file.size > 10_000_000) throw new ImageError('Ảnh vượt quá 10 MB. Hãy chọn ảnh nhỏ hơn.');

  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const matches = (signature, offset = 0) => signature.every((byte, index) => bytes[index + offset] === byte);
  const jpeg = matches([0xff, 0xd8, 0xff]);
  const png = matches([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const webp = matches([0x52, 0x49, 0x46, 0x46]) && matches([0x57, 0x45, 0x42, 0x50], 8);
  if (!jpeg && !png && !webp) throw new ImageError('Hãy chọn ảnh định dạng JPG, PNG hoặc WebP.');
}

async function selectImage(getFile) {
  if (selecting || predicting) return;
  selecting = true;
  syncControls();
  showUploadError();

  let url;
  try {
    const file = await getFile();
    await validateImage(file);
    url = URL.createObjectURL(file);
    const image = new Image();
    image.src = url;
    try {
      await image.decode();
    } catch {
      throw new ImageError('Không đọc được ảnh. Tệp có thể đã bị hỏng.');
    }
    if (image.naturalWidth * image.naturalHeight > 32_000_000) {
      throw new ImageError('Độ phân giải của ảnh quá lớn. Hãy chọn ảnh dưới 32 megapixel.');
    }
    showSelection({ file, url });
    url = undefined;
  } catch (error) {
    showUploadError(error instanceof ImageError ? error.message : 'Không mở được ảnh. Hãy thử lại.');
  } finally {
    if (url) URL.revokeObjectURL(url);
    selecting = false;
    syncControls();
  }
}

function showWorking(phase) {
  byId('working-title').textContent = phase === 'loading' ? 'Đang tải mô hình…' : 'Đang phân tích ảnh…';
  byId('working-text').textContent = phase === 'loading' ? 'Lần đầu có thể mất một lúc tùy tốc độ kết nối.' : '';
  showView('working');
}

function showModelError(stage) {
  const loadFailure = stage === 'loading' || stage === 'timeout';
  byId('error-title').textContent = loadFailure ? 'Không tải được mô hình' : 'Chưa phân tích được ảnh';
  byId('error-text').textContent = loadFailure
    ? 'Kiểm tra kết nối, rồi nhấn Nhận diện ảnh để thử lại.'
    : 'Hãy nhận diện lại hoặc thử một ảnh lá cà chua khác.';
  showView('error');
}

function showPrediction({ label, probability }) {
  const original = label.replace(/^Tomato___/, '').replaceAll('_', ' ');
  const [name, english, group] = labels.get(label) ?? [original, '', 'Tình trạng lá'];
  resultViews.prediction.dataset.health = label === 'Tomato___healthy' ? 'healthy' : 'condition';
  byId('prediction-status').textContent = group;
  byId('disease-name').textContent = name;
  byId('disease-original').textContent = english;
  byId('disease-original').hidden = !english;
  byId('confidence-value').textContent = formatConfidence.format(probability);
  byId('confidence-meter').value = probability;
  showView('prediction');
}

function runModel(file) {
  worker ??= new Worker(new URL('./inference.worker.js', import.meta.url), { type: 'module' });
  const activeWorker = worker;

  return new Promise((resolve, reject) => {
    let phase = 'loading';
    const timeout = setTimeout(() => fail(phase === 'loading' ? 'timeout' : phase), 120_000);

    function cleanup() {
      clearTimeout(timeout);
      activeWorker.onmessage = null;
      activeWorker.onerror = null;
      activeWorker.onmessageerror = null;
    }

    function fail(stage) {
      cleanup();
      activeWorker.terminate();
      worker = null;
      reject(new ModelError(stage));
    }

    activeWorker.onmessage = ({ data }) => {
      if (data.phase === 'running') {
        phase = 'running';
        showWorking(phase);
      } else if (data.phase === 'done') {
        cleanup();
        resolve(data);
      } else if (data.phase === 'error') {
        fail(data.stage);
      }
    };
    activeWorker.onerror = () => fail(phase);
    activeWorker.onmessageerror = () => fail(phase);
    activeWorker.postMessage({ file, modelDirectory });
  });
}

for (const button of [choose, change]) button.addEventListener('click', () => input.click());
input.addEventListener('change', () => {
  const [file] = input.files;
  input.value = '';
  if (file) void selectImage(() => file);
});

remove.addEventListener('click', () => {
  showUploadError();
  showSelection(null);
  syncControls();
  choose.focus();
});

for (const button of sampleButtons) {
  button.addEventListener('click', () => selectImage(async () => {
    const name = button.dataset.file;
    const response = await fetch(sampleUrls[name]);
    if (!response.ok) throw new ImageError('Không tải được ảnh mẫu. Hãy thử lại.');
    return new File([await response.blob()], name, { type: 'image/jpeg' });
  }));
}

for (const eventName of ['dragover', 'drop']) {
  document.addEventListener(eventName, (event) => {
    if (event.dataTransfer.types.includes('Files')) event.preventDefault();
  });
}

zone.addEventListener('dragover', (event) => {
  if (!event.dataTransfer.types.includes('Files')) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = selecting || predicting ? 'none' : 'copy';
  if (!selecting && !predicting) zone.classList.add('is-dragging');
});
zone.addEventListener('dragleave', (event) => {
  if (!zone.contains(event.relatedTarget)) zone.classList.remove('is-dragging');
});
zone.addEventListener('drop', (event) => {
  event.preventDefault();
  zone.classList.remove('is-dragging');
  if (selecting || predicting) return;
  const files = event.dataTransfer.files;
  if (files.length > 1) showUploadError('Hãy chọn một ảnh mỗi lần nhận diện.');
  if (files.length === 1) void selectImage(() => files[0]);
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!selection || selecting || predicting) return;
  predicting = true;
  syncControls();
  showUploadError();
  showWorking(worker ? 'running' : 'loading');
  if (window.matchMedia('(max-width: 42rem)').matches) {
    byId('result-heading').scrollIntoView({ block: 'nearest' });
  }
  try {
    showPrediction(await runModel(selection.file));
  } catch (error) {
    showModelError(error.stage ?? 'loading');
  } finally {
    predicting = false;
    syncControls();
  }
});

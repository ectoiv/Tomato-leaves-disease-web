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
import switchCameraIcon from 'lucide-static/icons/switch-camera.svg?raw';
import videoIcon from 'lucide-static/icons/video.svg?raw';
import removeIcon from 'lucide-static/icons/x.svg?raw';
import earlyBlightSample from './assets/samples/early-blight.jpg';
import healthySample from './assets/samples/healthy.jpg';
import leafCurlSample from './assets/samples/leaf-curl.jpg';
import { mountCamera } from './camera.js';
import { predictImage } from './model.js';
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
  'switch-camera': switchCameraIcon,
  video: videoIcon,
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
const workspace = byId('nhan-dien');
const uploadSource = byId('upload-source');
const cameraSource = byId('camera-source');
const cameraPanel = byId('camera-panel');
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
const resultRegion = document.querySelector('.result-region');
const cameraAnnouncement = byId('camera-announcement');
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
let sourceMode = 'upload';
let sourceRevision = 0;

class ImageError extends Error {}

function syncControls() {
  const busy = selecting || predicting;
  for (const button of [choose, change, remove, ...sampleButtons]) button.disabled = busy;
  predict.disabled = !selection || busy;
  byId('predict-label').textContent = predicting ? 'Đang nhận diện…' : 'Nhận diện ảnh';
}

function showView(view) {
  for (const [name, element] of Object.entries(resultViews)) element.hidden = name !== view;
}

function resetResult() {
  cameraAnnouncement.textContent = '';
  showView('empty');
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
  if (sourceMode === 'upload') resetResult();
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
  if (sourceMode !== 'upload' || selecting || predicting) return;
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
  if (sourceMode === 'camera' && phase === 'loading') announceCamera('Đang tải mô hình.');
}

function showModelError(stage) {
  const loadFailure = stage === 'loading' || stage === 'timeout';
  const title = loadFailure ? 'Không tải được mô hình' : 'Chưa phân tích được ảnh';
  let message;
  if (sourceMode === 'camera') {
    message = loadFailure
      ? 'Kiểm tra kết nối, rồi nhấn Bật camera để thử lại.'
      : 'Hãy bật lại camera và đặt một lá cà chua giữa khung.';
    announceCamera(`${title}. ${message}`);
  } else {
    message = loadFailure
      ? 'Kiểm tra kết nối, rồi nhấn Nhận diện ảnh để thử lại.'
      : 'Hãy nhận diện lại hoặc thử một ảnh lá cà chua khác.';
  }
  byId('error-title').textContent = title;
  byId('error-text').textContent = message;
  showView('error');
}

function announceCamera(message) {
  if (cameraAnnouncement.textContent !== message) cameraAnnouncement.textContent = message;
}

function predictionLabel(label) {
  return labels.get(label) ?? [label.replace(/^Tomato___/, '').replaceAll('_', ' '), '', 'Tình trạng lá'];
}

function showPrediction({ predictions: [primary, secondary] }) {
  const [name, english, group] = predictionLabel(primary.label);
  const [secondaryName] = predictionLabel(secondary.label);
  resultViews.prediction.dataset.health = primary.label === 'Tomato___healthy' ? 'healthy' : 'condition';
  byId('prediction-status').textContent = group;
  byId('disease-name').textContent = name;
  byId('disease-original').textContent = english;
  byId('disease-original').hidden = !english;
  byId('confidence-value').textContent = formatConfidence.format(primary.probability);
  byId('confidence-meter').value = primary.probability;
  byId('secondary-disease-name').textContent = secondaryName;
  byId('secondary-confidence-value').textContent = formatConfidence.format(secondary.probability);
  byId('secondary-confidence-meter').value = secondary.probability;
  showView('prediction');
  if (sourceMode === 'camera') announceCamera(`Dự đoán cao nhất là ${name}. Tiếp theo là ${secondaryName}.`);
}

const liveCamera = mountCamera(cameraPanel, {
  analyze: (capture, isCurrent) => predictImage(capture, {
    isCurrent,
    onModelReady: (cropRatio) => liveCamera.setCropRatio(cropRatio),
    onProgress(phase) {
      if (resultViews.prediction.hidden) showWorking(phase);
    },
  }),
  onReset: resetResult,
  onPrediction: showPrediction,
  onModelError: showModelError,
});

function setSource(mode) {
  if (mode === sourceMode) return;
  sourceMode = mode;
  sourceRevision++;
  const usingCamera = mode === 'camera';
  if (!usingCamera) liveCamera.stop();
  workspace.dataset.source = mode;
  uploadSource.setAttribute('aria-pressed', String(!usingCamera));
  cameraSource.setAttribute('aria-pressed', String(usingCamera));
  form.hidden = usingCamera;
  cameraPanel.hidden = !usingCamera;
  byId('upload-result-hint').hidden = usingCamera;
  byId('camera-result-hint').hidden = !usingCamera;
  byId('result-tip').textContent = usingCamera
    ? 'Mô hình vẫn có thể dự đoán khi khung hình không có lá.'
    : 'Ảnh rõ nét và lấy một lá làm chủ thể sẽ dễ phân tích hơn.';
  resultRegion.setAttribute('aria-live', usingCamera ? 'off' : 'polite');
  resetResult();
}

uploadSource.addEventListener('click', () => setSource('upload'));
cameraSource.addEventListener('click', () => setSource('camera'));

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
  if (sourceMode !== 'upload' || !selection || selecting || predicting) return;
  const { file } = selection;
  const revision = sourceRevision;
  const isCurrent = () => sourceMode === 'upload' && revision === sourceRevision;
  predicting = true;
  syncControls();
  showUploadError();
  if (window.matchMedia('(max-width: 42rem)').matches) {
    byId('result-heading').scrollIntoView({ block: 'nearest' });
  }
  try {
    const result = await predictImage(() => ({ file }), { isCurrent, onProgress: showWorking });
    if (result && isCurrent()) showPrediction(result);
  } catch (error) {
    if (isCurrent()) showModelError(error.stage ?? 'loading');
  } finally {
    predicting = false;
    syncControls();
  }
});

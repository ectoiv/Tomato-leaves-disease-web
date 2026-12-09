const FRAME_INTERVAL_MS = 500;
const BACK_CAMERA = { facingMode: { ideal: 'environment' } };

function stopTracks(stream) {
  stream?.getTracks().forEach((track) => track.stop());
}

function cameraErrorMessage(error) {
  switch (error.name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return 'Hãy cho phép truy cập camera trong cài đặt của trang, rồi thử lại.';
    case 'NotFoundError':
      return 'Thiết bị không có camera khả dụng. Bạn có thể chọn Tải ảnh.';
    case 'NotReadableError':
    case 'AbortError':
      return 'Không mở được camera. Hãy kiểm tra xem ứng dụng khác có đang dùng camera rồi thử lại.';
    case 'OverconstrainedError':
      return 'Không mở được camera đã chọn. Hãy bật lại camera để thử lại.';
    default:
      return 'Không thể sử dụng camera. Hãy thử bật lại hoặc chọn Tải ảnh.';
  }
}

export function mountCamera(panel, { analyze, onPrediction, onReset, onModelError }) {
  const video = panel.querySelector('video');
  const viewport = panel.querySelector('.camera-viewport');
  const guide = panel.querySelector('.camera-guide');
  const placeholder = panel.querySelector('.camera-placeholder');
  const status = panel.querySelector('#camera-status');
  const alert = panel.querySelector('#camera-error');
  const toggle = panel.querySelector('#camera-toggle');
  const toggleLabel = panel.querySelector('#camera-toggle-label');
  const switchCamera = panel.querySelector('#camera-switch');
  const resume = panel.querySelector('#camera-resume');
  const canvas = document.createElement('canvas');
  let activeSession = null;
  let cropRatio = 1;

  function isActive(session) {
    return activeSession === session && !document.hidden;
  }

  function showAlert(message = '') {
    alert.textContent = message;
    alert.hidden = !message;
  }

  function render() {
    const session = activeSession;
    const streaming = session?.playing && !session.track.muted;
    const message = !session ? 'Camera đang tắt'
      : session.needsPlayback ? 'Chạm để phát camera'
      : session.playing ? 'Camera tạm gián đoạn'
      : session.stream ? 'Đang mở camera…' : 'Đang chờ quyền camera…';

    if (status.textContent !== message) status.textContent = message;
    video.hidden = !session?.stream;
    placeholder.hidden = Boolean(streaming);
    guide.hidden = !streaming;
    toggleLabel.textContent = session ? 'Dừng camera' : 'Bật camera';
    switchCamera.hidden = !session?.playing || !session.nextCamera;
    resume.hidden = !session?.needsPlayback;
  }

  function updateGuide() {
    if (guide.hidden || !video.videoWidth || !video.videoHeight) return;
    const scale = Math.min(viewport.clientWidth / video.videoWidth, viewport.clientHeight / video.videoHeight);
    const side = Math.min(video.videoWidth, video.videoHeight) * scale * cropRatio;
    guide.style.width = `${side}px`;
  }

  function setCropRatio(ratio) {
    if (ratio === cropRatio) return;
    cropRatio = ratio;
    updateGuide();
  }

  function stop() {
    const session = activeSession;
    activeSession = null;
    if (session) {
      clearTimeout(session.timer);
      stopTracks(session.stream);
      video.pause();
      video.srcObject = null;
      onReset();
    }
    showAlert();
    render();
  }

  function canCapture(session) {
    return !session.track.muted && !video.paused
      && video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA
      && video.videoWidth > 0 && video.videoHeight > 0;
  }

  async function capture(session) {
    if (!canCapture(session)) return null;
    // Keep the video's aspect ratio. The worker crops the center square.
    const scale = Math.min(1, 960 / Math.max(video.videoWidth, video.videoHeight));
    const width = Math.max(1, Math.round(video.videoWidth * scale));
    const height = Math.max(1, Math.round(video.videoHeight * scale));
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    canvas.getContext('2d', { alpha: false }).drawImage(video, 0, 0, width, height);
    return { frame: await createImageBitmap(canvas) };
  }

  async function scan(session) {
    if (!isActive(session)) return;
    if (canCapture(session)) {
      try {
        const prediction = await analyze(() => capture(session), () => isActive(session));
        if (prediction && isActive(session) && canCapture(session)) onPrediction(prediction);
      } catch (error) {
        if (isActive(session)) {
          stop();
          onModelError(error.stage ?? 'running');
        }
        return;
      }
    }

    if (isActive(session)) session.timer = setTimeout(() => scan(session), FRAME_INTERVAL_MS);
  }

  async function findNextCamera(session) {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      if (!isActive(session)) return;
      const ids = [...new Set(devices.filter((device) => device.kind === 'videoinput'
        && device.deviceId && device.deviceId !== 'default').map(({ deviceId }) => deviceId))];
      if (ids.length < 2) return;

      const { deviceId, facingMode } = session.track.getSettings();
      const alternate = ids[(ids.indexOf(deviceId) + 1) % ids.length];
      const alternateDevice = { deviceId: { exact: alternate } };
      if (facingMode === 'user' || facingMode === 'environment') {
        const opposite = facingMode === 'user' ? 'environment' : 'user';
        session.nextCamera = { preferred: { facingMode: { exact: opposite } }, fallback: alternateDevice };
      } else {
        session.nextCamera = { preferred: alternateDevice };
      }
      render();
    } catch {
      // Some browsers limit the device list even while a stream is active.
    }
  }

  async function play(session) {
    session.needsPlayback = false;
    render();
    try {
      await video.play();
      if (!isActive(session)) return;
      session.playing = true;
      render();
      updateGuide();
      void findNextCamera(session);
      void scan(session);
    } catch (error) {
      if (!isActive(session)) return;
      if (error.name === 'NotAllowedError') {
        session.needsPlayback = true;
        render();
      } else {
        stop();
        showAlert(cameraErrorMessage(error));
      }
    }
  }

  async function open({ preferred = BACK_CAMERA, fallback } = {}) {
    stop();
    if (!window.isSecureContext) {
      showAlert('Hãy mở trang bằng HTTPS để sử dụng camera.');
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      showAlert('Trình duyệt không hỗ trợ camera. Bạn có thể chọn Tải ảnh.');
      return;
    }
    if (document.hidden) return;

    onReset();
    const session = {};
    activeSession = session;
    render();
    const requestStream = (constraints) => navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        width: { ideal: 640 },
        height: { ideal: 480 },
        frameRate: { ideal: 15 },
        ...constraints,
      },
    });

    try {
      let stream;
      try {
        stream = await requestStream(preferred);
      } catch (error) {
        if (!fallback || !['NotFoundError', 'OverconstrainedError'].includes(error.name) || !isActive(session)) throw error;
        stream = await requestStream(fallback);
      }
      if (!isActive(session)) {
        stopTracks(stream);
        return;
      }

      session.stream = stream;
      [session.track] = stream.getVideoTracks();
      session.track.addEventListener('ended', () => {
        if (!isActive(session)) return;
        stop();
        showAlert('Camera đã ngắt kết nối. Hãy bật lại camera.');
      }, { once: true });
      session.track.addEventListener('mute', () => {
        if (!isActive(session)) return;
        onReset();
        render();
      });
      session.track.addEventListener('unmute', () => {
        if (!isActive(session)) return;
        render();
        updateGuide();
      });
      video.muted = true;
      video.srcObject = stream;
      await play(session);
    } catch (error) {
      if (!isActive(session)) return;
      stop();
      showAlert(cameraErrorMessage(error));
    }
  }

  toggle.addEventListener('click', () => {
    if (activeSession) stop();
    else void open();
  });
  switchCamera.addEventListener('click', () => {
    if (activeSession?.nextCamera) {
      toggle.focus({ preventScroll: true });
      void open(activeSession.nextCamera);
    }
  });
  resume.addEventListener('click', () => {
    if (activeSession?.needsPlayback) {
      toggle.focus({ preventScroll: true });
      void play(activeSession);
    }
  });
  video.addEventListener('resize', updateGuide);
  new ResizeObserver(updateGuide).observe(viewport);
  window.addEventListener('pagehide', stop);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop();
  });

  return { stop, setCropRatio };
}

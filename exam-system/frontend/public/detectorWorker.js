// Detector worker (served from public so we can import TF via importScripts)
let model = null;
let ready = false;
const MAX_DETECT_WIDTH = 320;
const MAX_DETECT_HEIGHT = 240;

self.onmessage = async (e) => {
  const msg = e.data;
  if (msg?.type === 'init') {
    try {
      // Load TF and coco-ssd from CDN to keep worker standalone
      importScripts('https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@3.20.0/dist/tf.min.js');
      importScripts('https://cdn.jsdelivr.net/npm/@tensorflow-models/coco-ssd@2.2.2/dist/coco-ssd.min.js');
      // cocoSsd should be available globally
      model = await cocoSsd.load();
      ready = true;
      self.postMessage({ type: 'ready' });
    } catch (err) {
      self.postMessage({ type: 'error', message: err?.message || String(err) });
    }
    return;
  }

  if (msg?.type === 'detect') {
    if (!ready || !model) {
      self.postMessage({ type: 'error', message: 'model-not-ready' });
      return;
    }

    const imageBitmap = msg.imageBitmap;
    if (!imageBitmap) {
      self.postMessage({ type: 'error', message: 'no-image' });
      return;
    }

    try {
      const sourceW = imageBitmap.width || 640;
      const sourceH = imageBitmap.height || 480;
      const scale = Math.min(1, MAX_DETECT_WIDTH / sourceW, MAX_DETECT_HEIGHT / sourceH);
      const w = Math.max(1, Math.round(sourceW * scale));
      const h = Math.max(1, Math.round(sourceH * scale));
      const canvas = new OffscreenCanvas(w, h);
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingQuality = 'medium';
      ctx.drawImage(imageBitmap, 0, 0, w, h);
      const predictions = await model.detect(canvas);
      try { imageBitmap.close(); } catch (e) {}
      self.postMessage({ type: 'result', predictions, meta: msg.meta || null });
    } catch (err) {
      self.postMessage({ type: 'error', message: err?.message || String(err) });
    }
    return;
  }
};

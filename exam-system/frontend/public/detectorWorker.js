// Detector worker (served from public so we can import TF via importScripts)
let model = null;
let ready = false;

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
      // Draw to an OffscreenCanvas and run detection
      const w = imageBitmap.width || 640;
      const h = imageBitmap.height || 480;
      const canvas = new OffscreenCanvas(w, h);
      const ctx = canvas.getContext('2d');
      ctx.drawImage(imageBitmap, 0, 0, w, h);
      // Run detection on the canvas
      const predictions = await model.detect(canvas);
      // Close the bitmap to free memory
      try { imageBitmap.close(); } catch (e) {}
      // Echo back meta if provided so the main thread can route results
      self.postMessage({ type: 'result', predictions, meta: msg.meta || null });
    } catch (err) {
      self.postMessage({ type: 'error', message: err?.message || String(err) });
    }
    return;
  }
};

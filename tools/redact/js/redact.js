(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);

  const el = {
    drop: $('drop'),
    file: $('file'),
    msg: $('msg'),
    workspace: $('workspace'),
    modeBlack: $('modeBlack'),
    modePixel: $('modePixel'),
    undoBtn: $('undoBtn'),
    resetBtn: $('resetBtn'),
    hintLine: $('hintLine'),
    canvas: $('canvas'),
    savePng: $('savePng'),
    saveJpg: $('saveJpg'),
    another: $('another'),
  };

  const ctx = el.canvas.getContext('2d', { willReadFrequently: true });

  let img = null;
  let baseName = 'redacted';
  let mode = 'black'; // 'black' | 'pixel'
  let rects = []; // { x, y, w, h, mode }
  let drawing = null; // { startX, startY, curX, curY }

  const setMode = (next) => {
    mode = next;
    el.modeBlack.setAttribute('aria-pressed', String(next === 'black'));
    el.modePixel.setAttribute('aria-pressed', String(next === 'pixel'));
  };

  const updateButtons = () => {
    el.undoBtn.disabled = rects.length === 0;
    el.resetBtn.disabled = rects.length === 0;
    el.hintLine.textContent = rects.length
      ? `${rects.length} area${rects.length > 1 ? 's' : ''} covered. Drag to add more or download below.`
      : 'Click and drag over the image to cover sensitive areas.';
  };

  const pixelateRect = (x, y, w, h) => {
    const rw = Math.max(1, Math.round(w));
    const rh = Math.max(1, Math.round(h));
    const rx = Math.max(0, Math.round(x));
    const ry = Math.max(0, Math.round(y));
    const block = Math.max(10, Math.round(Math.min(el.canvas.width, el.canvas.height) * 0.025));

    const data = ctx.getImageData(rx, ry, rw, rh);
    const d = data.data;
    for (let py = 0; py < rh; py += block) {
      for (let px = 0; px < rw; px += block) {
        const bw = Math.min(block, rw - px);
        const bh = Math.min(block, rh - py);
        let r = 0, g = 0, b = 0, a = 0, count = 0;
        for (let dy = 0; dy < bh; dy++) {
          for (let dx = 0; dx < bw; dx++) {
            const idx = ((py + dy) * rw + (px + dx)) * 4;
            r += d[idx]; g += d[idx + 1]; b += d[idx + 2]; a += d[idx + 3];
            count++;
          }
        }
        r = Math.round(r / count);
        g = Math.round(g / count);
        b = Math.round(b / count);
        a = Math.round(a / count);
        for (let dy = 0; dy < bh; dy++) {
          for (let dx = 0; dx < bw; dx++) {
            const idx = ((py + dy) * rw + (px + dx)) * 4;
            d[idx] = r; d[idx + 1] = g; d[idx + 2] = b; d[idx + 3] = a;
          }
        }
      }
    }
    ctx.putImageData(data, rx, ry);
  };

  const render = () => {
    if (!img) return;
    ctx.clearRect(0, 0, el.canvas.width, el.canvas.height);
    ctx.drawImage(img, 0, 0);

    for (const r of rects) {
      if (r.mode === 'black') {
        ctx.fillStyle = '#000000';
        ctx.fillRect(r.x, r.y, r.w, r.h);
      } else {
        pixelateRect(r.x, r.y, r.w, r.h);
      }
    }

    if (drawing) {
      const x = Math.min(drawing.startX, drawing.curX);
      const y = Math.min(drawing.startY, drawing.curY);
      const w = Math.abs(drawing.curX - drawing.startX);
      const h = Math.abs(drawing.curY - drawing.startY);
      if (w > 2 && h > 2) {
        if (mode === 'black') {
          ctx.fillStyle = 'rgba(0, 0, 0, 0.85)';
          ctx.fillRect(x, y, w, h);
        } else {
          pixelateRect(x, y, w, h);
        }
        ctx.save();
        ctx.strokeStyle = '#5FFFBF';
        ctx.lineWidth = Math.max(2, el.canvas.width / 400);
        ctx.setLineDash([6, 4]);
        ctx.strokeRect(x, y, w, h);
        ctx.restore();
      }
    }
  };

  const toCanvasCoords = (e) => {
    const r = el.canvas.getBoundingClientRect();
    const scaleX = el.canvas.width / r.width;
    const scaleY = el.canvas.height / r.height;
    return {
      x: Math.max(0, Math.min(el.canvas.width, (e.clientX - r.left) * scaleX)),
      y: Math.max(0, Math.min(el.canvas.height, (e.clientY - r.top) * scaleY)),
    };
  };

  const loadImageFile = (file) => {
    if (!file || !file.type.startsWith('image/')) {
      el.msg.textContent = 'Please choose an image file (PNG, JPEG, WebP, etc.).';
      return;
    }
    el.msg.textContent = '';
    const url = URL.createObjectURL(file);
    const loaded = new Image();
    loaded.onload = () => {
      URL.revokeObjectURL(url);
      img = loaded;
      baseName = (file.name || 'image').replace(/\.[^.]+$/, '') + '-redacted';
      rects = [];
      drawing = null;
      el.canvas.width = loaded.naturalWidth;
      el.canvas.height = loaded.naturalHeight;
      el.drop.hidden = true;
      el.workspace.hidden = false;
      updateButtons();
      render();
    };
    loaded.onerror = () => {
      URL.revokeObjectURL(url);
      el.msg.textContent = 'Could not decode this image file.';
    };
    loaded.src = url;
  };

  const download = (mime, ext) => {
    if (!img) return;
    drawing = null;
    render();
    el.canvas.toBlob((blob) => {
      if (!blob) return;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `${baseName}.${ext}`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1500);
    }, mime, 0.92);
  };

  el.canvas.addEventListener('pointerdown', (e) => {
    if (!img) return;
    el.canvas.setPointerCapture(e.pointerId);
    const pt = toCanvasCoords(e);
    drawing = { startX: pt.x, startY: pt.y, curX: pt.x, curY: pt.y };
  });

  el.canvas.addEventListener('pointermove', (e) => {
    if (!drawing) return;
    const pt = toCanvasCoords(e);
    drawing.curX = pt.x;
    drawing.curY = pt.y;
    render();
  });

  const finishDraw = () => {
    if (!drawing) return;
    const x = Math.min(drawing.startX, drawing.curX);
    const y = Math.min(drawing.startY, drawing.curY);
    const w = Math.abs(drawing.curX - drawing.startX);
    const h = Math.abs(drawing.curY - drawing.startY);
    drawing = null;
    if (w >= 4 && h >= 4) {
      rects.push({ x, y, w, h, mode });
      updateButtons();
    }
    render();
  };

  el.canvas.addEventListener('pointerup', finishDraw);
  el.canvas.addEventListener('pointercancel', finishDraw);

  el.modeBlack.addEventListener('click', () => setMode('black'));
  el.modePixel.addEventListener('click', () => setMode('pixel'));

  el.undoBtn.addEventListener('click', () => {
    rects.pop();
    updateButtons();
    render();
  });

  el.resetBtn.addEventListener('click', () => {
    rects = [];
    updateButtons();
    render();
  });

  el.savePng.addEventListener('click', () => download('image/png', 'png'));
  el.saveJpg.addEventListener('click', () => download('image/jpeg', 'jpg'));

  el.another.addEventListener('click', () => {
    img = null;
    rects = [];
    el.file.value = '';
    el.workspace.hidden = true;
    el.drop.hidden = false;
    el.msg.textContent = '';
  });

  el.file.addEventListener('change', (e) => {
    const f = e.target.files && e.target.files[0];
    if (f) loadImageFile(f);
  });

  ['dragenter', 'dragover'].forEach((ev) => {
    el.drop.addEventListener(ev, (e) => { e.preventDefault(); el.drop.classList.add('over'); });
  });
  ['dragleave', 'drop'].forEach((ev) => {
    el.drop.addEventListener(ev, (e) => { e.preventDefault(); el.drop.classList.remove('over'); });
  });
  el.drop.addEventListener('drop', (e) => {
    const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (f) loadImageFile(f);
  });

  document.addEventListener('paste', (e) => {
    const items = e.clipboardData && e.clipboardData.items;
    if (!items) return;
    for (const item of items) {
      if (item.type.startsWith('image/')) {
        const f = item.getAsFile();
        if (f) loadImageFile(f);
        break;
      }
    }
  });
})();

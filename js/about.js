(() => {
  const NOT_SHARED = 'Not shared by your browser';
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- Collect what the browser exposes (nothing is sent anywhere) ----------

  const browserInfo = () => {
    const ua = navigator.userAgent;
    const browsers = [
      [/Edg\/(\d+)/, 'Edge'],
      [/OPR\/(\d+)/, 'Opera'],
      [/Firefox\/(\d+)/, 'Firefox'],
      [/Chrome\/(\d+)/, 'Chrome'],
      [/Version\/(\d+).*Safari/, 'Safari']
    ];
    const systems = [
      [/Android/, 'Android'],
      [/iPhone|iPad|iPod/, 'iOS'],
      [/Windows/, 'Windows'],
      [/Mac OS X|Macintosh/, 'macOS'],
      [/CrOS/, 'ChromeOS'],
      [/Linux/, 'Linux']
    ];
    const b = browsers.find(([re]) => re.test(ua));
    const s = systems.find(([re]) => re.test(ua));
    const name = b ? `${b[1]} ${ua.match(b[0])[1]}` : 'Unknown browser';
    return s ? `${name} on ${s[1]}` : name;
  };

  const gpuName = () => {
    try {
      const canvas = document.createElement('canvas');
      const gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
      if (!gl) return null;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const name = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
      const lose = gl.getExtension('WEBGL_lose_context');
      if (lose) lose.loseContext();
      return name || null;
    } catch {
      return null;
    }
  };

  const canvasSignature = () => {
    try {
      const c = document.createElement('canvas');
      c.width = 220;
      c.height = 40;
      const ctx = c.getContext('2d');
      ctx.textBaseline = 'top';
      ctx.font = '16px Arial';
      ctx.fillStyle = '#f60';
      ctx.fillRect(10, 5, 80, 25);
      ctx.fillStyle = '#069';
      ctx.fillText('Unmask, how do you render?', 4, 8);
      return c.toDataURL();
    } catch {
      return '';
    }
  };

  const languages = () => {
    const list = navigator.languages && navigator.languages.length ? [...navigator.languages] : [navigator.language];
    let first = list[0];
    try {
      const name = new Intl.DisplayNames([first], { type: 'language' }).of(first);
      if (name) first = `${first} (${name})`;
    } catch {}
    return [first, ...list.slice(1)].join(', ');
  };

  const timeZone = () => {
    let zone = '';
    try { zone = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch {}
    const m = -new Date().getTimezoneOffset();
    const sign = m < 0 ? '-' : '+';
    const hh = Math.floor(Math.abs(m) / 60);
    const mm = Math.abs(m) % 60;
    const offset = `UTC${sign}${hh}${mm ? ':' + String(mm).padStart(2, '0') : ''}`;
    return zone ? `${zone}, ${offset}` : offset;
  };

  const gpu = gpuName();

  const items = [
    ['Browser', browserInfo()],
    ['Screen', `${screen.width} x ${screen.height} at ${window.devicePixelRatio || 1}x`],
    ['Graphics', gpu || NOT_SHARED],
    ['CPU threads', navigator.hardwareConcurrency ? String(navigator.hardwareConcurrency) : NOT_SHARED],
    ['Language', languages()],
    ['Time zone', timeZone()]
  ];

  // ---------- Build the panel ----------

  const STEP = 0.32; // gap between rows, in units of the CSS delay step
  const holder = document.getElementById('groups');
  const section = document.createElement('div');
  section.className = 'group';
  const dl = document.createElement('dl');
  dl.style.margin = '0';

  items.forEach(([label, value], index) => {
    const row = document.createElement('div');
    row.className = 'row';
    const dt = document.createElement('dt');
    dt.textContent = label;
    const dd = document.createElement('dd');
    const val = document.createElement('span');
    val.className = 'val';
    val.style.setProperty('--i', (3 + index * STEP).toFixed(2));
    val.textContent = value;
    dd.append(val);
    row.append(dt, dd);
    dl.append(row);
  });

  section.append(dl);
  holder.append(section);

  const count = document.getElementById('count');
  if (count) count.textContent = `${items.length} things`;

  // Place the fingerprint and the closing line after the last row
  const printI = 3 + items.length * STEP + 0.4;
  const printEl = document.getElementById('v-print');
  const closing = document.getElementById('closing');
  printEl.style.setProperty('--i', printI.toFixed(2));
  if (closing) closing.style.setProperty('--i', (printI + 0.8).toFixed(2));

  // ---------- Fingerprint: a hash of the details above ----------

  const cyrb53 = (str, seed = 0) => {
    let h1 = 0xdeadbeef ^ seed;
    let h2 = 0x41c6ce57 ^ seed;
    for (let i = 0, ch; i < str.length; i++) {
      ch = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return 4294967296 * (2097151 & h2) + (h1 >>> 0);
  };

  const steady = [...items.map(([, value]) => value), canvasSignature()].join('|');
  const hex = cyrb53(steady).toString(16).padStart(14, '0').slice(0, 12);
  const finalText = hex.match(/.{4}/g).join(' ');
  printEl.textContent = finalText;

  // ---------- Reveal ----------

  const page = document.getElementById('about');
  setTimeout(() => page.classList.add('revealed'), 80);

  // The fingerprint decodes as its bar slides away
  if (!reduceMotion) {
    const glyphs = '0123456789abcdef';
    const startAfter = (0.3 + printI * 0.28) * 1000 + 120;
    const duration = 1000;
    printEl.textContent = finalText.replace(/[0-9a-f]/g, () => glyphs[Math.floor(Math.random() * 16)]);

    setTimeout(() => {
      const begin = performance.now();
      const tick = (now) => {
        const progress = Math.min(1, (now - begin) / duration);
        const locked = Math.floor(progress * finalText.length);
        printEl.textContent = [...finalText]
          .map((ch, i) => (ch === ' ' || i < locked ? ch : glyphs[Math.floor(Math.random() * 16)]))
          .join('');
        if (progress < 1) requestAnimationFrame(tick);
        else printEl.textContent = finalText;
      };
      requestAnimationFrame(tick);
    }, startAfter);
  }
})();
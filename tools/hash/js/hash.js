(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);

  const el = {
    tabFile: $('tabFile'),
    tabText: $('tabText'),
    panelFile: $('panelFile'),
    panelText: $('panelText'),
    drop: $('drop'),
    file: $('file'),
    textInput: $('textInput'),
    expected: $('expected'),
    clearExpected: $('clearExpected'),
    msg: $('msg'),
    result: $('result'),
    fname: $('fname'),
    finfo: $('finfo'),
    verdict: $('verdict'),
    algoNote: $('algoNote'),
    hashList: $('hashList'),
    copyAll: $('copyAll'),
    another: $('another'),
  };

  const ALGOS = [
    { name: 'MD5', len: 32 },
    { name: 'SHA-1', len: 40 },
    { name: 'SHA-256', len: 64 },
    { name: 'SHA-512', len: 128 },
  ];

  const MAX_MD5_BYTES = 100 * 1048576;

  let current = null; // { label, info, hashes: { MD5, 'SHA-1', 'SHA-256', 'SHA-512' } }
  let mode = 'file';
  let jobId = 0;

  const formatBytes = (n) => {
    if (n < 1024) return `${n} B`;
    const units = ['KB', 'MB', 'GB'];
    let v = n / 1024;
    let i = 0;
    while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
    return `${v.toFixed(v >= 100 ? 0 : v >= 10 ? 1 : 2)} ${units[i]} (${n.toLocaleString('en-US')} bytes)`;
  };

  // Pure-JS MD5 (crypto.subtle does not provide MD5)
  const md5sum = (data) => {
    const S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
    const K = new Int32Array(64);
    for (let i = 0; i < 64; i++) K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296) | 0;
    const len = data.length;
    const total = (((len + 8) >> 6) + 1) << 6;
    const buf = new Uint8Array(total);
    buf.set(data);
    buf[len] = 0x80;
    const dv = new DataView(buf.buffer);
    dv.setUint32(total - 8, (len << 3) >>> 0, true);
    dv.setUint32(total - 4, Math.floor(len / 536870912), true);
    let a0 = 0x67452301;
    let b0 = 0xefcdab89 | 0;
    let c0 = 0x98badcfe | 0;
    let d0 = 0x10325476;
    const M = new Int32Array(16);
    for (let off = 0; off < total; off += 64) {
      for (let j = 0; j < 16; j++) M[j] = dv.getInt32(off + j * 4, true);
      let A = a0, B = b0, C = c0, D = d0;
      for (let i = 0; i < 64; i++) {
        let F, g;
        if (i < 16) { F = (B & C) | (~B & D); g = i; }
        else if (i < 32) { F = (D & B) | (~D & C); g = (5 * i + 1) % 16; }
        else if (i < 48) { F = B ^ C ^ D; g = (3 * i + 5) % 16; }
        else { F = C ^ (B | ~D); g = (7 * i) % 16; }
        F = (F + A + K[i] + M[g]) | 0;
        A = D; D = C; C = B;
        const s = S[(i >> 4) * 4 + (i & 3)];
        B = (B + ((F << s) | (F >>> (32 - s)))) | 0;
      }
      a0 = (a0 + A) | 0; b0 = (b0 + B) | 0; c0 = (c0 + C) | 0; d0 = (d0 + D) | 0;
    }
    const out = new DataView(new ArrayBuffer(16));
    [a0, b0, c0, d0].forEach((v, i) => out.setInt32(i * 4, v, true));
    return [...new Uint8Array(out.buffer)].map((x) => x.toString(16).padStart(2, '0')).join('');
  };

  const toHex = (buf) => [...new Uint8Array(buf)].map((x) => x.toString(16).padStart(2, '0')).join('');

  const computeHashes = async (bytes) => {
    const out = {};
    out.MD5 = bytes.length <= MAX_MD5_BYTES ? md5sum(bytes) : null;
    if (window.crypto && crypto.subtle) {
      const [s1, s256, s512] = await Promise.all([
        crypto.subtle.digest('SHA-1', bytes),
        crypto.subtle.digest('SHA-256', bytes),
        crypto.subtle.digest('SHA-512', bytes),
      ]);
      out['SHA-1'] = toHex(s1);
      out['SHA-256'] = toHex(s256);
      out['SHA-512'] = toHex(s512);
    } else {
      out['SHA-1'] = out['SHA-256'] = out['SHA-512'] = null;
    }
    return out;
  };

  // Parse pasted expected hash (strips optional prefixes like "sha256:" or OpenSSL "= <hex>")
  const parseExpected = (raw) => {
    let s = raw.trim();
    if (!s) return { state: 'empty' };
    const eq = s.indexOf('=');
    if (eq !== -1 && eq < s.length - 1) s = s.slice(eq + 1).trim();
    s = s.replace(/^(md5|sha-?1|sha-?256|sha-?512)\s*:\s*/i, '').trim();
    s = s.replace(/\s+/g, '').toLowerCase();
    if (!/^[0-9a-f]+$/.test(s)) return { state: 'invalid', reason: 'not-hex' };
    const algo = ALGOS.find((a) => a.len === s.length);
    if (!algo) return { state: 'invalid', reason: 'bad-len', len: s.length };
    return { state: 'valid', hex: s, algo: algo.name };
  };

  const copyText = async (text, btn) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    const orig = btn.textContent;
    btn.textContent = 'Copied';
    btn.classList.add('copied');
    setTimeout(() => {
      btn.textContent = orig;
      btn.classList.remove('copied');
    }, 1400);
  };

  const render = () => {
    if (!current) return;
    el.fname.textContent = current.label;
    el.finfo.textContent = current.info;

    const exp = parseExpected(el.expected.value);
    el.clearExpected.hidden = !el.expected.value.trim();

    let matchedAlgo = null;
    let mismatchedAlgo = null;

    if (exp.state === 'valid') {
      const val = current.hashes[exp.algo];
      if (val && val === exp.hex) {
        matchedAlgo = exp.algo;
        el.verdict.className = 'banner';
        el.verdict.innerHTML = `<strong>Match</strong> &mdash; ${exp.algo} matches the hash you pasted.`;
      } else if (!val) {
        el.verdict.className = 'banner notice';
        el.verdict.textContent = `${exp.algo} was not available for this input, so it could not be compared.`;
      } else {
        mismatchedAlgo = exp.algo;
        el.verdict.className = 'banner alert';
        el.verdict.innerHTML = `<strong>Mismatch</strong> &mdash; this ${mode === 'file' ? 'file' : 'text'}'s ${exp.algo} does not match the hash you pasted.`;
      }
      el.algoNote.textContent = `Detected ${exp.algo}`;
    } else if (exp.state === 'invalid') {
      el.verdict.className = 'banner notice';
      el.verdict.textContent = exp.reason === 'not-hex'
        ? 'Could not compare — the pasted value contains non-hex characters.'
        : `Could not compare — expected 32, 40, 64, or 128 hex characters (got ${exp.len}).`;
      el.algoNote.textContent = '';
    } else {
      el.verdict.className = 'banner neutral';
      el.verdict.textContent = 'Hashes computed locally. Paste a trusted hash above to compare.';
      el.algoNote.textContent = '';
    }

    el.hashList.textContent = '';
    for (const { name } of ALGOS) {
      const val = current.hashes[name];
      const row = document.createElement('div');
      row.className = 'mrow';
      if (matchedAlgo === name) row.classList.add('is-match');
      if (mismatchedAlgo === name) row.classList.add('is-mismatch');

      const dt = document.createElement('dt');
      dt.textContent = name;

      const dd = document.createElement('dd');
      if (val) {
        dd.textContent = val;
        if (matchedAlgo === name || mismatchedAlgo === name) {
          const pill = document.createElement('span');
          pill.className = `pill ${matchedAlgo === name ? 'ok' : 'bad'}`;
          pill.textContent = matchedAlgo === name ? 'Match' : 'Mismatch';
          dd.appendChild(pill);
        }
      } else {
        dd.textContent = name === 'MD5'
          ? 'Skipped (file is over 100 MB)'
          : 'Needs a secure (HTTPS) page';
      }

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'copy';
      btn.textContent = 'Copy';
      btn.disabled = !val;
      if (!val) btn.hidden = true;
      btn.addEventListener('click', () => copyText(val, btn));

      row.append(dt, dd, btn);
      el.hashList.appendChild(row);
    }

    el.result.hidden = false;
  };

  const handleBytes = async (bytes, label, info) => {
    const id = ++jobId;
    el.msg.textContent = '';
    try {
      const hashes = await computeHashes(bytes);
      if (id !== jobId) return;
      current = { label, info, hashes };
      render();
    } catch {
      if (id !== jobId) return;
      el.msg.textContent = 'Could not read or hash this input.';
    }
  };

  const handleFile = async (file) => {
    if (!file) return;
    el.msg.textContent = '';
    if (file.size > 50 * 1048576) {
      el.verdict.className = 'banner neutral';
      el.verdict.textContent = 'Computing hashes…';
      el.fname.textContent = file.name;
      el.finfo.textContent = formatBytes(file.size);
      el.hashList.textContent = '';
      el.result.hidden = false;
    }
    const buf = await file.arrayBuffer();
    await handleBytes(new Uint8Array(buf), file.name, formatBytes(file.size));
  };

  const setMode = (next) => {
    mode = next;
    const isFile = next === 'file';
    el.tabFile.setAttribute('aria-selected', String(isFile));
    el.tabText.setAttribute('aria-selected', String(!isFile));
    el.panelFile.hidden = !isFile;
    el.panelText.hidden = isFile;
    el.msg.textContent = '';
    if (!isFile && el.textInput.value.length > 0) {
      const bytes = new TextEncoder().encode(el.textInput.value);
      handleBytes(bytes, 'Text input', `${bytes.length.toLocaleString('en-US')} UTF-8 bytes`);
    } else if (isFile) {
      el.result.hidden = true;
      current = null;
    }
  };

  el.tabFile.addEventListener('click', () => setMode('file'));
  el.tabText.addEventListener('click', () => setMode('text'));

  el.file.addEventListener('change', (e) => {
    const f = e.target.files && e.target.files[0];
    if (f) handleFile(f);
  });

  ['dragenter', 'dragover'].forEach((ev) => {
    el.drop.addEventListener(ev, (e) => {
      e.preventDefault();
      el.drop.classList.add('over');
    });
  });

  ['dragleave', 'drop'].forEach((ev) => {
    el.drop.addEventListener(ev, (e) => {
      e.preventDefault();
      el.drop.classList.remove('over');
    });
  });

  el.drop.addEventListener('drop', (e) => {
    const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (f) handleFile(f);
  });

  el.textInput.addEventListener('input', () => {
    const val = el.textInput.value;
    if (!val) {
      current = null;
      el.result.hidden = true;
      return;
    }
    const bytes = new TextEncoder().encode(val);
    handleBytes(bytes, 'Text input', `${bytes.length.toLocaleString('en-US')} UTF-8 bytes`);
  });

  el.expected.addEventListener('input', () => {
    el.clearExpected.hidden = !el.expected.value.trim();
    if (current) render();
  });

  el.clearExpected.addEventListener('click', () => {
    el.expected.value = '';
    el.clearExpected.hidden = true;
    if (current) render();
    el.expected.focus();
  });

  el.copyAll.addEventListener('click', () => {
    if (!current) return;
    const lines = [
      `${current.label} (${current.info})`,
      ...ALGOS
        .filter((a) => current.hashes[a.name])
        .map((a) => `${a.name}: ${current.hashes[a.name]}`),
    ];
    copyText(lines.join('\n'), el.copyAll);
  });

  el.another.addEventListener('click', () => {
    current = null;
    el.file.value = '';
    el.textInput.value = '';
    el.result.hidden = true;
    el.msg.textContent = '';
    if (mode === 'file') el.drop.focus();
    else el.textInput.focus();
  });
})();

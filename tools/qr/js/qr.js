(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);

  const el = {
    drop: $('drop'),
    file: $('file'),
    msg: $('msg'),
    result: $('result'),
    preview: $('preview'),
    kindPill: $('kindPill'),
    titleLine: $('titleLine'),
    subLine: $('subLine'),
    verdict: $('verdict'),
    finds: $('finds'),
    copyRaw: $('copyRaw'),
    rawText: $('rawText'),
    detailsList: $('detailsList'),
    inspectLink: $('inspectLink'),
    another: $('another'),
  };

  let currentRaw = '';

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

  const addFind = (level, title, detail) => {
    const li = document.createElement('li');
    li.className = `find ${level}`;
    const h3 = document.createElement('h3');
    h3.textContent = title;
    const p = document.createElement('p');
    p.textContent = detail;
    li.append(h3, p);
    el.finds.appendChild(li);
  };

  const addRow = (label, value) => {
    const row = document.createElement('div');
    row.className = 'mrow';
    const dt = document.createElement('dt');
    dt.textContent = label;
    const dd = document.createElement('dd');
    dd.textContent = value;
    row.append(dt, dd);
    el.detailsList.appendChild(row);
  };

  const decodeQR = async (img) => {
    const pad = 32;
    const c = document.createElement('canvas');
    c.width = img.naturalWidth + pad * 2;
    c.height = img.naturalHeight + pad * 2;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, pad, pad);

    if ('BarcodeDetector' in window) {
      try {
        const detector = new BarcodeDetector({ formats: ['qr_code'] });
        let found = await detector.detect(img);
        if (found && found.length > 0) return found[0].rawValue;

        found = await detector.detect(c);
        if (found && found.length > 0) return found[0].rawValue;
      } catch {
        // Fall through to pure-JS decoder
      }
    }

    if (window.UnmaskQR) {
      const imgData = ctx.getImageData(0, 0, c.width, c.height);
      const res = window.UnmaskQR.decodeImageData(imgData);
      if (res) return res;
    }

    return null;
  };

  const analyzePayload = (raw) => {
    el.finds.textContent = '';
    el.detailsList.textContent = '';
    el.rawText.textContent = raw;
    el.inspectLink.hidden = true;
    currentRaw = raw;

    const trimmed = raw.trim();
    let danger = 0;
    let warn = 0;

    if (/^(javascript|data|vbscript):/i.test(trimmed)) {
      danger++;
      el.kindPill.textContent = 'Script / Data URI';
      el.titleLine.textContent = 'Executable payload';
      el.subLine.textContent = 'Not a normal website link';
      addFind('danger', 'Executable URI scheme', 'This QR code contains code rather than a normal web address. Do not open it.');
    } else if (/^https?:\/\//i.test(trimmed)) {
      el.kindPill.textContent = 'Website link';
      try {
        const u = new URL(trimmed);
        el.titleLine.textContent = u.hostname;
        el.subLine.textContent = `${u.protocol.replace(':', '').toUpperCase()} link`;
        addRow('Host', u.hostname);
        addRow('Protocol', u.protocol.replace(':', '').toUpperCase());
        if (u.pathname && u.pathname !== '/') addRow('Path', u.pathname);
        if (u.search) addRow('Query', u.search);

        if (u.protocol === 'http:') {
          warn++;
          addFind('warn', 'Unencrypted HTTP link', 'Traffic to this address is not encrypted with HTTPS.');
        }
        if (u.username || u.password) {
          danger++;
          addFind('danger', 'Hidden login in link', 'The link includes an @ sign before the real destination, a common phishing trick.');
        }
        if (/^(\d{1,3}\.){3}\d{1,3}$/.test(u.hostname) || u.hostname.startsWith('[')) {
          warn++;
          addFind('warn', 'Direct IP address', 'Points to a raw IP address instead of a domain name.');
        }
        if (u.hostname.includes('xn--')) {
          warn++;
          addFind('warn', 'Punycode (look-alike) domain', 'Uses international characters encoded as xn-- which can mimic familiar brands.');
        }

        el.inspectLink.href = `../../links/html/links.html?url=${encodeURIComponent(trimmed)}`;
        el.inspectLink.hidden = false;
      } catch {
        warn++;
        el.titleLine.textContent = 'Malformed link';
        el.subLine.textContent = 'Could not parse URL';
        addFind('warn', 'Malformed URL', 'Starts with http/https but could not be parsed cleanly.');
      }
    } else if (/^WIFI:/i.test(trimmed)) {
      el.kindPill.textContent = 'Wi-Fi';
      const getField = (k) => {
        const m = trimmed.match(new RegExp(`(?:^|;)${k}:((?:\\\\.|[^;])*)`, 'i'));
        return m ? m[1].replace(/\\([\\;,:])/g, '$1') : '';
      };
      const ssid = getField('S') || 'Unknown network';
      const type = getField('T') || 'nopass';
      const pass = getField('P');
      const hidden = getField('H');

      el.titleLine.textContent = ssid;
      el.subLine.textContent = 'Wi-Fi network configuration';
      addRow('Network (SSID)', ssid);
      addRow('Security', type === 'nopass' ? 'None (Open)' : type);
      if (pass) addRow('Password', pass);
      if (hidden) addRow('Hidden', hidden);

      if (type.toLowerCase() === 'nopass' || !pass) {
        warn++;
        addFind('warn', 'Open Wi-Fi network', 'No encryption password is set. Traffic on open networks can be intercepted.');
      } else if (type.toUpperCase() === 'WEP') {
        warn++;
        addFind('warn', 'Outdated WEP security', 'WEP encryption is broken and easy to crack.');
      }
    } else if (/^mailto:/i.test(trimmed)) {
      el.kindPill.textContent = 'Email';
      el.titleLine.textContent = trimmed.slice(7).split('?')[0];
      el.subLine.textContent = 'Pre-filled email action';
    } else if (/^tel:/i.test(trimmed)) {
      el.kindPill.textContent = 'Phone';
      el.titleLine.textContent = trimmed.slice(4);
      el.subLine.textContent = 'Phone call action';
    } else if (/^BEGIN:VCARD/i.test(trimmed)) {
      el.kindPill.textContent = 'Contact card';
      const fn = trimmed.match(/^FN:(.*)$/im);
      el.titleLine.textContent = fn ? fn[1].trim() : 'vCard contact';
      el.subLine.textContent = 'Contact details';
    } else {
      el.kindPill.textContent = 'Plain text';
      el.titleLine.textContent = `${trimmed.length} characters`;
      el.subLine.textContent = 'Text payload';
    }

    if (danger === 0 && warn === 0) {
      addFind('ok', 'Decoded safely', 'No immediate red flags in the QR payload.');
    }

    if (danger > 0) {
      el.verdict.className = 'banner alert';
      el.verdict.innerHTML = '<strong>Warning</strong> &mdash; this QR code contains a high-risk payload.';
    } else if (warn > 0) {
      el.verdict.className = 'banner notice';
      el.verdict.innerHTML = '<strong>Caution</strong> &mdash; review the details below before using.';
    } else {
      el.verdict.className = 'banner';
      el.verdict.innerHTML = '<strong>Decoded</strong> &mdash; review the contents below before opening.';
    }
  };

  const handleFile = (file) => {
    if (!file || !file.type.startsWith('image/')) {
      el.msg.textContent = 'Please choose an image file containing a QR code.';
      return;
    }
    el.msg.textContent = '';
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = async () => {
      try {
        const raw = await decodeQR(img);
        if (!raw) {
          URL.revokeObjectURL(url);
          el.result.hidden = true;
          el.msg.textContent = 'No QR code found in this image. Try cropping closer or using a clearer image.';
          return;
        }
        el.preview.src = url;
        analyzePayload(raw);
        el.result.hidden = false;
      } catch {
        URL.revokeObjectURL(url);
        el.result.hidden = true;
        el.msg.textContent = 'Could not decode this image.';
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      el.msg.textContent = 'Could not read this image file.';
    };
    img.src = url;
  };

  el.file.addEventListener('change', (e) => {
    const f = e.target.files && e.target.files[0];
    if (f) handleFile(f);
  });

  ['dragenter', 'dragover'].forEach((ev) => {
    el.drop.addEventListener(ev, (e) => { e.preventDefault(); el.drop.classList.add('over'); });
  });
  ['dragleave', 'drop'].forEach((ev) => {
    el.drop.addEventListener(ev, (e) => { e.preventDefault(); el.drop.classList.remove('over'); });
  });
  el.drop.addEventListener('drop', (e) => {
    const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (f) handleFile(f);
  });

  document.addEventListener('paste', (e) => {
    const items = e.clipboardData && e.clipboardData.items;
    if (!items) return;
    for (const item of items) {
      if (item.type.startsWith('image/')) {
        const f = item.getAsFile();
        if (f) handleFile(f);
        break;
      }
    }
  });

  el.copyRaw.addEventListener('click', () => {
    if (currentRaw) copyText(currentRaw, el.copyRaw);
  });

  el.another.addEventListener('click', () => {
    currentRaw = '';
    el.file.value = '';
    el.result.hidden = true;
    el.msg.textContent = '';
    el.drop.focus();
  });
})();

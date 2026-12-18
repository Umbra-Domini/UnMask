(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);

  const el = {
    readBtn: $('readBtn'),
    msg: $('msg'),
    result: $('result'),
    verdict: $('verdict'),
    finds: $('finds'),
    typesList: $('typesList'),
    cleanOut: $('cleanOut'),
    copyClean: $('copyClean'),
    imgBox: $('imgBox'),
    imgPreview: $('imgPreview'),
    imgMeta: $('imgMeta'),
    rawCards: $('rawCards'),
    copyCleanBtn: $('copyCleanBtn'),
    clear: $('clear'),
  };

  const EXAMPLES = {
    pixel: {
      'text/plain': 'Hi Alex, your order #4821 has shipped! Track it here.',
      'text/html': '<p>Hi Alex, your order #4821 has shipped! <a href="https://shop.example/track?utm_source=email&fbclid=IwAR9x" data-saferedirecturl="https://mail.example/url?q=...">Track it here</a>.</p><img src="https://track.promo-metrics.example/open.gif?uid=alex_991" width="1" height="1" style="display:none" alt="">',
    },
    rtf: {
      'text/plain': 'Quarterly budget notes — draft v3',
      'text/rtf': '{\\rtf1\\ansi{\\info{\\author Alex Mercer}{\\operator Alex Mercer}{\\*\\company Acme Corp}}{\\*\\generator Microsoft Word 16.0}Quarterly budget notes — draft v3 \\par File: C:\\\\Users\\\\amercer\\\\Documents\\\\Q4-Secret-Budget.docx}',
    },
    phish: {
      'text/plain': 'Verify at https://www.paypal.com/signin',
      'text/html': '<p>Verify at <a href="https://login-verify.evil-domain.example/auth">https://www.paypal.com/signin</a><span style="font-size:0;opacity:0">canary-id-7721</span></p>',
    },
  };

  let cleanPlain = '';
  let imgUrl = '';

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

  const addRow = (dl, label, value) => {
    const row = document.createElement('div');
    row.className = 'mrow';
    const dt = document.createElement('dt');
    dt.textContent = label;
    const dd = document.createElement('dd');
    dd.textContent = value;
    row.append(dt, dd);
    dl.appendChild(row);
  };

  const addRawCard = (mime, content) => {
    const det = document.createElement('details');
    det.className = 'mcard raw';
    const sum = document.createElement('summary');
    const title = document.createElement('span');
    title.textContent = `Raw ${mime} (${content.length.toLocaleString('en-US')} chars)`;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'copy';
    btn.textContent = 'Copy';
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      copyText(content, btn);
    });
    sum.append(title, btn);
    const pre = document.createElement('pre');
    pre.className = 'raw-pre';
    pre.textContent = content;
    det.append(sum, pre);
    el.rawCards.appendChild(det);
  };

  const stripInvisible = (s) => s.replace(/[\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff\u00ad]/g, '');

  const analyze = (flavors, imageBlob = null) => {
    el.msg.textContent = '';
    el.finds.textContent = '';
    el.typesList.textContent = '';
    el.rawCards.textContent = '';
    if (imgUrl) { URL.revokeObjectURL(imgUrl); imgUrl = ''; }
    el.imgBox.hidden = true;

    const entries = Object.entries(flavors).filter(([, v]) => typeof v === 'string' && v.length > 0);
    if (entries.length === 0 && !imageBlob) {
      el.msg.textContent = 'Clipboard appears empty.';
      el.result.hidden = true;
      return;
    }

    let danger = 0;
    let warn = 0;

    for (const [mime, val] of entries) {
      addRow(el.typesList, mime, `${val.length.toLocaleString('en-US')} chars`);
      addRawCard(mime, val);
    }
    if (imageBlob) {
      addRow(el.typesList, imageBlob.type || 'image/*', `${imageBlob.size.toLocaleString('en-US')} bytes`);
      imgUrl = URL.createObjectURL(imageBlob);
      el.imgPreview.src = imgUrl;
      el.imgPreview.onload = () => {
        el.imgMeta.textContent = `${el.imgPreview.naturalWidth} × ${el.imgPreview.naturalHeight} px · ${imageBlob.size.toLocaleString('en-US')} bytes`;
      };
      el.imgBox.hidden = false;
    }

    // 1. Inspect text/html safely with DOMParser
    const html = flavors['text/html'];
    if (html) {
      const doc = new DOMParser().parseFromString(html, 'text/html');

      // Tracking pixels / remote images
      const imgs = [...doc.querySelectorAll('img')];
      const trackers = imgs.filter((im) => {
        const src = (im.getAttribute('src') || '').trim();
        const w = im.getAttribute('width');
        const h = im.getAttribute('height');
        const st = (im.getAttribute('style') || '').toLowerCase();
        const tiny = w === '1' || w === '0' || h === '1' || h === '0' || /display\s*:\s*none|visibility\s*:\s*hidden|opacity\s*:\s*0/.test(st);
        return /^https?:/i.test(src) && (tiny || /track|pixel|open|beacon|gif/i.test(src));
      });
      if (trackers.length > 0) {
        danger++;
        addFind('danger', `Hidden tracking pixel${trackers.length > 1 ? 's' : ''} in HTML`, `Found ${trackers.length} remote image(s) such as ${trackers[0].getAttribute('src')}.`);
      }

      // Disguised links (text looks like URL, href goes elsewhere)
      const links = [...doc.querySelectorAll('a[href]')];
      let trackingParams = 0;
      for (const a of links) {
        const href = (a.getAttribute('href') || '').trim();
        const text = (a.textContent || '').trim();
        if (/^https?:\/\//i.test(text) && /^https?:\/\//i.test(href)) {
          try {
            const uText = new URL(text);
            const uHref = new URL(href);
            if (uText.hostname.toLowerCase() !== uHref.hostname.toLowerCase()) {
              danger++;
              addFind('danger', 'Disguised link destination', `Text shows "${uText.hostname}", but the actual link goes to "${uHref.hostname}".`);
            }
          } catch { /* ignore */ }
        }
        if (/[?&](utm_|fbclid|gclid|mc_eid|yclid)=/i.test(href) || a.hasAttribute('data-saferedirecturl')) {
          trackingParams++;
        }
      }
      if (trackingParams > 0) {
        warn++;
        addFind('warn', 'Tracking parameters on links', `${trackingParams} link(s) carry UTM/click-ID tracking or redirect wrappers.`);
      }

      // Hidden / zero-size elements
      const hiddenEls = [...doc.querySelectorAll('[style]')].filter((node) => {
        const st = (node.getAttribute('style') || '').toLowerCase();
        return /font-size\s*:\s*0|opacity\s*:\s*0|color\s*:\s*transparent|left\s*:\s*-\d{3,}/.test(st);
      });
      if (hiddenEls.length > 0) {
        warn++;
        addFind('warn', 'Hidden text inside HTML', `Found ${hiddenEls.length} element(s) styled to be invisible (0px font, 0 opacity, or off-screen).`);
      }
    }

    // 2. Inspect text/rtf for leaked author/path metadata
    const rtf = flavors['text/rtf'];
    if (rtf) {
      const author = rtf.match(/\\author\s+([^}]+)/i);
      const op = rtf.match(/\\operator\s+([^}]+)/i);
      const comp = rtf.match(/\\company\s+([^}]+)/i);
      const winPath = rtf.match(/[A-Za-z]:\\\\[^\s}]+/);
      const macPath = rtf.match(/\/Users\/[^\s}]+/);
      const leaks = [
        author && `Author: ${author[1].trim()}`,
        op && `Operator: ${op[1].trim()}`,
        comp && `Company: ${comp[1].trim()}`,
        winPath && `Path: ${winPath[0].replace(/\\\\/g, '\\')}`,
        macPath && `Path: ${macPath[0]}`,
      ].filter(Boolean);
      if (leaks.length > 0) {
        warn++;
        addFind('warn', 'RTF metadata leaks', leaks.join(' · '));
      }
    }

    // 3. Check plain text for invisible Unicode chars
    const plain = flavors['text/plain'] || '';
    const cleaned = stripInvisible(plain);
    if (cleaned.length !== plain.length) {
      warn++;
      addFind('warn', 'Invisible Unicode characters in text', `Removed ${plain.length - cleaned.length} zero-width or formatting character(s).`);
    }

    cleanPlain = cleaned || (html ? stripInvisible(new DOMParser().parseFromString(html, 'text/html').body.textContent || '') : '');
    el.cleanOut.textContent = cleanPlain || '(No text content)';

    if (danger === 0 && warn === 0) {
      addFind('ok', 'Nothing suspicious found', 'No tracking pixels, disguised links, RTF author leaks, or invisible characters detected.');
      el.verdict.className = 'banner';
      el.verdict.innerHTML = '<strong>Clean</strong> &mdash; no hidden clipboard trackers or metadata leaks found.';
    } else if (danger > 0) {
      el.verdict.className = 'banner alert';
      el.verdict.innerHTML = `<strong>Warning</strong> &mdash; ${danger} high-risk hidden item${danger > 1 ? 's' : ''} found on your clipboard.`;
    } else {
      el.verdict.className = 'banner notice';
      el.verdict.innerHTML = `<strong>Caution</strong> &mdash; ${warn} hidden metadata or tracking item${warn > 1 ? 's' : ''} found.`;
    }

    el.result.hidden = false;
  };

  document.addEventListener('paste', (e) => {
    const dt = e.clipboardData;
    if (!dt) return;
    e.preventDefault();
    const flavors = {};
    for (const t of dt.types) {
      if (t !== 'Files') {
        const val = dt.getData(t);
        if (val) flavors[t] = val;
      }
    }
    let imgBlob = null;
    for (const item of dt.items || []) {
      if (item.type.startsWith('image/')) {
        imgBlob = item.getAsFile();
        break;
      }
    }
    analyze(flavors, imgBlob);
  });

  el.readBtn.addEventListener('click', async () => {
    if (!navigator.clipboard || !navigator.clipboard.read) {
      el.msg.textContent = 'Direct clipboard read is not supported in this browser — press Ctrl+V / Cmd+V anywhere on the page instead.';
      return;
    }
    try {
      const items = await navigator.clipboard.read();
      const flavors = {};
      let imgBlob = null;
      for (const item of items) {
        for (const type of item.types) {
          const blob = await item.getType(type);
          if (type.startsWith('image/')) {
            if (!imgBlob) imgBlob = blob;
          } else if (type.startsWith('text/')) {
            flavors[type] = await blob.text();
          }
        }
      }
      analyze(flavors, imgBlob);
    } catch {
      el.msg.textContent = 'Clipboard permission was denied — press Ctrl+V / Cmd+V anywhere on the page instead.';
    }
  });

  document.querySelectorAll('.chip[data-ex]').forEach((chip) => {
    chip.addEventListener('click', () => {
      const key = chip.getAttribute('data-ex');
      if (EXAMPLES[key]) analyze(EXAMPLES[key]);
    });
  });

  el.copyClean.addEventListener('click', () => cleanPlain && copyText(cleanPlain, el.copyClean));
  el.copyCleanBtn.addEventListener('click', () => cleanPlain && copyText(cleanPlain, el.copyCleanBtn));
  el.clear.addEventListener('click', () => {
    cleanPlain = '';
    if (imgUrl) { URL.revokeObjectURL(imgUrl); imgUrl = ''; }
    el.result.hidden = true;
    el.msg.textContent = '';
  });
})();

(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);

  const el = {
    form: $('form'),
    txt: $('txt'),
    msg: $('msg'),
    result: $('result'),
    verdict: $('verdict'),
    finds: $('finds'),
    charNote: $('charNote'),
    annotated: $('annotated'),
    decodedBox: $('decodedBox'),
    copyDecoded: $('copyDecoded'),
    decodedText: $('decodedText'),
    statsList: $('statsList'),
    foundList: $('foundList'),
    foundEmpty: $('foundEmpty'),
    copyClean: $('copyClean'),
    copyReport: $('copyReport'),
    clear: $('clear'),
  };

  const INVIS_NAMES = {
    0x00a0: ['NBSP', 'Non-breaking space'],
    0x00ad: ['SHY', 'Soft hyphen'],
    0x034f: ['CGJ', 'Combining grapheme joiner'],
    0x061c: ['ALM', 'Arabic letter mark'],
    0x180e: ['MVS', 'Mongolian vowel separator'],
    0x200b: ['ZWSP', 'Zero-width space'],
    0x200c: ['ZWNJ', 'Zero-width non-joiner'],
    0x200d: ['ZWJ', 'Zero-width joiner'],
    0x200e: ['LRM', 'Left-to-right mark'],
    0x200f: ['RLM', 'Right-to-left mark'],
    0x2028: ['LS', 'Line separator'],
    0x2029: ['PS', 'Paragraph separator'],
    0x2060: ['WJ', 'Word joiner'],
    0x2061: ['FA', 'Function application'],
    0x2062: ['IT', 'Invisible times'],
    0x2063: ['IS', 'Invisible separator'],
    0x2064: ['IP', 'Invisible plus'],
    0xfeff: ['BOM', 'Zero-width no-break space (BOM)'],
  };

  const BIDI_NAMES = {
    0x202a: ['LRE', 'Left-to-right embedding'],
    0x202b: ['RLE', 'Right-to-left embedding'],
    0x202c: ['PDF', 'Pop directional formatting'],
    0x202d: ['LRO', 'Left-to-right override'],
    0x202e: ['RLO', 'Right-to-left override'],
    0x2066: ['LRI', 'Left-to-right isolate'],
    0x2067: ['RLI', 'Right-to-left isolate'],
    0x2068: ['FSI', 'First strong isolate'],
    0x2069: ['PDI', 'Pop directional isolate'],
  };

  // Common Cyrillic & Greek look-alikes for Latin letters
  const HOMOGLYPHS = {
    '\u0430': ['Cyrillic а', 'a'], '\u0410': ['Cyrillic А', 'A'],
    '\u0435': ['Cyrillic е', 'e'], '\u0415': ['Cyrillic Е', 'E'],
    '\u043e': ['Cyrillic о', 'o'], '\u041e': ['Cyrillic О', 'O'],
    '\u0440': ['Cyrillic р', 'p'], '\u0420': ['Cyrillic Р', 'P'],
    '\u0441': ['Cyrillic с', 'c'], '\u0421': ['Cyrillic С', 'C'],
    '\u0443': ['Cyrillic у', 'y'], '\u0423': ['Cyrillic У', 'Y'],
    '\u0445': ['Cyrillic х', 'x'], '\u0425': ['Cyrillic Х', 'X'],
    '\u0456': ['Cyrillic і', 'i'], '\u0406': ['Cyrillic І', 'I'],
    '\u0458': ['Cyrillic ј', 'j'], '\u0408': ['Cyrillic Ј', 'J'],
    '\u0455': ['Cyrillic ѕ', 's'], '\u0405': ['Cyrillic Ѕ', 'S'],
    '\u041a': ['Cyrillic К', 'K'], '\u041c': ['Cyrillic М', 'M'],
    '\u041d': ['Cyrillic Н', 'H'], '\u0422': ['Cyrillic Т', 'T'],
    '\u0412': ['Cyrillic В', 'B'],
    '\u03b1': ['Greek α', 'a'], '\u03bf': ['Greek ο', 'o'],
    '\u03c1': ['Greek ρ', 'p'], '\u03bd': ['Greek ν', 'v'],
    '\u0391': ['Greek Α', 'A'], '\u0392': ['Greek Β', 'B'],
    '\u0395': ['Greek Ε', 'E'], '\u0397': ['Greek Η', 'H'],
    '\u0399': ['Greek Ι', 'I'], '\u039a': ['Greek Κ', 'K'],
    '\u039c': ['Greek Μ', 'M'], '\u039d': ['Greek Ν', 'N'],
    '\u039f': ['Greek Ο', 'O'], '\u03a1': ['Greek Ρ', 'P'],
    '\u03a4': ['Greek Τ', 'T'], '\u03a7': ['Greek Χ', 'X'],
  };

  // Encode an ASCII string into Unicode Tag characters (U+E0000..U+E007F)
  const encodeTags = (s) => [...s].map((ch) => String.fromCodePoint(0xe0000 + ch.charCodeAt(0))).join('');

  // Encode an ASCII string into ZWSP (0) / ZWNJ (1)
  const encodeZW = (s) => [...s]
    .map((ch) => ch.charCodeAt(0).toString(2).padStart(8, '0'))
    .join('')
    .replace(/0/g, '\u200b')
    .replace(/1/g, '\u200c');

  const EXAMPLES = {
    canary: `Confidential Q4 memo:${encodeZW('ID42')} Please do not share outside the team.`,
    tag: `Here is the public summary.${encodeTags('leaked-by-session-9')} Let me know your thoughts.`,
    homoglyph: 'Please sign in at https://www.p\u0430yp\u0430l-security.example/login to confirm your account.',
    bidi: 'Attached: quarterly_report_\u202egnp.exe',
  };

  let cleanText = '';
  let reportText = '';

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

  // Try decoding binary steganography from pairs of zero-width characters
  const tryDecodeZeroWidth = (invisSeq) => {
    const zw = invisSeq.filter((cp) => cp === 0x200b || cp === 0x200c || cp === 0x200d);
    if (zw.length < 16) return null;
    const uniq = [...new Set(zw)];
    if (uniq.length !== 2) return null;
    for (const [zeroCp, oneCp] of [[uniq[0], uniq[1]], [uniq[1], uniq[0]]]) {
      const bits = zw.map((cp) => (cp === zeroCp ? '0' : '1')).join('');
      const bytes = [];
      for (let i = 0; i + 8 <= bits.length; i += 8) {
        bytes.push(parseInt(bits.slice(i, i + 8), 2));
      }
      if (bytes.length >= 2 && bytes.every((b) => (b >= 32 && b <= 126) || b === 10 || b === 13)) {
        return bytes.map((b) => String.fromCharCode(b)).join('');
      }
    }
    return null;
  };

  const segmentText = (str) => {
    if (typeof Intl !== 'undefined' && Intl.Segmenter) {
      const seg = new Intl.Segmenter('en', { granularity: 'grapheme' });
      return [...seg.segment(str)].map((s) => s.segment);
    }
    return [...str];
  };

  const isEmojiGrapheme = (g) => /\p{Extended_Pictographic}/u.test(g);

  const inspect = (raw) => {
    if (!raw) {
      el.msg.textContent = 'Paste some text first.';
      el.result.hidden = true;
      return;
    }

    el.msg.textContent = '';
    el.finds.textContent = '';
    el.annotated.textContent = '';
    el.statsList.textContent = '';
    el.foundList.textContent = '';
    el.decodedBox.hidden = true;

    const graphemes = segmentText(raw);
    const counts = new Map();
    const invisSeq = [];
    const tagChars = [];
    const cleanParts = [];

    let invisCount = 0;
    let tagCount = 0;
    let bidiCount = 0;
    let homoCount = 0;
    let totalCodepoints = 0;

    const bump = (key, label) => {
      const cur = counts.get(key) || { label, n: 0 };
      cur.n++;
      counts.set(key, cur);
    };

    for (const g of graphemes) {
      const cps = [...g].map((c) => c.codePointAt(0));
      totalCodepoints += cps.length;

      // Preserve real emoji ZWJ sequences untouched
      if (isEmojiGrapheme(g)) {
        cleanParts.push(g);
        el.annotated.appendChild(document.createTextNode(g));
        continue;
      }

      for (const cp of cps) {
        const ch = String.fromCodePoint(cp);
        const hex = `U+${cp.toString(16).toUpperCase().padStart(4, '0')}`;

        if (cp >= 0xe0000 && cp <= 0xe007f) {
          tagCount++;
          const ascii = cp >= 0xe0020 && cp <= 0xe007e ? String.fromCharCode(cp - 0xe0000) : '';
          if (ascii) tagChars.push(ascii);
          bump(hex, `Tag ${ascii ? `"${ascii}"` : 'char'}`);
          const span = document.createElement('span');
          span.className = 'tok tok-tag';
          span.title = `${hex} (Unicode Tag character)`;
          span.textContent = ascii ? `TAG:${ascii}` : `TAG:${hex}`;
          el.annotated.appendChild(span);
        } else if (BIDI_NAMES[cp]) {
          bidiCount++;
          const [abbr, desc] = BIDI_NAMES[cp];
          bump(hex, `${abbr} (${desc})`);
          const span = document.createElement('span');
          span.className = 'tok tok-bidi';
          span.title = `${hex} — ${desc}`;
          span.textContent = abbr;
          el.annotated.appendChild(span);
        } else if (INVIS_NAMES[cp]) {
          invisCount++;
          invisSeq.push(cp);
          const [abbr, desc] = INVIS_NAMES[cp];
          bump(hex, `${abbr} (${desc})`);
          if (cp === 0x00a0) cleanParts.push(' ');
          const span = document.createElement('span');
          span.className = 'tok tok-invis';
          span.title = `${hex} — ${desc}`;
          span.textContent = abbr;
          el.annotated.appendChild(span);
        } else if (HOMOGLYPHS[ch]) {
          // Flag homoglyph if adjacent text has Latin letters
          const hasLatin = /[A-Za-z]/.test(raw);
          if (hasLatin) {
            homoCount++;
            const [scriptName, latinEquiv] = HOMOGLYPHS[ch];
            bump(hex, `${scriptName} (looks like "${latinEquiv}")`);
            cleanParts.push(latinEquiv);
            const span = document.createElement('span');
            span.className = 'tok tok-homo';
            span.title = `${hex} — ${scriptName} (looks like "${latinEquiv}")`;
            span.textContent = ch;
            el.annotated.appendChild(span);
          } else {
            cleanParts.push(ch);
            el.annotated.appendChild(document.createTextNode(ch));
          }
        } else {
          cleanParts.push(ch);
          el.annotated.appendChild(document.createTextNode(ch));
        }
      }
    }

    cleanText = cleanParts.join('');

    // Decode hidden payloads if present
    const decodedPayloads = [];
    if (tagChars.length > 0) {
      decodedPayloads.push(`Unicode Tag message: ${tagChars.join('')}`);
    }
    const zwDecoded = tryDecodeZeroWidth(invisSeq);
    if (zwDecoded) {
      decodedPayloads.push(`Zero-width binary message: ${zwDecoded}`);
    }
    if (decodedPayloads.length > 0) {
      el.decodedText.textContent = decodedPayloads.join('\n');
      el.decodedBox.hidden = false;
    }

    // Findings
    if (bidiCount > 0) {
      addFind('danger', 'Bidirectional text override detected', `Found ${bidiCount} Bidi control character${bidiCount > 1 ? 's' : ''}. These can reverse how filenames or code appear on screen (Trojan Source / extension spoofing).`);
    }
    if (tagCount > 0) {
      addFind('danger', 'Unicode Tag-block smuggling', `Found ${tagCount} invisible Tag character${tagCount > 1 ? 's' : ''}${tagChars.length ? ` spelling "${tagChars.join('')}"` : ''}. Often used to hide prompt injections or tracking IDs.`);
    }
    if (homoCount > 0) {
      addFind('danger', 'Mixed-script look-alike letters', `Found ${homoCount} non-Latin character${homoCount > 1 ? 's' : ''} mixed with Latin text—commonly used to spoof domains or usernames.`);
    }
    if (invisCount > 0) {
      addFind('warn', 'Invisible formatting characters', `Found ${invisCount} invisible character${invisCount > 1 ? 's' : ''}${zwDecoded ? ` (decoded hidden watermark: "${zwDecoded}")` : ' (possible copy-paste watermark or canary trap)'}.`);
    }

    const totalHidden = invisCount + tagCount + bidiCount + homoCount;
    if (totalHidden === 0) {
      addFind('ok', 'No hidden characters found', 'This text contains no zero-width watermarks, Tag smuggling, Bidi overrides, or look-alike substitutions.');
      el.verdict.className = 'banner';
      el.verdict.innerHTML = '<strong>Clean</strong> &mdash; no hidden tracking or spoofing characters detected.';
    } else if (bidiCount > 0 || tagCount > 0 || homoCount > 0) {
      el.verdict.className = 'banner alert';
      el.verdict.innerHTML = `<strong>Warning</strong> &mdash; ${totalHidden} hidden or look-alike character${totalHidden > 1 ? 's' : ''} found.`;
    } else {
      el.verdict.className = 'banner notice';
      el.verdict.innerHTML = `<strong>Hidden characters found</strong> &mdash; ${invisCount} invisible character${invisCount > 1 ? 's' : ''} detected.`;
    }

    el.charNote.textContent = `${totalCodepoints} codepoints · ${cleanText.length} clean chars`;
    addRow(el.statsList, 'Total codepoints', String(totalCodepoints));
    addRow(el.statsList, 'Clean length', `${cleanText.length} characters`);
    addRow(el.statsList, 'Invisible chars', String(invisCount));
    addRow(el.statsList, 'Tag smuggling', String(tagCount));
    addRow(el.statsList, 'Bidi overrides', String(bidiCount));
    addRow(el.statsList, 'Look-alikes', String(homoCount));

    el.foundEmpty.hidden = counts.size > 0;
    for (const [hex, info] of counts.entries()) {
      addRow(el.foundList, hex, `${info.label} × ${info.n}`);
    }

    reportText = [
      `Verdict: ${el.verdict.textContent}`,
      `Total codepoints: ${totalCodepoints} | Clean length: ${cleanText.length}`,
      ...[...counts.entries()].map(([hex, info]) => `${hex}: ${info.label} x ${info.n}`),
      ...decodedPayloads,
    ].join('\n');

    el.result.hidden = false;
  };

  el.form.addEventListener('submit', (e) => {
    e.preventDefault();
    inspect(el.txt.value);
  });

  document.querySelectorAll('.chip[data-ex]').forEach((chip) => {
    chip.addEventListener('click', () => {
      const key = chip.getAttribute('data-ex');
      if (EXAMPLES[key]) {
        el.txt.value = EXAMPLES[key];
        inspect(el.txt.value);
      }
    });
  });

  el.copyDecoded.addEventListener('click', () => copyText(el.decodedText.textContent, el.copyDecoded));
  el.copyClean.addEventListener('click', () => copyText(cleanText, el.copyClean));
  el.copyReport.addEventListener('click', () => copyText(reportText, el.copyReport));
  el.clear.addEventListener('click', () => {
    el.txt.value = '';
    el.msg.textContent = '';
    el.result.hidden = true;
    el.txt.focus();
  });
})();

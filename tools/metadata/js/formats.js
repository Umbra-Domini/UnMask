(() => {
  const dec = (b, enc = 'utf-8') => new TextDecoder(enc).decode(b);
  const latin = (b, s, n) => {
    let o = '';
    for (let i = s; i < s + n && i < b.length; i++) o += String.fromCharCode(b[i]);
    return o;
  };
  const latinAll = (b) => {
    const parts = [];
    for (let i = 0; i < b.length; i += 65536) parts.push(String.fromCharCode.apply(null, b.subarray(i, i + 65536)));
    return parts.join('');
  };
  const u16 = (b, o) => b[o] | (b[o + 1] << 8);
  const u32 = (b, o) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
  const w16 = (n) => [n & 255, (n >> 8) & 255];
  const w32 = (n) => [n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >>> 24) & 255];
  const unxml = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');

  // ---------- PDF ----------
  // Fields are blanked in place with the same length, so the file's internal offsets stay valid.

  const PDF_KEYS = {
    Title: ['Document', 'Title', false], Subject: ['Document', 'Subject', false], Keywords: ['Document', 'Keywords', false],
    Author: ['People', 'Author', true], Creator: ['Document', 'Created with', false], Producer: ['Document', 'PDF made by', false],
    CreationDate: ['Dates', 'Created', false], ModDate: ['Dates', 'Modified', false]
  };

  const pdfString = (b, p) => {
    const bytes = [];
    if (b[p] === 0x28) {
      let depth = 0, i = p;
      for (; i < b.length; i++) {
        const c = b[i];
        if (c === 0x5C) {
          const n = b[i + 1];
          if (n >= 0x30 && n <= 0x37) {
            let v = 0, k = 0;
            while (k < 3 && b[i + 1] >= 0x30 && b[i + 1] <= 0x37) { v = v * 8 + b[i + 1] - 0x30; i++; k++; }
            bytes.push(v & 255);
          } else { bytes.push(n === 0x6E ? 10 : n === 0x72 ? 13 : n === 0x74 ? 9 : n); i++; }
          continue;
        }
        if (c === 0x28) { if (depth++ === 0) continue; }
        else if (c === 0x29) { if (--depth === 0) break; }
        bytes.push(c);
      }
      return { bytes, inner: [p + 1, i] };
    }
    const end = b.indexOf(0x3E, p);
    let hex = latin(b, p + 1, end - p - 1).replace(/\s/g, '');
    if (hex.length % 2) hex += '0';
    return { bytes: (hex.match(/../g) || []).map((h) => parseInt(h, 16)), inner: [p + 1, end] };
  };

  const pdfText = (bytes) =>
    bytes[0] === 0xFE && bytes[1] === 0xFF
      ? dec(new Uint8Array(bytes.slice(2)), 'utf-16be')
      : String.fromCharCode(...bytes);

  const pdfDate = (s) => {
    const m = /^D:(\d{4})(\d\d)?(\d\d)?(\d\d)?(\d\d)?(\d\d)?/.exec(s);
    return m ? `${m[1]}-${m[2] || '01'}-${m[3] || '01'} ${m[4] || '00'}:${m[5] || '00'}:${m[6] || '00'}` : s;
  };

  const readPdf = (b) => {
    const text = latinAll(b);
    const rows = [], fields = [], ranges = [];
    const add = (group, label, value, flag) => { if (value) rows.push({ group, label, value, flag: !!flag }); };
    const d = { kind: 'pdf', rows, fields, ranges, locked: false, note: 'Page content is not changed.' };

    if (/\/Encrypt\b/.test(text)) {
      add('Other', 'Encryption', 'This PDF is encrypted, so its details cannot be read here.');
      d.locked = true;
      return d;
    }

    const refs = [...text.matchAll(/\/Info\s+(\d+)\s+(\d+)\s+R/g)];
    const blocks = [];
    if (refs.length) {
      const [, n, g] = refs[refs.length - 1];
      for (const m of text.matchAll(new RegExp(`(?<!\\d)${n}\\s+${g}\\s+obj`, 'g'))) {
        const s = m.index + m[0].length;
        const e = text.indexOf('endobj', s);
        blocks.push([s, e < 0 ? text.length : e]);
      }
      if (!blocks.length) {
        add('Other', 'Document info', 'Stored in a compressed section that this tool cannot read yet.');
        d.locked = true;
      }
    }

    blocks.forEach(([s, e], i) => {
      const re = /\/(Title|Author|Subject|Keywords|Creator|Producer|CreationDate|ModDate)\s*(?=[(<])/g;
      re.lastIndex = s;
      let m;
      while ((m = re.exec(text)) && m.index < e) {
        const p = m.index + m[0].length;
        if (b[p] === 0x3C && b[p + 1] === 0x3C) continue;
        const str = pdfString(b, p);
        fields.push({ range: str.inner, hex: b[p] === 0x3C });
        if (i === blocks.length - 1) {
          const [group, label, flag] = PDF_KEYS[m[1]];
          const v = pdfText(str.bytes).replace(/\0/g, '').trim();
          add(group, label, m[1].endsWith('Date') ? pdfDate(v) : v, flag);
        }
      }
    });

    for (const m of text.matchAll(/<x:xmpmeta[\s\S]*?<\/x:xmpmeta>/g)) {
      ranges.push([m.index, m.index + m[0].length]);
      const who = /<dc:creator>[\s\S]*?<rdf:li[^>]*>([^<]+)</.exec(m[0]);
      if (who) add('People', 'Author (XMP)', unxml(who[1].trim()), true);
    }
    if (ranges.length) add('Other', 'XMP data', 'An extra copy of the title, author and tools.');

    // Plain facts about the file. They are not removable, so they are marked as info.
    const info = (label, value, flag) => { if (value) rows.push({ group: 'File', label, value, flag: !!flag, info: true }); };
    info('PDF version', (/%PDF-(\d\.\d)/.exec(text) || [])[1]);
    const pages = (text.match(/\/Type\s*\/Page(?!\w)/g) || []).length;
    if (pages) info('Pages', String(pages));
    const mb = /\/MediaBox\s*\[\s*(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)\s*\]/.exec(text);
    if (mb) {
      const w = Math.round(mb[3] - mb[1]), h = Math.round(mb[4] - mb[2]);
      const near = (a, c) => Math.abs(a - c) <= 2;
      const name = near(w, 612) && near(h, 792) ? ' (letter)' : near(w, 595) && near(h, 842) ? ' (A4)' : '';
      info('Page size', `${w} x ${h} pts${name}`);
    }
    if (/\/JavaScript\b|\/JS\s*[(<]/.test(text)) info('JavaScript', 'This PDF can run scripts.', true);
    if (/\/EmbeddedFile\b/.test(text)) info('Attachments', 'Files are attached inside this PDF.', true);
    if (/\/AcroForm\b/.test(text)) info('Form', 'Has fillable form fields.');
    return d;
  };

  const stripPdf = (d, b) => {
    if (d.locked) throw new Error('This PDF cannot be cleaned here. It is encrypted or keeps its info in a compressed section.');
    const c = b.slice();
    d.fields.forEach(({ range: [s, e], hex }) => c.fill(hex ? 0x30 : 0x20, s, e));
    d.ranges.forEach(([s, e]) => c.fill(0x20, s, e));
    return new Blob([c], { type: 'application/pdf' });
  };

  // ---------- Word, Excel, PowerPoint (zip files) ----------

  const CRC = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c >>> 0;
    }
    return t;
  })();
  const crc32 = (d) => {
    let c = 0xFFFFFFFF;
    for (let i = 0; i < d.length; i++) c = CRC[(c ^ d[i]) & 255] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  };

  const readZip = (b) => {
    let e = b.length - 22;
    while (e >= 0 && u32(b, e) !== 0x06054B50) e--;
    if (e < 0) throw new Error('This file is not a valid Office document.');
    const n = u16(b, e + 10);
    let p = u32(b, e + 16);
    const entries = [];
    for (let i = 0; i < n; i++) {
      if (u32(b, p) !== 0x02014B50) throw new Error('This file is not a valid Office document.');
      const nl = u16(b, p + 28), xl = u16(b, p + 30), cl = u16(b, p + 32);
      const en = {
        name: dec(b.subarray(p + 46, p + 46 + nl)), madeBy: u16(b, p + 4), needed: u16(b, p + 6), flags: u16(b, p + 8),
        method: u16(b, p + 10), time: u16(b, p + 12), date: u16(b, p + 14), crc: u32(b, p + 16),
        csize: u32(b, p + 20), usize: u32(b, p + 24), attrI: u16(b, p + 36), attrE: u32(b, p + 38), off: u32(b, p + 42)
      };
      if (en.csize === 0xFFFFFFFF || en.off === 0xFFFFFFFF) throw new Error('Very large Office files are not supported.');
      entries.push(en);
      p += 46 + nl + xl + cl;
    }
    return entries;
  };

  const rawData = (b, e) => {
    const s = e.off + 30 + u16(b, e.off + 26) + u16(b, e.off + 28);
    return b.subarray(s, s + e.csize);
  };

  const inflate = async (data) =>
    new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());

  const entryText = async (b, e) =>
    e.method === 0 ? dec(rawData(b, e)) : e.method === 8 ? dec(await inflate(rawData(b, e))) : '';

  const entryBytes = async (b, e) =>
    e.method === 0 ? rawData(b, e) : e.method === 8 ? inflate(rawData(b, e)) : null;

  const xmlTag = (xml, name) => {
    const m = new RegExp(`<${name}(?:\\s[^>]*)?>([^<]*)</${name}>`).exec(xml || '');
    return m && m[1].trim() ? unxml(m[1].trim()) : null;
  };
  const isoDate = (s) => (s ? s.replace('T', ' ').replace(/Z$/, ' UTC') : null);

  const readOffice = async (b, ext) => {
    const entries = readZip(b);
    const by = Object.fromEntries(entries.map((e) => [e.name, e]));
    const get = async (name) => (by[name] ? entryText(b, by[name]) : '');
    const core = await get('docProps/core.xml');
    const app = await get('docProps/app.xml');
    const rows = [];
    const add = (group, label, value, flag) => { if (value) rows.push({ group, label, value, flag: !!flag }); };

    add('People', 'Author', xmlTag(core, 'dc:creator'), true);
    add('People', 'Last saved by', xmlTag(core, 'cp:lastModifiedBy'), true);
    add('People', 'Manager', xmlTag(app, 'Manager'), true);
    add('People', 'Company', xmlTag(app, 'Company'), true);
    add('Document', 'Title', xmlTag(core, 'dc:title'));
    add('Document', 'Subject', xmlTag(core, 'dc:subject'));
    add('Document', 'Keywords', xmlTag(core, 'cp:keywords'));
    add('Document', 'Description', xmlTag(core, 'dc:description'));
    add('Document', 'Category', xmlTag(core, 'cp:category'));
    add('Document', 'Made with', xmlTag(app, 'Application'));
    add('Dates', 'Created', isoDate(xmlTag(core, 'dcterms:created')));
    add('Dates', 'Modified', isoDate(xmlTag(core, 'dcterms:modified')));
    add('Dates', 'Last printed', isoDate(xmlTag(core, 'cp:lastPrinted')));

    const custom = await get('docProps/custom.xml');
    const customCount = (custom.match(/<property\b/g) || []).length;
    if (customCount) add('Other', 'Custom fields', `${customCount} custom propert${customCount > 1 ? 'ies' : 'y'}`);
    if (entries.some((e) => e.name.startsWith('docProps/thumbnail'))) add('Other', 'Thumbnail', 'A small preview of the first page is embedded.');

    // Photos placed in the file keep their own camera and location details
    const media = [];
    const IM = window.UnmaskImages;
    if (IM) {
      const photos = entries.filter((e) => /^(word|xl|ppt)\/media\/[^/]+\.jpe?g$/i.test(e.name) && e.usize < 30e6).slice(0, 200);
      const cams = new Set(), taken = [];
      let withGps = 0, firstGps = '';
      for (const e of photos) {
        try {
          const bytes = await entryBytes(b, e);
          if (!bytes || bytes[0] !== 0xFF || bytes[1] !== 0xD8) continue;
          const j = IM.readJpeg(bytes);
          if (!j.rows.length) continue;
          media.push(e.name);
          const f = (j.exif && j.exif.fields) || {};
          const cam = [f.make, f.model].filter(Boolean).join(' ');
          if (cam) cams.add(cam);
          if (f.taken) taken.push(f.taken);
          if (typeof f.lat === 'number' && typeof f.lon === 'number') {
            withGps++;
            if (!firstGps) firstGps = `${f.lat.toFixed(5)}, ${f.lon.toFixed(5)}`;
          }
        } catch { /* a damaged picture is skipped */ }
      }
      if (media.length) {
        const n = media.length;
        add('Other', 'Photos inside', `${n} of ${photos.length} photo${photos.length > 1 ? 's' : ''} in this file ${n > 1 ? 'carry' : 'carries'} hidden details of ${n > 1 ? 'their' : 'its'} own.`, true);
        if (withGps) add('Location', 'Photo location', `${withGps} embedded photo${withGps > 1 ? 's show where they were' : ' shows where it was'} taken, for example ${firstGps}.`, true);
        if (cams.size) add('Camera', 'Photo cameras', [...cams].slice(0, 4).join(', '));
        if (taken.length) {
          taken.sort();
          add('Dates', 'Photos taken', taken[0] === taken[taken.length - 1] ? taken[0] : `${taken[0]} to ${taken[taken.length - 1]}`);
        }
      }
    }

    let stays = false;
    if (entries.some((e) => /(^|\/)comments[^/]*\.xml$/.test(e.name))) { add('Other', 'Comments', 'Present. They are part of the content, so they stay.'); stays = true; }
    const doc = by['word/document.xml'];
    if (doc && doc.usize < 20e6) {
      const n = ((await entryText(b, doc)).match(/<w:(ins|del) /g) || []).length;
      if (n) { add('Other', 'Tracked changes', `${n} found. They are part of the content, so they stay.`); stays = true; }
    }
    const dt = (v) => (v ? v.replace('T', ' ').replace(/Z$/, '') : '');
    const fields = {
      author: xmlTag(core, 'dc:creator') || '', lastModifiedBy: xmlTag(core, 'cp:lastModifiedBy') || '',
      company: xmlTag(app, 'Company') || '', manager: xmlTag(app, 'Manager') || '',
      title: xmlTag(core, 'dc:title') || '', subject: xmlTag(core, 'dc:subject') || '',
      keywords: xmlTag(core, 'cp:keywords') || '', description: xmlTag(core, 'dc:description') || '',
      category: xmlTag(core, 'cp:category') || '',
      created: dt(xmlTag(core, 'dcterms:created')), modified: dt(xmlTag(core, 'dcterms:modified'))
    };
    const bits = [];
    if (media.length) bits.push(`Details inside ${media.length} embedded photo${media.length > 1 ? 's were' : ' was'} removed too.`);
    if (stays) bits.push('Comments and tracked changes were kept. Remove them in the app.');
    return { kind: ext, rows, entries, fields, media, note: bits.join(' ') };
  };

  const XML_HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const BLANK = {
    'docProps/core.xml': `${XML_HEAD}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"/>`,
    'docProps/app.xml': `${XML_HEAD}<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"/>`,
    'docProps/custom.xml': `${XML_HEAD}<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/custom-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes"/>`
  };

  const buildZip = (d, b, replace, dropThumb) => {
    const enc = new TextEncoder();
    const chunks = [], central = [];
    let off = 0, cdSize = 0, count = 0;
    const push = (a) => { chunks.push(a); off += a.length; };
    for (const e of d.entries) {
      if (dropThumb && e.name.startsWith('docProps/thumbnail')) continue;
      let method = e.method, crc = e.crc, usize = e.usize, csize = e.csize, data;
      if (replace[e.name]) {
        data = replace[e.name]; method = 0; crc = crc32(data); usize = csize = data.length;
      } else data = rawData(b, e);
      const name = enc.encode(e.name);
      const flags = e.flags & ~8;
      central.push(new Uint8Array([0x50, 0x4B, 1, 2, ...w16(e.madeBy), ...w16(e.needed), ...w16(flags), ...w16(method), ...w16(e.time), ...w16(e.date),
        ...w32(crc), ...w32(csize), ...w32(usize), ...w16(name.length), 0, 0, 0, 0, 0, 0, ...w16(e.attrI), ...w32(e.attrE), ...w32(off), ...name]));
      push(new Uint8Array([0x50, 0x4B, 3, 4, ...w16(e.needed), ...w16(flags), ...w16(method), ...w16(e.time), ...w16(e.date),
        ...w32(crc), ...w32(csize), ...w32(usize), ...w16(name.length), 0, 0, ...name]));
      push(data);
      count++;
    }
    const cdOff = off;
    central.forEach((c) => { cdSize += c.length; push(c); });
    push(new Uint8Array([0x50, 0x4B, 5, 6, 0, 0, 0, 0, ...w16(count), ...w16(count), ...w32(cdSize), ...w32(cdOff), 0, 0]));
    return new Blob(chunks, { type: 'application/zip' });
  };

  const stripOffice = async (d, b) => {
    const enc = new TextEncoder();
    const replace = {};
    d.entries.forEach((e) => { if (BLANK[e.name]) replace[e.name] = enc.encode(BLANK[e.name]); });
    const rels = d.entries.find((e) => e.name === '_rels/.rels');
    if (rels) replace['_rels/.rels'] = enc.encode((await entryText(b, rels)).replace(/<Relationship\b[^>]*thumbnail[^>]*\/>/gi, ''));
    // Embedded photos are cleaned one by one. Only their details change, never the picture.
    const IM = window.UnmaskImages;
    for (const name of IM ? d.media || [] : []) {
      const e = d.entries.find((x) => x.name === name);
      const bytes = e && (await entryBytes(b, e));
      if (!bytes) continue;
      replace[name] = new Uint8Array(await IM.stripJpeg(IM.readJpeg(bytes), bytes).arrayBuffer());
    }
    return buildZip(d, b, replace, true);
  };

  // Editing: change only the chosen fields in core.xml and app.xml, keep everything else
  const OFFICE_EDIT = [
    ['author', 'Author'], ['lastModifiedBy', 'Last saved by'], ['company', 'Company'], ['manager', 'Manager'],
    ['title', 'Title'], ['subject', 'Subject'], ['keywords', 'Keywords'], ['description', 'Description'],
    ['category', 'Category'], ['created', 'Created', 'YYYY-MM-DD HH:MM:SS (UTC)'], ['modified', 'Modified', 'YYYY-MM-DD HH:MM:SS (UTC)']
  ];
  const CORE_TAGS = { author: 'dc:creator', lastModifiedBy: 'cp:lastModifiedBy', title: 'dc:title', subject: 'dc:subject', keywords: 'cp:keywords', description: 'dc:description', category: 'cp:category' };
  const APP_TAGS = { company: 'Company', manager: 'Manager' };
  const DATE_TAGS = { created: ['dcterms:created', 'Created'], modified: ['dcterms:modified', 'Modified'] };

  const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const insertIn = (xml, root, chunk) =>
    xml.includes(`</${root}>`)
      ? xml.replace(`</${root}>`, () => chunk + `</${root}>`)
      : xml.replace(new RegExp(`<${root}([^>]*?)\\s*/>`), (m, a) => `<${root}${a}>${chunk}</${root}>`);
  const setTag = (xml, root, name, value, attrs = '') => {
    const full = new RegExp(`<${name}(\\s[^>]*)?(?:/>|>[^<]*</${name}>)`);
    if (!value) return xml.replace(full, '');
    if (full.test(xml)) return xml.replace(full, (m, a) => `<${name}${a || attrs}>${esc(value)}</${name}>`);
    return insertIn(xml, root, `<${name}${attrs}>${esc(value)}</${name}>`);
  };
  const toIso = (v, label) => {
    if (!v) return '';
    const m = /^(\d{4}-\d\d-\d\d)[ T](\d\d:\d\d)(:\d\d)?(\.\d+)?Z?$/.exec(v);
    if (!m) throw new Error(`${label} must look like 2026-09-25 12:55:32.`);
    return `${m[1]}T${m[2]}${m[3] || ':00'}Z`;
  };

  const editOffice = async (d, b, v) => {
    const coreE = d.entries.find((e) => e.name === 'docProps/core.xml');
    if (!coreE) throw new Error('This file has no document properties to edit.');
    const enc = new TextEncoder();
    let core = await entryText(b, coreE);
    Object.entries(CORE_TAGS).forEach(([k, tag]) => { core = setTag(core, 'cp:coreProperties', tag, v[k]); });
    Object.entries(DATE_TAGS).forEach(([k, [tag, label]]) => {
      core = setTag(core, 'cp:coreProperties', tag, toIso(v[k], label), ' xsi:type="dcterms:W3CDTF"');
    });
    const replace = { 'docProps/core.xml': enc.encode(core) };
    const appE = d.entries.find((e) => e.name === 'docProps/app.xml');
    if (appE) {
      let app = await entryText(b, appE);
      Object.entries(APP_TAGS).forEach(([k, tag]) => { app = setTag(app, 'Properties', tag, v[k]); });
      replace['docProps/app.xml'] = enc.encode(app);
    } else if (v.company || v.manager) throw new Error('This file has no app properties, so Company and Manager cannot be set.');
    return buildZip(d, b, replace, false);
  };

  // ---------- MP3 ----------

  const FRAMES = {
    TIT2: 'Title', TPE1: 'Artist', TALB: 'Album', TPE2: 'Album artist', TYER: 'Year', TDRC: 'Year', TCON: 'Genre',
    TRCK: 'Track', TCOM: 'Composer', TENC: 'Encoded by', TSSE: 'Encoder', TPUB: 'Publisher'
  };

  const id3Text = (d) => {
    const enc = d[0];
    const body = d.subarray(1);
    let label = enc === 0 ? 'windows-1252' : enc === 3 ? 'utf-8' : enc === 2 ? 'utf-16be' : 'utf-16le';
    if (enc === 1 && body[0] === 0xFE && body[1] === 0xFF) label = 'utf-16be';
    return dec(body, label);
  };

  const readMp3 = (b) => {
    const rows = [], seen = new Set(), frames = [];
    const add = (label, value) => { if (value && !seen.has(label)) { seen.add(label); rows.push({ group: 'Tags', label, value, flag: false }); } };
    const ss = (o) => (b[o] << 21) | (b[o + 1] << 14) | (b[o + 2] << 7) | b[o + 3];
    let start = 0, end = b.length;

    if (latin(b, 0, 3) === 'ID3') {
      const size = ss(6);
      start = 10 + size + (b[5] & 0x10 ? 10 : 0);
      if (b[3] < 3) add('ID3 tag', 'An older tag is present. Details are not shown.');
      else {
        for (let p = 10; p + 10 <= 10 + size && b[p] !== 0;) {
          const id = latin(b, p, 4);
          const fs = b[3] === 4 ? ss(p + 4) : ((b[p + 4] << 24) | (b[p + 5] << 16) | (b[p + 6] << 8) | b[p + 7]) >>> 0;
          const body = b.subarray(p + 10, p + 10 + fs);
          frames.push({ id, raw: b.slice(p, p + 10 + fs) });
          if (FRAMES[id]) add(FRAMES[id], id3Text(body).replace(/\0/g, ' ').trim());
          else if (id === 'COMM') add('Comment', id3Text(new Uint8Array([body[0], ...body.subarray(4)])).split('\0').filter(Boolean).pop());
          else if (id === 'APIC') add('Cover art', 'An image is embedded.');
          p += 10 + fs;
        }
      }
    }
    if (b.length - start >= 128 && latin(b, b.length - 128, 3) === 'TAG') {
      end -= 128;
      const f = (o, n) => latin(b, b.length - 128 + o, n).split('\0')[0].trim();
      add('Title', f(3, 30)); add('Artist', f(33, 30)); add('Album', f(63, 30)); add('Year', f(93, 4));
    }
    const LK = { Title: 'title', Artist: 'artist', Album: 'album', 'Album artist': 'albumartist', Year: 'year', Genre: 'genre', Track: 'track', Composer: 'composer' };
    const fields = {};
    rows.forEach((r) => { if (LK[r.label]) fields[LK[r.label]] = r.value; });
    return { kind: 'mp3', rows, start, end, frames, fields, ver: b[3], hasV2: latin(b, 0, 3) === 'ID3' };
  };

  const stripMp3 = (d, b) => new Blob([b.subarray(d.start, d.end)], { type: 'audio/mpeg' });

  const MP3_EDIT = [['title', 'Title'], ['artist', 'Artist'], ['album', 'Album'], ['albumartist', 'Album artist'],
  ['year', 'Year'], ['genre', 'Genre'], ['track', 'Track'], ['composer', 'Composer']];
  const MP3_IDS = { title: 'TIT2', artist: 'TPE1', album: 'TALB', albumartist: 'TPE2', genre: 'TCON', track: 'TRCK', composer: 'TCOM' };

  // Rebuilds the ID3v2 tag: edited fields are rewritten, other frames (cover art, comments) are kept
  const editMp3 = (d, b, v) => {
    const ver = d.hasV2 && d.ver >= 3 ? d.ver : 3;
    const edited = [...Object.values(MP3_IDS), 'TYER', 'TDRC'];
    const frames = d.frames.filter((f) => !edited.includes(f.id)).map((f) => f.raw);
    const size = (n) => (ver === 4 ? [(n >> 21) & 127, (n >> 14) & 127, (n >> 7) & 127, n & 127] : [(n >>> 24) & 255, (n >> 16) & 255, (n >> 8) & 255, n & 255]);
    const put = (id, text) => {
      if (!text) return;
      let body;
      if (ver === 4) body = [3, ...new TextEncoder().encode(text)];
      else { body = [1, 0xFF, 0xFE]; for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); body.push(c & 255, c >> 8); } }
      frames.push(new Uint8Array([...[...id].map((c) => c.charCodeAt(0)), ...size(body.length), 0, 0, ...body]));
    };
    Object.entries(MP3_IDS).forEach(([k, id]) => put(id, v[k]));
    put(ver === 4 ? 'TDRC' : 'TYER', v.year);
    const total = frames.reduce((n, f) => n + f.length, 0);
    const header = new Uint8Array([0x49, 0x44, 0x33, ver, 0, 0, (total >> 21) & 127, (total >> 14) & 127, (total >> 7) & 127, total & 127]);
    return new Blob([header, ...frames, b.subarray(d.start, d.end)], { type: 'audio/mpeg' });
  };

  // ---------- Video and M4A (MP4, MOV) ----------
  // Details sit in a few boxes inside "moov". Cleaning zeroes them in place and renames them to "free",
  // so nothing moves and the video plays exactly as before.

  const be32 = (b, o) => ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;
  const be64 = (b, o) => be32(b, o) * 4294967296 + be32(b, o + 4);
  const MAC_EPOCH = 2082844800;
  const XMP_UUID = 'be7acfcb97a942e89c71999491e3afac';
  const FREE = new Uint8Array([0x66, 0x72, 0x65, 0x65]);
  const VIDEO = ['mp4', 'mov', 'm4a'];

  const boxesOf = (b, start, end) => {
    const out = [];
    let p = start;
    while (p + 8 <= end) {
      let size = be32(b, p), head = 8;
      if (size === 1) {
        if (p + 16 > end) break;
        size = be64(b, p + 8);
        head = 16;
      } else if (size === 0) size = end - p;
      if (size < head || p + size > end) break;
      out.push({ type: latin(b, p + 4, 4), start: p, data: p + head, end: p + size });
      p += size;
    }
    return out;
  };

  const dig = (b, box, path) => {
    let cur = box;
    for (const t of path) {
      cur = boxesOf(b, cur.data, cur.end).find((k) => k.type === t);
      if (!cur) return null;
    }
    return cur;
  };

  // QuickTime writes "meta" without the 4 version bytes, ISO files write it with them
  const metaKids = (b, m) => boxesOf(b, latin(b, m.data + 4, 4) === 'hdlr' ? m.data : m.data + 4, m.end);

  // Reads the key and text of every item in a meta box
  const readIlst = (b, m) => {
    const kids = metaKids(b, m);
    const keys = kids.find((k) => k.type === 'keys');
    const ilst = kids.find((k) => k.type === 'ilst');
    const out = [];
    if (!ilst) return out;
    const names = [];
    if (keys) {
      const n = be32(b, keys.data + 4);
      let p = keys.data + 8;
      for (let i = 0; i < n && p + 8 <= keys.end; i++) {
        const sz = be32(b, p);
        if (sz < 8) break;
        names.push(latin(b, p + 8, sz - 8));
        p += sz;
      }
    }
    boxesOf(b, ilst.data, ilst.end).forEach((it) => {
      const d = boxesOf(b, it.data, it.end).find((x) => x.type === 'data');
      if (!d) return;
      const kind = be32(b, d.data);
      const key = keys ? names[be32(b, it.start + 4) - 1] : it.type;
      if (!key) return;
      out.push({ key, image: kind === 13 || kind === 14, text: kind === 1 ? dec(b.subarray(d.data + 8, d.end)).replace(/\0/g, '').trim() : '' });
    });
    return out;
  };

  // [card, label, flagged]
  const VID_KEYS = {
    'com.apple.quicktime.make': ['Camera', 'Make'], '©mak': ['Camera', 'Make'],
    'com.apple.quicktime.model': ['Camera', 'Model'], '©mod': ['Camera', 'Model'],
    'com.apple.quicktime.software': ['Photo', 'Software'], '©swr': ['Photo', 'Software'],
    'com.apple.quicktime.creationdate': ['Dates', 'Recorded'], '©day': ['Dates', 'Recorded'],
    'com.apple.quicktime.location.name': ['Location', 'Place', true],
    'com.apple.quicktime.content.identifier': ['Other', 'Live Photo ID', true],
    'com.apple.quicktime.author': ['People', 'Author', true], '©ART': ['People', 'Artist', true],
    'com.apple.quicktime.title': ['Document', 'Title'], '©nam': ['Document', 'Title'],
    'com.apple.quicktime.description': ['Document', 'Description'], '©cmt': ['Document', 'Comment'],
    '©too': ['Document', 'Made with'], '©alb': ['Document', 'Album']
  };
  const VID_GPS = ['com.apple.quicktime.location.ISO6709', '©xyz'];

  const iso6709 = (s) => {
    const m = /^([+-]\d+(?:\.\d+)?)([+-]\d+(?:\.\d+)?)([+-]\d+(?:\.\d+)?)?/.exec(s.trim());
    if (!m) return null;
    const lat = parseFloat(m[1]), lon = parseFloat(m[2]);
    return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon, alt: m[3] ? parseFloat(m[3]) : null } : null;
  };

  const macDate = (secs) => {
    const t = (secs - MAC_EPOCH) * 1000;
    return t > 0 && t < Date.now() + 864e5 ? new Date(t).toISOString().replace('T', ' ').replace(/\.\d+Z$/, ' UTC') : null;
  };

  const readVideo = (b, kind) => {
    const rows = [], seen = new Set(), wipes = [], times = [];
    const add = (group, label, value, flag, info) => {
      if (!value || seen.has(`${group}|${label}`)) return;
      seen.add(`${group}|${label}`);
      rows.push({ group, label, value, flag: !!flag, info: !!info });
    };
    const d = { kind, rows, wipes, times, note: '', xmp: null };
    const top = boxesOf(b, 0, b.length);
    const ftyp = top.find((x) => x.type === 'ftyp');
    const moov = top.find((x) => x.type === 'moov');
    const timeBox = (x) => times.push([x.data + 4, x.data + (b[x.data] === 1 ? 20 : 12)]);

    const item = (it) => {
      if (VID_GPS.includes(it.key)) {
        const g = iso6709(it.text);
        if (!g) return;
        add('Location', 'Latitude', `${Math.abs(g.lat).toFixed(5)}° ${g.lat < 0 ? 'S' : 'N'}`, true);
        add('Location', 'Longitude', `${Math.abs(g.lon).toFixed(5)}° ${g.lon < 0 ? 'W' : 'E'}`, true);
        if (g.alt !== null) add('Location', 'Altitude', `${Math.round(g.alt)} m`, true);
      } else if (VID_KEYS[it.key] && it.text) {
        const [group, label, flag] = VID_KEYS[it.key];
        add(group, label, group === 'Dates' ? it.text.replace('T', ' ') : it.text, flag);
      } else if (it.image) add('Other', 'Cover art', 'An image is embedded.');
    };

    let gpsTrack = false;
    if (moov) {
      boxesOf(b, moov.data, moov.end).forEach((x) => {
        if (x.type === 'mvhd') {
          timeBox(x);
          const v = b[x.data];
          const created = macDate(v === 1 ? be64(b, x.data + 4) : be32(b, x.data + 4));
          const edited = macDate(v === 1 ? be64(b, x.data + 12) : be32(b, x.data + 8));
          const scale = be32(b, x.data + (v === 1 ? 20 : 12));
          const len = v === 1 ? be64(b, x.data + 24) : be32(b, x.data + 16);
          add('Dates', 'Created', created);
          if (edited !== created) add('Dates', 'Modified', edited);
          if (scale && len) {
            const sec = Math.round(len / scale);
            add('File', 'Duration', `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`, false, true);
          }
        } else if (x.type === 'udta') {
          wipes.push(x);
          boxesOf(b, x.data, x.end).forEach((c) => {
            if (c.type === 'meta') readIlst(b, c).forEach(item);
            else if (c.type[0] === '©' && c.end - c.data > 4) item({ key: c.type, text: dec(b.subarray(c.data + 4, c.end)).replace(/\0/g, '').trim() });
          });
        } else if (x.type === 'meta') {
          wipes.push(x);
          readIlst(b, x).forEach(item);
        } else if (x.type === 'trak') {
          const kids = boxesOf(b, x.data, x.end);
          kids.forEach((c) => { if (c.type === 'udta' || c.type === 'meta') wipes.push(c); });
          const tkhd = kids.find((c) => c.type === 'tkhd');
          if (tkhd) {
            timeBox(tkhd);
            const o = tkhd.data + (b[tkhd.data] === 1 ? 88 : 76);
            if (o + 8 <= tkhd.end && be32(b, o) > 0) add('File', 'Size', `${Math.round(be32(b, o) / 65536)} x ${Math.round(be32(b, o + 4) / 65536)} px`, false, true);
          }
          const mdhd = dig(b, x, ['mdia', 'mdhd']);
          if (mdhd) timeBox(mdhd);
          const stsd = dig(b, x, ['mdia', 'minf', 'stbl', 'stsd']);
          const fmt = stsd ? latin(b, stsd.data + 12, 4) : '';
          if (fmt === 'gpmd' || fmt === 'camm') gpsTrack = true;
          else if (fmt === 'mebx') add('Other', 'Timed data', 'Extra data is recorded along with the video. It stays.');
        }
      });
    }

    top.forEach((x) => {
      if (x.type === 'meta') { wipes.push(x); readIlst(b, x).forEach(item); }
      else if (x.type === 'XMP_' || (x.type === 'uuid' && x.data + 16 <= x.end && Array.from(b.subarray(x.data, x.data + 16), (h) => h.toString(16).padStart(2, '0')).join('') === XMP_UUID)) {
        wipes.push(x);
        const text = dec(b.subarray(x.type === 'uuid' ? x.data + 16 : x.data, x.end));
        const IM = window.UnmaskImages;
        const xmp = IM ? IM.readXmp(text) : null;
        if (xmp) { d.xmp = xmp; xmp.rows.forEach((r) => add(r.group, r.label, r.value, r.flag)); }
        else add('Other', 'XMP', 'Extra editing data is embedded.');
      }
    });

    if (gpsTrack) {
      add('Location', 'GPS track', 'GPS points are stored as a track inside the video. This tool cannot remove them.', true);
      d.note = 'The GPS track inside the video was kept.';
    }
    const brand = ftyp ? latin(b, ftyp.data, 4).trim() : '';
    add('File', 'Format', kind === 'mov' ? 'QuickTime movie' : kind === 'm4a' ? 'M4A audio' : `MP4 video${brand ? ` (${brand})` : ''}`, false, true);
    return d;
  };

  const stripVideo = (d, b) => {
    const edits = [];
    d.wipes.forEach((w) => { edits.push([w.start + 4, w.start + 8, FREE]); edits.push([w.data, w.end, null]); });
    d.times.forEach(([s, e]) => edits.push([s, e, null]));
    edits.sort((a, c) => a[0] - c[0]);
    // The File object is used for the parts that stay, so a big video is not copied in memory
    const src = (s, e) => (d.file ? d.file.slice(s, e) : b.subarray(s, e));
    const parts = [];
    let pos = 0;
    edits.forEach(([s, e, bytes]) => {
      if (s < pos) return;
      if (s > pos) parts.push(src(pos, s));
      parts.push(bytes || new Uint8Array(e - s));
      pos = e;
    });
    if (pos < b.length) parts.push(src(pos, b.length));
    return new Blob(parts, { type: d.kind === 'mov' ? 'video/quicktime' : d.kind === 'm4a' ? 'audio/mp4' : 'video/mp4' });
  };

  // ---------- Entry points ----------

  window.UnmaskFormats = {
    detect(b, file) {
      const name = file.name.toLowerCase();
      if (latin(b, 0, 1024).includes('%PDF-')) return 'pdf';
      if (b[0] === 0x50 && b[1] === 0x4B) { const m = name.match(/\.(docx|xlsx|pptx)$/); return m ? m[1] : null; }
      if (latin(b, 0, 3) === 'ID3' || (b[0] === 0xFF && (b[1] & 0xE0) === 0xE0 && name.endsWith('.mp3'))) return 'mp3';
      if (b.length > 16 && latin(b, 4, 4) === 'ftyp') {
        const size = Math.min(be32(b, 0), b.length);
        const brands = [latin(b, 8, 4)];
        for (let p = 16; p + 4 <= size; p += 4) brands.push(latin(b, p, 4));
        if (brands.includes('avif') || brands.includes('avis')) return null;
        return brands[0] === 'qt  ' ? 'mov' : brands[0] === 'M4A ' ? 'm4a' : 'mp4';
      }
      return null;
    },
    async read(kind, b) {
      if (kind === 'pdf') return readPdf(b);
      if (kind === 'mp3') return readMp3(b);
      if (VIDEO.includes(kind)) return readVideo(b, kind);
      return readOffice(b, kind);
    },
    editFields(kind) {
      return kind === 'mp3' ? MP3_EDIT : ['docx', 'xlsx', 'pptx'].includes(kind) ? OFFICE_EDIT : null;
    },
    editHint(kind) {
      return kind === 'mp3'
        ? 'Change a value, or empty it to remove it. Cover art and other tags are kept. The old ID3v1 tag at the end of the file is removed.'
        : 'Change a value, or empty it to remove it. Everything else is kept, including comments, tracked changes and the photos inside.';
    },
    async edit(d, b, v) {
      return d.kind === 'mp3' ? editMp3(d, b, v) : editOffice(d, b, v);
    },
    async strip(d, b) {
      if (d.kind === 'pdf') return stripPdf(d, b);
      if (d.kind === 'mp3') return stripMp3(d, b);
      if (VIDEO.includes(d.kind)) return stripVideo(d, b);
      return stripOffice(d, b);
    }
  };
})();
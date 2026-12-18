(() => {
  const $ = (id) => document.getElementById(id);
  const el = {
    drop: $('drop'), file: $('file'), msg: $('msg'), result: $('result'), preview: $('preview'),
    fname: $('fname'), finfo: $('finfo'), banner: $('banner'), cards: $('cards'),
    strip: $('strip'), stripGps: $('stripGps'), another: $('another'), done: $('done'),
    edit: $('edit'), editForm: $('editForm'), editFields: $('editFields'), editMsg: $('editMsg'), editHint: $('editHint'), badge: $('badge'), saveEdit: $('saveEdit'),
    thumbBox: $('thumbBox'), thumbImg: $('thumbImg'), thumbNote: $('thumbNote'), thumbSave: $('thumbSave'),
    xmpBox: $('xmpBox'), xmpRaw: $('xmpRaw'), xmpCopy: $('xmpCopy'), copyAll: $('copyAll'),
    tailBox: $('tailBox'), tailRaw: $('tailRaw'), tailCopy: $('tailCopy'),
    explain: $('explain'), bar: $('bar'),
    osintBtn: $('osintBtn'), osintLabel: $('osintLabel') || $('osintBtn'), osint: $('osint'), hashList: $('hashList'), hashCopy: $('hashCopy'), stampList: $('stampList'),
    stampChecks: $('stampChecks'), tagsBox: $('tagsBox'), tagCount: $('tagCount'), tagFilter: $('tagFilter'), tagTable: $('tagTable'),
    repCopy: $('repCopy'), repJson: $('repJson')
  };
  const MAX = 50 * 1024 * 1024;
  const MAX_VIDEO = 300 * 1024 * 1024;
  const isVideoName = (n) => /\.(mp4|mov|m4v|m4a)$/i.test(n);
  const TYPE_SIZE = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 };
  const GROUPS = ['Camera', 'Photo', 'Location', 'People', 'Document', 'Dates', 'Tags', 'Other', 'File'];
  let current = null;
  let previewUrl = null;
  let thumbUrl = null;
  let allText = '';
  let exifSources = [];

  const ascii = (b, start, n) => String.fromCharCode(...b.subarray(start, start + n));
  const fmtSize = (n) => (n < 1024 ? `${n} B` : n < 1048576 ? `${Math.round(n / 1024)} KB` : `${(n / 1048576).toFixed(1)} MB`);

  // ---------- Copying ----------

  // One block of info as plain text: a title, then "Label: value" lines
  const blockText = (title, rows) =>
    [title, ...rows.map((r) => `${r.label}: ${String(r.value).replace(/\s*\n\s*/g, ' ')}`)].join('\n');

  const copyText = async (text, btn) => {
    let ok = false;
    try {
      await navigator.clipboard.writeText(text);
      ok = true;
    } catch {
      // Older browsers, or a page that is not on https
      const t = document.createElement('textarea');
      t.value = text;
      t.setAttribute('readonly', '');
      t.style.position = 'fixed';
      t.style.opacity = '0';
      document.body.append(t);
      t.select();
      try { ok = document.execCommand('copy'); } catch {}
      t.remove();
      btn.focus();
    }
    if (!btn.dataset.label) btn.dataset.label = btn.textContent;
    btn.textContent = ok ? 'Copied' : 'Copy failed';
    btn.classList.toggle('copied', ok);
    clearTimeout(btn._t);
    btn._t = setTimeout(() => { btn.textContent = btn.dataset.label; btn.classList.remove('copied'); }, 1200);
  };

  // ---------- XMP reading ----------

  const RDF = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#';
  const ST_EVT = 'http://ns.adobe.com/xap/1.0/sType/ResourceEvent#';
  // Fields that can give away where a photo was taken (also used by "Remove location only")
  const XMP_LOC = /GPSLatitude|GPSLongitude|photoshop:(City|State|Country)|Iptc4xmpCore:(Location|CountryName)|Iptc4xmpExt:(LocationCreated|LocationShown)/;
  // [XMP key, card, label, flagged]
  const XMP_MAP = [
    ['dc:creator', 'People', 'Creator', true],
    ['photoshop:Credit', 'People', 'Credit', true],
    ['dc:title', 'Document', 'Title'],
    ['dc:description', 'Document', 'Description'],
    ['xmp:CreatorTool', 'Document', 'Edited with'],
    ['dc:rights', 'Other', 'Rights'],
    ['xmp:CreateDate', 'Dates', 'Created'],
    ['xmp:ModifyDate', 'Dates', 'Modified'],
    ['xmp:MetadataDate', 'Dates', 'XMP saved'],
    ['photoshop:City', 'Location', 'City', true],
    ['photoshop:State', 'Location', 'State', true],
    ['photoshop:Country', 'Location', 'Country', true],
    ['Iptc4xmpCore:Location', 'Location', 'Place', true],
    ['exif:GPSLatitude', 'Location', 'Latitude (XMP)', true],
    ['exif:GPSLongitude', 'Location', 'Longitude (XMP)', true],
    ['aux:SerialNumber', 'Camera', 'Serial no. (XMP)', true],
    ['aux:Lens', 'Camera', 'Lens (XMP)']
  ];

  // Takes the text around an XMP packet. Returns { raw, rows } or null if there is no packet.
  const readXmp = (text) => {
    const s = text.indexOf('<x:xmpmeta');
    const e = text.indexOf('</x:xmpmeta>');
    if (s < 0 || e < 0) return null;
    const raw = text.slice(s, e + 12);
    const note = { group: 'Other', label: 'XMP', value: 'Extra editing data is embedded. The raw copy is below.', flag: false };
    let doc = null;
    try { doc = new DOMParser().parseFromString(raw, 'application/xml'); } catch {}
    if (!doc || doc.getElementsByTagName('parsererror').length) return { raw, rows: [note] };

    const vals = {};
    const put = (k, v) => {
      v = (v || '').replace(/\s+/g, ' ').trim();
      if (v) (vals[k] = vals[k] || []).push(v);
    };
    const SKIP = /^(xmpMM:(DerivedFrom|Ingredients|Pantry|Manifest)|photoshop:TextLayers)$/;
    let steps = 0;
    const agents = new Set();
    for (const d of doc.getElementsByTagNameNS(RDF, 'Description')) {
      for (const a of d.attributes) {
        if (a.prefix && a.prefix !== 'xmlns' && a.prefix !== 'rdf') put(a.name, a.value);
      }
      for (const c of d.children) {
        if (c.nodeName === 'xmpMM:History') {
          for (const li of c.getElementsByTagNameNS(RDF, 'li')) {
            steps++;
            const el2 = li.getElementsByTagNameNS(ST_EVT, 'softwareAgent')[0];
            const who = li.getAttributeNS(ST_EVT, 'softwareAgent') || (el2 && el2.textContent);
            if (who) agents.add(who.trim());
          }
        } else if (!SKIP.test(c.nodeName)) {
          const items = c.getElementsByTagNameNS(RDF, 'li');
          if (items.length) for (const x of items) put(c.nodeName, x.textContent);
          else put(c.nodeName, c.textContent);
        }
      }
    }

    const rows = [];
    const show = (group, label, key, flag) => {
      if (!vals[key]) return;
      const value = [...new Set(vals[key])].join(', ').slice(0, 200).replace(/^(\d{4}-\d\d-\d\d)T(?=\d\d:\d\d)/, '$1 ');
      // Some apps write only a version number here, so "Edited with" would be misleading
      const name = key === 'xmp:CreatorTool' && /^[\d.]+$/.test(value) ? 'Software version' : label;
      rows.push({ group, label: name, value, flag: !!flag });
    };
    XMP_MAP.forEach(([key, group, label, flag]) => show(group, label, key, flag));
    show('Other', 'File ID', vals['xmpMM:OriginalDocumentID'] ? 'xmpMM:OriginalDocumentID' : 'xmpMM:DocumentID');
    if (steps) {
      const who = agents.size ? `: ${[...agents].slice(0, 3).join(', ')}` : '';
      rows.push({ group: 'Other', label: 'Edit history', value: `${steps} step${steps > 1 ? 's' : ''}${who}`, flag: false });
    }
    rows.push(note);
    return { raw, rows };
  };

  // Lays XMP out one tag per line with indents. Tags with several attributes put each attribute on its own line.
  const prettyXml = (raw) => {
    const out = [];
    let depth = 0;
    let inline = false; // the last line is an open tag with text after it
    const pad = () => '  '.repeat(Math.max(depth, 0));
    (raw.match(/<[^>]*>|[^<]+/g) || []).forEach((tok) => {
      if (tok[0] !== '<') {
        const t = tok.replace(/\s+/g, ' ').trim();
        if (t && out.length) { out[out.length - 1] += t; inline = true; }
        return;
      }
      if (tok.startsWith('</')) {
        depth--;
        if (inline) out[out.length - 1] += tok;
        else out.push(pad() + tok);
        inline = false;
        return;
      }
      inline = false;
      const m = /^<([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>$/.exec(tok);
      if (m && (m[2].match(/=/g) || []).length > 1) {
        const attrs = m[2].match(/[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*')/g);
        out.push(`${pad()}<${m[1]}`);
        attrs.forEach((a, i) => out.push(`${pad()}  ${a}${i === attrs.length - 1 ? (m[3] ? ' />' : '>') : ''}`));
      } else out.push(pad() + tok.replace(/\s+/g, ' '));
      if (!/^<[?!]/.test(tok) && !tok.endsWith('/>')) depth++;
    });
    return out.join('\n');
  };

  // Colors the indented XMP using spans (text only, so nothing from the file is run as HTML)
  const colorXml = (text) => {
    const frag = document.createDocumentFragment();
    const add = (cls, s) => {
      const sp = document.createElement('span');
      sp.className = cls;
      sp.textContent = s;
      frag.append(sp);
    };
    const re = /(<\/?[\w:.-]+|<[?!][^\n]*)|(\/?>)|([\w:.-]+)(\s*=\s*)("[^"]*"|'[^']*')|([^<>\n]+|\n|.)/g;
    let m;
    while ((m = re.exec(text))) {
      if (m[1]) add('x-tag', m[1]);
      else if (m[2]) add('x-tag', m[2]);
      else if (m[3]) { add('x-attr', m[3]); add('x-tag', m[4]); add('x-val', m[5]); }
      else add('x-text', m[6]);
    }
    return frag;
  };

  // PNG text chunks can be compressed (zlib). Returns null if the data cannot be unpacked.
  const inflateZ = async (u8) => {
    try {
      return new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
    } catch { return null; }
  };

  // Reads a tEXt, zTXt or iTXt chunk. Returns { key, text } (text is null if it cannot be unpacked).
  const pngText = async (b, c) => {
    const end = c.data + c.len;
    let k = c.data;
    while (k < end && b[k] !== 0) k++;
    const key = new TextDecoder('windows-1252').decode(b.subarray(c.data, Math.min(k, c.data + 80)));
    let p = k + 1;
    let data;
    let compressed = false;
    let label = 'windows-1252';
    if (c.type === 'zTXt') {
      compressed = true;
      data = b.subarray(p + 1, end);
    } else if (c.type === 'iTXt') {
      compressed = b[p] === 1;
      label = 'utf-8';
      p += 2;
      while (p < end && b[p] !== 0) p++;
      p++;
      while (p < end && b[p] !== 0) p++;
      p++;
      data = b.subarray(p, end);
    } else data = b.subarray(p, end);
    if (compressed) data = await inflateZ(data);
    return { key, text: data ? new TextDecoder(label).decode(data) : null };
  };

  // ---------- EXIF reading ----------

  const readIfd = (dv, tiff, off, le) => {
    const tags = {};
    const at = tiff + off;
    if (off < 8 || at + 2 > dv.byteLength) return { tags, n: null };
    const n = dv.getUint16(at, le);
    for (let i = 0; i < n; i++) {
      const p = at + 2 + i * 12;
      if (p + 12 > dv.byteLength) break;
      tags[dv.getUint16(p, le)] = { p, type: dv.getUint16(p + 2, le), count: dv.getUint32(p + 4, le) };
    }
    const q = at + 2 + n * 12;
    const next = q + 4 <= dv.byteLength ? dv.getUint32(q, le) : 0;
    return { tags, n, next };
  };

  const readVal = (dv, tiff, le, e) => {
    if (!e || !TYPE_SIZE[e.type] || e.count > 4096) return null;
    const unit = TYPE_SIZE[e.type];
    const size = unit * e.count;
    const base = size <= 4 ? e.p + 8 : tiff + dv.getUint32(e.p + 8, le);
    if (base + size > dv.byteLength) return null;
    if (e.type === 2) {
      let s = '';
      for (let i = 0; i < e.count; i++) s += String.fromCharCode(dv.getUint8(base + i));
      return s.split('\0')[0].trim();
    }
    const out = [];
    for (let i = 0; i < e.count; i++) {
      const o = base + i * unit;
      if (e.type === 3) out.push(dv.getUint16(o, le));
      else if (e.type === 4) out.push(dv.getUint32(o, le));
      else if (e.type === 9) out.push(dv.getInt32(o, le));
      else if (e.type === 5) { const d = dv.getUint32(o + 4, le); out.push(d ? dv.getUint32(o, le) / d : 0); }
      else if (e.type === 10) { const d = dv.getInt32(o + 4, le); out.push(d ? dv.getInt32(o, le) / d : 0); }
      else out.push(dv.getUint8(o));
    }
    return e.count === 1 ? out[0] : out;
  };

  // ---------- Maker notes ----------
  // Camera makers keep their own extra data inside Exif. Only the entries below are read:
  // [group, label, flagged, how to show it]. Everything else in a maker note is left alone.
  const MAKER_TAGS = {
    Apple: {
      0x0011: ['Other', 'Live Photo ID (maker note)', true],
      0x0015: ['Other', 'Image ID (maker note)', true],
      0x000B: ['Other', 'Burst ID (maker note)', true],
      0x0008: ['Photo', 'Device motion (maker note)', false, 'vec']
    },
    Canon: {
      0x0009: ['People', 'Owner (maker note)', true],
      0x000C: ['Camera', 'Serial no. (maker note)', true, 'int'],
      0x0096: ['Camera', 'Internal serial (maker note)', true],
      0x0095: ['Camera', 'Lens (maker note)'],
      0x0007: ['Camera', 'Firmware (maker note)']
    },
    Nikon: {
      0x001D: ['Camera', 'Serial no. (maker note)', true],
      0x00A0: ['Camera', 'Serial no. (maker note)', true],
      0x00A7: ['Camera', 'Shutter count (maker note)', false, 'int']
    }
  };

  // e is the MakerNote entry from the Exif IFD. Returns rows (possibly just a short "present" note).
  const readMakerNote = (dv, tiff, le, e, make) => {
    if (!e || e.type !== 7 || e.count < 12) return [];
    try {
      const size = e.count;
      const start = tiff + dv.getUint32(e.p + 8, le);
      if (start + size > dv.byteLength) return [];
      const head = ascii(new Uint8Array(dv.buffer, dv.byteOffset + start, 12), 0, 12);
      let brand = null, order = le, ifd = 0, base = tiff;
      if (head.startsWith('Apple iOS\0')) {
        brand = 'Apple'; order = dv.getUint16(start + 12) !== 0x4D4D; ifd = start + 14; base = start;
      } else if (head.startsWith('Nikon\0') && head.charCodeAt(6) === 2) {
        const t = start + 10;
        brand = 'Nikon'; order = dv.getUint16(t) !== 0x4D4D; ifd = t + dv.getUint32(t + 4, order); base = t;
      } else if (/^canon/i.test(make)) {
        brand = 'Canon'; ifd = start;
      }
      const rows = [];
      if (brand) {
        const n = dv.getUint16(ifd, order);
        if (n > 0 && n < 400) {
          for (let i = 0; i < n; i++) {
            const p = ifd + 2 + i * 12;
            if (p + 12 > dv.byteLength) break;
            const def = MAKER_TAGS[brand][dv.getUint16(p, order)];
            if (!def) continue;
            const v = readVal(dv, base, order, { p, type: dv.getUint16(p + 2, order), count: dv.getUint32(p + 4, order) });
            let text = null;
            if (def[3] === 'vec') text = Array.isArray(v) ? v.map((x) => x.toFixed(2)).join(', ') : null;
            else if (typeof v === 'string') text = v;
            else if (typeof v === 'number' && v > 0) text = String(v);
            if (text) rows.push({ group: def[0], label: def[1], value: text, flag: !!def[2] });
          }
        }
      }
      if (!rows.length) rows.push({ group: 'Other', label: 'Maker note', value: `${make || 'The camera'} stored ${fmtSize(size)} of extra camera data here.`, flag: false });
      return rows;
    } catch { return []; }
  };

  const exifDate = (s) => (typeof s === 'string' && s ? s.replace(/^(\d{4}):(\d\d):(\d\d)/, '$1-$2-$3') : null);
  const dms = (a) => (Array.isArray(a) && a.length === 3 ? a[0] + a[1] / 60 + a[2] / 3600 : null);

  // Returns the rows to show plus what is needed to patch the GPS block later
  const parseExif = (dv, tiff) => {
    const order = dv.getUint16(tiff);
    const le = order === 0x4949;
    if (!le && order !== 0x4D4D) return null;
    if (dv.getUint16(tiff + 2, le) !== 42) return null;
    exifSources.push({ dv, tiff });

    const i0 = readIfd(dv, tiff, dv.getUint32(tiff + 4, le), le);
    const get = (set, t) => readVal(dv, tiff, le, set[t]);
    const exifPtr = get(i0.tags, 0x8769);
    const gpsPtr = get(i0.tags, 0x8825);
    const ex = exifPtr ? readIfd(dv, tiff, exifPtr, le).tags : {};
    const gps = gpsPtr ? readIfd(dv, tiff, gpsPtr, le).tags : {};

    // IFD1 holds the embedded thumbnail: 0x0201 = offset, 0x0202 = length
    let thumb = null;
    if (i0.next) {
      const i1 = readIfd(dv, tiff, i0.next, le);
      const toff = get(i1.tags, 0x0201);
      const tlen = get(i1.tags, 0x0202);
      const s = tiff + toff;
      if (Number.isInteger(toff) && Number.isInteger(tlen) && tlen > 0 &&
          s + tlen <= dv.byteLength && dv.getUint8(s) === 0xFF && dv.getUint8(s + 1) === 0xD8) {
        thumb = new Uint8Array(dv.buffer, dv.byteOffset + s, tlen);
      }
    }

    const rows = [];
    const add = (group, label, value, flag) => {
      if (value !== null && value !== undefined && value !== '') rows.push({ group, label, value: String(value), flag: !!flag });
    };

    add('Camera', 'Make', get(i0.tags, 0x010F));
    add('Camera', 'Model', get(i0.tags, 0x0110));
    add('Camera', 'Lens', get(ex, 0xA434));
    add('Camera', 'Serial no.', get(ex, 0xA431), true);

    const t = get(ex, 0x829A);
    const f = get(ex, 0x829D);
    const fl = get(ex, 0x920A);
    const iso = get(ex, 0x8827);
    add('Photo', 'Taken', exifDate(get(ex, 0x9003)) || exifDate(get(i0.tags, 0x0132)));
    add('Photo', 'Exposure', t ? (t < 1 ? `1/${Math.round(1 / t)} s` : `${t} s`) : null);
    add('Photo', 'Aperture', f ? `f/${f.toFixed(1)}` : null);
    add('Photo', 'ISO', Array.isArray(iso) ? iso[0] : iso);
    add('Photo', 'Focal length', fl ? `${Math.round(fl)} mm` : null);
    add('Photo', 'Software', get(i0.tags, 0x0131));

    let lat = dms(get(gps, 2));
    let lon = dms(get(gps, 4));
    const hasGps = lat !== null && lon !== null;
    if (hasGps) {
      const latRef = get(gps, 1) === 'S' ? 'S' : 'N';
      const lonRef = get(gps, 3) === 'W' ? 'W' : 'E';
      add('Location', 'Latitude', `${lat.toFixed(5)}° ${latRef}`, true);
      add('Location', 'Longitude', `${lon.toFixed(5)}° ${lonRef}`, true);
      const alt = get(gps, 6);
      if (typeof alt === 'number') add('Location', 'Altitude', `${Math.round(alt)} m`, true);
      add('Location', 'GPS date', exifDate(get(gps, 0x1D)), true);
    }

    add('Other', 'Artist', get(i0.tags, 0x013B), true);
    add('Other', 'Copyright', get(i0.tags, 0x8298));
    add('Other', 'Description', get(i0.tags, 0x010E));
    if (i0.next) add('Other', 'Thumbnail', 'Embedded. It can show the photo before it was cropped.');
    rows.push(...readMakerNote(dv, tiff, le, ex[0x927C], get(i0.tags, 0x010F) || ''));

    const fields = {
      make: get(i0.tags, 0x010F), model: get(i0.tags, 0x0110), lens: get(ex, 0xA434), serial: get(ex, 0xA431),
      software: get(i0.tags, 0x0131), artist: get(i0.tags, 0x013B), copyright: get(i0.tags, 0x8298),
      description: get(i0.tags, 0x010E),
      taken: exifDate(get(ex, 0x9003)) || exifDate(get(i0.tags, 0x0132)),
      lat: hasGps ? (get(gps, 1) === 'S' ? -lat : lat) : null,
      lon: hasGps ? (get(gps, 3) === 'W' ? -lon : lon) : null
    };
    const raw = { t, f, fl, iso: Array.isArray(iso) ? iso[0] : iso };

    return {
      rows, hasGps, le, tiff, fields, raw, thumb,
      orientation: get(i0.tags, 0x0112) || 1,
      gpsEntry: i0.tags[0x8825] || null,
      gpsOff: gpsPtr || 0
    };
  };

  // ---------- IPTC (caption and credit data in JPEG) ----------

  // dataset number: [card, label, flagged]
  const IPTC_MAP = {
    5: ['Document', 'Title'], 25: ['Document', 'Keywords'], 105: ['Document', 'Headline'], 120: ['Document', 'Description'],
    80: ['People', 'Photographer', true], 110: ['People', 'Credit', true], 115: ['People', 'Source'], 122: ['People', 'Caption writer'],
    90: ['Location', 'City', true], 92: ['Location', 'Place', true], 95: ['Location', 'State', true], 101: ['Location', 'Country', true],
    116: ['Other', 'Copyright']
  };

  // Reads one APP13 segment. Returns { rows, loc } or null if it holds no IPTC.
  const readIptc = (b, seg) => {
    const end = seg.end;
    if (ascii(b, seg.start + 4, 14) !== 'Photoshop 3.0\0') return null;
    let p = seg.start + 18;
    let data = null;
    while (p + 12 <= end && ascii(b, p, 4) === '8BIM') {
      const id = (b[p + 4] << 8) | b[p + 5];
      let q = p + 6;
      const nameLen = 1 + b[q];
      q += nameLen + (nameLen % 2);
      const size = ((b[q] << 24) | (b[q + 1] << 16) | (b[q + 2] << 8) | b[q + 3]) >>> 0;
      q += 4;
      if (q + size > end) break;
      if (id === 0x0404) { data = b.subarray(q, q + size); break; }
      p = q + size + (size & 1);
    }
    if (!data) return null;

    let utf8 = false;
    const raw = {};
    for (let i = 0; i + 5 <= data.length && data[i] === 0x1C;) {
      const rec = data[i + 1], set = data[i + 2], len = (data[i + 3] << 8) | data[i + 4];
      if (len & 0x8000 || i + 5 + len > data.length) break;
      const v = data.subarray(i + 5, i + 5 + len);
      if (rec === 1 && set === 90) utf8 = v.length >= 3 && v[0] === 0x1B && v[1] === 0x25 && v[2] === 0x47;
      else if (rec === 2) (raw[set] = raw[set] || []).push(v);
      i += 5 + len;
    }
    const td = new TextDecoder(utf8 ? 'utf-8' : 'windows-1252');
    const text = (set) => (raw[set] || []).map((v) => td.decode(v).replace(/\s+/g, ' ').trim()).filter(Boolean);

    const rows = [];
    Object.entries(IPTC_MAP).forEach(([set, [group, label, flag]]) => {
      const t = text(set);
      if (t.length) rows.push({ group, label: `${label} (IPTC)`, value: [...new Set(t)].join(', ').slice(0, 200), flag: !!flag });
    });
    const day = (text(55)[0] || '').match(/^(\d{4})(\d\d)(\d\d)$/);
    if (day) {
      const tm = (text(60)[0] || '').match(/^(\d\d)(\d\d)(\d\d)/);
      rows.push({ group: 'Dates', label: 'Created (IPTC)', value: `${day[1]}-${day[2]}-${day[3]}${tm ? ` ${tm[1]}:${tm[2]}:${tm[3]}` : ''}`, flag: false });
    }
    if (!rows.length) return null;
    return { rows, loc: [90, 92, 95, 101].some((s) => text(s).length) };
  };

  // ---------- JPEG ----------

  // Walks the picture data to find where the image really ends (the EOI marker).
  // Anything after that is extra data that was appended to the file.
  const jpegEnd = (b, p) => {
    let i = p;
    while (i + 1 < b.length) {
      if (b[i] !== 0xFF) { i++; continue; }
      const m = b[i + 1];
      if (m === 0xFF) { i++; continue; }
      if (m === 0x00 || m === 0x01 || m === 0xD8 || (m >= 0xD0 && m <= 0xD7)) { i += 2; continue; }
      if (m === 0xD9) return i + 2;
      i += 2 + ((b[i + 2] << 8) | b[i + 3]);
    }
    return b.length;
  };

  const jpegSegments = (b) => {
    const segs = [];
    let p = 2;
    while (p + 4 <= b.length && b[p] === 0xFF) {
      const m = b[p + 1];
      if (m === 0xDA || m === 0xD9) break;
      if (m === 0x01 || (m >= 0xD0 && m <= 0xD7)) { p += 2; continue; }
      const end = p + 2 + ((b[p + 2] << 8) | b[p + 3]);
      if (end > b.length) break;
      let kind = 'other';
      if (m === 0xE1 && ascii(b, p + 4, 6) === 'Exif\0\0') kind = 'exif';
      else if (m === 0xE1 && ascii(b, p + 4, 34).startsWith('http://ns.adobe.com/xmp/extension/')) kind = 'xmpext';
      else if (m === 0xE1 && ascii(b, p + 4, 28).startsWith('http://ns.adobe.com/xap/1.0/')) kind = 'xmp';
      else if (m === 0xE2 && ascii(b, p + 4, 4) === 'MPF\0') kind = 'mpf';
      else if (m === 0xED) kind = 'iptc';
      else if (m === 0xFE) kind = 'com';
      segs.push({ start: p, end, kind });
      p = end;
    }
    const eoi = b[p] === 0xFF && b[p + 1] === 0xD9 ? p + 2 : jpegEnd(b, p);
    return { segs, rest: p, eoi };
  };

  // Big XMP packets are split over several extra segments. This joins them back together.
  const readExtXmp = (b, segs) => {
    const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
    const groups = {};
    segs.forEach((s) => {
      const base = s.start + 4 + 35;
      if (base + 40 > s.end) return;
      const guid = ascii(b, base, 32);
      const g = (groups[guid] = groups[guid] || { full: dv.getUint32(base + 32), parts: [] });
      g.parts.push([dv.getUint32(base + 36), b.subarray(base + 40, s.end)]);
    });
    return Object.values(groups)
      .filter((g) => g.full > 0 && g.full <= 20e6)
      .map((g) => {
        const out = new Uint8Array(g.full);
        g.parts.forEach(([off, d]) => { if (off + d.length <= out.length) out.set(d, off); });
        return new TextDecoder().decode(out).replace(/\0+$/, '');
      })
      .join('\n');
  };

  const isNote = (r) => r.group === 'Other' && r.label === 'XMP' && /^Extra editing data/.test(r.value);

  // Standard and extended XMP shown as one block
  const mergeXmp = (a, b) => {
    if (!a || !b) return a || b;
    const seen = new Set();
    const rows = [];
    [...a.rows, ...b.rows].forEach((r) => {
      const k = `${r.group}|${r.label}|${r.value}`;
      if (!isNote(r) && !seen.has(k)) { seen.add(k); rows.push(r); }
    });
    rows.push(a.rows.find(isNote) || b.rows.find(isNote));
    return { raw: `${a.raw}\n${b.raw}`, rows: rows.filter(Boolean) };
  };

  // Says what the extra data after a JPEG looks like, or null if it is only padding
  const describeTail = (b, start) => {
    const len = b.length - start;
    if (len <= 0) return null;
    const t = b.subarray(start, b.length);
    if (t.every((x) => x === 0 || x === 0xFF || x === 0x20 || x === 0x0A || x === 0x0D)) return null;
    const head = ascii(t, 0, Math.min(t.length, 96));
    const what = t[0] === 0xFF && t[1] === 0xD8 ? 'another JPEG, such as an HDR or depth image'
      : head.includes('ftyp') || head.includes('MotionPhoto') ? 'a hidden video, such as a motion photo clip'
        : 'unknown extra data';
    return `${fmtSize(len)} is stored after the end of the image: ${what}.`;
  };

  // Shows the extra bytes after a JPEG as readable text plus a hex dump
  const TAIL_SHOWN = 2048;
  const tailReport = (u8) => {
    const strings = [];
    let run = '';
    const flush = () => { if (run.length >= 4) strings.push(run); run = ''; };
    u8.forEach((x) => { if (x >= 0x20 && x <= 0x7E) run += String.fromCharCode(x); else flush(); });
    flush();
    const lines = [`${u8.length} bytes after the end of the image.`, ''];
    if (strings.length) {
      lines.push('Readable text:');
      strings.slice(0, 40).forEach((t) => lines.push(`  ${t.slice(0, 160)}`));
      if (strings.length > 40) lines.push(`  ... and ${strings.length - 40} more`);
    } else lines.push('No readable text found. It looks like binary data.');
    const n = Math.min(u8.length, TAIL_SHOWN);
    lines.push('', n < u8.length ? `Hex dump (first ${n} of ${u8.length} bytes):` : 'Hex dump:');
    for (let i = 0; i < n; i += 16) {
      const row = u8.subarray(i, Math.min(i + 16, n));
      const hex = Array.from(row, (x) => x.toString(16).padStart(2, '0'));
      const left = hex.slice(0, 8).join(' ').padEnd(23, ' ');
      const right = hex.slice(8).join(' ').padEnd(23, ' ');
      const txt = Array.from(row, (x) => (x >= 0x20 && x <= 0x7E ? String.fromCharCode(x) : '.')).join('');
      lines.push(`${i.toString(16).padStart(6, '0')}  ${left}  ${right}  ${txt}`);
    }
    return lines.join('\n');
  };

  // A tiny Exif block that only keeps the rotation, so a cleaned photo doesn't turn sideways
  const miniExif = (o) => new Uint8Array([
    0xFF, 0xE1, 0x00, 0x22, 0x45, 0x78, 0x69, 0x66, 0x00, 0x00,
    0x4D, 0x4D, 0x00, 0x2A, 0x00, 0x00, 0x00, 0x08,
    0x00, 0x01, 0x01, 0x12, 0x00, 0x03, 0x00, 0x00, 0x00, 0x01, 0x00, o, 0x00, 0x00,
    0x00, 0x00, 0x00, 0x00
  ]);

  // keepTail: keep whatever follows the end of the image (otherwise it is cut off)
  const rebuildJpeg = (b, info, drop, extra, keepTail) => {
    const parts = [b.subarray(0, 2)];
    if (extra) parts.push(extra);
    info.segs.forEach((s) => { if (!drop(s)) parts.push(b.subarray(s.start, s.end)); });
    parts.push(b.subarray(info.rest, keepTail ? b.length : info.eoi));
    return new Blob(parts, { type: 'image/jpeg' });
  };

  const readJpeg = (b) => {
    const info = jpegSegments(b);
    const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
    const exifSeg = info.segs.find((s) => s.kind === 'exif');
    const exif = exifSeg ? parseExif(dv, exifSeg.start + 10) : null;
    const rows = exif ? exif.rows : [];
    const has = (k) => info.segs.some((s) => s.kind === k);
    const xmpSeg = info.segs.find((s) => s.kind === 'xmp');
    const std = xmpSeg ? readXmp(new TextDecoder().decode(b.subarray(xmpSeg.start + 4, xmpSeg.end))) : null;
    const extSegs = info.segs.filter((s) => s.kind === 'xmpext');
    const ext = extSegs.length ? readXmp(readExtXmp(b, extSegs)) : null;
    const xmp = mergeXmp(std, ext);
    if (xmp) rows.push(...xmp.rows);
    else if (xmpSeg || extSegs.length) rows.push({ group: 'Other', label: 'XMP', value: 'Extra editing data is embedded.', flag: false });
    const iptcs = info.segs.filter((s) => s.kind === 'iptc').map((s) => readIptc(b, s)).filter(Boolean);
    iptcs.forEach((x) => rows.push(...x.rows));
    if (has('iptc') && !iptcs.length) rows.push({ group: 'Other', label: 'IPTC', value: 'Caption or credit data is embedded.', flag: false });
    if (has('com')) rows.push({ group: 'Other', label: 'Comment', value: 'A text comment is embedded.', flag: false });
    const tail = describeTail(b, info.eoi);
    if (tail) rows.push({ group: 'Other', label: 'Extra data', value: tail, flag: true });
    return {
      kind: 'jpeg', info, exif, exifSeg, rows, thumb: exif ? exif.thumb : null, xmp,
      xmpLoc: !!(xmp && XMP_LOC.test(xmp.raw)), iptcLoc: iptcs.some((x) => x.loc), hasTail: !!tail,
      tailData: tail ? b.subarray(info.eoi) : null
    };
  };

  // The MPF segment lists extra pictures after the image, so it goes together with them
  const DROP_ALL = (s) => ['exif', 'xmp', 'xmpext', 'iptc', 'com', 'mpf'].includes(s.kind);

  const stripJpeg = (d, b) => {
    const o = d.exif ? d.exif.orientation : 1;
    return rebuildJpeg(b, d.info, DROP_ALL, o > 1 ? miniExif(o) : null);
  };

  // Zero the GPS block inside the Exif data and disable its pointer, keep everything else
  // `tiff` is where the TIFF header sits inside the copy `c` (a whole file)
  const zeroGps = (c, ex, tiff) => {
    const dv = new DataView(c.buffer, c.byteOffset, c.byteLength);
    const { le, gpsEntry, gpsOff } = ex;
    const g = readIfd(dv, tiff, gpsOff, le);
    if (g.n !== null) {
      Object.values(g.tags).forEach((e) => {
        const size = (TYPE_SIZE[e.type] || 1) * e.count;
        if (size > 4) {
          const o = tiff + dv.getUint32(e.p + 8, le);
          if (o + size <= c.length) c.fill(0, o, o + size);
        }
      });
      c.fill(0, tiff + gpsOff, tiff + gpsOff + 2 + g.n * 12 + 4);
    }
    // The entry was found while reading, possibly with a different base, so shift it
    const p = gpsEntry.p - ex.tiff + tiff;
    dv.setUint16(p, 0x8826, le);
    dv.setUint32(p + 8, 0, le);
  };

  const stripGpsJpeg = (d, b) => {
    const c = b.slice();
    zeroGps(c, d.exif, d.exif.tiff);
    // Editing apps can copy the same coordinates into XMP
    // IPTC can hold a typed city or country, so it goes too when it has one
    const dropLoc = (s) =>
      (s.kind === 'xmp' && XMP_LOC.test(new TextDecoder().decode(c.subarray(s.start + 4, s.end)))) ||
      (s.kind === 'xmpext' && d.xmpLoc) ||
      (s.kind === 'iptc' && !!(readIptc(c, s) || {}).loc);
    // Extra pictures after the image point back into the file by position, so with an MPF
    // segment nothing is moved. Those segments are blanked in place instead of removed.
    const mpf = d.info.segs.some((s) => s.kind === 'mpf');
    const gone = new Set();
    d.info.segs.forEach((s) => {
      if (!dropLoc(s)) return;
      if (mpf) c.fill(0, s.start + 4, s.end);
      else gone.add(s);
    });
    return rebuildJpeg(c, d.info, (s) => gone.has(s), null, true);
  };

  // ---------- PNG ----------

  const PNG_DROP = ['tEXt', 'iTXt', 'zTXt', 'eXIf', 'tIME'];

  const readPng = async (b) => {
    let xmp = null;
    const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
    const chunks = [];
    let p = 8;
    while (p + 12 <= b.length) {
      const len = dv.getUint32(p);
      const type = ascii(b, p + 4, 4);
      chunks.push({ type, start: p, end: Math.min(b.length, p + 12 + len), data: p + 8, len });
      p += 12 + len;
      if (type === 'IEND') break;
    }
    let rows = [];
    for (const c of chunks) {
      if (c.type === 'eXIf') {
        const ex = parseExif(dv, c.data);
        if (ex) rows = rows.concat(ex.rows);
      } else if (c.type === 'tEXt' || c.type === 'iTXt' || c.type === 'zTXt') {
        const { key, text } = await pngText(b, c);
        const x = key === 'XML:com.adobe.xmp' && text ? readXmp(text) : null;
        if (x) { xmp = x; rows = rows.concat(x.rows); continue; }
        const label = key.slice(0, 20) || 'Text';
        let value;
        if (text === null) value = 'Compressed text that could not be read.';
        else if (/^Raw profile/i.test(key) || text.length > 400) value = `Embedded data (${text.length} characters).`;
        else value = text.replace(/\s+/g, ' ').trim().slice(0, 200) || 'Present';
        rows.push({ group: 'Other', label, value, flag: false });
      }
    }
    return { kind: 'png', chunks, rows, xmp };
  };

  const stripPng = (d, b) =>
    new Blob([b.subarray(0, 8), ...d.chunks.filter((c) => !PNG_DROP.includes(c.type)).map((c) => b.subarray(c.start, c.end))], { type: 'image/png' });

  // ---------- HEIC ----------
  // HEIC is a box-based container. Exif and XMP are stored as separate "items".
  // Cleaning zeroes their data in place and renames them to "free", so no offsets move.

  const HEIC_BRANDS = ['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'heif', 'mif1', 'msf1'];

  const isHeic = (b) => {
    if (b.length < 16 || ascii(b, 4, 4) !== 'ftyp') return false;
    const size = Math.min(new DataView(b.buffer, b.byteOffset, b.byteLength).getUint32(0), b.length);
    const brands = [ascii(b, 8, 4)];
    for (let p = 16; p + 4 <= size; p += 4) brands.push(ascii(b, p, 4));
    return !brands.includes('avif') && !brands.includes('avis') && brands.some((x) => HEIC_BRANDS.includes(x));
  };

  const isoBoxes = (dv, b, start, end) => {
    const out = [];
    let p = start;
    while (p + 8 <= end) {
      let size = dv.getUint32(p);
      let head = 8;
      if (size === 1) {
        if (p + 16 > end) break;
        size = dv.getUint32(p + 8) * 4294967296 + dv.getUint32(p + 12);
        head = 16;
      } else if (size === 0) size = end - p;
      if (size < head || p + size > end) break;
      out.push({ type: ascii(b, p + 4, 4), start: p, data: p + head, end: p + size });
      p += size;
    }
    return out;
  };

  const beN = (dv, p, n) => {
    let v = 0;
    for (let i = 0; i < n; i++) v = v * 256 + dv.getUint8(p + i);
    return v;
  };

  const readHeic = (b) => {
    const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
    const meta = isoBoxes(dv, b, 0, b.length).find((x) => x.type === 'meta');
    if (!meta) throw new Error('No meta box');
    const kids = isoBoxes(dv, b, meta.data + 4, meta.end);
    const items = {};

    // iinf lists the items and their types
    const iinf = kids.find((k) => k.type === 'iinf');
    if (iinf) {
      const first = iinf.data + 4 + (b[iinf.data] === 0 ? 2 : 4);
      isoBoxes(dv, b, first, iinf.end).forEach((x) => {
        const v = b[x.data];
        if (x.type !== 'infe' || v < 2) return;
        let p = x.data + 4;
        const id = v === 2 ? dv.getUint16(p) : dv.getUint32(p);
        p += (v === 2 ? 2 : 4) + 2;
        const typeAt = p;
        const type = ascii(b, p, 4);
        p += 4;
        while (p < x.end && b[p] !== 0) p++;
        p++;
        let ctype = '';
        if (type === 'mime') {
          let r = p;
          while (r < x.end && b[r] !== 0) r++;
          ctype = ascii(b, p, r - p);
        }
        items[id] = { id, type, ctype, typeAt, extents: null };
      });
    }

    // iloc says where each item's data sits in the file
    const iloc = kids.find((k) => k.type === 'iloc');
    if (iloc) {
      const v = b[iloc.data];
      let p = iloc.data + 4;
      const offS = b[p] >> 4, lenS = b[p] & 15, baseS = b[p + 1] >> 4, idxS = v >= 1 ? b[p + 1] & 15 : 0;
      p += 2;
      const n = v < 2 ? dv.getUint16(p) : dv.getUint32(p);
      p += v < 2 ? 2 : 4;
      for (let i = 0; i < n && p < iloc.end; i++) {
        const id = v < 2 ? dv.getUint16(p) : dv.getUint32(p);
        p += v < 2 ? 2 : 4;
        let method = 0;
        if (v >= 1) { method = dv.getUint16(p) & 15; p += 2; }
        p += 2;
        const base = beN(dv, p, baseS);
        p += baseS;
        const count = dv.getUint16(p);
        p += 2;
        const extents = [];
        for (let k = 0; k < count; k++) {
          p += idxS;
          const o = beN(dv, p, offS);
          p += offS;
          const l = beN(dv, p, lenS);
          p += lenS;
          extents.push([base + o, l]);
        }
        if (items[id] && method === 0 && extents.every(([o, l]) => o + l <= b.length)) items[id].extents = extents;
      }
    }

    const all = Object.values(items).filter((it) => it.extents);
    const exifItem = all.find((it) => it.type === 'Exif');
    const xmpItems = all.filter((it) => it.type === 'mime' && /xmp|rdf\+xml/i.test(it.ctype));
    const body = (it) => {
      if (it.extents.length === 1) return b.subarray(it.extents[0][0], it.extents[0][0] + it.extents[0][1]);
      const out = new Uint8Array(it.extents.reduce((s, e) => s + e[1], 0));
      let pos = 0;
      it.extents.forEach(([o, l]) => { out.set(b.subarray(o, o + l), pos); pos += l; });
      return out;
    };

    // Exif item: 4 bytes saying how far to skip, then the TIFF data
    let exif = null;
    let exifTiff = null;
    if (exifItem) {
      const ex = body(exifItem);
      if (ex.length > 12) {
        const edv = new DataView(ex.buffer, ex.byteOffset, ex.byteLength);
        const ok = (x) => x >= 0 && x + 8 <= ex.length && ((ex[x] === 0x49 && ex[x + 1] === 0x49) || (ex[x] === 0x4D && ex[x + 1] === 0x4D));
        let t = 4 + edv.getUint32(0);
        if (!ok(t)) {
          t = -1;
          for (let i = 0; i < Math.min(ex.length - 8, 32); i++) if (ok(i)) { t = i; break; }
        }
        if (t >= 0) {
          try { exif = parseExif(edv, t); } catch { exif = null; }
          if (exif && exifItem.extents.length === 1) exifTiff = exifItem.extents[0][0] + t;
        }
      }
    }

    const rows = exif ? exif.rows : [];
    let xmp = null;
    if (xmpItems.length) {
      xmp = readXmp(new TextDecoder().decode(body(xmpItems[0])));
      if (xmp) rows.push(...xmp.rows);
      else rows.push({ group: 'Other', label: 'XMP', value: 'Extra editing data is embedded.', flag: false });
    }
    if (exifItem && !exif) rows.push({ group: 'Other', label: 'Exif', value: 'Camera data is embedded but could not be read.', flag: false });

    return {
      kind: 'heic', rows, exif, exifTiff, xmp, xmpItems, drop: [exifItem, ...xmpItems].filter(Boolean),
      thumb: exif ? exif.thumb : null, xmpLoc: !!(xmp && XMP_LOC.test(xmp.raw))
    };
  };

  const wipeItem = (c, it) => {
    it.extents.forEach(([o, l]) => c.fill(0, o, o + l));
    c.set([0x66, 0x72, 0x65, 0x65], it.typeAt); // "free"
  };

  const stripHeic = (d, b) => {
    const c = b.slice();
    d.drop.forEach((it) => wipeItem(c, it));
    return new Blob([c], { type: 'image/heic' });
  };

  const stripGpsHeic = (d, b) => {
    const c = b.slice();
    zeroGps(c, d.exif, d.exifTiff);
    if (d.xmpLoc) d.xmpItems.forEach((it) => wipeItem(c, it));
    return new Blob([c], { type: 'image/heic' });
  };

  // ---------- Writing a fresh Exif block (for edits) ----------

  const FIELDS = [
    ['make', 'Make'], ['model', 'Model'], ['lens', 'Lens'], ['serial', 'Serial no.'],
    ['software', 'Software'], ['taken', 'Taken'], ['artist', 'Artist'], ['copyright', 'Copyright'],
    ['description', 'Description'], ['lat', 'Latitude'], ['lon', 'Longitude']
  ];
  const HINTS = { taken: 'YYYY-MM-DD HH:MM:SS', lat: 'for example 49.28270', lon: 'for example -123.12070' };

  const u16 = (n) => [(n >> 8) & 255, n & 255];
  const u32 = (n) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
  const strEntry = (tag, s) => {
    const bytes = [...s.replace(/[^\x20-\x7E]/g, '?')].map((c) => c.charCodeAt(0));
    return { tag, type: 2, count: bytes.length + 1, bytes: [...bytes, 0] };
  };
  const shortEntry = (tag, n) => ({ tag, type: 3, count: 1, bytes: u16(n) });
  const ratEntry = (tag, x) => {
    const den = x < 4 ? 1e9 : 1e4;
    return { tag, type: 5, count: 1, bytes: [...u32(Math.round(x * den)), ...u32(den)] };
  };
  const dmsEntry = (tag, v) => {
    const a = Math.abs(v);
    const d = Math.floor(a);
    const m = Math.floor((a - d) * 60);
    const s = ((a - d) * 60 - m) * 60;
    return { tag, type: 5, count: 3, bytes: [...u32(d), ...u32(1), ...u32(m), ...u32(1), ...u32(Math.round(s * 10000)), ...u32(10000)] };
  };

  const buildTiff = (ifd0, exif, gps) => {
    const hasGps = gps.length > 0;
    ifd0.push({ tag: 0x8769, type: 4, count: 1, bytes: [0, 0, 0, 0] });
    if (hasGps) ifd0.push({ tag: 0x8825, type: 4, count: 1, bytes: [0, 0, 0, 0] });
    const lists = [ifd0, exif].concat(hasGps ? [gps] : []);
    lists.forEach((l) => l.sort((a, b) => a.tag - b.tag));
    const offs = [];
    let pos = 8;
    lists.forEach((l) => { offs.push(pos); pos += 2 + l.length * 12 + 4; });
    ifd0.find((e) => e.tag === 0x8769).bytes = u32(offs[1]);
    if (hasGps) ifd0.find((e) => e.tag === 0x8825).bytes = u32(offs[2]);

    const out = [0x4D, 0x4D, 0, 42, ...u32(8)];
    const data = [];
    lists.forEach((l) => {
      out.push(...u16(l.length));
      l.forEach((e) => {
        out.push(...u16(e.tag), ...u16(e.type), ...u32(e.count));
        if (e.bytes.length <= 4) out.push(...e.bytes, ...new Array(4 - e.bytes.length).fill(0));
        else {
          out.push(...u32(pos + data.length));
          data.push(...e.bytes);
          if (data.length % 2) data.push(0);
        }
      });
      out.push(0, 0, 0, 0);
    });
    return new Uint8Array([...out, ...data]);
  };

  const makeExif = (v, raw, orientation) => {
    const i0 = [];
    const ex = [{ tag: 0x9000, type: 7, count: 4, bytes: [0x30, 0x32, 0x33, 0x30] }];
    const gps = [];
    const S = (list, tag, s) => { if (s) list.push(strEntry(tag, s)); };
    S(i0, 0x010F, v.make); S(i0, 0x0110, v.model); S(i0, 0x0131, v.software); S(i0, 0x0132, v.taken);
    S(i0, 0x013B, v.artist); S(i0, 0x8298, v.copyright); S(i0, 0x010E, v.description);
    if (orientation > 1) i0.push(shortEntry(0x0112, orientation));
    S(ex, 0x9003, v.taken); S(ex, 0xA434, v.lens); S(ex, 0xA431, v.serial);
    if (raw.t) ex.push(ratEntry(0x829A, raw.t));
    if (raw.f) ex.push(ratEntry(0x829D, raw.f));
    if (raw.fl) ex.push(ratEntry(0x920A, raw.fl));
    if (raw.iso) ex.push(shortEntry(0x8827, raw.iso));
    if (v.lat !== null) {
      gps.push(strEntry(1, v.lat < 0 ? 'S' : 'N'), dmsEntry(2, v.lat), strEntry(3, v.lon < 0 ? 'W' : 'E'), dmsEntry(4, v.lon));
    }
    const tiff = buildTiff(i0, ex, gps);
    return new Uint8Array([0xFF, 0xE1, ...u16(8 + tiff.length), 0x45, 0x78, 0x69, 0x66, 0, 0, ...tiff]);
  };

  // ---------- WebP ----------

  const readWebp = (b) => {
    let xmp = null;
    const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
    const chunks = [];
    let p = 12;
    while (p + 8 <= b.length) {
      const len = dv.getUint32(p + 4, true);
      const end = Math.min(b.length, p + 8 + len + (len & 1));
      chunks.push({ type: ascii(b, p, 4), start: p, end, data: p + 8, len });
      p = end;
    }
    let rows = [];
    chunks.forEach((c) => {
      if (c.type === 'EXIF') {
        const t = ascii(b, c.data, 6) === 'Exif\0\0' ? c.data + 6 : c.data;
        const ex = parseExif(dv, t);
        if (ex) rows = rows.concat(ex.rows);
      } else if (c.type === 'XMP ') {
        const x = readXmp(new TextDecoder().decode(b.subarray(c.data, c.data + c.len)));
        if (x) { xmp = x; rows = rows.concat(x.rows); }
        else rows.push({ group: 'Other', label: 'XMP', value: 'Extra editing data is embedded.', flag: false });
      }
    });
    return { kind: 'webp', chunks, rows, xmp };
  };

  const stripWebp = (d, b) => {
    const keep = d.chunks.filter((c) => c.type !== 'EXIF' && c.type !== 'XMP ');
    const out = new Uint8Array(12 + keep.reduce((n, c) => n + c.end - c.start, 0));
    out.set(b.subarray(0, 12));
    let pos = 12;
    keep.forEach((c) => {
      out.set(b.subarray(c.start, c.end), pos);
      if (c.type === 'VP8X') out[pos + 8] &= ~0x0C;
      pos += c.end - c.start;
    });
    new DataView(out.buffer).setUint32(4, out.length - 8, true);
    return new Blob([out], { type: 'image/webp' });
  };

  // ---------- Plain-language help ----------

  const WHO = 'The name of the person who made this.';
  const WHERE = 'Where it was taken, as added by the camera or an app.';
  const EXPLAIN = {
    Make: 'The brand of the device that made this.',
    Model: 'The exact device model. It can point to what you own.',
    Lens: 'Which lens took the photo.',
    'Serial no.': 'A number unique to one device. It can link files back to you.',
    Taken: 'The date and time on the device when the photo was taken.',
    Exposure: 'How long the shutter stayed open. A short time means bright light.',
    Aperture: 'How wide the lens opened. A lower f number lets in more light.',
    ISO: 'Sensor sensitivity. A low number means bright light.',
    'Focal length': 'The lens zoom, in millimetres.',
    Software: 'The app or system version that saved the file.',
    'Software version': 'The system or app version that saved the file.',
    Latitude: 'North or south position. With longitude it pins the exact spot.',
    Longitude: 'East or west position. With latitude it pins the exact spot.',
    Altitude: 'Height above sea level at that spot.',
    'GPS date': 'The date from the GPS signal. It also shows when you were there.',
    City: WHERE, State: WHERE, Country: WHERE, Place: WHERE,
    'Photo location': 'Photos placed in this file carry GPS coordinates.',
    'GPS track': 'A recorded path of GPS points stored inside the video.',
    Author: WHO, Creator: WHO, Artist: WHO, Photographer: WHO, Credit: 'Who gets credit for it. Often a real name.',
    'Caption writer': 'Who wrote the caption.', Source: 'Where the file came from.',
    'Last saved by': 'The name of the last person who saved it.',
    Manager: 'Taken from the settings of the app that made it.', Company: 'Taken from the settings of the app that made it.',
    Title: 'A title added to the file.', Subject: 'A subject added to the file.', Headline: 'A headline added to the file.',
    Keywords: 'Search words added to the file.', Description: 'A description added by the creator.',
    Category: 'A category added to the file.', Album: 'The album name.',
    'Made with': 'The app that made the file.', 'Edited with': 'The app that edited the file.',
    'Created with': 'The app that made the file.', 'PDF made by': 'The tool that wrote the PDF.',
    Created: 'When the file was first made.', Modified: 'When the file was last changed.',
    Recorded: 'When it was recorded, often with a time zone.', 'Last printed': 'When the document was last printed.',
    'XMP saved': 'When an editing app last saved its extra data.',
    'Photos taken': 'When the photos inside were taken.', 'Photo cameras': 'The devices that took the photos inside.',
    'Photos inside': 'Pictures placed in this file keep their own hidden details.',
    Thumbnail: 'A small copy of the picture. It can show what was cropped out.',
    'Extra data': 'Bytes stored after the end of the file. Often leftovers from editing.',
    'Edit history': 'A log of the apps and steps used to edit the file.',
    'File ID': 'An ID that follows the file and its copies.',
    XMP: 'Extra data added by editing apps. The full text is below.',
    IPTC: 'Caption and credit fields used by news and photo apps.',
    Comment: 'A note stored in the file.', Comments: 'Notes left in the document by reviewers.',
    'Tracked changes': 'Edits that show what was added or deleted.',
    Copyright: 'Ownership text. It often includes a real name.', Rights: 'Ownership text. It often includes a real name.',
    'Maker note': 'Private data the camera maker stores in the photo.',
    'Live Photo ID': 'An ID that links this to its Live Photo pair.', 'Image ID': 'An ID Apple gives each photo.',
    'Burst ID': 'An ID shared by photos from the same burst.', 'Device motion': 'How the phone was moving when it shot.',
    'Internal serial': 'A second serial number kept inside the camera data.', 'Shutter count': 'How many photos the camera has taken.',
    Owner: 'The owner name set on the camera.', Firmware: 'The camera software version.',
    'Custom fields': 'Extra fields added by a company or tool.', 'Cover art': 'A picture embedded in the file.',
    'Timed data': 'Extra data recorded along with the video.',
    Genre: 'The music genre.', Track: 'The track number.', Composer: 'Who wrote the music.', Year: 'The release year.',
    Publisher: 'The label or publisher.', 'Encoded by': 'Who or what encoded the file.', Encoder: 'The software that encoded the file.'
  };
  const explainRow = (r) => (r.info ? '' : EXPLAIN[r.label.replace(/\s*\((XMP|IPTC|maker note)\)$/, '')] || '');

  // Reads "49.28270° N" back into a signed number
  const coord = (rows, label) => {
    const r = rows.find((x) => x.label === label);
    const m = r && /^(-?[\d.]+)°\s*([NSEW])?/.exec(r.value);
    if (!m) return null;
    const v = parseFloat(m[1]);
    return m[2] === 'S' || m[2] === 'W' ? -v : v;
  };

  // One word for how much a file gives away, plus a sentence saying what
  const riskOf = (d) => {
    const rows = d.rows.filter((r) => !r.info);
    if (!rows.length) return null;
    const has = (g) => rows.some((r) => r.group === g);
    const photo = ['jpeg', 'png', 'webp', 'heic'].includes(d.kind);
    const video = d.kind === 'mp4' || d.kind === 'mov';
    const who = has('People') || rows.some((r) => /^(Artist|Author|Creator)\b/.test(r.label));
    const what = [];
    if (has('Location')) what.push(photo ? 'where it was taken' : video ? 'where it was recorded' : 'where its photos were taken');
    if (who) what.push('who made it');
    if (has('Camera')) what.push('what device it came from');
    if (has('Dates') || rows.some((r) => r.label === 'Taken')) what.push('when it was made');
    const level = has('Location') ? 'High' : who || has('Camera') || rows.some((r) => r.flag) ? 'Medium' : 'Low';
    const noun = photo ? 'photo' : video ? 'video' : 'file';
    const list = what.length > 1 ? `${what.slice(0, -1).join(', ')} and ${what[what.length - 1]}` : what[0];
    const text = what.length ? `This ${noun} shows ${list}.` : `This ${noun} carries some hidden details.`;
    return { level, text: level === 'High' ? `${text} Anyone you send the original to can see it.` : text };
  };

  // ---------- Page ----------

  const say = (text) => { el.msg.textContent = text; };

  const render = (d, file) => {
    el.fname.textContent = file.name;
    el.finfo.textContent = `${d.kind.toUpperCase()}, ${fmtSize(file.size)}`;
    el.cards.textContent = '';

    let anyWhy = false;
    let summary = '';
    const hidden = d.rows.filter((r) => !r.info);
    GROUPS.forEach((g) => {
      const rows = d.rows.filter((r) => r.group === g);
      if (!rows.length) return;
      const card = document.createElement('section');
      card.className = 'mcard' + (g === 'Location' ? ' hot' : '');
      const h = document.createElement('h3');
      h.textContent = g;
      const dl = document.createElement('dl');
      dl.style.margin = '0';
      rows.forEach((r) => {
        const row = document.createElement('div');
        row.className = 'mrow' + (r.flag ? ' flag' : '');
        const dt = document.createElement('dt');
        dt.textContent = r.label;
        const dd = document.createElement('dd');
        dd.textContent = r.value;
        const tip = explainRow(r);
        if (tip) {
          const why = document.createElement('span');
          why.className = 'why';
          why.textContent = tip;
          dd.append(why);
          anyWhy = true;
        }
        row.append(dt, dd);
        dl.append(row);
      });
      const head = document.createElement('div');
      head.className = 'mhead';
      const copy = document.createElement('button');
      copy.type = 'button';
      copy.className = 'copy';
      copy.textContent = 'Copy';
      copy.setAttribute('aria-label', `Copy ${g} details`);
      copy.addEventListener('click', () => copyText(blockText(g, rows), copy));
      const acts = document.createElement('div');
      acts.className = 'mact';
      const lat = g === 'Location' ? coord(rows, 'Latitude') : null;
      const lon = g === 'Location' ? coord(rows, 'Longitude') : null;
      if (lat !== null && lon !== null && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) {
        const map = document.createElement('button');
        map.type = 'button';
        map.className = 'copy';
        map.textContent = 'Open map';
        map.title = 'Opens Google Maps in a new tab. Only this click shares the location with Google.';
        map.setAttribute('aria-label', 'Open this location in Google Maps in a new tab');
        map.addEventListener('click', () =>
          window.open(`https://www.google.com/maps/search/?api=1&query=${lat.toFixed(5)},${lon.toFixed(5)}`, '_blank', 'noopener,noreferrer'));
        acts.append(map);
      }
      acts.append(copy);
      head.append(h, acts);
      card.append(head, dl);
      el.cards.append(card);
    });

    const risk = riskOf(d);
    el.banner.textContent = '';
    if (d.locked) {
      el.banner.className = 'banner notice';
      el.banner.textContent = "This PDF's details can't be read or cleaned here. It is encrypted or keeps its info in a compressed section.";
    } else if (risk) {
      el.banner.className = risk.level === 'High' ? 'banner alert' : risk.level === 'Medium' ? 'banner notice' : 'banner';
      const strong = document.createElement('strong');
      strong.textContent = `${risk.level} risk.`;
      el.banner.append(strong, ` ${risk.text}`);
      summary = `${risk.level} risk. ${risk.text}`;
    } else {
      el.banner.className = 'banner';
      el.banner.textContent = 'No metadata found. This file looks clean.';
    }
    el.bar.hidden = !anyWhy;

    el.strip.hidden = !hidden.length || !!d.locked;
    el.edit.hidden = !editDefs(d);
    el.editForm.hidden = true;
    el.editMsg.textContent = '';
    el.stripGps.hidden = !((d.kind === 'jpeg' || (d.kind === 'heic' && d.exifTiff !== null)) && d.exif && d.exif.gpsEntry && d.exif.hasGps);
    el.done.textContent = '';

    // Embedded thumbnail: show it, and say if its shape differs from the photo
    el.thumbBox.hidden = !d.thumb;
    el.thumbBox.classList.remove('hot');
    el.thumbNote.textContent = '';
    if (thumbUrl) { URL.revokeObjectURL(thumbUrl); thumbUrl = null; }
    if (d.thumb) {
      thumbUrl = URL.createObjectURL(new Blob([d.thumb], { type: 'image/jpeg' }));
      const compare = () => {
        // min/max ratio ignores rotation, so a sideways thumbnail is not a false alarm
        const ratio = (w, h) => Math.min(w, h) / Math.max(w, h);
        const t = el.thumbImg;
        const p = el.preview;
        const differs = t.naturalWidth && p.naturalWidth &&
          Math.abs(ratio(t.naturalWidth, t.naturalHeight) - ratio(p.naturalWidth, p.naturalHeight)) > 0.02;
        el.thumbNote.textContent = differs
          ? 'The shape differs from the photo, so it was probably cropped. This preview may show what was cut out.'
          : 'This tiny copy is stored inside the file. If the photo was edited, it can show the original.';
        el.thumbBox.classList.toggle('hot', !!differs);
      };
      // The main preview may still be loading, so compare once both images are ready
      el.thumbImg.onload = () => (el.preview.complete ? compare() : el.preview.addEventListener('load', compare, { once: true }));
      el.thumbImg.src = thumbUrl;
    }

    // Text for "Copy all info"
    const parts = [`${file.name} (${d.kind.toUpperCase()}, ${fmtSize(file.size)})`];
    if (summary) parts.push('', summary);
    GROUPS.forEach((g) => {
      const rs = d.rows.filter((r) => r.group === g);
      if (rs.length) parts.push('', blockText(g, rs));
    });
    // Raw XMP, tucked away in a collapsed box
    // It is shown indented and colored, and the Copy button copies the same indented text
    const rawXmp = d.xmp ? d.xmp.raw : '';
    if (rawXmp) {
      d.xmp.pretty = prettyXml(rawXmp);
      parts.push('', 'Raw XMP data', d.xmp.pretty);
    }
    // Extra bytes after the end of a JPEG, shown as text and a hex dump
    d.tailText = d.tailData ? tailReport(d.tailData) : '';
    if (d.tailText) parts.push('', 'Extra data after the image', d.tailText);
    el.tailBox.hidden = !d.tailText;
    el.tailBox.open = false;
    el.tailRaw.textContent = d.tailText;
    allText = parts.join('\n');
    el.copyAll.hidden = !d.rows.length;

    el.xmpBox.hidden = !rawXmp;
    el.xmpBox.open = false;
    el.xmpRaw.textContent = '';
    if (rawXmp) {
      const shown = d.xmp.pretty.length > 60000 ? d.xmp.pretty.slice(0, 60000) + '\n... (shortened)' : d.xmp.pretty;
      el.xmpRaw.append(colorXml(shown));
    }

    el.result.hidden = false;
    el.drop.classList.add('compact');
  };

  const open = async (file) => {
    say('');
    if (!file) return;
    const limit = isVideoName(file.name) ? MAX_VIDEO : MAX;
    if (file.size > limit) return say(`That file is over ${limit / 1048576} MB. Choose a smaller one.`);
    try {
      const b = new Uint8Array(await file.arrayBuffer());
      exifSources = [];
      let d;
      if (b[0] === 0xFF && b[1] === 0xD8) d = readJpeg(b);
      else if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4E && b[3] === 0x47) d = await readPng(b);
      else if (ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 4) === 'WEBP') d = readWebp(b);
      else if (isHeic(b)) d = readHeic(b);
      else {
        const kind = window.UnmaskFormats && window.UnmaskFormats.detect(b, file);
        if (!kind) return say('That file type is not supported yet. Try a photo, video, PDF, Word, Excel, PowerPoint or MP3 file.');
        d = await window.UnmaskFormats.read(kind, b);
      }

      d.file = file;
      d.exifSrc = exifSources;
      current = { file, bytes: b, data: d };
      resetOsint();
      if (previewUrl) { URL.revokeObjectURL(previewUrl); previewUrl = null; }
      // Most browsers (not Safari) cannot show HEIC, so a failed preview falls back to the badge
      const isImage = ['jpeg', 'png', 'webp', 'heic'].includes(d.kind);
      if (isImage) {
        previewUrl = URL.createObjectURL(file);
        el.preview.src = previewUrl;
      } else {
        el.preview.removeAttribute('src');
      }
      el.preview.hidden = !isImage;
      el.badge.hidden = isImage;
      el.badge.textContent = d.kind.toUpperCase();
      render(d, file);
    } catch {
      say('Could not read this file. It may be damaged.');
    }
  };

  // Detached link, so the page's fade-out handler ignores it
  const save = (blob, suffix, forceExt) => {
    const dot = current.file.name.lastIndexOf('.');
    const base = dot > 0 ? current.file.name.slice(0, dot) : current.file.name;
    const ext = forceExt || (dot > 0 ? current.file.name.slice(dot) : '.jpg');
    const a = document.createElement('a');
    const url = URL.createObjectURL(blob);
    a.href = url;
    a.download = `${base}${suffix}${ext}`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return a.download;
  };

  el.strip.addEventListener('click', async () => {
    if (!current) return;
    const { data, bytes } = current;
    try {
      let blob;
      if (data.kind === 'jpeg') blob = stripJpeg(data, bytes);
      else if (data.kind === 'png') blob = stripPng(data, bytes);
      else if (data.kind === 'webp') blob = stripWebp(data, bytes);
      else if (data.kind === 'heic') blob = stripHeic(data, bytes);
      else blob = await window.UnmaskFormats.strip(data, bytes);
      const name = save(blob, '-clean');
      el.done.textContent = `Saved ${name} with all metadata removed. Your original is untouched.${data.note ? ' ' + data.note : ''}`;
    } catch (e) {
      el.done.textContent = '';
      say(e.message || 'Could not clean this file.');
    }
  });

  el.copyAll.addEventListener('click', () => copyText(allText, el.copyAll));

  // The button sits inside the <summary>, so stop it from opening or closing the box
  el.xmpCopy.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (current && current.data.xmp) copyText(current.data.xmp.pretty || current.data.xmp.raw, el.xmpCopy);
  });

  el.tailCopy.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (current && current.data.tailText) copyText(current.data.tailText, el.tailCopy);
  });

  el.thumbSave.addEventListener('click', () => {
    if (!current || !current.data.thumb) return;
    const blob = new Blob([current.data.thumb], { type: 'image/jpeg' });
    const name = save(blob, '-thumbnail', '.jpg');
    el.done.textContent = `Saved ${name}. This is the small copy hidden inside your photo.`;
  });

  el.stripGps.addEventListener('click', () => {
    if (!current) return;
    const fix = current.data.kind === 'heic' ? stripGpsHeic : stripGpsJpeg;
    const name = save(fix(current.data, current.bytes), '-nolocation');
    const extra = [current.data.xmpLoc && 'XMP', current.data.iptcLoc && 'IPTC'].filter(Boolean);
    el.done.textContent = `Saved ${name} with the location removed. Everything else is kept${extra.length ? `, except the extra ${extra.join(' and ')} data, which also held location details` : ''}.${current.data.hasTail ? ' The extra data after the image was kept. Use "Remove all metadata" to cut it.' : ''}`;
  });

  // Edit form: rebuilt for the type of file that is open
  let inputs = {};
  const HINT_JPEG = 'Change a value, or empty it to remove it. Exposure, aperture, ISO and focal length are kept. Altitude and GPS time are removed. Text is saved as plain ASCII. XMP, IPTC and any extra data after the image are removed.';
  const editDefs = (d) => (d.kind === 'jpeg' ? FIELDS : window.UnmaskFormats ? window.UnmaskFormats.editFields(d.kind) : null);

  el.edit.addEventListener('click', () => {
    if (!current) return;
    const d = current.data;
    const defs = editDefs(d);
    if (!defs) return;
    const v = d.kind === 'jpeg' ? (d.exif && d.exif.fields) || {} : d.fields || {};
    el.editFields.textContent = '';
    inputs = {};
    defs.forEach(([key, label, hint]) => {
      const wrap = document.createElement('label');
      wrap.className = 'ef';
      const span = document.createElement('span');
      span.textContent = label;
      const input = document.createElement('input');
      input.type = 'text';
      input.maxLength = 200;
      input.autocomplete = 'off';
      const ph = hint || HINTS[key];
      if (ph) input.placeholder = ph;
      const x = v[key];
      input.value = x === null || x === undefined ? '' : typeof x === 'number' ? x.toFixed(5) : x;
      wrap.append(span, input);
      el.editFields.append(wrap);
      inputs[key] = input;
    });
    el.editHint.textContent = d.kind === 'jpeg' ? HINT_JPEG : window.UnmaskFormats.editHint(d.kind);
    el.editMsg.textContent = '';
    el.editForm.hidden = !el.editForm.hidden;
    if (!el.editForm.hidden) el.editForm.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  });

  el.saveEdit.addEventListener('click', async () => {
    if (!current) return;
    const d = current.data;
    const v = {};
    Object.keys(inputs).forEach((k) => { v[k] = inputs[k].value.trim(); });
    try {
      let blob;
      if (d.kind === 'jpeg') {
        const lat = v.lat === '' ? null : Number(v.lat);
        const lon = v.lon === '' ? null : Number(v.lon);
        if (v.taken && !/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(v.taken)) throw new Error('Taken must look like 2026-09-25 12:55:32.');
        if ((lat === null) !== (lon === null)) throw new Error('Set both latitude and longitude, or leave both empty.');
        if (lat !== null && !(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) throw new Error('Latitude must be -90 to 90 and longitude -180 to 180.');
        v.taken = v.taken.replace(/^(\d{4})-(\d\d)-(\d\d)/, '$1:$2:$3');
        v.lat = lat;
        v.lon = lon;
        const ex = d.exif;
        blob = rebuildJpeg(current.bytes, d.info, DROP_ALL, makeExif(v, (ex && ex.raw) || {}, ex ? ex.orientation : 1));
      } else {
        blob = await window.UnmaskFormats.edit(d, current.bytes, v);
      }
      el.editMsg.textContent = '';
      const name = save(blob, '-edited');
      el.done.textContent = `Saved ${name} with your changes. Your original is untouched.`;
    } catch (e) {
      el.editMsg.textContent = e.message || 'Could not save the changes.';
    }
  });

  // ---------- Investigator tools (hidden until opened) ----------

  const N_MAIN = {
    0x0100: 'ImageWidth', 0x0101: 'ImageHeight', 0x0103: 'Compression', 0x010E: 'ImageDescription', 0x010F: 'Make', 0x0110: 'Model',
    0x0112: 'Orientation', 0x011A: 'XResolution', 0x011B: 'YResolution', 0x0128: 'ResolutionUnit', 0x0131: 'Software',
    0x0132: 'ModifyDate', 0x013B: 'Artist', 0x0201: 'ThumbnailOffset', 0x0202: 'ThumbnailLength', 0x0213: 'YCbCrPositioning',
    0x8298: 'Copyright', 0x829A: 'ExposureTime', 0x829D: 'FNumber', 0x8822: 'ExposureProgram', 0x8827: 'ISO', 0x8830: 'SensitivityType',
    0x9000: 'ExifVersion', 0x9003: 'DateTimeOriginal', 0x9004: 'CreateDate', 0x9010: 'OffsetTime', 0x9011: 'OffsetTimeOriginal',
    0x9012: 'OffsetTimeDigitized', 0x9101: 'ComponentsConfiguration', 0x9201: 'ShutterSpeedValue', 0x9202: 'ApertureValue',
    0x9203: 'BrightnessValue', 0x9204: 'ExposureCompensation', 0x9205: 'MaxApertureValue', 0x9207: 'MeteringMode', 0x9208: 'LightSource',
    0x9209: 'Flash', 0x920A: 'FocalLength', 0x927C: 'MakerNote', 0x9286: 'UserComment', 0x9290: 'SubSecTime',
    0x9291: 'SubSecTimeOriginal', 0x9292: 'SubSecTimeDigitized', 0xA000: 'FlashpixVersion', 0xA001: 'ColorSpace',
    0xA002: 'PixelXDimension', 0xA003: 'PixelYDimension', 0xA217: 'SensingMethod', 0xA300: 'FileSource', 0xA301: 'SceneType',
    0xA401: 'CustomRendered', 0xA402: 'ExposureMode', 0xA403: 'WhiteBalance', 0xA404: 'DigitalZoomRatio', 0xA405: 'FocalLengthIn35mm',
    0xA406: 'SceneCaptureType', 0xA420: 'ImageUniqueID', 0xA431: 'BodySerialNumber', 0xA432: 'LensSpecification', 0xA433: 'LensMake',
    0xA434: 'LensModel', 0xA435: 'LensSerialNumber', 0xA460: 'CompositeImage',
    0x013C: 'HostComputer', 0x9206: 'SubjectDistance', 0x9214: 'SubjectArea', 0xA407: 'GainControl', 0xA408: 'Contrast',
    0xA409: 'Saturation', 0xA40A: 'Sharpness', 0xA40C: 'SubjectDistanceRange', 0xA430: 'CameraOwnerName', 0xA500: 'Gamma'
  };
  const N_GPS = {
    0x00: 'GPSVersionID', 0x01: 'GPSLatitudeRef', 0x02: 'GPSLatitude', 0x03: 'GPSLongitudeRef', 0x04: 'GPSLongitude',
    0x05: 'GPSAltitudeRef', 0x06: 'GPSAltitude', 0x07: 'GPSTimeStamp', 0x08: 'GPSSatellites', 0x09: 'GPSStatus',
    0x0A: 'GPSMeasureMode', 0x0B: 'GPSDOP', 0x0C: 'GPSSpeedRef', 0x0D: 'GPSSpeed', 0x0E: 'GPSTrackRef', 0x0F: 'GPSTrack',
    0x10: 'GPSImgDirectionRef', 0x11: 'GPSImgDirection', 0x12: 'GPSMapDatum', 0x1B: 'GPSProcessingMethod',
    0x1C: 'GPSAreaInformation', 0x1D: 'GPSDateStamp', 0x1E: 'GPSDifferential', 0x1F: 'GPSHPositioningError'
  };
  const POINTERS = [0x8769, 0x8825, 0xA005];

  const hx4 = (n) => '0x' + n.toString(16).toUpperCase().padStart(4, '0');
  const fnum = (v) => (Number.isInteger(v) ? String(v) : String(Number(v.toFixed(6))));
  const pad2 = (n) => String(n).padStart(2, '0');

  const tagValue = (dv, tiff, le, e) => {
    if (!TYPE_SIZE[e.type]) return `(unknown type ${e.type})`;
    const bytesType = e.type === 1 || e.type === 7;
    if (bytesType && e.count > 32) return `${e.count} bytes`;
    const v = readVal(dv, tiff, le, e);
    if (v === null || v === undefined) return e.count > 4096 ? `${e.count} values` : '(unreadable)';
    if (typeof v === 'string') return v || '(empty)';
    const arr = Array.isArray(v) ? v : [v];
    if (bytesType && arr.length >= 4 && arr.every((x) => x >= 32 && x < 127)) return String.fromCharCode(...arr);
    if (bytesType) return arr.map((x) => x.toString(16).padStart(2, '0')).join(' ');
    return arr.slice(0, 16).map(fnum).join(', ') + (arr.length > 16 ? ` ... (${arr.length} values)` : '');
  };

  // Every entry in every EXIF block, including the ones this tool has no name for
  const dumpExif = ({ dv, tiff }, prefix) => {
    const le = dv.getUint16(tiff) === 0x4949;
    const out = [];
    const walk = (off, label, names) => {
      if (!off) return null;
      const ifd = readIfd(dv, tiff, off, le);
      Object.keys(ifd.tags).map(Number).sort((a, b) => a - b).forEach((t) => {
        if (names !== N_GPS && POINTERS.includes(t)) return;
        let value = tagValue(dv, tiff, le, ifd.tags[t]);
        if (t === 0x829A && names === N_MAIN && Number(value) > 0) {
          const x = Number(value);
          value = x < 1 ? `1/${Math.round(1 / x)} s` : `${fnum(x)} s`;
        }
        out.push({ source: prefix + label, tag: hx4(t), name: names[t] || 'Unknown tag', value });
      });
      return ifd;
    };
    const i0 = walk(dv.getUint32(tiff + 4, le), 'IFD0', N_MAIN);
    if (!i0) return out;
    const rv = (ifd, t) => (ifd && ifd.tags[t] ? readVal(dv, tiff, le, ifd.tags[t]) : null);
    const ex = walk(rv(i0, 0x8769), 'Exif', N_MAIN);
    walk(rv(ex, 0xA005), 'Interop', N_MAIN);
    walk(rv(i0, 0x8825), 'GPS', N_GPS);
    if (i0.next) walk(i0.next, 'IFD1', N_MAIN);
    return out;
  };

  // MD5 is not in the browser, so it is written out here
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
    let a0 = 0x67452301, b0 = 0xefcdab89 | 0, c0 = 0x98badcfe | 0, d0 = 0x10325476;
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

  const hashAll = async (bytes) => {
    const hex = (buf) => [...new Uint8Array(buf)].map((x) => x.toString(16).padStart(2, '0')).join('');
    const out = {};
    out.MD5 = bytes.length <= 100 * 1048576 ? md5sum(bytes) : 'Skipped (file is over 100 MB)';
    if (window.crypto && crypto.subtle) {
      out['SHA-1'] = hex(await crypto.subtle.digest('SHA-1', bytes));
      out['SHA-256'] = hex(await crypto.subtle.digest('SHA-256', bytes));
    } else {
      out['SHA-1'] = out['SHA-256'] = 'Needs a secure (https) page';
    }
    return out;
  };

  // "2024-05-01 10:00:00" or "2024:05:01 10:00:00" as milliseconds, read as UTC
  const parseStamp = (s) => {
    const m = /^(\d{4})[-:](\d\d)[-:](\d\d)[ T](\d\d):(\d\d)(?::(\d\d))?/.exec(s || '');
    return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)) : NaN;
  };
  const fmtLocal = (t) => {
    const x = new Date(t);
    return `${x.getFullYear()}-${pad2(x.getMonth() + 1)}-${pad2(x.getDate())} ${pad2(x.getHours())}:${pad2(x.getMinutes())}:${pad2(x.getSeconds())}`;
  };
  const fmtOffset = (min) => `${min < 0 ? '-' : '+'}${pad2(Math.floor(Math.abs(min) / 60))}:${pad2(Math.abs(min) % 60)}`;

  const buildStamps = (d, file, tags) => {
    const find = (src, tag) => (tags.find((t) => t.source === src && t.tag === tag) || {}).value;
    const stamps = [];
    const add = (label, value, note) => {
      if (value && !stamps.some((s) => s.label === label && s.value === value)) stamps.push({ label, value, note: note || '' });
    };

    add('Taken', exifDate(find('Exif', '0x9003')), 'Camera clock, local time');
    add('Digitized', exifDate(find('Exif', '0x9004')), 'When the image file was made');
    add('Modified', exifDate(find('IFD0', '0x0132')), 'Last edit or save');
    const offset = find('Exif', '0x9011') || find('Exif', '0x9010');
    if (offset && /^[+-]\d\d:\d\d$/.test(offset)) add('Clock offset', offset, 'Time zone the camera clock was set to');

    const gt = find('GPS', '0x0007');
    const gd = find('GPS', '0x001D');
    if (gt && gd) {
      const [h, m, sec] = gt.split(', ').map(Number);
      if ([h, m, sec].every(Number.isFinite)) add('GPS time (UTC)', `${gd.replace(/:/g, '-')} ${pad2(h)}:${pad2(m)}:${pad2(Math.floor(sec))}`, 'From satellites, so hard to change by accident');
    }

    // Dates from other formats, and from XMP or IPTC inside photos
    const hasExif = d.exifSrc && d.exifSrc.length;
    d.rows.forEach((r) => {
      if (!/^\d{4}-\d\d-\d\d/.test(r.value) || r.info) return;
      if (!hasExif || /\((XMP|IPTC|maker note)\)$/.test(r.label)) { add(r.label, r.value, ''); return; }
      if (r.group === 'Dates' && !stamps.some((s) => parseStamp(s.value) === parseStamp(r.value))) add(`${r.label} (XMP)`, r.value, 'Stored in the XMP data');
    });
    if (file.lastModified) {
      // Shown in UTC so it lines up with the other dates; the local time is in the note
      const lm = file.lastModified;
      const utc = new Date(lm).toISOString().slice(0, 19).replace('T', ' ');
      add('File last modified', `${utc} UTC`, `Your computer shows ${fmtLocal(lm)} (UTC${fmtOffset(-new Date(lm).getTimezoneOffset())}). Not stored inside the file.`);
    }

    const checks = [];
    const at = (label) => { const s = stamps.find((x) => x.label === label); return s ? parseStamp(s.value) : NaN; };
    const taken = at('Taken'), mod = at('Modified'), gps = at('GPS time (UTC)');
    const created = at('Created') || NaN;
    if (mod - taken > 60000) checks.push('Modified after it was taken, so it was edited or saved again.');
    if (created - at('Modified') > 60000) checks.push('Created after it was last modified. One of the dates may have been changed.');
    if (taken > Date.now() + 86400000) checks.push('The taken date is in the future.');
    if (taken && gps) {
      const diff = Math.round((taken - gps) / 60000 / 15) * 15;
      if (Math.abs(diff) <= 14 * 60) {
        checks.push(`Camera clock minus GPS time is ${fmtOffset(diff)}, so it was set to UTC${fmtOffset(diff)}.`);
        if (offset && /^[+-]\d\d:\d\d$/.test(offset)) {
          const m = /^([+-])(\d\d):(\d\d)$/.exec(offset);
          const tagged = (m[1] === '-' ? -1 : 1) * (+m[2] * 60 + +m[3]);
          if (tagged !== diff) checks.push(`The file says UTC${offset}, but GPS time points to UTC${fmtOffset(diff)}.`);
        }
      }
    }
    return { stamps, checks };
  };

  let osint = null;

  const resetOsint = () => {
    osint = null;
    if (!el.osint) return;
    el.osint.hidden = true;
    el.osintBtn.setAttribute('aria-expanded', 'false');
    el.osintLabel.textContent = 'Investigator tools';
  };

  const rowEl = (label, value, note) => {
    const row = document.createElement('div');
    row.className = 'mrow';
    const dt = document.createElement('dt');
    dt.textContent = label;
    const dd = document.createElement('dd');
    dd.textContent = value;
    if (note) {
      const small = document.createElement('small');
      small.textContent = note;
      dd.append(small);
    }
    row.append(dt, dd);
    return row;
  };

  const buildOsint = () => {
    const { file, bytes, data: d } = current;
    const tags = [];
    if (d.exifSrc && d.exifSrc.length) {
      d.exifSrc.forEach((s, i) => { try { tags.push(...dumpExif(s, i ? `#${i + 1} ` : '')); } catch {} });
      d.rows.forEach((r) => {
        if (isNote(r)) return;
        const m = /\((XMP|IPTC|maker note)\)$/.exec(r.label);
        if (m || !['Camera', 'Photo', 'Location'].includes(r.group)) {
          tags.push({ source: m ? m[1] : 'XMP/IPTC', tag: '', name: r.label.replace(/\s*\((XMP|IPTC|maker note)\)$/, ''), value: r.value });
        }
      });
    } else {
      d.rows.forEach((r) => { if (!isNote(r)) tags.push({ source: r.group, tag: '', name: r.label, value: r.value }); });
    }

    const { stamps, checks } = buildStamps(d, file, tags);
    osint = { tags, stamps, checks, hashes: null };

    el.stampList.textContent = '';
    stamps.forEach((s) => el.stampList.append(rowEl(s.label, s.value, s.note)));
    if (!stamps.length) el.stampList.append(rowEl('Dates', 'None found in this file'));
    el.stampChecks.textContent = '';
    (checks.length ? checks : ['No date problems found. This does not prove the dates are genuine.']).forEach((c) => {
      const li = document.createElement('li');
      li.textContent = c;
      if (!checks.length) li.className = 'ok';
      el.stampChecks.append(li);
    });

    el.tagTable.textContent = '';
    tags.forEach((t) => {
      const row = document.createElement('div');
      row.className = 'trow';
      row.dataset.q = `${t.source} ${t.tag} ${t.name} ${t.value}`.toLowerCase();
      const tn = document.createElement('div');
      tn.className = 'tn';
      tn.textContent = t.name;
      const small = document.createElement('small');
      small.textContent = [t.source, t.tag].filter(Boolean).join(' · ');
      tn.append(small);
      const tv = document.createElement('div');
      tv.className = 'tv';
      tv.textContent = t.value;
      row.append(tn, tv);
      el.tagTable.append(row);
    });
    if (!tags.length) {
      const none = document.createElement('p');
      none.className = 'tagempty';
      none.textContent = 'No tags found in this file.';
      el.tagTable.append(none);
    }
    el.tagCount.textContent = `(${tags.length})`;
    el.tagFilter.value = '';

    el.hashList.textContent = '';
    el.hashList.append(rowEl('Size', `${bytes.length.toLocaleString('en-US')} bytes`));
    const holders = {};
    ['MD5', 'SHA-1', 'SHA-256'].forEach((k) => {
      const row = rowEl(k, 'Calculating...');
      holders[k] = row.querySelector('dd');
      el.hashList.append(row);
    });
    osint.ready = hashAll(bytes).then((h) => {
      osint.hashes = h;
      Object.keys(holders).forEach((k) => { holders[k].textContent = h[k]; });
    }).catch(() => {
      osint.hashes = {};
      Object.values(holders).forEach((dd) => { dd.textContent = 'Could not calculate'; });
    });
  };

  const reportObject = () => {
    const { file, bytes, data: d } = current;
    const metadata = {};
    d.rows.forEach((r) => { (metadata[r.group] = metadata[r.group] || []).push({ label: r.label, value: r.value }); });
    return {
      tool: 'Unmask metadata viewer',
      analyzedAt: new Date().toISOString(),
      file: { name: file.name, type: d.kind, sizeBytes: bytes.length, lastModified: file.lastModified ? new Date(file.lastModified).toISOString() : null },
      hashes: osint.hashes || {},
      metadata,
      timestamps: osint.stamps,
      checks: osint.checks,
      tags: osint.tags,
      rawXmp: (d.xmp && d.xmp.pretty) || null,
      extraData: d.tailText || null
    };
  };

  const reportText = (o) => {
    const lines = ['Unmask report', `Analyzed: ${o.analyzedAt}`, '',
      blockText('File', [{ label: 'Name', value: o.file.name }, { label: 'Type', value: o.file.type.toUpperCase() }, { label: 'Size', value: `${o.file.sizeBytes} bytes` },
        ...Object.entries(o.hashes).map(([label, value]) => ({ label, value }))])];
    Object.entries(o.metadata).forEach(([g, rows]) => lines.push('', blockText(g, rows)));
    if (o.timestamps.length) lines.push('', blockText('Timestamps', o.timestamps));
    if (o.checks.length) lines.push('', 'Checks', ...o.checks.map((c) => `- ${c}`));
    if (o.tags.length) lines.push('', `All tags (${o.tags.length})`, ...o.tags.map((t) => `[${[t.source, t.tag].filter(Boolean).join(' ')}] ${t.name}: ${String(t.value).replace(/\s*\n\s*/g, ' ')}`));
    if (o.rawXmp) lines.push('', 'Raw XMP data', o.rawXmp);
    if (o.extraData) lines.push('', 'Extra data after the image', o.extraData);
    return lines.join('\n');
  };

  if (el.osintBtn) {
    el.osintBtn.addEventListener('click', () => {
      if (!current) return;
      const show = el.osint.hidden;
      el.osint.hidden = !show;
      el.osintBtn.setAttribute('aria-expanded', String(show));
      el.osintLabel.textContent = show ? 'Hide investigator tools' : 'Investigator tools';
      if (!show) return;
      if (!osint) buildOsint();
      el.osint.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });

    el.tagFilter.addEventListener('input', () => {
      const q = el.tagFilter.value.trim().toLowerCase();
      el.tagTable.querySelectorAll('.trow').forEach((r) => { r.hidden = !!q && !r.dataset.q.includes(q); });
    });

    el.hashCopy.addEventListener('click', async () => {
      if (!osint) return;
      await osint.ready;
      copyText(blockText('File hashes', Object.entries(osint.hashes).map(([label, value]) => ({ label, value }))), el.hashCopy);
    });

    el.repCopy.addEventListener('click', async () => {
      if (!osint) return;
      await osint.ready;
      copyText(reportText(reportObject()), el.repCopy);
    });

    el.repJson.addEventListener('click', async () => {
      if (!osint) return;
      await osint.ready;
      const dot = current.file.name.lastIndexOf('.');
      const base = dot > 0 ? current.file.name.slice(0, dot) : current.file.name;
      const a = document.createElement('a');
      const url = URL.createObjectURL(new Blob([JSON.stringify(reportObject(), null, 2)], { type: 'application/json' }));
      a.href = url;
      a.download = `${base}-report.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
  }

  el.another.addEventListener('click', () => {
    el.file.value = '';
    el.result.hidden = true;
    el.drop.classList.remove('compact');
    current = null;
    say('');
    el.drop.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });

  el.preview.addEventListener('error', () => {
    if (!current || !el.preview.getAttribute('src')) return;
    el.preview.hidden = true;
    el.badge.hidden = false;
  });

  el.file.addEventListener('change', () => open(el.file.files[0]));

  ['dragenter', 'dragover'].forEach((t) => el.drop.addEventListener(t, (e) => { e.preventDefault(); el.drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach((t) => el.drop.addEventListener(t, () => el.drop.classList.remove('over')));
  el.drop.addEventListener('drop', (e) => { e.preventDefault(); open(e.dataTransfer.files[0]); });

  // A missed drop shouldn't navigate away to the photo
  window.addEventListener('dragover', (e) => e.preventDefault());
  window.addEventListener('drop', (e) => e.preventDefault());

  el.explain.addEventListener('click', () => {
    const on = el.cards.classList.toggle('explain');
    el.explain.setAttribute('aria-pressed', String(on));
    el.explain.textContent = on ? 'Hide explanations' : 'Explain fields';
  });

  // Paste an image (a screenshot or a copied photo) straight from the clipboard
  window.addEventListener('paste', (e) => {
    const f = e.clipboardData && e.clipboardData.files && e.clipboardData.files[0];
    if (!f) return;
    e.preventDefault();
    open(f);
  });

  // Lets formats.js clean the photos inside Office files and read XMP inside videos
  window.UnmaskImages = { readJpeg, stripJpeg, readXmp, tailReport };
})();
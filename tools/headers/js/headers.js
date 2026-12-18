(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);

  const el = {
    form: $('form'),
    raw: $('raw'),
    emlFile: $('emlFile'),
    msg: $('msg'),
    result: $('result'),
    verdict: $('verdict'),
    finds: $('finds'),
    authList: $('authList'),
    idList: $('idList'),
    hopsNote: $('hopsNote'),
    hopsList: $('hopsList'),
    hopsEmpty: $('hopsEmpty'),
    allBox: $('allBox'),
    hdrCount: $('hdrCount'),
    copyRaw: $('copyRaw'),
    allList: $('allList'),
    copySummary: $('copySummary'),
    clear: $('clear'),
  };

  const EXAMPLES = {
    clean: [
      'Delivered-To: alex@example.org',
      'Return-Path: <bounce+104@billing.acme.example>',
      'Received: by 2002:a05:6402:188a:b0:5c2:1a11:901 with SMTP id x10csp1842100edd;',
      '        Tue, 15 Oct 2026 09:14:22 -0700 (PDT)',
      'Received: from mail-sor-f41.acme.example (mail-sor-f41.acme.example [198.51.100.41])',
      '        by mx.example.org with ESMTPS id q12-20020a170902d50c.204',
      '        (version=TLS1_3 cipher=TLS_AES_256_GCM_SHA384);',
      '        Tue, 15 Oct 2026 09:14:20 -0700 (PDT)',
      'Received: from app01.internal.acme.example ([10.24.1.18])',
      '        by mail-sor-f41.acme.example with ESMTPSA id k41sm92011;',
      '        Tue, 15 Oct 2026 09:14:18 -0700 (PDT)',
      'Authentication-Results: mx.example.org;',
      '        dkim=pass header.i=@billing.acme.example header.s=s2026;',
      '        spf=pass (mx.example.org: domain of bounce+104@billing.acme.example designates 198.51.100.41 as permitted sender) smtp.mailfrom=bounce+104@billing.acme.example;',
      '        dmarc=pass (p=REJECT sp=REJECT) header.from=billing.acme.example',
      'From: "Acme Billing" <receipts@billing.acme.example>',
      'To: alex@example.org',
      'Subject: Your October invoice is ready',
      'Date: Tue, 15 Oct 2026 09:14:17 -0700',
      'Message-ID: <inv-994812@billing.acme.example>',
    ].join('\n'),

    spoof: [
      'Delivered-To: alex@example.org',
      'Return-Path: <mailer@promo-blast-99.example>',
      'Received: from unknown-vps.host.example ([203.0.113.77])',
      '        by mx.example.org with SMTP id a9-20020a05600c4509;',
      '        Wed, 16 Oct 2026 14:22:09 -0700 (PDT)',
      'Received: from localhost (localhost [127.0.0.1])',
      '        by unknown-vps.host.example with ESMTP id 88412A;',
      '        Wed, 16 Oct 2026 14:25:40 -0700 (PDT)',
      'Authentication-Results: mx.example.org;',
      '        dkim=fail (signature verification failed) header.d=paypal.example;',
      '        spf=fail (mx.example.org: domain of paypal.example does not designate 203.0.113.77 as permitted sender) smtp.mailfrom=mailer@promo-blast-99.example;',
      '        dmarc=fail (p=REJECT) header.from=paypal.example',
      'From: "PayPal Security" <service@paypal.example>',
      'Reply-To: <verify-account@support-desk-91.example>',
      'To: alex@example.org',
      'Subject: Urgent: Your account has been limited',
      'Date: Wed, 16 Oct 2026 14:22:01 -0700',
      'Message-ID: <84719284@promo-blast-99.example>',
    ].join('\n'),

    replyto: [
      'Delivered-To: alex@example.org',
      'Return-Path: <user84920@webmail-free.example>',
      'Received: from out04.webmail-free.example (out04.webmail-free.example [192.0.2.88])',
      '        by mx.example.org with ESMTPS id m22-901283;',
      '        Thu, 17 Oct 2026 11:05:31 -0700 (PDT)',
      'Authentication-Results: mx.example.org;',
      '        dkim=pass header.d=webmail-free.example;',
      '        spf=pass smtp.mailfrom=user84920@webmail-free.example;',
      '        dmarc=pass (p=NONE) header.from=webmail-free.example',
      'From: "ceo@company.example" <user84920@webmail-free.example>',
      'Reply-To: "Executive Desk" <urgent-wire@external-drop.example>',
      'To: alex@example.org',
      'Subject: Quick favor before 2pm',
      'Date: Thu, 17 Oct 2026 11:05:29 -0700',
      'Message-ID: <msg-71829@webmail-free.example>',
    ].join('\n'),
  };

  let lastSummaryText = '';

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

  // Unfold RFC 5322 headers; stop at first blank line once headers have started
  const parseHeaders = (text) => {
    const lines = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
    const headers = [];
    let started = false;

    for (const line of lines) {
      if (!line.trim()) {
        if (started) break;
        continue;
      }
      if (/^[ \t]+/.test(line) && headers.length > 0) {
        headers[headers.length - 1].value += ' ' + line.trim();
        continue;
      }
      const idx = line.indexOf(':');
      if (idx > 0 && /^[!#$%&'*+\-.0-9A-Z^_`a-z|~]+$/.test(line.slice(0, idx).trim())) {
        started = true;
        headers.push({
          name: line.slice(0, idx).trim(),
          lower: line.slice(0, idx).trim().toLowerCase(),
          value: line.slice(idx + 1).trim(),
        });
      }
    }
    return headers;
  };

  const getFirst = (headers, name) => {
    const h = headers.find((x) => x.lower === name);
    return h ? h.value : '';
  };

  const getAll = (headers, name) => headers.filter((x) => x.lower === name).map((x) => x.value);

  const parseAddress = (raw) => {
    if (!raw) return null;
    const angle = raw.match(/^(.*?)\s*<([^<>@\s]+@[^<>@\s]+)>/);
    let display = '';
    let email = '';
    if (angle) {
      display = angle[1].trim().replace(/^["']|["']$/g, '').trim();
      email = angle[2].trim().toLowerCase();
    } else {
      const plain = raw.match(/([^\s<>,"']+@[^\s<>,"']+)/);
      if (!plain) return { raw, display: '', email: '', domain: '' };
      email = plain[1].trim().toLowerCase();
    }
    const at = email.lastIndexOf('@');
    const domain = at !== -1 ? email.slice(at + 1).replace(/[>)\]]+$/, '') : '';
    return { raw, display, email, domain };
  };

  const parseMessageIdDomain = (raw) => {
    if (!raw) return '';
    const m = raw.match(/@([^>\s]+)/);
    return m ? m[1].toLowerCase() : '';
  };

  const parseAuthResults = (headers) => {
    const results = {
      spf: null,
      dkim: null,
      dmarc: null,
      arc: null,
    };

    const blocks = [
      ...getAll(headers, 'authentication-results'),
      ...getAll(headers, 'arc-authentication-results'),
    ];

    for (const block of blocks) {
      for (const mech of ['spf', 'dkim', 'dmarc', 'arc']) {
        if (results[mech]) continue;
        const re = new RegExp(`(?:^|[;\\s])${mech}=([a-z0-9_-]+)(?:\\s*\\(([^)]*)\\))?([^;]*)`, 'i');
        const m = block.match(re);
        if (m) {
          results[mech] = {
            status: m[1].toLowerCase(),
            note: (m[2] || '').trim(),
            extra: (m[3] || '').trim(),
          };
        }
      }
    }

    if (!results.spf) {
      const recSpf = getFirst(headers, 'received-spf');
      if (recSpf) {
        const m = recSpf.match(/^([a-z0-9_-]+)(?:\s*\(([^)]*)\))?/i);
        if (m) {
          results.spf = {
            status: m[1].toLowerCase(),
            note: (m[2] || '').trim(),
            extra: '',
          };
        }
      }
    }

    return results;
  };

  const authClass = (status) => {
    if (!status) return 'muted';
    if (status === 'pass' || status === 'bestguesspass') return 'ok';
    if (status === 'fail' || status === 'hardfail' || status === 'permerror') return 'bad';
    if (status === 'softfail' || status === 'neutral' || status === 'temperror' || status === 'policy') return 'warn';
    return 'muted';
  };

  const parseReceived = (rawList) => {
    // Received headers are top-down (newest first); reverse to show origin -> inbox
    const ordered = [...rawList].reverse();
    const hops = ordered.map((raw, i) => {
      const semi = raw.lastIndexOf(';');
      const body = semi !== -1 ? raw.slice(0, semi).trim() : raw;
      const dateStr = semi !== -1 ? raw.slice(semi + 1).trim() : '';
      const ts = dateStr ? Date.parse(dateStr.replace(/\([A-Z]{2,5}\)\s*$/, '').trim()) : NaN;

      const fromMatch = body.match(/\bfrom\s+(.+?)(?=\s+\b(?:by|with|via|id|for)\b|$)/i);
      const byMatch = body.match(/\bby\s+(.+?)(?=\s+\b(?:with|via|id|for|from)\b|$)/i);
      const withMatch = body.match(/\bwith\s+([A-Za-z0-9_-]+)/i);
      const tlsMatch = body.match(/\b(TLSv?[0-9._]+|version=TLS[0-9_]+)/i);
      const ipMatch = body.match(/\[((?:\d{1,3}\.){3}\d{1,3}|[0-9a-fA-F:]+:[0-9a-fA-F:]+)\]/);

      const proto = withMatch ? withMatch[1].toUpperCase() : '';
      const internal = !fromMatch;
      const encrypted = /TLS|SSL|SMTPS/i.test(proto) || Boolean(tlsMatch);

      return {
        index: i + 1,
        from: fromMatch ? fromMatch[1].trim() : 'Local delivery',
        by: byMatch ? byMatch[1].trim() : 'Unknown',
        proto: proto || 'SMTP',
        tls: tlsMatch ? tlsMatch[1].replace(/^version=/i, '') : '',
        internal,
        encrypted,
        ip: ipMatch ? ipMatch[1] : '',
        dateStr,
        ts: Number.isFinite(ts) ? ts : null,
        deltaMs: null,
      };
    });

    for (let i = 1; i < hops.length; i++) {
      if (hops[i].ts !== null && hops[i - 1].ts !== null) {
        hops[i].deltaMs = hops[i].ts - hops[i - 1].ts;
      }
    }
    return hops;
  };

  const formatDelta = (ms) => {
    if (ms === null) return null;
    const neg = ms < 0;
    const abs = Math.abs(Math.round(ms / 1000));
    if (abs < 60) return { text: `${neg ? '-' : '+'}${abs}s`, kind: neg && abs > 5 ? 'skew' : 'normal' };
    const mins = Math.floor(abs / 60);
    const secs = abs % 60;
    if (mins < 60) {
      return {
        text: `${neg ? '-' : '+'}${mins}m ${secs}s`,
        kind: neg ? 'skew' : mins >= 10 ? 'slow' : 'normal',
      };
    }
    const hrs = Math.floor(mins / 60);
    const remM = mins % 60;
    return {
      text: `${neg ? '-' : '+'}${hrs}h ${remM}m`,
      kind: neg ? 'skew' : 'slow',
    };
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

  const addRow = (dl, label, valueNodeOrText, flagged = false) => {
    const row = document.createElement('div');
    row.className = flagged ? 'mrow flag' : 'mrow';
    const dt = document.createElement('dt');
    dt.textContent = label;
    const dd = document.createElement('dd');
    if (typeof valueNodeOrText === 'string') dd.textContent = valueNodeOrText;
    else dd.appendChild(valueNodeOrText);
    row.append(dt, dd);
    dl.appendChild(row);
  };

  const analyze = (rawText) => {
    const headers = parseHeaders(rawText);
    if (headers.length === 0) {
      el.msg.textContent = 'No valid email headers found. Paste raw headers (lines like "From: ..." or "Received: ...").';
      el.result.hidden = true;
      return;
    }

    el.msg.textContent = '';
    el.finds.textContent = '';
    el.authList.textContent = '';
    el.idList.textContent = '';
    el.hopsList.textContent = '';
    el.allList.textContent = '';

    const auth = parseAuthResults(headers);
    const fromAddr = parseAddress(getFirst(headers, 'from'));
    const replyToAddr = parseAddress(getFirst(headers, 'reply-to'));
    const returnPathAddr = parseAddress(getFirst(headers, 'return-path'));
    const toVal = getFirst(headers, 'to');
    const subjectVal = getFirst(headers, 'subject');
    const dateVal = getFirst(headers, 'date');
    const msgIdVal = getFirst(headers, 'message-id');
    const msgIdDomain = parseMessageIdDomain(msgIdVal);
    const origIp = getFirst(headers, 'x-originating-ip');
    const hops = parseReceived(getAll(headers, 'received'));

    let dangerCount = 0;
    let warnCount = 0;

    // 1. Auth findings
    for (const [key, label] of [['spf', 'SPF'], ['dkim', 'DKIM'], ['dmarc', 'DMARC']]) {
      const r = auth[key];
      if (!r) {
        warnCount++;
        addFind('warn', `${label} check missing`, `No ${label} result was recorded in Authentication-Results.`);
      } else if (r.status === 'fail' || r.status === 'hardfail' || r.status === 'permerror') {
        dangerCount++;
        addFind('danger', `${label} failed (${r.status})`, r.note || `The sender failed ${label} verification.`);
      } else if (r.status === 'softfail' || r.status === 'temperror' || r.status === 'neutral') {
        warnCount++;
        addFind('warn', `${label} returned ${r.status}`, r.note || `${label} did not cleanly pass.`);
      }
    }

    // 2. Identity & spoofing findings
    if (fromAddr && fromAddr.display && /@/.test(fromAddr.display) && !fromAddr.display.toLowerCase().includes(fromAddr.domain)) {
      dangerCount++;
      addFind('danger', 'Email address hidden in display name', `The display name "${fromAddr.display}" looks like an email address, while the actual sender is ${fromAddr.email}.`);
    }

    const isAligned = (a, b) => a === b || a.endsWith('.' + b) || b.endsWith('.' + a);
    const dmarcPassed = Boolean(auth.dmarc && auth.dmarc.status === 'pass');

    if (fromAddr && replyToAddr && replyToAddr.domain && fromAddr.domain && !isAligned(replyToAddr.domain, fromAddr.domain)) {
      warnCount++;
      addFind('warn', 'Reply-To goes to a different domain', `Replies go to ${replyToAddr.email}, not ${fromAddr.domain}.`);
    }

    if (fromAddr && returnPathAddr && returnPathAddr.domain && fromAddr.domain && !isAligned(returnPathAddr.domain, fromAddr.domain)) {
      if (!dmarcPassed) {
        warnCount++;
        addFind('warn', 'Return-Path differs from From domain', `Bounce address is ${returnPathAddr.email} while From is ${fromAddr.email}.`);
      }
    }

    if (hops.some((h) => !h.internal && !h.encrypted)) {
      warnCount++;
      addFind('warn', 'Unencrypted hop detected', 'At least one external relay hop did not report TLS/SSL encryption.');
    }

    if (hops.some((h) => h.deltaMs !== null && h.deltaMs < -5000)) {
      warnCount++;
      addFind('warn', 'Clock skew between hops', 'A server timestamp went backwards, which can indicate misconfigured clocks or a forged Received header.');
    }

    if (dangerCount === 0 && warnCount === 0) {
      addFind('ok', 'No spoofing clues found', 'SPF, DKIM, and DMARC passed and the sender domains align.');
    }

    // Verdict banner
    if (dangerCount > 0) {
      el.verdict.className = 'banner alert';
      el.verdict.innerHTML = `<strong>Warning</strong> &mdash; ${dangerCount} high-risk issue${dangerCount > 1 ? 's' : ''} found in these headers.`;
    } else if (warnCount > 0) {
      el.verdict.className = 'banner notice';
      el.verdict.innerHTML = `<strong>Caution</strong> &mdash; ${warnCount} item${warnCount > 1 ? 's' : ''} worth checking.`;
    } else {
      el.verdict.className = 'banner';
      el.verdict.innerHTML = '<strong>Looks clean</strong> &mdash; authentication passed with no red flags.';
    }

    // Auth card
    for (const [key, label] of [['spf', 'SPF'], ['dkim', 'DKIM'], ['dmarc', 'DMARC'], ['arc', 'ARC']]) {
      const r = auth[key];
      const wrap = document.createElement('span');
      const tag = document.createElement('span');
      const st = r ? r.status : 'missing';
      tag.className = `tag ${authClass(r ? r.status : '')}`;
      tag.textContent = st;
      wrap.appendChild(tag);
      if (r && (r.note || r.extra)) {
        const det = document.createElement('span');
        det.className = 'auth-detail';
        det.textContent = [r.note, r.extra].filter(Boolean).join(' · ');
        wrap.appendChild(det);
      }
      addRow(el.authList, label, wrap);
    }

    // Identity card
    if (fromAddr) addRow(el.idList, 'From', fromAddr.raw);
    if (replyToAddr) addRow(el.idList, 'Reply-To', replyToAddr.raw, Boolean(fromAddr && !isAligned(replyToAddr.domain, fromAddr.domain)));
    if (returnPathAddr) addRow(el.idList, 'Return-Path', returnPathAddr.raw, Boolean(fromAddr && !dmarcPassed && !isAligned(returnPathAddr.domain, fromAddr.domain)));
    if (toVal) addRow(el.idList, 'To', toVal);
    if (subjectVal) addRow(el.idList, 'Subject', subjectVal);
    if (dateVal) addRow(el.idList, 'Date', dateVal);
    if (msgIdDomain) addRow(el.idList, 'Message-ID', msgIdVal);
    if (origIp) addRow(el.idList, 'Origin IP', origIp);

    // Delivery hops
    el.hopsNote.textContent = hops.length ? `${hops.length} hop${hops.length > 1 ? 's' : ''}` : '';
    el.hopsEmpty.hidden = hops.length > 0;
    for (const h of hops) {
      const li = document.createElement('li');
      li.className = 'hop';

      const top = document.createElement('div');
      top.className = 'hop-top';
      const num = document.createElement('span');
      num.className = 'hop-num';
      num.textContent = `Hop ${h.index}`;
      top.appendChild(num);

      const d = formatDelta(h.deltaMs);
      if (d) {
        const badge = document.createElement('span');
        badge.className = `hop-delay ${d.kind === 'normal' ? '' : d.kind}`.trim();
        badge.textContent = d.kind === 'skew' ? `Clock skew (${d.text})` : d.text;
        top.appendChild(badge);
      }

      const route = document.createElement('div');
      route.className = 'hop-route';
      const fromStrong = document.createElement('strong');
      fromStrong.textContent = h.from;
      const byStrong = document.createElement('strong');
      byStrong.textContent = h.by;
      route.append(fromStrong, ' → ', byStrong);

      const meta = document.createElement('div');
      meta.className = 'hop-meta';
      const protoSpan = document.createElement('span');
      protoSpan.className = `hop-tls ${!h.internal && !h.encrypted ? 'insecure' : ''}`.trim();
      protoSpan.textContent = h.tls
        ? `${h.proto} (${h.tls})`
        : h.encrypted
          ? `${h.proto} (TLS)`
          : h.internal
            ? `${h.proto} (internal)`
            : `${h.proto} (unencrypted)`;
      meta.appendChild(protoSpan);
      if (h.dateStr) {
        const dateSpan = document.createElement('span');
        dateSpan.textContent = h.dateStr;
        meta.appendChild(dateSpan);
      }

      li.append(top, route, meta);
      el.hopsList.appendChild(li);
    }

    // All headers
    el.hdrCount.textContent = String(headers.length);
    for (const h of headers) {
      addRow(el.allList, h.name, h.value);
    }

    lastSummaryText = [
      `Verdict: ${el.verdict.textContent}`,
      `SPF: ${auth.spf ? auth.spf.status : 'missing'} | DKIM: ${auth.dkim ? auth.dkim.status : 'missing'} | DMARC: ${auth.dmarc ? auth.dmarc.status : 'missing'}`,
      fromAddr ? `From: ${fromAddr.raw}` : '',
      replyToAddr ? `Reply-To: ${replyToAddr.raw}` : '',
      returnPathAddr ? `Return-Path: ${returnPathAddr.raw}` : '',
      `Hops: ${hops.length}`,
    ].filter(Boolean).join('\n');

    el.result.hidden = false;
  };

  el.form.addEventListener('submit', (e) => {
    e.preventDefault();
    analyze(el.raw.value);
  });

  document.querySelectorAll('.chip[data-ex]').forEach((chip) => {
    chip.addEventListener('click', () => {
      const key = chip.getAttribute('data-ex');
      if (EXAMPLES[key]) {
        el.raw.value = EXAMPLES[key];
        analyze(el.raw.value);
      }
    });
  });

  const loadEmlFile = async (file) => {
    if (!file) return;
    const text = await file.text();
    el.raw.value = text;
    analyze(text);
  };

  el.emlFile.addEventListener('change', (e) => {
    const f = e.target.files && e.target.files[0];
    if (f) loadEmlFile(f);
  });

  ['dragenter', 'dragover'].forEach((ev) => {
    el.raw.addEventListener(ev, (e) => {
      e.preventDefault();
      el.raw.classList.add('over');
    });
  });

  ['dragleave', 'drop'].forEach((ev) => {
    el.raw.addEventListener(ev, (e) => {
      e.preventDefault();
      el.raw.classList.remove('over');
    });
  });

  el.raw.addEventListener('drop', (e) => {
    const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (f) loadEmlFile(f);
  });

  el.copyRaw.addEventListener('click', (e) => {
    e.preventDefault();
    const lines = [...el.allList.querySelectorAll('.mrow')]
      .map((r) => `${r.querySelector('dt').textContent}: ${r.querySelector('dd').textContent}`);
    copyText(lines.join('\n'), el.copyRaw);
  });

  el.copySummary.addEventListener('click', () => {
    if (lastSummaryText) copyText(lastSummaryText, el.copySummary);
  });

  el.clear.addEventListener('click', () => {
    el.raw.value = '';
    el.emlFile.value = '';
    el.msg.textContent = '';
    el.result.hidden = true;
    el.raw.focus();
  });
})();

(() => {
  const $ = (id) => document.getElementById(id);
  const el = {
    form: $('form'), url: $('url'), msg: $('msg'), result: $('result'), verdict: $('verdict'),
    destHost: $('destHost'), destUrl: $('destUrl'), finds: $('finds'), blockFind: $('blockFind'), parts: $('parts'),
    paramsBox: $('paramsBox'), paramList: $('paramList'),
    lettersBox: $('lettersBox'), letters: $('letters'), lettersNote: $('lettersNote'),
    copyClean: $('copyClean'), copyDefang: $('copyDefang'), copyHost: $('copyHost'), clear: $('clear')
  };
  const RANK = { danger: 3, warn: 2, info: 1, ok: 0 };

  // ---------- Reference lists ----------

  const BRANDS = [
    'google.com', 'gmail.com', 'youtube.com', 'apple.com', 'icloud.com', 'microsoft.com', 'live.com', 'outlook.com',
    'office.com', 'microsoftonline.com', 'amazon.com', 'amazon.ca', 'paypal.com', 'facebook.com', 'instagram.com',
    'whatsapp.com', 'linkedin.com', 'twitter.com', 'github.com', 'dropbox.com', 'ebay.com', 'netflix.com', 'spotify.com',
    'adobe.com', 'zoom.us', 'docusign.com', 'coinbase.com', 'binance.com', 'stripe.com', 'discord.com', 'telegram.org',
    'tiktok.com', 'reddit.com', 'yahoo.com', 'walmart.com', 'costco.com', 'bestbuy.com', 'chase.com', 'wellsfargo.com',
    'bankofamerica.com', 'usps.com', 'fedex.com', 'dhl.com', 'irs.gov', 'canada.ca', 'rbc.com', 'rbcroyalbank.com',
    'td.com', 'bmo.com', 'scotiabank.com', 'cibc.com', 'interac.ca', 'telus.com', 'rogers.com', 'bell.ca',
    'canadapost.ca', 'steampowered.com', 'roblox.com', 'epicgames.com', 'ups.com'
  ];
  const SUFFIX2 = new Set(['co.uk', 'org.uk', 'ac.uk', 'gov.uk', 'com.au', 'net.au', 'org.au', 'gov.au', 'edu.au', 'co.nz', 'co.jp',
    'or.jp', 'ne.jp', 'co.in', 'co.za', 'com.br', 'com.mx', 'com.cn', 'com.hk', 'com.sg', 'com.tr', 'com.ar', 'co.kr', 'co.id',
    'com.my', 'com.ph', 'com.pk', 'com.ng', 'com.eg', 'gc.ca']);
  const SUSPICIOUS_TLDS = new Set(['zip', 'mov', 'top', 'xyz', 'click', 'link', 'work', 'support', 'rest', 'country', 'gq', 'ml', 'cf',
    'tk', 'ga', 'cam', 'icu', 'buzz', 'monster', 'sbs', 'cfd', 'live', 'loan', 'men', 'bid', 'kim', 'review', 'accountant']);
  const SHORTENERS = new Set(['bit.ly', 'tinyurl.com', 't.co', 'goo.gl', 'ow.ly', 'is.gd', 'buff.ly', 'rebrand.ly', 'cutt.ly',
    'shorturl.at', 't.ly', 'lnkd.in', 'fb.me', 'amzn.to', 'tiny.cc', 'rb.gy', 'bit.do', 's.id', 'v.gd', 'qr.ae', 'l.ead.me']);
  // Services whose whole job is to log the IP address of whoever opens the link (same list as NullTrace's domains.txt). Subdomains match too.
  const IP_LOGGERS = [
    '02ip.ru', '2no.co', 'account.beauty', 'barefoot.pics', 'bathtub.pics', 'bc.ax', 'blasze.com', 'blasze.tk',
    'bmwforum.co', 'catsnthing.com', 'catsnthings.fun', 'cheapcinema.club', 'cob.soy', 'cryp-o.online',
    'crypto-o.click', 'curiouscat.club', 'dateing.club', 'ed.tc', 'ezstat.ru', 'foot.wiki', 'fortnight.space',
    'fortnitechat.site', 'freegiftcards.co', 'gamer.hair', 'gamer.tattoo', 'gamergirl.pro', 'gamertag.shop',
    'gaming-at-my.best', 'gamingfun.me', 'grabify.icu', 'grabify.link', 'grabify.org', 'grabify.world',
    'grabifyicu.com', 'gyazo.nl', 'hd.gd', 'headshot.monster', 'imagehost.pics', 'imagehub.fun', 'imagevault.cloud',
    'imghost.pics', 'ipgrabber.ru', 'ipgraber.ru', 'iplis.org', 'iplis.ru', 'iplist.ru', 'iplog.co', 'iplogger.cn',
    'iplogger.co', 'iplogger.com', 'iplogger.info', 'iplogger.org', 'iplogger.ru', 'joinmy.site', 'leancoding.co',
    'location.cyou', 'locations.quest', 'lovebird.guru', 'map-s.online', 'maper.info', 'massive.boats', 'massive.mom',
    'mymap.icu', 'mymap.quest', 'mymassive.store', 'mymassive.top', 'mymassive.yachts', 'myprivate.pics',
    'noodshare.pics', 'onbit.pro', 'partpicker.shop', 'photospace.life', 'photovault.pics', 'photovault.store',
    'pichost.pics', 'pichosts.pics', 'picshost.pics', 'plz.life', 'programing.monster', 'ps3cfw.com',
    'screenshare.pics', 'screenshare.pro', 'screenshot.best', 'screensnaps.top', 'shareit.pics', 'sharevault.cloud',
    'shhh.lol', 'shipment.website', 'shrekis.life', 'snifferip.com', 'sportshub.bar', 'spottyfly.com', 'stonks.boats',
    'stonks.fun', 'stopify.co', 'sugma.mom', 'thisdomainislong.lol', 'toes.beauty', 'toldyouso.lol', 'toldyouso.pics',
    'trulove.guru', 'unl.one', 'urlto.me', 'wl.gl', 'xtube.chat', 'yip.su', 'yourmy.monster', 'yum.mom'
  ];
  const FREE_HOSTS = ['github.io', 'pages.dev', 'netlify.app', 'vercel.app', 'web.app', 'firebaseapp.com', 'herokuapp.com',
    'workers.dev', 'blogspot.com', 'weebly.com', 'wixsite.com', '000webhostapp.com', 'glitch.me', 'repl.co', 'notion.site',
    'ngrok.io', 'trycloudflare.com', 'duckdns.org'];
  const TRACKING = /^(utm_|fbclid$|gclid$|dclid$|msclkid$|yclid$|mc_eid$|mc_cid$|igshid$|_hsenc$|_hsmi$|mkt_tok$|vero_|ref_src$|wbraid$|gbraid$|ttclid$|twclid$|li_fat_id$|oly_|_ga$|spm$|trk$|trkid$|cmpid$|s_cid$|sr_share$)/i;
  const REDIRECT_KEYS = new Set(['url', 'u', 'redirect', 'redirect_uri', 'redirecturl', 'redirect_url', 'next', 'return', 'returnurl',
    'return_url', 'continue', 'dest', 'destination', 'goto', 'target', 'link', 'to', 'out', 'r', 'q', 'redir', 'redirect_to', 'forward', 'jump', 'go', 'href', 'location', 'rurl', 'ru']);
  const KEYWORDS = /(?:^|[^a-z])(log-?in|sign-?in|verify|verification|secure|security|account|update|confirm|password|wallet|billing|invoice|suspend\w*|unlock|webmail|alert|urgent|immediate\w*|expire\w*|restricted|limited|winner|prize|reward|claim|gift|refund|parcel|delivery|airdrop|seed-?phrase|recover\w*|reactivate|unusual|payment|e-?transfer|helpdesk)/g;
  const HIDDEN = /[\u0000-\u001F\u007F-\u009F\u00A0\u00AD\u034F\u061C\u115F\u1160\u180B-\u180E\u2000-\u200F\u2028-\u202F\u205F-\u206F\u3000\u3164\uFE00-\uFE0F\uFEFF\uFFA0\u{E0000}-\u{E01EF}]/u;
  const LEET = { 0: 'o', 1: 'l', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', $: 's', '!': 'i' };
  const PAIRS = { rn: 'm', cl: 'd', vv: 'w' };
  const DOT_LIKE = /[\u00B7\u0387\u2024\u2027\u3002\uFF0E\uFF61]/;
  const SLASH_LIKE = /[\u2044\u2215\u29F8\u2571\uFF0F]/;
  const FILE_BAD = /\.(exe|scr|msi|bat|cmd|vbs|js|jse|wsf|ps1|jar|apk|dmg|pkg|iso|img|lnk|hta|cpl|reg|msix|appx|pif)$/i;
  const FILE_RISKY = /\.(zip|rar|7z|gz|cab|docm|xlsm|pptm)$/i;
  const DOUBLE_EXT = /\.(pdf|docx?|xlsx?|pptx?|jpe?g|png|txt|mp4)\.(exe|scr|bat|cmd|js|vbs|lnk|zip|iso|hta)$/i;

  // ---------- Text helpers ----------

  const CONF = {
    'а': 'a', 'е': 'e', 'о': 'o', 'р': 'p', 'с': 'c', 'х': 'x', 'у': 'y', 'і': 'i', 'ј': 'j', 'ѕ': 's', 'ԁ': 'd', 'ɡ': 'g',
    'ӏ': 'l', 'һ': 'h', 'ԛ': 'q', 'ԝ': 'w', 'ν': 'v', 'ο': 'o', 'α': 'a', 'ρ': 'p', 'τ': 't', 'ι': 'i', 'κ': 'k', 'υ': 'u',
    'ɑ': 'a', 'ո': 'n', 'ս': 'u', 'օ': 'o', 'ⅼ': 'l', '0': 'o', '1': 'l', '3': 'e', '5': 's', '$': 's', '4': 'a', '7': 't', '8': 'b', '!': 'i', 'ı': 'i', 'ɩ': 'l', 'ǀ': 'l', 'ⅰ': 'i', 'γ': 'y', 'χ': 'x', 'η': 'n', 'ω': 'w', 'ε': 'e'
  };
  const skeleton = (s) => {
    const t = s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
    return [...t].map((c) => CONF[c] || c).join('').replace(/rn/g, 'm').replace(/vv/g, 'w').replace(/cl/g, 'd');
  };
  const lev = (a, b) => {
    let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
      const cur = [i];
      for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
    return prev[b.length];
  };

  // Punycode (RFC 3492), so "xn--pypal-4ve" can be shown as the letters it stands for
  const punyDecode = (input) => {
    const base = 36, tMin = 1, tMax = 26, skew = 38, damp = 700;
    let n = 128, i = 0, bias = 72;
    const out = [];
    let basic = input.lastIndexOf('-');
    if (basic < 0) basic = 0;
    for (let j = 0; j < basic; j++) out.push(input.charCodeAt(j));
    const adapt = (delta, num, first) => {
      let k = 0;
      delta = first ? Math.floor(delta / damp) : delta >> 1;
      delta += Math.floor(delta / num);
      for (; delta > ((base - tMin) * tMax) >> 1; k += base) delta = Math.floor(delta / (base - tMin));
      return Math.floor(k + ((base - tMin + 1) * delta) / (delta + skew));
    };
    for (let idx = basic > 0 ? basic + 1 : 0; idx < input.length;) {
      const oldi = i;
      for (let w = 1, k = base; ; k += base) {
        const c = input.charCodeAt(idx++);
        const digit = c - 48 < 10 ? c - 22 : c - 65 < 26 ? c - 65 : c - 97 < 26 ? c - 97 : base;
        if (digit >= base || Number.isNaN(c)) throw new Error('bad punycode');
        i += digit * w;
        const t = k <= bias ? tMin : k >= bias + tMax ? tMax : k - bias;
        if (digit < t) break;
        w *= base - t;
      }
      const len = out.length + 1;
      bias = adapt(i - oldi, len, oldi === 0);
      n += Math.floor(i / len);
      i %= len;
      out.splice(i++, 0, n);
    }
    return String.fromCodePoint(...out);
  };
  const toUnicodeHost = (host) =>
    host.split('.').map((l) => { if (!l.startsWith('xn--')) return l; try { return punyDecode(l.slice(4)); } catch { return l; } }).join('.');

  const SCRIPTS = ['Latin', 'Cyrillic', 'Greek', 'Han', 'Hiragana', 'Katakana', 'Hangul', 'Arabic', 'Hebrew', 'Thai', 'Devanagari']
    .map((n) => [n, new RegExp(`\\p{Script=${n}}`, 'u')]);
  const scriptsOf = (s) => [...new Set(SCRIPTS.filter(([, re]) => re.test(s)).map(([n]) => (['Han', 'Hiragana', 'Katakana'].includes(n) ? 'Japanese or Chinese' : n)))];

  const registrable = (host) => {
    const labels = host.split('.');
    if (labels.length <= 2) return host;
    return SUFFIX2.has(labels.slice(-2).join('.')) ? labels.slice(-3).join('.') : labels.slice(-2).join('.');
  };

  const URL_RE = /(?:[a-z][a-z0-9+.-]*:\/\/|www\.|(?:javascript|data|vbscript):)[^\s<>"']+/gi;
  const BARE_RE = /(?:^|[\s(<[])((?:[a-z0-9-]+\.)+[a-z]{2,}(?::\d+)?(?:[/?#][^\s<>"']*)?)/i;
  const trimTail = (s) => s.replace(/[.,;:!?)\]}>]+$/, '');
  // Finds the link in what was pasted. Works for a bare link or a whole message.
  const extract = (raw) => {
    const t = raw.trim();
    if (!t) return null;
    if (!/\s/.test(t)) return { link: t, count: 1, around: '' };
    const all = t.match(URL_RE);
    if (all) return { link: trimTail(all[0]), count: all.length, around: t.replace(all[0], ' ') };
    const b = BARE_RE.exec(t);
    return b ? { link: trimTail(b[1]), count: 1, around: t.replace(b[1], ' ') } : null;
  };
  const withScheme = (s) => (/^[a-z][a-z0-9+.-]*:/i.test(s) && !/^[^/]*:\d+(\/|$)/.test(s) ? s : 'https://' + s.replace(/^\/\//, ''));
  const short = (s, n) => (s.length > n ? s.slice(0, n) + '...' : s);

  const TYPO_END = new Set(['con', 'cim', 'vom', 'xom', 'cm', 'om', 'comm', 'ocm', 'cpm', 'clm', 'cmo']);

  // Per-character view of the address exactly as typed (before the browser cleans it up)
  const charKinds = (typedHost) => {
    const out = [];
    const isLet = (x) => !!x && /[a-z]/i.test(x);
    typedHost.split('.').forEach((label, li) => {
      if (li) out.push({ ch: '.', kind: 'dot' });
      const chars = [...label];
      const letters = chars.filter((c) => /\p{L}/u.test(c));
      const other = letters.filter((c) => !/\p{Script=Latin}/u.test(c));
      const mixed = other.length > 0 && other.length < letters.length;
      const digits = chars.filter((c) => /\d/.test(c)).length;
      chars.forEach((c, i) => {
        const hex = 'U+' + c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0');
        const nk = c.normalize('NFKC');
        const o = { ch: c, kind: 'ok', hex };
        const pair = [c + (chars[i + 1] || ''), (chars[i - 1] || '') + c].find((p) => PAIRS[p]);
        if (HIDDEN.test(c)) Object.assign(o, { kind: 'hidden', note: `Invisible character ${hex}` });
        else if (DOT_LIKE.test(c) || SLASH_LIKE.test(c)) Object.assign(o, { kind: 'foreign', fake: true, note: `${hex} only looks like a ${DOT_LIKE.test(c) ? 'dot' : 'slash'}` });
        else if (nk !== c && /^[\x21-\x7E]+$/.test(nk)) Object.assign(o, { kind: 'foreign', like: nk, styled: true, note: `${hex} is a styled form of "${nk}"` });
        else if (/\p{L}/u.test(c) && !/\p{Script=Latin}/u.test(c) && (mixed || CONF[c])) Object.assign(o, { kind: 'foreign', like: CONF[c], note: `${hex} is not an English letter${CONF[c] ? `, it looks like "${CONF[c]}"` : ''}` });
        else if (c.codePointAt(0) > 127 && /[\p{L}\p{M}]/u.test(c)) Object.assign(o, { kind: 'ambig', note: `Accented letter, can pass for "${c.normalize('NFD')[0]}"` });
        else if (LEET[c] && letters.length >= 3 && digits <= 3 && chars.slice(0, i).some(isLet) && chars.slice(i + 1).some(isLet)) Object.assign(o, { kind: 'leet', like: LEET[c], note: `"${c}" can stand in for "${LEET[c]}"` });
        else if ((c === 'I' || c === 'O') && i > 0 && /[a-z]/.test(label)) Object.assign(o, { kind: 'ambig', cap: true, note: `Capital ${c} can pass for ${c === 'I' ? 'a small L' : 'a zero'}` });
        else if (pair) Object.assign(o, { kind: 'ambig', note: `"${pair}" can pass for "${PAIRS[pair]}"` });
        else if (c === 'l') Object.assign(o, { kind: 'ambig', soft: true, note: 'Small L can pass for a capital I' });
        out.push(o);
      });
    });
    return out;
  };

  // Pressure tactics in the words around a pasted link
  const TACTICS = [
    ['danger', 'Asks for a code or password', 'Real companies never ask you to send a password, PIN or verification code.',
      /\b(?:send|share|reply with|tell us|read out|provide|enter)\b[^.!?]{0,40}\b(?:password|passcode|pin|verification code|one-?time (?:code|password)|otp|card number|cvv|social insurance)\b/i],
    ['warn', 'Pushes you to hurry', 'Scammers rush you so you act before you think.',
      /\b(?:urgent(?:ly)?|immediately|right away|act now|final (?:notice|warning)|within \d+ (?:minutes?|hours?|days?)|expires? (?:today|soon|in)|(?:will|may) be (?:suspended|closed|locked|terminated|cancell?ed|deleted)|account (?:is |has been )?(?:suspended|locked|restricted))\b/i],
    ['warn', 'Promises a prize or refund', 'Free money is the bait in many scams.',
      /\b(?:you(?:'ve| have) won|winner|congratulations|prize|free gift|claim your|reward|refund|lottery)\b/i],
    ['warn', 'Claims to be an authority', 'Scammers pose as officials and support teams. Contact them yourself using a number you already trust.',
      /\b(?:CRA|Canada Revenue|IRS|Service Canada|RCMP|police|bank security|fraud (?:department|team)|(?:Microsoft|Apple|Amazon) support|IT (?:department|help ?desk)|your CEO)\b/i],
    ['warn', 'Asks for unusual payment', 'Gift cards, crypto and wire transfers cannot be taken back.',
      /\b(?:gift ?cards?|bitcoin|crypto(?:currency)?|wire transfer|western union|moneygram)\b/i],
    ['warn', 'Asks for secrecy', 'Scammers tell you not to talk to anyone so nobody can warn you.',
      /\b(?:do not|don't) (?:tell|share|discuss)|keep (?:this|it) (?:secret|private|between us)\b/i],
    ['info', 'Scares you about your account', 'Fear of a hacked account is a common way to get you to click.',
      /\b(?:unusual|suspicious|unauthori[sz]ed) (?:activity|sign-?in|login|transaction|access)|\b(?:hacked|compromised|infected)\b/i],
    ['info', 'Mystery delivery or document', 'Vague deliveries and documents are made to spark curiosity.',
      /\b(?:missed (?:delivery|call)|parcel|package|voicemail|invoice attached|shared a document)\b/i]
  ];
  const tactics = (around, F) => {
    if (!around || around.trim().split(/\s+/).length < 3) return;
    let n = 0;
    TACTICS.forEach(([level, title, body, re]) => {
      const m = re.exec(around);
      if (m) { n++; F(level, title, `${body} Found: "${short(m[0], 40)}".`); }
    });
    if (n >= 3) F('danger', 'Classic scam pattern', `The text uses ${n} common scam tactics at once. Treat it as a scam unless you can confirm it another way.`);
    else if (n === 2) F('warn', 'More than one pressure tactic', 'Two scam tactics in one message is a bad sign. Slow down.');
  };

  // ---------- Look-alike checks ----------

  const BR = BRANDS.map((d) => ({ d, name: d.split('.')[0], sk: skeleton(d), skName: skeleton(d.split('.')[0]) }));

  // Lists hosted on GitHub. The built-in lists above stay as the fallback if the download fails.
  const LIST_BASE = 'https://raw.githubusercontent.com/Umbra-Domini/threat-lists/main/';
  const DOMAIN_OK = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/;
  const fetchList = async (file, maxLines = 5000, maxChars = 200000) => {
    const key = 'unmask:' + file;
    try {
      const c = JSON.parse(localStorage.getItem(key) || 'null');
      if (c && Date.now() - c.t < 864e5) return c.lines;
    } catch { /* no cache */ }
    const r = await fetch(LIST_BASE + file, { cache: 'no-cache' });
    if (!r.ok) throw new Error('list unavailable');
    const text = await r.text();
    if (text.length > maxChars) throw new Error('list too large');
    const lines = text.split('\n').map((l) => l.trim().toLowerCase()).filter((l) => l && !l.startsWith('#')).slice(0, maxLines);
    try { localStorage.setItem(key, JSON.stringify({ t: Date.now(), lines })); } catch { /* storage blocked or full */ }
    return lines;
  };
  fetchList('domains.txt').then((lines) => {
    lines.filter((l) => DOMAIN_OK.test(l) && !IP_LOGGERS.includes(l)).forEach((l) => IP_LOGGERS.push(l));
  }).catch(() => { /* keep built-in list */ });
  fetchList('brands.txt').then((lines) => {
    lines.forEach((l) => {
      const [name, d] = l.split(',').map((x) => x.trim());
      if (!/^[a-z0-9-]+$/.test(name || '') || !DOMAIN_OK.test(d || '') || BR.some((b) => b.d === d)) return;
      BR.push({ d, name, sk: skeleton(d), skName: skeleton(name) });
    });
  }).catch(() => { /* keep built-in list */ });

  // URLhaus malware hosts: a daily snapshot downloaded once, then checked on this device.
  // The link you paste is never sent anywhere for this check.
  const MALWARE_HOSTS = new Set();
  let listState = 'loading'; // loading, ready or failed
  const HOST_OK = /^([a-z0-9-]+(\.[a-z0-9-]+)+|\d{1,3}(\.\d{1,3}){3})$/;
  fetchList('urlhaus-hosts.txt', 20000, 600000).then((lines) => {
    lines.filter((l) => HOST_OK.test(l)).forEach((l) => MALWARE_HOSTS.add(l));
    listState = MALWARE_HOSTS.size ? 'ready' : 'failed';
    // If the list arrived after a link was already inspected, check that link again.
    if (el.url.value.trim()) run(el.url.value);
  }).catch(() => {
    // No list: the optional online check can still look the link up.
    listState = 'failed';
    if (el.url.value.trim()) run(el.url.value);
  });

  const malwareHit = (host, reg) => {
    if (!MALWARE_HOSTS.size) return null;
    if (MALWARE_HOSTS.has(host)) return host;
    return reg !== host && MALWARE_HOSTS.has(reg) ? reg : null;
  };

  const brandChecks = (uniHost, uniReg, reg, tld) => {
    const genuine = BR.find((b) => uniReg === b.d);
    if (genuine) return { genuine: genuine.d, hits: [] };
    const hits = new Map();
    const note = (b, level, title, body) => {
      const old = hits.get(b.d);
      if (!old || RANK[level] > RANK[old.level]) hits.set(b.d, { level, title, body });
    };
    const skHost = skeleton(uniHost), skReg = skeleton(uniReg);
    const label = skReg.split('.')[0];
    const rawLabel = uniReg.split('.')[0].toLowerCase();
    const tokens = label.split('-').filter(Boolean);
    const subTokens = skeleton(uniHost.slice(0, Math.max(0, uniHost.length - uniReg.length))).split(/[.-]/).filter(Boolean);

    BR.forEach((b) => {
      const boundary = new RegExp(`(^|[.-])${b.sk.replace(/\./g, '[.-]')}($|[.-])`);
      if (skReg === b.sk) {
        note(b, 'danger', `Imitates ${b.d}`, `${reg} uses look-alike characters to copy ${b.d}. It is a different site.`);
      } else if (boundary.test(skHost)) {
        note(b, 'danger', `Pretends to be ${b.d}`, `The address contains "${b.d}", but the real site is ${reg}. Only the part just before the ending counts.`);
      } else if (label === b.skName && lev(skReg, b.sk) === 1) {
        note(b, TYPO_END.has(tld) ? 'danger' : 'warn', `Ending is one letter off from ${b.d}`, `${reg} looks like ${b.d} with a typo in the ending. Check it carefully.`);
      } else if (b.name.length >= 3 && (tokens.includes(b.skName) || subTokens.includes(b.skName))) {
        if (label === b.skName && rawLabel !== b.name) {
          note(b, 'danger', `Spells "${b.name}" with tricks`, `${reg} is not ${b.d}. The name uses look-alike characters so it reads like "${b.name}".`);
        } else if (label === b.skName) {
          note(b, SUSPICIOUS_TLDS.has(tld) ? 'warn' : 'info', `Uses the name "${b.name}"`,
            `${reg} is not ${b.d}. Some companies own other endings, so check that it really belongs to them.`);
        } else {
          note(b, 'danger', `Uses the name "${b.name}"`, `The name is added to a different site, ${reg}. Real ${b.name} links go to ${b.d}.`);
        }
      } else if (b.name.length >= 5) {
        const near = [...tokens, label].some((t) => t.length >= 4 && Math.abs(t.length - b.skName.length) <= 2 && lev(t, b.skName) <= (b.name.length >= 9 ? 2 : 1));
        if (near) note(b, 'warn', `Very close to ${b.d}`, `${reg} differs from ${b.d} by only a letter or two. Check it carefully.`);
        else if (label.includes(b.skName)) note(b, 'warn', `Contains "${b.name}"`, `${reg} has "${b.name}" inside it but is not ${b.d}.`);
      }
    });
    return { genuine: null, hits: [...hits.values()].sort((a, c) => RANK[c.level] - RANK[a.level]).slice(0, 2) };
  };

  // ---------- Analysis ----------

  const analyze = (raw, depth = 0) => {
    const found = extract(raw);
    if (!found) return null;
    const text = found.link;
    const finds = [];
    const F = (level, title, body, extra) => finds.push({ level, title, body, ...extra });
    if (depth === 0) {
      tactics(found.around, F);
      if (found.count > 1) F('info', 'More than one link in the text', 'Only the first link was checked. Paste the others one at a time.');
    }

    if (HIDDEN.test(text)) F('danger', 'Hidden characters', 'This link contains invisible or control characters. They can disguise where it really goes.');
    if (/^[^/]{0,40}\\/.test(text.replace(/^[a-z]+:\/\//i, ''))) F('warn', 'Backslash in the address', 'Browsers read "\\" as "/", which can hide the real address.');

    const full = withScheme(text);
    let u;
    try { u = new URL(full); } catch { return { error: true }; }

    const out = { u, text, finds, depth };
    const proto = u.protocol;
    if (!/^https?:$/.test(proto)) {
      const bad = ['javascript:', 'data:', 'vbscript:'].includes(proto);
      F(bad ? 'danger' : 'warn', 'Not a normal web link',
        `This link uses "${proto}" instead of http or https. ${bad ? 'These can run code in your browser. Do not open it.' : 'It may open another app or a file on your device.'}`);
      return finish(out);
    }

    const host = u.hostname.toLowerCase().replace(/\.$/, '');
    const isIp = /^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.startsWith('[');
    const uni = toUnicodeHost(host);
    const reg = isIp ? host : registrable(host);
    const uniReg = isIp ? host : registrable(uni);
    const sub = isIp ? '' : host.slice(0, Math.max(0, host.length - reg.length)).replace(/\.$/, '');
    const tld = host.split('.').pop();
    Object.assign(out, { host, uni, reg, uniReg, sub, isIp });
    const typedAuth = (/^[a-z][a-z0-9+.-]*:\/\/([^/?#\\]*)/i.exec(full) || [])[1] || '';
    const typedHost = typedAuth.slice(typedAuth.lastIndexOf('@') + 1).replace(/:\d*$/, '');
    out.chars = isIp ? null : charKinds(typedHost);

    if (proto === 'http:') F('warn', 'Not encrypted', 'This link uses http, so what you send can be read on the way. Scam sites often use https too, so https alone proves nothing.');

    if (u.username || u.password) {
      F('danger', 'A name before the @ is a trick', `Your browser ignores everything before the "@". This link really goes to ${host}, not to "${u.username}".`);
    }

    if (isIp) {
      const rawHost = (/^[a-z]+:\/\/(?:[^/?#@]*@)?([^/?#:]+)/i.exec(full) || [])[1] || '';
      if (rawHost && rawHost !== host && (/^0x/i.test(rawHost) || /^\d+$/.test(rawHost) || /^0\d/.test(rawHost))) {
        F('danger', 'Disguised IP address', `The address is written as "${rawHost}", which is really ${host}. Nobody does this for a normal site.`);
      } else {
        F('warn', 'Raw IP address', 'Real companies almost never use a number instead of a name in their links.');
      }
    }

    // International characters
    if (!isIp && uni !== host) {
      const mixed = uni.split('.').some((l) => scriptsOf(l).length > 1);
      const like = out.chars.filter((c) => c.kind === 'foreign' && c.like).slice(0, 3).map((c) => `"${c.ch}" looks like "${c.like}"`).join(', ');
      if (mixed) F('danger', 'Mixed alphabets', `"${uni}" mixes letters from different alphabets, a classic way to fake a name.${like ? ' ' + like + '.' : ''} The real address is ${host}.`);
      else F('warn', 'International characters', `Shown as "${uni}", but the real address is ${host}. Letters from other alphabets can look the same as English ones.`);
    }

    const odd = out.chars ? out.chars.filter((c) => c.fake || c.styled) : [];
    if (odd.some((c) => c.fake)) F('danger', 'Fake dot or slash', 'A character that only looks like a dot or slash is in the address. It is a different character, so the address is not what it seems.');
    if (odd.some((c) => c.styled)) F('warn', 'Styled letters', `Some letters are written in a fancy form. Browsers turn them into plain letters, so the real address is ${host}. Nobody does this for a normal site.`);

    // Look-alikes of well-known sites
    let genuine = null;
    let brandDanger = false;
    let brandAny = false;
    if (!isIp) {
      const r = brandChecks(uni, uniReg, reg, tld);
      genuine = r.genuine;
      brandDanger = r.hits.some((h) => h.level === 'danger');
      brandAny = r.hits.length > 0;
      r.hits.forEach((h) => F(h.level, h.title, h.body));
    }

    if (out.chars && !genuine) {
      const leets = out.chars.filter((c) => c.kind === 'leet');
      if (leets.length && !brandDanger) {
        F(leets.length > 1 ? 'warn' : 'info', 'Numbers standing in for letters', `The name uses ${[...new Set(leets.map((c) => `${c.ch} for "${c.like}"`))].join(', ')}. Real companies rarely spell their names this way.`);
      }
      if (out.chars.some((c) => c.cap)) F(brandAny ? 'danger' : 'warn', 'A capital letter that looks like another', `A capital I or O sits among small letters. Browsers read it as a small "i" or "o", so the real address is ${host}.`);
    }

    const logger = IP_LOGGERS.find((d) => host === d || host.endsWith('.' + d)) || (/(grabify|iplogger|ipgrab)/.test(host) ? reg : null);
    if (logger) F('danger', 'Known IP logger', `${logger} is a tracking service. Opening this link tells whoever made it your IP address, rough location, device and browser. Do not open it.`);

    const bad = !genuine && malwareHit(host, reg);
    if (bad) {
      F('danger', 'Address on a malware blocklist',
        `URLhaus lists ${bad} as a source of malware. Do not open it. This list is checked on your device and updated daily, so a brand-new threat can be missing.`, { block: true });
    }
    out.block = bad ? 'listed' : genuine ? 'skipped' : MALWARE_HOSTS.size ? 'clear' : listState;

    if (SHORTENERS.has(reg)) {
      const hint = reg === 'bit.ly' ? ' For bit.ly, add a + at the end of the link to preview where it goes.'
        : reg === 'tinyurl.com' ? ' For TinyURL, put "preview." in front of the address to see the target.' : '';
      F('warn', 'Shortened link', `A short link hides the real destination, and this tool cannot open it to look. IP loggers often hide behind short links.${hint}`);
    }

    if (!isIp && SUSPICIOUS_TLDS.has(tld)) {
      F('warn', `The ending ".${tld}" is often abused`,
        tld === 'zip' || tld === 'mov' ? `".${tld}" is also a file type, so a link can look like a file name. Be careful.` : 'Many scam sites use this ending. Plenty of normal sites do not.');
    }
    if (!isIp && sub && sub.split('.').length >= 4) F('warn', 'Many subdomains', 'Very long strings of subdomains are often used to bury the real name.');
    if (host.length > 50) F('warn', 'Very long address', 'Long addresses can push the real name out of view.');
    if ((reg.split('.')[0].match(/-/g) || []).length >= 3) F('warn', 'Lots of hyphens', 'Several hyphens in the name is a common sign of a made-up address.');
    if (u.port && !['80', '443'].includes(u.port)) F('warn', 'Unusual port', `The link uses port ${u.port}, which normal sites rarely show.`);
    if (/%25[0-9a-f]{2}/i.test(u.pathname + u.search)) F('warn', 'Double-encoded characters', 'Parts of the link are encoded twice, which can be used to slip past filters.');

    if (!genuine && !isIp) {
      const bits = new Set();
      let m;
      const hay = decodeSafe(host + u.pathname).toLowerCase();
      KEYWORDS.lastIndex = 0;
      while ((m = KEYWORDS.exec(hay))) bits.add(m[1]);
      if (bits.size) F(bits.size >= 2 && finds.some((f) => RANK[f.level] >= 2) ? 'warn' : 'info', 'Account-style words', `The link uses words scams like: ${[...bits].slice(0, 4).join(', ')}. Only a concern if you were not expecting it.`);
    }

    const free = FREE_HOSTS.find((d) => host === d || host.endsWith('.' + d));
    if (free) F('info', 'Free hosting site', `Anyone can publish a page on ${free}. The name in front of it is chosen by whoever made the page.`);
    if (genuine && !finds.some((f) => RANK[f.level] >= 2)) {
      F('info', `The domain is ${genuine}`, 'That is the address of a well-known site. Check that the page itself is what you expected.');
    }
    if (text.length > 300) F('info', 'Very long link', 'Long links can bury what matters. Look at the highlighted domain above.');

    // Parameters: tracking and "send me on to another address"
    const params = [];
    const hops = [];
    const clean = new URL(u.href);
    let removed = 0;
    for (const [k, v] of u.searchParams) {
      const lk = k.toLowerCase();
      const tracking = TRACKING.test(lk);
      let hop = null;
      if (REDIRECT_KEYS.has(lk) && (/^(https?:)?\/\//i.test(v) || /^[\w.-]+\.[a-z]{2,}(\/|$)/i.test(v))) {
        try {
          const hu = new URL(withScheme(v));
          if (/^https?:$/.test(hu.protocol) && hu.hostname.toLowerCase() !== host) hop = v;
        } catch { /* not a link */ }
      }
      if (/^\s*(javascript|data|vbscript):/i.test(v)) F('danger', 'A code link is hidden inside', `The "${k}" part holds a link that runs code. Do not open it.`);
      if (!hop && /^[A-Za-z0-9+/_-]{16,}={0,2}$/.test(v)) {
        try {
          const d = atob(v.replace(/-/g, '+').replace(/_/g, '/'));
          if (/^https?:\/\//i.test(d) && new URL(d).hostname.toLowerCase() !== host) hop = d;
        } catch { /* not encoded text */ }
      }
      params.push({ key: k, value: v, tracking, hop: !!hop });
      if (hop) hops.push(hop);
      if (tracking) { clean.searchParams.delete(k); removed++; }
    }
    out.params = params;
    if (removed) out.clean = clean.href;

    const file = decodeSafe(u.pathname).split('/').pop();
    if (DOUBLE_EXT.test(file)) F('danger', 'Double file ending', `"${short(file, 50)}" ends with two file types. The last one is what really runs.`);
    else if (FILE_BAD.test(file)) F(genuine ? 'warn' : 'danger', 'Link downloads a program', 'Opening it can install software. Only run it if you went looking for it on a site you trust.');
    else if (FILE_RISKY.test(file)) F('warn', 'Link downloads a file that can hide code', 'Zip files, web pages and macro documents are common ways to deliver malware.');
    if (!genuine && /[^\s@/?#&=:]+@[^\s@/?#&=]+\.[a-z]{2,}/i.test(decodeSafe(u.search + u.hash))) {
      F(finds.some((f) => RANK[f.level] >= 2) ? 'warn' : 'info', 'An email address is inside the link', 'Fake login pages often pre-fill your address so they feel personal. It means whoever sent this knows who you are.');
    }

    const pathHop = (/\/(https?:\/\/[^/\s][^\s]*)/i.exec(decodeSafe(u.pathname)) || /\/amp\/s\/([a-z0-9.-]+\.[a-z]{2,}[^\s]*)/i.exec(u.pathname) || /(https?:\/\/[^\s&#]+)/i.exec(decodeSafe(u.hash)) || [])[1];
    if (pathHop) {
      try { if (new URL(withScheme(pathHop)).hostname.toLowerCase() !== host) hops.push(pathHop); } catch { /* not a link */ }
    }

    hops.slice(0, 2).forEach((h) => {
      const inner = depth < 2 ? analyze(h, depth + 1) : null;
      const worst = inner && inner.level ? inner.level : 'info';
      const level = worst === 'danger' ? 'danger' : 'warn';
      F(level, 'This link passes you on to another address',
        `It sends you to ${short(h, 90)}${worst === 'danger' ? ', which looks dangerous.' : '.'} Check that address, not just this one.`, { hop: h });
    });
    if (removed) F('info', 'Tracking added', `${removed} tracking parameter${removed > 1 ? 's' : ''} in this link follow you around the web. Copy the clean version below.`);

    return finish(out);
  };

  const decodeSafe = (s) => { try { return decodeURIComponent(s); } catch { return s; } };

  const finish = (out) => {
    if (!out.finds.length) out.finds.push({ level: 'ok', title: 'No red flags in the link', body: 'Nothing odd in the address itself. That does not prove the page is safe.' });
    out.finds.sort((a, b) => RANK[b.level] - RANK[a.level]);
    const top = out.finds.reduce((m, f) => Math.max(m, RANK[f.level]), 0);
    out.level = top >= 3 ? 'danger' : top === 2 ? 'warn' : 'ok';
    const u = out.u;
    out.defang = u.href.replace(/^http/i, 'hxxp').replace(/^(hxxps?:\/\/)([^/?#]*)/i, (m, a, b) => a + b.replace(/\./g, '[.]').replace(/@/g, '[@]'));
    return out;
  };

  // ---------- Page ----------

  const say = (t) => { el.msg.textContent = t; };

  const copyText = async (text, btn) => {
    let ok = false;
    try { await navigator.clipboard.writeText(text); ok = true; } catch {
      const t = document.createElement('textarea');
      t.value = text;
      t.style.position = 'fixed';
      t.style.opacity = '0';
      document.body.append(t);
      t.select();
      try { ok = document.execCommand('copy'); } catch { /* ignore */ }
      t.remove();
    }
    if (!btn.dataset.label) btn.dataset.label = btn.textContent;
    btn.textContent = ok ? 'Copied' : 'Copy failed';
    btn.classList.toggle('copied', ok);
    clearTimeout(btn._t);
    btn._t = setTimeout(() => { btn.textContent = btn.dataset.label; btn.classList.remove('copied'); }, 1200);
  };

  const span = (cls, text) => { const s = document.createElement('span'); if (cls) s.className = cls; s.textContent = text; return s; };

  const addRow = (dl, label, value, tag) => {
    if (value === '' || value === null || value === undefined) return;
    const row = document.createElement('div');
    row.className = 'mrow';
    const dt = document.createElement('dt');
    dt.textContent = label;
    const dd = document.createElement('dd');
    dd.textContent = value;
    if (tag) dd.append(span('tag' + (tag.hot ? ' hot' : ''), tag.text));
    row.append(dt, dd);
    dl.append(row);
  };

  let current = null;

  const render = (a) => {
    current = a;
    const verdicts = {
      danger: ['alert', 'Looks <strong>dangerous</strong>. Do not open it.'],
      warn: ['notice', 'Be <strong>careful</strong> with this link.'],
      ok: ['', 'Nothing suspicious in the <strong>link itself</strong>. That does not prove it is safe.']
    };
    el.verdict.className = 'banner ' + verdicts[a.level][0];
    el.verdict.innerHTML = verdicts[a.level][1];

    // Host line: the real domain is the highlighted part
    el.destHost.textContent = '';
    if (a.host) {
      if (a.u.username || a.u.password) {
        el.destHost.append(span('h-user', `${a.u.username}${a.u.password ? ':' + a.u.password : ''}@`));
      }
      if (a.isIp) el.destHost.append(span('h-reg', a.host));
      else {
        if (a.sub) el.destHost.append(span('', a.sub + '.'));
        el.destHost.append(span('h-reg', a.reg));
      }
      if (a.u.port) el.destHost.append(span('', ':' + a.u.port));
      const note = [];
      if (a.uni !== a.host) note.push(`Shown as ${a.uni}`);
      if (a.u.username || a.u.password) note.push('Everything before the @ is ignored');
      const path = a.u.pathname + a.u.search + a.u.hash;
      el.destUrl.textContent = [note.join('. '), path.length > 1 ? short(decodeSafe(path), 120) : ''].filter(Boolean).join('   ');
    } else {
      el.destHost.textContent = a.u.protocol;
      el.destUrl.textContent = short(a.text, 120);
    }

    el.lettersBox.hidden = !a.chars || !a.chars.length;
    el.letters.textContent = '';
    (a.chars || []).forEach((c) => {
      const s = span('ch k-' + c.kind, '');
      if (c.note) s.title = c.note;
      s.append(span('g', c.kind === 'hidden' ? '\u2423' : c.ch));
      if (c.kind === 'foreign' || c.kind === 'hidden') s.append(span('cp', c.hex || ''));
      el.letters.append(s);
    });
    const notes = [...new Set((a.chars || []).filter((c) => c.note && !c.soft).map((c) => c.note))];
    el.lettersNote.textContent = notes.length ? notes.slice(0, 4).join('. ') + '.' : 'No hidden, foreign or swapped characters found.';

    // Malware blocklist result sits right under the verdict, whether the address is listed or not
    if (el.blockFind) {
      el.blockFind.textContent = '';
      const note = (level, title, body) => {
        const li = document.createElement('li');
        li.className = 'find ' + level;
        const h = document.createElement('h3');
        h.textContent = title;
        const p = document.createElement('p');
        p.textContent = body;
        li.append(h, p);
        el.blockFind.append(li);
      };
      const hit = a.finds.find((f) => f.block);
      if (a.block === 'listed' && hit) note('danger', hit.title, hit.body);
      else if (a.block === 'clear') note('ok', 'Not on the malware blocklist', 'The address is not on the URLhaus list kept on your device. That does not prove it is safe. New scams take time to be listed.');
      else if (a.block === 'failed') note('info', 'Malware blocklist not checked', 'The list could not be loaded this time. The optional online check below can still look the link up.');
    }

    el.finds.textContent = '';
    a.finds.filter((f) => !f.block).forEach((f) => {
      const li = document.createElement('li');
      li.className = 'find ' + f.level;
      const h = document.createElement('h3');
      h.textContent = f.title;
      const p = document.createElement('p');
      p.textContent = f.body;
      li.append(h, p);
      if (f.hop) {
        const b = document.createElement('button');
        b.className = 'btn btn-ghost';
        b.type = 'button';
        b.textContent = 'Inspect that address';
        b.dataset.hop = f.hop;
        li.append(b);
      }
      el.finds.append(li);
    });

    el.parts.textContent = '';
    const u = a.u;
    addRow(el.parts, 'Scheme', u.protocol.replace(':', ''), u.protocol === 'http:' ? { text: 'not encrypted', hot: true } : null);
    if (u.username || u.password) addRow(el.parts, 'Name before @', u.username + (u.password ? ':' + u.password : ''), { text: 'ignored', hot: true });
    if (a.host) {
      addRow(el.parts, 'Host', a.host);
      if (a.uni !== a.host) addRow(el.parts, 'Shown as', a.uni);
      if (!a.isIp) {
        addRow(el.parts, 'Real domain', a.uniReg);
        addRow(el.parts, 'Subdomain', a.sub);
      }
      addRow(el.parts, 'Port', u.port);
    }
    addRow(el.parts, 'Path', u.pathname && u.pathname !== '/' ? decodeSafe(u.pathname) : '');
    addRow(el.parts, 'Query', a.params && a.params.length ? `${a.params.length} parameter${a.params.length > 1 ? 's' : ''}` : '');
    addRow(el.parts, 'Fragment', u.hash.replace(/^#/, ''));
    if (!el.parts.children.length) addRow(el.parts, 'Link', short(a.text, 200));

    const params = a.params || [];
    el.paramsBox.hidden = !params.length;
    el.paramList.textContent = '';
    params.forEach((p) => addRow(el.paramList, p.key, short(p.value, 140) || '(empty)',
      p.tracking ? { text: 'tracking' } : p.hop ? { text: 'redirect', hot: true } : null));

    el.copyClean.hidden = !a.clean;
    el.copyHost.hidden = !a.host;
    el.result.hidden = false;
    resetOnline(a);
  };

  const run = (raw) => {
    say('');
    if (!raw.trim()) { el.result.hidden = true; return; }
    const a = analyze(raw);
    if (!a || a.error) { el.result.hidden = true; say('That does not look like a link. Paste the full address.'); return; }
    render(a);
  };

  // ---------- Optional online check ----------
  // Paste your Worker address here (see worker/worker.js). While it is empty, the feature stays hidden.
  const ONLINE_API = 'https://unmask-check.webminted.workers.dev';
  const on = {
    box: $('online'), open: $('onlineOpen'), warn: $('onlineWarn'), params: $('onlineParams'),
    go: $('onlineGo'), cancel: $('onlineCancel'), out: $('onlineOut'), fine: $('fineOnline')
  };
  if (ONLINE_API) on.fine.hidden = false;

  let checkId = 0;

  const onFind = (level, title, body, hop) => {
    const li = document.createElement('li');
    li.className = 'find ' + level;
    const box = document.createElement('div');
    const h = document.createElement('h3');
    h.textContent = title;
    const p = document.createElement('p');
    p.textContent = body;
    box.append(h, p);
    if (hop) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn btn-ghost';
      b.dataset.hop = hop;
      b.textContent = 'Inspect that address';
      box.append(b);
    }
    li.append(box);
    on.out.append(li);
  };

  const setWarn = (open) => {
    on.warn.classList.toggle('open', open);
    on.warn.inert = !open;
    on.open.setAttribute('aria-expanded', String(open));
  };

  const setBusy = (busy) => {
    on.box.classList.toggle('busy', busy);
    on.open.disabled = busy;
    on.open.querySelector('.lbl').textContent = busy ? 'Checking' : 'Check online';
  };

  const ageText = (d) => (d < 1 ? 'less than a day' : d < 60 ? `${d} days` : d < 730 ? `about ${Math.round(d / 30)} months` : `about ${Math.round(d / 365)} years`);
  const whyText = (w) => (/status (403|429)/.test(w) ? ' The registry refused an automated lookup, which some do.'
    : /status 404/.test(w) ? ' No record was found for it.'
      : w === 'no answer' ? ' The registry did not answer in time.' : ` Lookup result: ${w}.`);
  const hostOf = (x) => { try { return new URL(x).hostname; } catch { return x; } };

  const resetOnline = (a) => {
    checkId++;
    on.box.hidden = !ONLINE_API || !a.host;
    on.out.textContent = '';
    on.params.checked = false;
    setBusy(false);
    setWarn(false);
  };

  const showOnline = (d) => {
    on.out.textContent = '';
    const chain = d.chain || [];
    const hops = chain.length - 1;
    if (hops > 0) {
      const fa = d.final ? analyze(d.final) : null;
      const level = fa && !fa.error && RANK[fa.level] >= 2 ? fa.level : 'info';
      const names = chain.map((c) => hostOf(c.url)).filter((x, i, arr) => i === 0 || x !== arr[i - 1]);
      const verdict = level === 'danger' ? ' The final address looks dangerous.' : level === 'warn' ? ' The final address looks suspicious.' : '';
      onFind(level, SHORTENERS.has(current.reg) ? 'Short link expanded' : 'This link redirects',
        `It passes through ${hops} redirect${hops > 1 ? 's' : ''}: ${names.join(' \u2192 ')}.${verdict}${chain.some((c) => c.page) ? ' Part of it is done by code inside the page.' : ''}${d.truncated ? ' It was still redirecting when the check stopped.' : ''}`,
        d.blocked ? '' : d.final);
    } else if (d.reached === false) {
      onFind('info', 'Could not reach the link', 'The server could not open it. It may be down, or it may block checks like this one.');
    } else {
      const st = chain.length ? chain[chain.length - 1].status : 0;
      if (st >= 200 && st < 300) onFind('info', 'No redirects found', `The server answered directly (status ${st}). Some pages still send you on with scripts this check cannot run.`);
      else onFind('info', 'The site did not give a normal answer', `It replied with status ${st}. It may block automated checks, so where the link ends up is unknown.`);
    }
    if (current.finds && current.finds.some((f) => f.title === 'Known IP logger')) {
      onFind('danger', 'Where it ends up does not make it safe', 'IP loggers usually record your visit and then send you on to a harmless page, like Netflix. Do not open it.');
    }
    if (d.blocked) onFind('warn', 'Redirects somewhere unsafe to follow', 'The link tries to send visitors to an address the check refuses to open, such as a local address or a non-web link.');

    (d.ages || []).forEach((g) => {
      if (g.registered) {
        onFind(g.days < 30 ? 'warn' : 'ok', 'Domain age: ' + g.host, `Registered ${ageText(g.days)} ago.${g.days < 30 ? ' Brand-new domains are often used for scams.' : ''}`);
      } else {
        onFind('info', 'Domain age unknown: ' + g.host, 'The registry did not share a registration date for this domain.' + (g.why ? whyText(g.why) : ''));
      }
    });

    const uh = d.urlhaus || {};
    if (uh.listed) onFind('danger', 'On a malware blocklist', `URLhaus lists this link${uh.threat ? ' as ' + uh.threat.replace(/_/g, ' ') : ''}. Do not open it.`);
    else if (uh.listed === false && current.finds && current.finds.some((f) => f.title === 'Address on a malware blocklist')) {
      onFind('warn', 'This exact link is not listed', 'But the address it is on is listed for malware. Treat it as unsafe.');
    } else if (uh.listed === false) onFind('ok', 'Not on the URLhaus blocklist', 'That does not prove it is safe. New scams take time to be listed.');
    else onFind('info', 'Blocklist not checked', 'The blocklist could not be checked this time.');
  };

  on.open.addEventListener('click', () => setWarn(!on.warn.classList.contains('open')));
  on.cancel.addEventListener('click', () => setWarn(false));

  on.go.addEventListener('click', async () => {
    if (!current || !ONLINE_API) return;
    const u = current.u;
    const target = u.protocol + '//' + u.host + u.pathname + (on.params.checked ? u.search : '');
    const id = ++checkId;
    on.params.checked = false;
    setWarn(false);
    on.out.textContent = '';
    setBusy(true);
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 20000);
    try {
      const r = await fetch(ONLINE_API, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: target }),
        signal: ctl.signal
      });
      if (r.status === 429) throw new Error('Too many checks. Try again in a minute.');
      if (!r.ok) throw new Error('The check service could not check this link.');
      const data = await r.json();
      if (id !== checkId) return;
      showOnline(data);
    } catch (err) {
      if (id !== checkId) return;
      on.out.textContent = '';
      onFind('warn', 'Could not check online',
        err.name === 'AbortError' ? 'The check took too long.' : err instanceof TypeError ? 'Could not reach the check service.' : err.message);
    } finally {
      clearTimeout(timer);
      if (id === checkId) setBusy(false);
    }
  });

  on.out.addEventListener('click', (e) => {
    const b = e.target.closest('[data-hop]');
    if (!b) return;
    el.url.value = b.dataset.hop;
    run(b.dataset.hop);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  el.form.addEventListener('submit', (e) => { e.preventDefault(); run(el.url.value); });
  el.url.addEventListener('paste', () => setTimeout(() => run(el.url.value), 0));

  document.querySelectorAll('.chip').forEach((c) => c.addEventListener('click', () => {
    el.url.value = c.dataset.ex;
    run(c.dataset.ex);
    el.result.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }));

  el.finds.addEventListener('click', (e) => {
    const b = e.target.closest('[data-hop]');
    if (!b) return;
    el.url.value = b.dataset.hop;
    run(b.dataset.hop);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  el.copyClean.addEventListener('click', () => current && current.clean && copyText(current.clean, el.copyClean));
  el.copyDefang.addEventListener('click', () => current && copyText(current.defang, el.copyDefang));
  el.copyHost.addEventListener('click', () => current && current.host && copyText(current.host.replace(/\./g, '[.]'), el.copyHost));
  el.clear.addEventListener('click', () => {
    el.url.value = '';
    el.result.hidden = true;
    current = null;
    say('');
    el.url.focus();
  });

  const qUrl = new URLSearchParams(location.search).get('url');
  if (qUrl) {
    el.url.value = qUrl;
    run(qUrl);
  }
})();
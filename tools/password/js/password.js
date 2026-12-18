(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);

  const el = {
    tabCheck: $('tabCheck'),
    tabGen: $('tabGen'),
    panelCheck: $('panelCheck'),
    panelGen: $('panelGen'),
    pwInput: $('pwInput'),
    toggleVis: $('toggleVis'),
    checkResult: $('checkResult'),
    meterFill: $('meterFill'),
    verdict: $('verdict'),
    finds: $('finds'),
    statsList: $('statsList'),
    subChars: $('subChars'),
    subWords: $('subWords'),
    genOut: $('genOut'),
    genEntropy: $('genEntropy'),
    regenBtn: $('regenBtn'),
    copyGen: $('copyGen'),
    charOpts: $('charOpts'),
    wordOpts: $('wordOpts'),
    lenRange: $('lenRange'),
    lenVal: $('lenVal'),
    optUpper: $('optUpper'),
    optLower: $('optLower'),
    optNum: $('optNum'),
    optSym: $('optSym'),
    optAmbig: $('optAmbig'),
    wordsRange: $('wordsRange'),
    wordsVal: $('wordsVal'),
    wordSep: $('wordSep'),
    wordCap: $('wordCap'),
    wordNum: $('wordNum'),
  };

  // 256 memorable, unambiguous words (8 bits per word)
  const WORDS = [
    'acorn','amber','anchor','angel','apple','apron','arch','arrow','atlas','audio','autumn','avocado',
    'badge','baker','bamboo','banjo','barn','barrel','basil','beacon','bear','bench','berry','birch',
    'blade','blanket','blaze','bloom','board','boat','bolt','bonnet','book','boots','border','boulder',
    'branch','brass','bread','breeze','brick','bridge','brook','broom','brush','bubble','bucket','bugle',
    'cabin','cable','cactus','cage','cake','camel','camera','camp','canal','candle','candy','canyon',
    'cape','carbon','card','cargo','carpet','carrot','cart','castle','cedar','cellar','chain','chair',
    'chalk','charm','chart','chase','cheese','cherry','chess','chest','chime','chip','chord','cider',
    'cigar','circle','cliff','climb','clock','cloth','cloud','clover','coach','coast','cobra','coffee',
    'coil','coin','collar','comet','comic','compass','copper','coral','cork','corner','cotton','couch',
    'cover','crane','crate','creek','crest','crisp','crown','crumb','crust','crystal','cube','cupboard',
    'curtain','cycle','daisy','dance','dawn','delta','denim','desert','desk','dial','diamond','diary',
    'diner','dish','dock','dodge','dolphin','dome','door','dot','dove','dragon','drain','drama',
    'dream','dress','drift','drill','drink','drive','drop','drum','duck','dune','dusk','dust',
    'eagle','earth','echo','edge','elbow','elder','elm','ember','emerald','engine','envelope','equal',
    'fabric','falcon','fancy','farm','feather','fence','fern','ferry','fever','field','fig','filter',
    'finger','fire','fish','flag','flame','flash','flask','fleet','flight','flint','float','flock',
    'floor','flower','flute','foam','focus','fog','folder','forest','forge','fork','fort','fossil',
    'fountain','fox','frame','frost','fruit','fuel','funnel','gadget','galaxy','garden','garlic','gate',
    'gauge','gazelle','gear','gem','giant','ginger','giraffe','glacier','glass','glide','globe','glove',
    'glow','glue','goat','gold','golf','goose','grain','grape','graph','grass','gravel','gravity',
    'green','grid','grill','grin','groove','ground','group','grove','guard','guitar','gull','gust',
    'habit','hammer','hammock','handle','harbor','harp','harvest','hat','haven','hawk','hazel','heart',
    'heath','hedge','helmet','heron','hill','hinge','hippo','hive','hobby','hockey','hollow','honey',
    'hood','hook','horizon','horn','horse','hotel','hound','hour','house','hover','hub','hull',
    'human','humor','hunter','hurdle','icicle','icon','igloo','image','index','indigo','ink','inlet'
  ].slice(0, 256);

  const COMMON = new Set([
    'password','123456','12345678','123456789','12345','1234','111111','123123','qwerty','abc123',
    'password1','admin','letmein','welcome','monkey','dragon','master','sunshine','princess','football',
    'baseball','iloveyou','trustno1','1234567890','000000','654321','qwertyuiop','asdfghjkl','zxcvbnm',
    'passw0rd','p@ssword','p@ssw0rd','changeme','login','guest','root','toor','test','1q2w3e4r'
  ]);

  const WALKS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm', '1234567890', '0987654321', 'abcdefghijklmnopqrstuvwxyz'];

  let genMode = 'chars';

  // Unbiased random integer in [0, max)
  const randInt = (max) => {
    const buf = new Uint32Array(1);
    const limit = Math.floor(0x100000000 / max) * max;
    let v;
    do {
      crypto.getRandomValues(buf);
      v = buf[0];
    } while (v >= limit);
    return v % max;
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

  const formatCrackTime = (bits) => {
    // Assume fast offline GPU attacker at 10^10 guesses/sec (~33.2 bits/sec)
    const sec = Math.pow(2, Math.max(0, bits - 1)) / 1e10;
    if (sec < 1) return 'Instant';
    if (sec < 60) return `${Math.round(sec)} seconds`;
    const mins = sec / 60;
    if (mins < 60) return `${Math.round(mins)} minutes`;
    const hrs = mins / 60;
    if (hrs < 24) return `${Math.round(hrs)} hours`;
    const days = hrs / 24;
    if (days < 365) return `${Math.round(days)} days`;
    const yrs = days / 365.25;
    if (yrs < 1000) return `${Math.round(yrs).toLocaleString('en-US')} years`;
    if (yrs < 1e6) return `${Math.round(yrs / 1000).toLocaleString('en-US')} thousand years`;
    if (yrs < 1e9) return `${Math.round(yrs / 1e6).toLocaleString('en-US')} million years`;
    return 'Centuries+';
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

  const addStat = (label, value) => {
    const row = document.createElement('div');
    row.className = 'mrow';
    const dt = document.createElement('dt');
    dt.textContent = label;
    const dd = document.createElement('dd');
    dd.textContent = value;
    row.append(dt, dd);
    el.statsList.appendChild(row);
  };

  const checkPassword = (pw) => {
    if (!pw) {
      el.checkResult.hidden = true;
      return;
    }
    el.checkResult.hidden = false;
    el.finds.textContent = '';
    el.statsList.textContent = '';

    const hasLower = /[a-z]/.test(pw);
    const hasUpper = /[A-Z]/.test(pw);
    const hasNum = /[0-9]/.test(pw);
    const hasSym = /[^A-Za-z0-9]/.test(pw);

    let pool = 0;
    if (hasLower) pool += 26;
    if (hasUpper) pool += 26;
    if (hasNum) pool += 10;
    if (hasSym) pool += 32;

    const unique = new Set(pw).size;
    let bits = pw.length * Math.log2(Math.max(1, pool));

    // Penalize low character diversity
    if (unique < pw.length * 0.6) bits *= 0.75;

    const lower = pw.toLowerCase();
    const isCommon = COMMON.has(lower);
    const hasRepeat = /(.)\1{2,}/.test(pw);
    const hasWalk = WALKS.some((w) => {
      for (let i = 0; i <= w.length - 4; i++) {
        if (lower.includes(w.slice(i, i + 4))) return true;
      }
      return false;
    });
    const hasYear = /(?:19\d\d|20[0-2]\d)/.test(pw);

    if (isCommon) bits = Math.min(bits, 10);
    if (hasRepeat) bits -= 10;
    if (hasWalk) bits -= 14;
    if (hasYear) bits -= 8;
    bits = Math.max(0, Math.round(bits));

    if (isCommon) addFind('danger', 'Commonly leaked password', 'This appears in top leaked password lists and can be guessed immediately.');
    if (pw.length < 12) addFind(pw.length < 8 ? 'danger' : 'warn', `Short length (${pw.length} characters)`, 'Aim for at least 12–16 characters, or a 4–5 word passphrase.');
    if (hasWalk) addFind('warn', 'Keyboard or number sequence', 'Predictable sequences like "qwerty" or "1234" are checked first by cracking tools.');
    if (hasRepeat) addFind('warn', 'Repeated characters', 'Repeating the same character reduces effective randomness.');
    if (hasYear) addFind('warn', 'Contains a year pattern', 'Dates and years are easy to guess.');

    if (el.finds.children.length === 0) {
      addFind('ok', 'No obvious patterns found', 'Good length and character mix with no common sequences detected.');
    }

    let pct = Math.min(100, Math.round((bits / 90) * 100));
    if (isCommon) pct = 8;

    el.meterFill.style.width = `${pct}%`;
    if (bits < 36 || isCommon) {
      el.meterFill.style.background = 'var(--error)';
      el.verdict.className = 'banner alert';
      el.verdict.innerHTML = '<strong>Weak</strong> &mdash; easy to guess or crack.';
    } else if (bits < 60) {
      el.meterFill.style.background = 'var(--warning)';
      el.verdict.className = 'banner notice';
      el.verdict.innerHTML = '<strong>Fair</strong> &mdash; usable, but longer is safer.';
    } else if (bits < 80) {
      el.meterFill.style.background = 'var(--success)';
      el.verdict.className = 'banner';
      el.verdict.innerHTML = '<strong>Strong</strong> &mdash; resistant to offline cracking.';
    } else {
      el.meterFill.style.background = 'var(--text-primary)';
      el.verdict.className = 'banner';
      el.verdict.innerHTML = '<strong>Very strong</strong> &mdash; high entropy.';
    }

    const sets = [hasLower && 'lowercase', hasUpper && 'uppercase', hasNum && 'numbers', hasSym && 'symbols'].filter(Boolean);
    addStat('Length', `${pw.length} characters (${unique} unique)`);
    addStat('Estimated entropy', `~${bits} bits`);
    addStat('Offline crack time', formatCrackTime(bits));
    addStat('Character types', sets.length ? sets.join(', ') : 'None');
  };

  const generate = () => {
    if (genMode === 'chars') {
      const len = Number(el.lenRange.value);
      el.lenVal.textContent = String(len);

      let upper = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
      let lower = 'abcdefghijklmnopqrstuvwxyz';
      let nums = '0123456789';
      const syms = '!@#$%^&*()-_=+[]{};:,.?/';

      if (el.optAmbig.checked) {
        upper = upper.replace(/[OI]/g, '');
        lower = lower.replace(/[ol]/g, '');
        nums = nums.replace(/[01]/g, '');
      }

      const pools = [];
      if (el.optUpper.checked) pools.push(upper);
      if (el.optLower.checked) pools.push(lower);
      if (el.optNum.checked) pools.push(nums);
      if (el.optSym.checked) pools.push(syms);

      if (pools.length === 0) {
        el.optLower.checked = true;
        pools.push(lower);
      }

      const all = pools.join('');
      const chars = [];
      // Guarantee at least one character from each enabled pool
      for (const p of pools) {
        if (chars.length < len) chars.push(p[randInt(p.length)]);
      }
      while (chars.length < len) {
        chars.push(all[randInt(all.length)]);
      }
      // Fisher-Yates shuffle
      for (let i = chars.length - 1; i > 0; i--) {
        const j = randInt(i + 1);
        [chars[i], chars[j]] = [chars[j], chars[i]];
      }

      const out = chars.join('');
      const bits = Math.round(len * Math.log2(all.length));
      el.genOut.textContent = out;
      el.genEntropy.textContent = `~${bits} bits (${formatCrackTime(bits)})`;
    } else {
      const count = Number(el.wordsRange.value);
      el.wordsVal.textContent = String(count);
      const sep = el.wordSep.value;
      const cap = el.wordCap.checked;
      const addNum = el.wordNum.checked;

      const picked = [];
      for (let i = 0; i < count; i++) {
        let w = WORDS[randInt(WORDS.length)];
        if (cap) w = w[0].toUpperCase() + w.slice(1);
        picked.push(w);
      }
      if (addNum) {
        const idx = randInt(picked.length);
        picked[idx] += String(randInt(100));
      }

      const bits = count * 8 + (addNum ? 7 : 0);
      el.genOut.textContent = picked.join(sep);
      el.genEntropy.textContent = `~${bits} bits (${formatCrackTime(bits)})`;
    }
  };

  const setMainTab = (tab) => {
    const isCheck = tab === 'check';
    el.tabCheck.setAttribute('aria-selected', String(isCheck));
    el.tabGen.setAttribute('aria-selected', String(!isCheck));
    el.panelCheck.hidden = !isCheck;
    el.panelGen.hidden = isCheck;
    if (!isCheck && !el.genOut.textContent) generate();
  };

  const setGenSub = (sub) => {
    genMode = sub;
    const isChars = sub === 'chars';
    el.subChars.setAttribute('aria-selected', String(isChars));
    el.subWords.setAttribute('aria-selected', String(!isChars));
    el.charOpts.hidden = !isChars;
    el.wordOpts.hidden = isChars;
    generate();
  };

  el.tabCheck.addEventListener('click', () => setMainTab('check'));
  el.tabGen.addEventListener('click', () => setMainTab('gen'));
  el.subChars.addEventListener('click', () => setGenSub('chars'));
  el.subWords.addEventListener('click', () => setGenSub('words'));

  el.pwInput.addEventListener('input', () => checkPassword(el.pwInput.value));
  el.toggleVis.addEventListener('click', () => {
    const show = el.pwInput.type === 'password';
    el.pwInput.type = show ? 'text' : 'password';
    el.toggleVis.textContent = show ? 'Hide' : 'Show';
    el.toggleVis.setAttribute('aria-pressed', String(show));
  });

  [el.lenRange, el.optUpper, el.optLower, el.optNum, el.optSym, el.optAmbig,
    el.wordsRange, el.wordSep, el.wordCap, el.wordNum].forEach((ctrl) => {
    ctrl.addEventListener('input', generate);
    ctrl.addEventListener('change', generate);
  });

  el.regenBtn.addEventListener('click', generate);
  el.copyGen.addEventListener('click', () => copyText(el.genOut.textContent, el.copyGen));
})();

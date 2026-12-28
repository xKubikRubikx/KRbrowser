// KRbrowser Smart Keyboard Layout Fixer (EN <-> RU)
// Safe, isolated-world & NTP helper: never touches passwords, emails, URLs, cards, OTP, code or real English words.
(initMode, isRu) => {
  const modeVal = ['auto', 'hint', 'off'].includes(initMode) ? initMode : 'auto';
  globalThis.__krSmartLayoutMode = modeVal;
  if (globalThis.__krSmartLayoutInstalled) return;
  globalThis.__krSmartLayoutInstalled = true;

  const L = (ru, en) => (isRu ? ru : en);
  const EN_CHARS = "qwertyuiop[]asdfghjkl;'zxcvbnm,.`QWERTYUIOP{}ASDFGHJKL:\"ZXCVBNM<>~";
  const RU_CHARS = "йцукенгшщзхъфывапролджэячсмитьбюёЙЦУКЕНГШЩЗХЪФЫВАПРОЛДЖЭЯЧСМИТЬБЮЁ";
  let EN2RU = null, RU2EN = null, EN_SAFE = null, RU_BI = null, EN_BI = null;

  function ensureDicts() {
    if (EN_SAFE) return;
    EN2RU = Object.create(null);
    RU2EN = Object.create(null);
    for (let i = 0; i < EN_CHARS.length; i++) {
      EN2RU[EN_CHARS[i]] = RU_CHARS[i];
      RU2EN[RU_CHARS[i]] = EN_CHARS[i];
    }
    // Curated English / tech / brand whitelist — never auto-converted to Russian
    EN_SAFE = new Set((
      'the and for you with that this have from your they will what when where which there their about would could should ' +
      'hello world thanks please sorry good great nice cool awesome welcome friend family people house home time year day way ' +
      'work play watch movie film anime news weather music video audio photo image picture story book game chat call mail ' +
      'maps drive cloud store shop price order phone number street city country russia moscow english russian german french ' +
      'browser chrome chromium edge firefox safari opera brave vivaldi yandex google youtube github gitlab bitbucket telegram ' +
      'discord steam twitch reddit wikipedia amazon apple microsoft android iphone ipad macbook windows linux ubuntu debian ' +
      'nvidia amd intel docker kubernetes nginx caddy react vue angular svelte nextjs vite webpack babel eslint prettier ' +
      'node nodejs npm pnpm yarn deno python pip conda rust cargo golang java kotlin swift dart flutter dotnet csharp cpp ' +
      'html css scss sass json yaml toml xml sql sqlite postgres mysql redis mongo graphql rest grpc http https ws wss ' +
      'ssh scp ftp smtp imap dns vpn proxy socks vless trojan xray singbox hysteria wireguard openvpn cloudflare ' +
      'figma notion linear vercel netlify heroku render railway supabase firebase stripe zapier openai chatgpt claude gemini ' +
      'cursor windsurf codex ollama lmstudio wavespeed midjourney kling runway suno elevenlabs spotify netflix tiktok ' +
      'instagram facebook twitter linkedin whatsapp viber skype zoom slack trello jira confluence dropbox onedrive icloud ' +
      'search settings profile account login signin signup logout password email address server client host port local remote ' +
      'update upgrade install uninstall setup portable release build debug test check verify sign hash sha key token auth ' +
      'user admin root guest system memory cache disk file folder path link open close save load read write edit copy paste ' +
      'cut undo redo delete remove clear reset create add new old top best fast slow high low full auto manual mode off on ' +
      'dark light black white blue green red yellow orange purple pink cyan teal gold silver glass space planet earth mars ' +
      'saturn sun moon star galaxy nebula orbit orbital eclipse singularity snow winter spring summer autumn night morning ' +
      'today tomorrow yesterday next back prev forward reload refresh download upload export import backup restore sync ' +
      'tab tabs window menu panel dialog modal popup toast pill card grid list table form input button label icon logo ' +
      'font style theme color accent border radius shadow blur glow hover focus active click drag drop scroll resize ' +
      'true false null none void const let var func function class return async await import export default switch case ' +
      'while break continue catch throw try finally super static public private protected interface type enum struct ' +
      'screen monitor display pixel canvas webgl webgpu shader texture frame rate ping speed power battery network ' +
      'minecraft dota valorant fortnite roblox cyberpunk witcher skyrim fallout gta csgo pubg apex warframe destiny ' +
      'translate translator voice speech text word words letter layout keyboard mouse touch trackpad'
    ).split(' '));
    // High-frequency Russian & English bigrams
    RU_BI = new Set((
      'ст но то на ен ов ни ра во ко по пр го ро ал не ос ол ли ер ор ка та от ре ел ло ан ет те ом ин де ле ла до да ' +
      'ва ть ся ри ве об мо од ит ми ти ви ам ак за ем ил ие ой ей ая ые ий ый ск вс чт гд зд кт чн сл тр кр гл пл бл ' +
      'вр др гр бр св тв дв кв зв жн шн ль нь рь сь чь ме пе се же ше че бе ге ке ма па са жа ша ча ба га ха фа со бо ' +
      'жо зо фо хо му пу су бу гу ду жу зу ку лу ну ру ту фу ху мы пы сы бы вы ды зы кы лы ны ры ты ят ют ющ ящ ' +
      'од уд ид ед ад яд ча ща чу щу жи ши ка ки ку ке ко га ги гу ге ха хи ху хе при про пер под раз рас без воз вы ' +
      'уж ещ ту та че чё по го мо во но ро ло то со бо до ко фо хо цо шо що ' +
      'ян нд ек кс тс нс рс лс мс ав ев ив ув ыв яв ан он ун ын ар ир ур ыр ил ул ыл ас ес ис ус ыс ат ут ыт ' +
      'ик ок ук ык им ум ым аж еж иж ож уж аз ез из оз уз ай уй яз яв ям ях яс юж сп сн см ст ск вк вд вз вн вр вл ' +
      'гн гр гл дн др дв жд зн зд кл кн кр мн нк нт нц пк пл пр рк рн рт рж ск сл см сн сп ст тк тн тр фр хв хл хр ' +
      'цв чк чн чт шк шл шн щн ьн ьс ьт'
    ).split(' '));
    EN_BI = new Set((
      'th he in er an re on at en nd ti es or te of ed is it al ar st to nt ng se ha as ou io le ve co me de hi ri ro ' +
      'ic ne ea ra ce li ch ll be ma si om ur ca el ta la ns di fo ho pe ec pr no ct us ac ot il tr ly nc et ut ss so ' +
      'rs un lo wa ge ie wh ee wi em ad ol rt po we na ul ni ts mo ow pa im mi ai sh ir su id os iv ia am fi ci vi pl ' +
      'ig tu ev ld ry mp fe bl ab gh ty op wo sa ay ex fr oo ck ph qu wr kn'
    ).split(' '));
  }

  function mapEnToRu(s) {
    ensureDicts();
    let out = '';
    for (let i = 0; i < s.length; i++) out += EN2RU[s[i]] || s[i];
    return out;
  }
  function mapRuToEn(s) {
    ensureDicts();
    let out = '';
    for (let i = 0; i < s.length; i++) out += RU2EN[s[i]] || s[i];
    return out;
  }

  const RU_VOWELS = /[аеёиоуыэюя]/i;
  const EN_VOWELS = /[aeiouy]/i;

  const RU_IMPOSSIBLE = /(?:^[ъьы]|[ъьы][ъь]|ъ[^еёюя]|й[ъь]|ы[ъь]|[чщ][ыяю]|[жш]ы|ьь|ъъ|ъ$)/i;
  const EN_BAD_CLUSTERS = /(?:[bcdfghjklmnpqrstvwxz]{4,}|^[zxqj][bcdfghjklmnpqrstvwxz]|ghb|rfr|ltk|zyl|gju|crj|dht|xnj|njk|ybx|ghj|crf|djn|vty|gjl|pfq|tcn|pyf|cvj|rjn|dct|vjq|ndj|rnj|ult|rjl|pfg|ctq|ntg|cnh|rjh|ytd|gjc|plt|dcr|djt|gjb|gjn|rjv|gjk|cth|ntk|dtk|ptv|gkb|rfh|gfh|ckj|rkb|xth|xbn|gbd|vby|gth|dth|ctv|ptk|gfn|cjt|ghf|nhb|ldt|jlb|xtn|gzn|itc|djc|ltd|ltc|vbh|ljv|ujl|lty|yjx|enh|dtx|pfd|dxt|ctu|rju)/i;

  const UNSAFE_META = /pass(?:word|code|wd)?|парол|сч[её]т|security.?code|secret|token|otp|one.time|verification|карты|карта|плат[её]ж|код подтверждения|credit|debit|card|bank|payment|cc-|cv[vc]|csc|iban|expiry|billing|authenticator|pin.?code|wallet|seed.?phrase|email|e-mail|login|username|логин|почт|url|website|domain|сайт|адрес/i;
  const CODE_SEL = 'code,pre,.monaco-editor,.CodeMirror,.cm-editor,.ace_editor,[data-language],[role="code"]';

  function isSafeEditable(node) {
    if (!node || document.visibilityState !== 'visible') return false;
    const isInput = node instanceof HTMLInputElement;
    const isTa = node instanceof HTMLTextAreaElement;
    const isRich = !!node.isContentEditable;
    if (!isInput && !isTa && !isRich) return false;
    if (isInput) {
      const t = (node.type || 'text').toLowerCase();
      if (t !== 'text' && t !== 'search') return false;
      if (node.disabled || node.readOnly) return false;
      const ac = (node.autocomplete || '').toLowerCase();
      if (ac && ac !== 'off' && ac !== 'on' && ac !== 'search') return false;
    }
    if (isTa && (node.disabled || node.readOnly)) return false;
    if (node.closest(CODE_SEL)) return false;
    if (/(?:checkout|payment|billing|password|login|signin|wallet|auth)/i.test(location.pathname)) return false;
    if (node.closest('form')?.querySelector('input[type=password],[autocomplete^="cc-"],[autocomplete="one-time-code"]')) return false;
    for (let n = node; n && n !== document.documentElement; n = n.parentElement) {
      if (n.id === 'q') return true; // KRbrowser New Tab search box is always safe
      const meta = ['name', 'id', 'autocomplete', 'aria-label', 'placeholder', 'data-testid']
        .map(k => n.getAttribute(k) || '').join(' ');
      if (UNSAFE_META.test(meta)) return false;
      try {
        if (getComputedStyle(n).webkitTextSecurity !== 'none') return false;
      } catch {}
    }
    return true;
  }

  function isSkippedToken(word) {
    if (!word || word.length < 2 || word.length > 48) return true;
    if (/\d/.test(word)) return true; // skip numbers/codes like v3, mp4, x64, 123
    if (/[@/\\:#$%^&*+=|?!]/.test(word)) return true; // skip emails, URLs, paths, handles
    if (/^(?:https?|www\.|ftp|kr:|chrome:)/i.test(word)) return true;
    if (/\.(?:com|ru|net|org|io|dev|gg|tv|me|ai|co|uk|de|fr|jp|cn|js|ts|py|cs|cc|h|md|exe|zip|png|jpg|webp|mp4|mp3|pdf|txt|json|xml|html|css)$/i.test(word)) return true;
    if (word.includes('_')) return true; // snake_case identifiers
    if (/^[A-Z]{2,}$/.test(word)) return true; // ALL CAPS acronyms (VPN, GPU, CPU, API)
    if (/[a-z][A-Z]/.test(word)) return true; // camelCase
    return false;
  }

  function bigramScore(low, set) {
    if (low.length < 2) return 0;
    let hits = 0;
    for (let i = 0; i < low.length - 1; i++) {
      if (set.has(low.slice(i, i + 2))) hits++;
    }
    return (hits / (low.length - 1)) * 5.0;
  }

  const ignoredWords = new Set();

  // Returns { converted, dir: 'en2ru' | 'ru2en' } or null
  function detectWrongLayout(word, prevWordCyrillic) {
    if (isSkippedToken(word)) return null;
    ensureDicts();
    const low = word.toLowerCase();
    if (ignoredWords.has(low)) return null;

    const hasLatin = /[a-z]/i.test(word);
    const hasCyr = /[а-яё]/i.test(word);
    if (hasLatin && hasCyr) return null; // mixed script

    // Case 1: Typed in English layout instead of Russian
    if (hasLatin && /^[a-zA-Z\[\];',.`{}:"<>~]+$/.test(word)) {
      if (EN_SAFE.has(low)) return null;
      const hasPunctLetter = /[\[\];',.`{}:"<>~]/.test(word);
      const ru = mapEnToRu(word);
      if (!/^[а-яёА-ЯЁ]+$/.test(ru)) return null;
      const ruLow = ru.toLowerCase();
      if (!RU_VOWELS.test(ruLow) || RU_IMPOSSIBLE.test(ruLow)) return null;

      // 2-letter words: only auto-convert if previous word in sentence was Cyrillic
      // (avoids touching standalone 'yt', 'ok', 'hi', 'no', 'go', 'to', 'in', 'on')
      if (word.length === 2) {
        if (!prevWordCyrillic) return null;
        const SAFE_2 = new Set(['lf', 'yt', 'yf', 'gj', 'pf', 'bp', 'jn', 'lj', 'jy', 'ns', 'nj', 'dj', 'xt', 'rf']);
        return SAFE_2.has(low) ? { converted: ru, dir: 'en2ru' } : null;
      }

      // Punctuation letters embedded inside a word (e.g. hf,jnftn -> работает, ,hfepth -> браузер, vj;yj -> можно)
      if (hasPunctLetter) {
        const ruSc = bigramScore(ruLow, RU_BI);
        if (ruSc >= 0.8 || ruLow.length >= 4) return { converted: ru, dir: 'en2ru' };
        return null;
      }

      // Pure Latin letters (length >= 3)
      let enScore = bigramScore(low, EN_BI);
      if (!EN_VOWELS.test(low)) enScore -= 4.2;
      if (EN_BAD_CLUSTERS.test(low)) enScore -= 2.8;
      if (/[jqxz]/.test(low)) enScore -= 0.7;

      let ruScore = bigramScore(ruLow, RU_BI);
      if (/^(?:при|про|пер|под|раз|рас|по|на|за|от|до|не|ни|с|в)/.test(ruLow) && ruLow.length >= 5) ruScore += 0.7;
      if (/(?:ость|ение|ание|ться|ать|ять|еть|ить|ого|его|ому|ему|ский|ная|ное|ные)$/.test(ruLow)) ruScore += 1.1;

      if (ruScore >= enScore + 2.2 && ruScore >= 1.2) {
        return { converted: ru, dir: 'en2ru' };
      }
      // Vowel-less English words that form valid Russian (rfr->как, ltkf->дела, xnj->что, tckb->если, dct->все, rnj->кто, ult->где)
      if (!EN_VOWELS.test(low) && ruScore >= 0.5) {
        return { converted: ru, dir: 'en2ru' };
      }
      return null;
    }

    // Case 2: Typed in Russian layout instead of English (e.g. руддщ -> hello, пщщпду -> google)
    if (hasCyr && /^[а-яёА-ЯЁ]+$/.test(word) && word.length >= 3) {
      const en = mapRuToEn(word);
      if (!/^[a-zA-Z]+$/.test(en)) return null;
      const enLow = en.toLowerCase();
      if (!EN_VOWELS.test(enLow)) return null;
      const ruLow = low;
      const ruBad = !RU_VOWELS.test(ruLow) || RU_IMPOSSIBLE.test(ruLow) || /(?:[пбвгджзклмнрстфхцчшщ]{4,}|щщ|ъ|ыы|йй)/i.test(ruLow);
      const ruScore = bigramScore(ruLow, RU_BI) - (ruBad ? 3.5 : 0);
      let enScore = bigramScore(enLow, EN_BI);
      if (EN_SAFE.has(enLow)) enScore += 3.5;
      if (enScore >= ruScore + 2.4 && (EN_SAFE.has(enLow) || ruBad)) {
        return { converted: en, dir: 'ru2en' };
      }
    }
    return null;
  }

  function flipTextUnconditional(text) {
    let lat = 0, cyr = 0;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (/[a-zA-Z]/.test(c)) lat++;
      else if (/[а-яёА-ЯЁ]/.test(c)) cyr++;
    }
    if (!lat && !cyr) return null;
    return lat >= cyr ? mapEnToRu(text) : mapRuToEn(text);
  }

  function getWordBeforeCaret(el) {
    if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
      if (el.selectionStart !== el.selectionEnd) return null;
      const pos = el.selectionStart;
      if (!pos) return null;
      const val = el.value;
      const before = val.slice(0, pos);
      const m = before.match(/([^\s]+)$/);
      if (!m) return null;
      const word = m[1];
      const start = pos - word.length;
      const prevChunk = before.slice(0, start).trimEnd();
      const prevM = prevChunk.match(/([^\s]+)$/);
      const prevCyr = !!(prevM && /[а-яё]/i.test(prevM[1]));
      return { kind: 'input', el, word, start, end: pos, prevCyr };
    }
    if (el.isContentEditable) {
      const sel = window.getSelection();
      if (!sel || !sel.isCollapsed || !sel.anchorNode || sel.anchorNode.nodeType !== Node.TEXT_NODE) return null;
      const node = sel.anchorNode;
      const pos = sel.anchorOffset;
      if (!pos) return null;
      const before = node.data.slice(0, pos);
      const m = before.match(/([^\s]+)$/);
      if (!m) return null;
      const word = m[1];
      const start = pos - word.length;
      const prevChunk = before.slice(0, start).trimEnd();
      const prevM = prevChunk.match(/([^\s]+)$/);
      const prevCyr = !!(prevM && /[а-яё]/i.test(prevM[1]));
      return { kind: 'ce', el, node, word, start, end: pos, prevCyr };
    }
    return null;
  }

  function replaceToken(ctx, replacement) {
    if (ctx.kind === 'input') {
      const el = ctx.el;
      el.focus();
      el.setSelectionRange(ctx.start, ctx.end);
      const ok = document.execCommand('insertText', false, replacement);
      if (!ok) {
        el.setRangeText(replacement, ctx.start, ctx.end, 'end');
        el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertReplacementText', data: replacement }));
      }
      return true;
    }
    if (ctx.kind === 'ce') {
      const sel = window.getSelection();
      const range = document.createRange();
      range.setStart(ctx.node, ctx.start);
      range.setEnd(ctx.node, ctx.end);
      sel.removeAllRanges();
      sel.addRange(range);
      return document.execCommand('insertText', false, replacement);
    }
    return false;
  }

  // Lazy Orbital Glass closed Shadow DOM chip (created ONLY on first hint/toast — 0 DOM overhead otherwise)
  let uiHost = null, uiBtn = null, uiSub = null, uiTimer = 0;
  let pendingHint = null;
  let lastAutoFix = null;

  function ensureUi() {
    if (uiHost) {
      if (!uiHost.isConnected && document.documentElement) document.documentElement.appendChild(uiHost);
      return;
    }
    uiHost = document.createElement('div');
    uiHost.setAttribute('data-kr-layout-ui', '1');
    uiHost.style.cssText = 'position:fixed;left:0;top:0;z-index:2147483646;pointer-events:none;display:none;';
    const sh = uiHost.attachShadow({ mode: 'closed' });
    const st = document.createElement('style');
    st.textContent = `
      :host{all:initial}
      .chip{
        pointer-events:auto;display:inline-flex;align-items:center;gap:8px;
        height:30px;padding:0 11px;border-radius:999px;
        font-family:"Segoe UI Variable","Segoe UI",system-ui,sans-serif;
        font-size:12px;font-weight:500;color:#EEF6FC;
        background:rgba(12,20,31,0.92);
        border:1px solid rgba(91,182,245,0.48);
        box-shadow:0 8px 24px rgba(0,0,0,0.48),inset 0 1px 0 rgba(225,245,255,0.18);
        cursor:pointer;user-select:none;
        transition:background .14s,border-color .14s,transform .14s;
      }
      .chip:hover{background:rgba(20,34,52,0.96);border-color:rgba(168,223,245,0.78)}
      .sub{font-size:10.5px;color:#8EA5BC;padding-left:4px;border-left:1px solid rgba(195,224,248,0.18)}
    `;
    uiBtn = document.createElement('button');
    uiBtn.type = 'button';
    uiBtn.className = 'chip';
    uiSub = document.createElement('span');
    uiSub.className = 'sub';
    sh.append(st, uiBtn);
    if (document.documentElement) document.documentElement.appendChild(uiHost);
  }

  function hideUi() {
    clearTimeout(uiTimer);
    pendingHint = null;
    if (uiHost) uiHost.style.display = 'none';
  }

  function showChip(el, text, subText, onClick, ttlMs) {
    ensureUi();
    const r = el.getBoundingClientRect();
    if (!r.width && !r.height) return;
    uiBtn.replaceChildren(document.createTextNode(text));
    if (subText) {
      uiSub.textContent = subText;
      uiBtn.appendChild(uiSub);
    }
    uiBtn.onmousedown = (e) => { e.preventDefault(); e.stopPropagation(); onClick(); };
    const x = Math.min(window.innerWidth - 220, Math.max(8, r.left + 6));
    const y = r.top > 42 ? r.top - 36 : Math.min(window.innerHeight - 38, r.bottom + 6);
    uiHost.style.left = Math.round(x) + 'px';
    uiHost.style.top = Math.round(y) + 'px';
    uiHost.style.display = 'block';
    clearTimeout(uiTimer);
    uiTimer = setTimeout(hideUi, ttlMs);
  }

  function applyUndoLast() {
    if (!lastAutoFix) return;
    const fix = lastAutoFix;
    lastAutoFix = null;
    ignoredWords.add(fix.orig.toLowerCase());
    hideUi();
    if (fix.el && fix.el.isConnected) {
      fix.el.focus();
      document.execCommand('undo');
    }
  }

  // Manual hotkey: Alt+Shift+R or Pause/Break flips selection OR word before caret unconditionally
  function handleManualFlip(el) {
    if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
      if (el.selectionStart !== el.selectionEnd) {
        const sel = el.value.slice(el.selectionStart, el.selectionEnd);
        const flipped = flipTextUnconditional(sel);
        if (flipped) {
          replaceToken({ kind: 'input', el, start: el.selectionStart, end: el.selectionEnd }, flipped);
          return true;
        }
        return false;
      }
    } else if (el.isContentEditable) {
      const s = window.getSelection();
      if (s && !s.isCollapsed) {
        const flipped = flipTextUnconditional(s.toString());
        if (flipped) return document.execCommand('insertText', false, flipped);
        return false;
      }
    }
    const ctx = getWordBeforeCaret(el);
    if (!ctx) return false;
    const flipped = flipTextUnconditional(ctx.word);
    if (!flipped) return false;
    replaceToken(ctx, flipped);
    showChip(el, ctx.word + ' → ' + flipped, 'KR', hideUi, 1500);
    return true;
  }

  document.addEventListener('keydown', (e) => {
    const el = document.activeElement;
    if (!isSafeEditable(el)) { hideUi(); return; }

    // Manual flip hotkey (works in all modes except explicitly off? Works even in hint/auto, and if user pressed Pause/Alt+Shift+R explicitly)
    if (e.key === 'Pause' || (e.altKey && e.shiftKey && !e.ctrlKey && (e.code === 'KeyR' || e.key.toLowerCase() === 'r' || e.key.toLowerCase() === 'к'))) {
      if (handleManualFlip(el)) {
        e.preventDefault();
        e.stopPropagation();
      }
      return;
    }

    const curMode = globalThis.__krSmartLayoutMode || 'auto';
    if (curMode === 'off') { hideUi(); return; }

    // Accept pending hint with Tab
    if (pendingHint && e.key === 'Tab' && !e.shiftKey && !e.ctrlKey && !e.altKey) {
      const ctx = getWordBeforeCaret(el);
      if (ctx && ctx.word === pendingHint.orig) {
        e.preventDefault();
        e.stopPropagation();
        replaceToken(ctx, pendingHint.converted);
        hideUi();
        return;
      }
    }

    if (e.key === 'Escape') {
      if (pendingHint) ignoredWords.add(pendingHint.orig.toLowerCase());
      hideUi();
      return;
    }

    // Undo right after auto-fix remembers user intent for this word
    if (lastAutoFix && (Date.now() - lastAutoFix.ts) < 3500 && ((e.ctrlKey && e.code === 'KeyZ') || e.key === 'Backspace')) {
      ignoredWords.add(lastAutoFix.orig.toLowerCase());
      lastAutoFix = null;
      hideUi();
      return;
    }

    // Auto mode: convert on Space (or Enter inside single-line search/text inputs)
    if (curMode === 'auto' && !e.ctrlKey && !e.altKey && !e.metaKey && !e.isComposing) {
      const isSpace = e.key === ' ';
      const isSearchEnter = e.key === 'Enter' && (el instanceof HTMLInputElement);
      if (isSpace || isSearchEnter) {
        const ctx = getWordBeforeCaret(el);
        if (ctx) {
          const hit = detectWrongLayout(ctx.word, ctx.prevCyr);
          if (hit) {
            replaceToken(ctx, hit.converted);
            lastAutoFix = { el, orig: ctx.word, converted: hit.converted, ts: Date.now() };
            showChip(el, ctx.word + ' → ' + hit.converted, L('Отменить', 'Undo'), applyUndoLast, 2200);
          }
        }
      }
    }
  }, true);

  // Hint mode: show floating Orbital Glass suggestion pill while typing
  let hintTimer = 0;
  document.addEventListener('input', () => {
    const curMode = globalThis.__krSmartLayoutMode || 'auto';
    if (curMode !== 'hint') return;
    clearTimeout(hintTimer);
    hintTimer = setTimeout(() => {
      const el = document.activeElement;
      if (!isSafeEditable(el)) { hideUi(); return; }
      const ctx = getWordBeforeCaret(el);
      if (!ctx) { hideUi(); return; }
      const hit = detectWrongLayout(ctx.word, ctx.prevCyr);
      if (!hit) { hideUi(); return; }
      pendingHint = { orig: ctx.word, converted: hit.converted };
      showChip(el, hit.converted, 'Tab', () => {
        const cur = getWordBeforeCaret(el);
        if (cur && cur.word === hit.converted) { hideUi(); return; }
        if (cur && cur.word === ctx.word) replaceToken(cur, hit.converted);
        hideUi();
      }, 4500);
    }, 180);
  }, true);

  // Export clean helper for direct unit tests / NTP
  globalThis.__krSmartLayoutTest = detectWrongLayout;
}

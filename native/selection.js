// Executes only in Chromium's private isolated world. Never contacts the network.
(action, expected, replacement) => {
  const node = document.activeElement;
  if (!node || document.visibilityState !== 'visible' || node.shadowRoot ||
      node.closest('iframe,object,embed,[aria-hidden=true]')) return null;
  const field = node instanceof HTMLInputElement || node instanceof HTMLTextAreaElement;
  const rich = node.isContentEditable;
  if (field && node instanceof HTMLInputElement && !['text','search'].includes(node.type)) return null;
  const sel = window.getSelection();
  if (!field && (!sel || sel.rangeCount !== 1 || sel.isCollapsed)) return null;
  const range = field ? null : sel.getRangeAt(0);
  const target = field || rich ? node : range.commonAncestorContainer.parentElement;
  if (!target || (!field && !rich && target.closest('input,textarea,[contenteditable],button,[role="button"],select,option,summary,label[for]'))) return null;
  const unsafe = /pass(?:word|code|wd)?|парол|сч[её]т|security.?code|secret|token|otp|one.time|verification|карты|карта|плат[её]ж|код подтверждения|credit|debit|card|bank|payment|cc-|cv[vc]|csc|iban|expiry|billing|authenticator|pin.?code|wallet|seed.?phrase/i;
  if ((field || rich) && /(?:checkout|payment|billing|password|login|signin|wallet)/i.test(location.pathname)) return null;
  if (target.closest('form')?.querySelector('input[type=password],[autocomplete^="cc-"],[autocomplete="one-time-code"]')) return null;
  for (let n = target; n && n !== document.documentElement; n = n.parentElement) {
    const meta = ['name','id','autocomplete','aria-label','placeholder','title','data-testid']
        .map(k=>n.getAttribute(k)||'').join(' ');
    if (unsafe.test(meta) || getComputedStyle(n).webkitTextSecurity !== 'none') return null;
  }
  if (field && ([...node.labels||[]].some(l=>unsafe.test(l.textContent)) ||
      !['','off','on'].includes(node.autocomplete))) return null;
  const text = field ? node.value.slice(node.selectionStart,node.selectionEnd) : sel.toString();
  const letters = text.match(/\p{L}/gu);
  if (!text.trim() || !letters || letters.length < 2 || /(?:\d[\s-]*){6}|\b(?:sk-|eyJ|Bearer\s)|[\w.+-]+@[\w.-]+\./i.test(text) ||
      text.length > 2000) return null;
  const editable = (field && !node.disabled && !node.readOnly) || (rich && node.contains(range.commonAncestorContainer));
  if (action === 'replace') {
    const old = globalThis.__krSelection;
    if (!editable || !old || old.node !== node || old.text !== text || text !== expected ||
        (field ? old.from !== node.selectionStart || old.to !== node.selectionEnd :
          old.start !== range.startContainer || old.end !== range.endContainer ||
          old.from !== range.startOffset || old.to !== range.endOffset)) return false;
    delete globalThis.__krSelection;
    return document.execCommand('insertText',false,replacement);
  }
  const r = field ? node.getBoundingClientRect() : range.getBoundingClientRect();
  if (!r.width || !r.height || r.bottom < 0 || r.top > innerHeight) return null;
  globalThis.__krSelection = {node,text,start:range?.startContainer,end:range?.endContainer,
      from:field?node.selectionStart:range.startOffset,to:field?node.selectionEnd:range.endOffset};
  const source = /[а-яё]/i.test(text) ? 'ru' : /[\u4e00-\u9fff]/.test(text) ? 'zh-CN' :
      /[äöüß]/i.test(text) ? 'de' : 'en';
  return {text,editable,source,x:Math.max(0,Math.min(1,r.left/innerWidth)),
      y:Math.max(0,Math.min(1,r.bottom/innerHeight))};
}

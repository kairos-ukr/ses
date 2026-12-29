/* Утиліти, іконки та базові UI-компоненти (модалки, тости, меню). */
(function () {
  'use strict';
  const KP = (window.KP = window.KP || {});
  const U = {};

  // ---------- дані ----------
  U.uid = (p = 'id') => p + '_' + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-5);
  U.clone = (o) => (o == null ? o : JSON.parse(JSON.stringify(o)));
  U.esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  U.get = (obj, path) => String(path).split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
  U.set = (obj, path, val) => {
    const ks = String(path).split('.');
    let o = obj;
    for (let i = 0; i < ks.length - 1; i++) {
      if (o[ks[i]] == null) o[ks[i]] = /^\d+$/.test(ks[i + 1]) ? [] : {};
      o = o[ks[i]];
    }
    o[ks[ks.length - 1]] = val;
  };
  // JSON з відсортованими ключами — щоб порівняння версій не залежало від порядку полів
  U.stable = (v) => {
    if (v === null || typeof v !== 'object') return JSON.stringify(v === undefined ? null : v);
    if (Array.isArray(v)) return '[' + v.map(U.stable).join(',') + ']';
    return '{' + Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => JSON.stringify(k) + ':' + U.stable(v[k])).join(',') + '}';
  };
  U.hash = (str) => {
    let h = 5381;
    for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0;
    return (h >>> 0).toString(36) + ':' + str.length;
  };
  U.debounce = (fn, ms) => {
    let t;
    const d = (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
    d.flush = (...a) => { clearTimeout(t); fn(...a); };
    d.cancel = () => clearTimeout(t);
    return d;
  };
  U.move = (arr, i, d) => {
    const j = i + d;
    if (j < 0 || j >= arr.length) return false;
    const [x] = arr.splice(i, 1);
    arr.splice(j, 0, x);
    return true;
  };

  // ---------- числа, гроші, дати ----------
  U.num = (v) => {
    const n = typeof v === 'number' ? v : parseFloat(String(v == null ? '' : v).replace(/[\s  ]/g, '').replace(',', '.'));
    return isFinite(n) ? n : 0;
  };
  U.parseNum = (s) => {
    const t = String(s == null ? '' : s).replace(/[\s  ]/g, '').replace(',', '.');
    if (t === '' || t === '-' || t === '.') return null;
    const n = parseFloat(t);
    return isFinite(n) ? n : null;
  };
  U.numInput = (v) => (v == null || v === '' ? '' : String(v).replace('.', ','));
  const nfCache = {};
  U.fmt = (v, min = 0, max = 2) => {
    const k = min + ':' + max;
    nfCache[k] = nfCache[k] || new Intl.NumberFormat('uk-UA', { minimumFractionDigits: min, maximumFractionDigits: max });
    return nfCache[k].format(v || 0).replace(/ /g, ' ');
  };
  U.CUR = { USD: { sym: '$', name: 'USD — долар' }, EUR: { sym: '€', name: 'EUR — євро' }, UAH: { sym: 'грн', name: 'UAH — гривня' } };
  U.sym = (cur) => (U.CUR[cur] ? U.CUR[cur].sym : cur);
  U.money = (v, cur = 'USD', dec) => {
    v = U.num(v);
    if (dec == null) dec = Math.abs(v) < 100 && Math.round(v * 100) % 100 !== 0 ? 2 : 0;
    return U.fmt(v, dec, dec) + ' ' + U.sym(cur);
  };
  const pad = (n) => String(n).padStart(2, '0');
  U.today = () => { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  U.addDays = (iso, n) => {
    if (!iso) return '';
    const [y, m, d] = iso.split('-').map(Number);
    const dt = new Date(y, m - 1, d + U.num(n));
    return dt.getFullYear() + '-' + pad(dt.getMonth() + 1) + '-' + pad(dt.getDate());
  };
  U.fmtDate = (iso) => { if (!iso) return ''; const [y, m, d] = String(iso).split('-'); return d && m ? `${d}.${m}.${y}` : iso; };
  U.fmtDateTime = (ts) => {
    if (!ts) return '';
    const d = new Date(ts);
    return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}, ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };
  U.plural = (n, one, few, many) => {
    n = Math.abs(n);
    if (n % 1 !== 0) return few;
    const n10 = n % 10, n100 = n % 100;
    if (n10 === 1 && n100 !== 11) return one;
    if (n10 >= 2 && n10 <= 4 && (n100 < 12 || n100 > 14)) return few;
    return many;
  };
  U.years = (n) => (n % 1 !== 0 ? 'року' : U.plural(n, 'рік', 'роки', 'років'));
  U.safeName = (s) => String(s || '').replace(/[\\/:*?"<>|\n\r\t]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);

  // ---------- текст ----------
  const inline = (s) => U.esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
  U.rich = (text) => {
    const lines = String(text || '').split(/\r?\n/);
    let html = '', list = null, para = [];
    const flushP = () => { if (para.length) { html += '<p>' + para.map(inline).join('<br>') + '</p>'; para = []; } };
    const flushL = () => { if (list) { html += '<ul>' + list.map((li) => '<li>' + inline(li) + '</li>').join('') + '</ul>'; list = null; } };
    for (const ln of lines) {
      const m = ln.match(/^\s*[-•*]\s+(.*)$/);
      if (m) { flushP(); (list = list || []).push(m[1]); continue; }
      if (!ln.trim()) { flushP(); flushL(); continue; }
      flushL(); para.push(ln.trim());
    }
    flushP(); flushL();
    return html;
  };
  U.paragraphs = (text) => {
    // розбиває текст на блоки (абзаци/списки) для посторінкової верстки
    const out = [];
    String(text || '').split(/\r?\n\s*\r?\n/).forEach((chunk) => { if (chunk.trim()) out.push(U.rich(chunk)); });
    return out;
  };
  U.lines = (text) => String(text || '').split(/\r?\n/).map((s) => s.replace(/^\s*[-•*]\s+/, '').trim()).filter(Boolean);
  U.inline = inline;

  // ---------- файли ----------
  U.readFile = (file) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(file); });
  U.readText = (file) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsText(file, 'utf-8'); });
  U.loadImage = (src) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
  U.compressImage = async (file, maxSide = 1600, quality = 0.86) => {
    const url = await U.readFile(file);
    if (/svg/.test(file.type)) return url;
    const img = await U.loadImage(url);
    const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * scale)), h = Math.max(1, Math.round(img.naturalHeight * scale));
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, 0, 0, w, h);
    let alpha = false;
    if (/png|webp|gif/.test(file.type)) {
      const d = g.getImageData(0, 0, w, h).data;
      for (let i = 3; i < d.length; i += 64) if (d[i] < 250) { alpha = true; break; }
    }
    if (scale === 1 && file.size < 350 * 1024) return url;
    return alpha ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', quality);
  };
  U.download = (name, data, mime = 'application/json') => {
    const blob = data instanceof Blob ? data : new Blob([data], { type: mime + ';charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  };
  U.pickFiles = (accept, multiple) => new Promise((res) => {
    const i = document.createElement('input');
    i.type = 'file'; i.accept = accept || ''; i.multiple = !!multiple;
    i.onchange = () => res(Array.from(i.files || []));
    i.click();
  });

  // ---------- іконки (24×24, stroke) ----------
  const I = {
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>',
    moon: '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>',
    zap: '<path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z"/>',
    zapOff: '<path d="M12.41 6.75 13 2l-2.43 2.92M18.57 12.91 21 10h-5.34M8 8l-5 6h9l-1 8 5-6M2 2l20 20"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/>',
    battery: '<rect x="2" y="7" width="17" height="10" rx="2"/><path d="M22 11v2"/><path d="m11.5 9-2 3h3l-2 3"/>',
    panel: '<rect x="3" y="3.5" width="18" height="11" rx="1"/><path d="M3 9h18M9 3.5v11M15 3.5v11M12 14.5v4M8 20.5h8"/>',
    inverter: '<rect x="5" y="2.5" width="14" height="19" rx="2.5"/><rect x="8" y="5.5" width="8" height="4.5" rx="1"/><path d="M8.5 16c.9-1.6 1.9-1.6 2.8 0s1.9 1.6 2.8 0"/>',
    tower: '<path d="M12 2v20M2 5h20M3 3v2M7 3v2M17 3v2M21 3v2"/><path d="m19 5-7 7-7-7"/>',
    home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    building: '<path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18z"/><path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2M10 6h4M10 10h4M10 14h4M10 18h4"/>',
    layers: '<path d="m12 2 10 5-10 5L2 7l10-5z"/><path d="m2 17 10 5 10-5M2 12l10 5 10-5"/>',
    trendDown: '<path d="m23 18-9.5-9.5-5 5L1 6"/><path d="M17 18h6v-6"/>',
    trendUp: '<path d="m23 6-9.5 9.5-5-5L1 18"/><path d="M17 6h6v6"/>',
    coins: '<circle cx="8" cy="8" r="6"/><path d="M18.09 10.37A6 6 0 1 1 10.34 18M7 6h1v4M16.71 13.88l.7.71-2.82 2.82"/>',
    award: '<circle cx="12" cy="8" r="6"/><path d="M15.48 12.89 17 22l-5-3-5 3 1.52-9.11"/>',
    key: '<circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6M15.5 7.5l3 3L22 7l-3-3"/>',
    wrench: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>',
    headset: '<path d="M3 14h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a9 9 0 0 1 18 0v7a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3"/>',
    clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
    calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    checkCircle: '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><path d="M22 4 12 14.01l-3-3"/>',
    truck: '<path d="M1 3h15v13H1zM16 8h4l3 3v5h-7z"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/>',
    plug: '<path d="M12 22v-5M9 8V2M15 8V2M18 8v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V8z"/>',
    cable: '<path d="M4 9a2 2 0 0 1-2-2V5h6v2a2 2 0 0 1-2 2zM3 5V3M7 5V3"/><path d="M5 9v8.5a3.5 3.5 0 0 0 7 0v-11a3.5 3.5 0 0 1 7 0V15"/><path d="M17 21v-2M21 21v-2M16 15h6v2a2 2 0 0 1-2 2h-2a2 2 0 0 1-2-2z"/>',
    mount: '<path d="m3 14 12-9 5 5-12 9z"/><path d="M7 21v-3M17 21v-9M3 21h18"/>',
    leaf: '<path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10z"/><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/>',
    wifi: '<path d="M5 12.55a11 11 0 0 1 14.08 0M1.42 9a16 16 0 0 1 21.16 0M8.53 16.11a6 6 0 0 1 6.95 0M12 20h.01"/>',
    activity: '<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',
    star: '<path d="m12 2 3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01z"/>',
    pin: '<path d="M21 10c0 7-9 13-9 13S3 17 3 10a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/>',
    info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
    alert: '<path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><path d="M12 9v4M12 17h.01"/>',
    phone: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"/>',
    globe: '<circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>',
    mail: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 6-10 7L2 6"/>',
    user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    users: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
    percent: '<path d="M19 5 5 19"/><circle cx="6.5" cy="6.5" r="2.5"/><circle cx="17.5" cy="17.5" r="2.5"/>',
    // інтерфейс
    plus: '<path d="M12 5v14M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    trash: '<path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M10 11v6M14 11v6"/>',
    copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    up: '<path d="m18 15-6-6-6 6"/>',
    down: '<path d="m6 9 6 6 6-6"/>',
    left: '<path d="m15 18-6-6 6-6"/>',
    right: '<path d="m9 18 6-6-6-6"/>',
    back: '<path d="M19 12H5M12 19l-7-7 7-7"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    eye: '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>',
    printer: '<path d="M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
    upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/>',
    save: '<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><path d="M17 21v-8H7v8M7 3v5h8"/>',
    history: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5M12 7v5l4 2"/>',
    restore: '<path d="M1 4v6h6"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/>',
    compare: '<circle cx="18" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><path d="M13 6h3a2 2 0 0 1 2 2v7M11 18H8a2 2 0 0 1-2-2V9"/>',
    search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/>',
    more: '<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>',
    image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/>',
    file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M16 13H8M16 17H8M10 9H8"/>',
    box: '<path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><path d="M3.27 6.96 12 12.01l8.73-5.05M12 22.08V12"/>',
    sliders: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
    layout: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M9 21V9"/>',
    palette: '<circle cx="13.5" cy="6.5" r="1"/><circle cx="17.5" cy="10.5" r="1"/><circle cx="8.5" cy="7.5" r="1"/><circle cx="6.5" cy="12.5" r="1"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.93 0 1.65-.75 1.65-1.69 0-.44-.18-.84-.44-1.13-.29-.29-.44-.65-.44-1.12a1.64 1.64 0 0 1 1.67-1.67h2c3.05 0 5.55-2.5 5.55-5.55C21.97 6.01 17.46 2 12 2z"/>',
    tag: '<path d="M20.59 13.41 13.42 20.58a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><path d="M7 7h.01"/>',
    refresh: '<path d="M23 4v6h-6M1 20v-6h6"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>',
    grip: '<circle cx="9" cy="6" r="1"/><circle cx="9" cy="12" r="1"/><circle cx="9" cy="18" r="1"/><circle cx="15" cy="6" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="15" cy="18" r="1"/>',
    zoomIn: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35M11 8v6M8 11h6"/>',
    zoomOut: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35M8 11h6"/>',
    maximize: '<path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3"/>',
    database: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/>',
    dot: '<circle cx="12" cy="12" r="3"/>',
  };
  U.ICONS = I;
  U.icon = (name, cls = '') => `<svg class="i ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[name] || I.dot}</svg>`;
  U.ICON_CHOICES = [
    ['shield', 'Захист'], ['zap', 'Блискавка'], ['zapOff', 'Блекаут'], ['sun', 'Сонце'], ['moon', 'Ніч'],
    ['battery', 'Акумулятор'], ['panel', 'Сонячна панель'], ['inverter', 'Інвертор'], ['tower', 'Мережа'],
    ['home', 'Будинок'], ['building', 'Бізнес'], ['layers', 'Масштабування'], ['trendDown', 'Зниження'],
    ['trendUp', 'Зростання'], ['coins', 'Гроші'], ['award', 'Нагорода'], ['key', 'Під ключ'], ['wrench', 'Монтаж'],
    ['headset', 'Підтримка'], ['clock', 'Час'], ['calendar', 'Календар'], ['checkCircle', 'Галочка'],
    ['truck', 'Доставка'], ['plug', 'Розетка'], ['cable', 'Кабель'], ['mount', 'Конструкція'], ['leaf', 'Екологія'],
    ['wifi', 'Моніторинг'], ['activity', 'Активність'], ['star', 'Зірка'], ['pin', 'Локація'], ['users', 'Люди'],
    ['info', 'Інфо'],
  ];

  // ---------- двостороння прив'язка форм ----------
  // <input data-bind="a.b.c" data-type="num|int|bool">; onChange(path, value, el, eventType)
  U.bindForm = (el, getObj, onChange) => {
    const handler = (e) => {
      const t = e.target;
      const path = t && t.dataset ? t.dataset.bind : null;
      if (!path) return;
      const discrete = t.type === 'checkbox' || t.type === 'radio' || t.tagName === 'SELECT' || t.type === 'color' || t.type === 'date';
      if (e.type === 'input' && discrete && t.type !== 'color') return;
      if (e.type === 'change' && !discrete) return;
      let v;
      if (t.type === 'checkbox') v = t.checked;
      else if (t.type === 'radio') { if (!t.checked) return; v = t.value; }
      else v = t.value;
      const ty = t.dataset.type;
      if (ty === 'num') v = U.parseNum(v);
      else if (ty === 'int') v = parseInt(v, 10) || 0;
      else if (ty === 'bool' && typeof v !== 'boolean') v = v === 'true';
      U.set(getObj(), path, v);
      onChange(path, v, t, e.type);
    };
    el.addEventListener('input', handler);
    el.addEventListener('change', handler);
  };

  KP.util = U;

  // ================= UI =================
  const ui = {};
  const esc = U.esc, icon = U.icon;

  ui.toast = (msg, type = 'ok', ms = 2600) => {
    const root = document.getElementById('toast-root');
    const t = document.createElement('div');
    t.className = 'toast toast-' + type;
    t.innerHTML = `${icon(type === 'err' ? 'alert' : type === 'info' ? 'info' : 'check')}<span>${esc(msg)}</span>`;
    root.appendChild(t);
    requestAnimationFrame(() => t.classList.add('in'));
    setTimeout(() => { t.classList.remove('in'); setTimeout(() => t.remove(), 300); }, ms);
  };

  ui.modal = ({ title, body = '', foot = '', size = 'md', onClose, cls = '' }) => {
    const root = document.getElementById('modal-root');
    const wrap = document.createElement('div');
    wrap.className = 'mdl-wrap';
    wrap.innerHTML = `<div class="mdl mdl-${size} ${cls}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <header class="mdl-head"><h3>${esc(title)}</h3><button class="icon-btn" data-close aria-label="Закрити">${icon('x')}</button></header>
      <div class="mdl-body">${body}</div>${foot ? `<footer class="mdl-foot">${foot}</footer>` : ''}</div>`;
    root.appendChild(wrap);
    let closed = false;
    const close = (v) => {
      if (closed) return;
      closed = true;
      wrap.remove();
      document.removeEventListener('keydown', onKey, true);
      onClose && onClose(v);
    };
    const onKey = (e) => {
      if (e.key === 'Escape' && root.lastElementChild === wrap) { e.stopPropagation(); close(); }
    };
    document.addEventListener('keydown', onKey, true);
    wrap.addEventListener('mousedown', (e) => { if (e.target === wrap) close(); });
    wrap.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => close()));
    const first = wrap.querySelector('.mdl-body input, .mdl-body textarea, .mdl-body select');
    if (first) first.focus();
    return { el: wrap.querySelector('.mdl'), close };
  };

  ui.confirm = (text, { title = 'Підтвердження', ok = 'Так', cancel = 'Скасувати', danger = false } = {}) =>
    new Promise((res) => {
      let val = false;
      const m = ui.modal({
        title, size: 'sm',
        body: `<p class="mdl-text">${esc(text)}</p>`,
        foot: `<button class="btn" data-close>${esc(cancel)}</button><button class="btn ${danger ? 'danger' : 'primary'}" data-ok>${esc(ok)}</button>`,
        onClose: () => res(val),
      });
      const okBtn = m.el.querySelector('[data-ok]');
      okBtn.addEventListener('click', () => { val = true; m.close(); });
      okBtn.focus();
    });

  ui.prompt = (title, label, value = '', { ok = 'Зберегти', placeholder = '', hint = '' } = {}) =>
    new Promise((res) => {
      let val = null;
      const m = ui.modal({
        title, size: 'sm',
        body: `<label class="fld"><span>${esc(label)}</span><input type="text" class="in" value="${esc(value)}" placeholder="${esc(placeholder)}"></label>${hint ? `<p class="hint">${esc(hint)}</p>` : ''}`,
        foot: `<button class="btn" data-close>Скасувати</button><button class="btn primary" data-ok>${esc(ok)}</button>`,
        onClose: () => res(val),
      });
      const inp = m.el.querySelector('input');
      const done = () => { val = inp.value.trim(); m.close(); };
      m.el.querySelector('[data-ok]').addEventListener('click', done);
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') done(); });
    });

  // випадаюче меню біля кнопки: items = [{label, icon, value, danger}] | '-'
  ui.menu = (anchor, items, onPick) => {
    document.querySelectorAll('.pop-menu').forEach((m) => m.remove());
    const m = document.createElement('div');
    m.className = 'pop-menu';
    m.innerHTML = items.map((it, i) => (it === '-' ? '<hr>' : `<button data-i="${i}" class="${it.danger ? 'danger' : ''}">${it.icon ? icon(it.icon) : ''}<span>${esc(it.label)}</span></button>`)).join('');
    document.body.appendChild(m);
    const r = anchor.getBoundingClientRect();
    const mw = m.offsetWidth, mh = m.offsetHeight;
    let left = r.right - mw, top = r.bottom + 6;
    if (left < 8) left = Math.min(r.left, window.innerWidth - mw - 8);
    if (top + mh > window.innerHeight - 8) top = Math.max(8, r.top - mh - 6);
    m.style.left = left + 'px';
    m.style.top = top + 'px';
    const close = () => { m.remove(); document.removeEventListener('mousedown', outside, true); };
    const outside = (e) => { if (!m.contains(e.target)) close(); };
    setTimeout(() => document.addEventListener('mousedown', outside, true), 0);
    m.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-i]');
      if (!b) return;
      close();
      onPick(items[+b.dataset.i].value, items[+b.dataset.i]);
    });
  };

  KP.ui = ui;
})();

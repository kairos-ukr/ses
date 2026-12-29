/* Документ КП для K-Core: сторінка лише малює A4 і друкує в PDF.
   Дані й форма — у CRM (src/pages/offers). Тип системи, тексти й розділи
   підбираються самі, без шаблонів. Фото обладнання в таблиці немає. */
(function () {
  'use strict';
  const KP = window.KP;
  const U = KP.util, D = KP.data;
  KP.store = { assetUrl: (ref) => ref || '' };

  const BLOCKS = ['cover', 'solution', 'scheme', 'equipment', 'about', 'contacts'];
  const stage = document.getElementById('stage');
  const doc = document.getElementById('doc');
  const settings = U.clone(D.DEFAULT_SETTINGS);

  function build(input) {
    const type = D.SYSTEMS[input.system.type] ? input.system.type : 'hybrid';
    const business = !!input.system.business;
    const sys = D.SYSTEMS[type];
    const title = String(input.system.title || '').trim() || sys.title;
    const subtitle = String(input.system.subtitle || '').trim() || sys.subtitle;
    const want = input.blocks || {};
    const texts = input.texts || {};
    const blocks = BLOCKS.filter((t) => want[t] !== false).map((t) => {
      const b = D.makeBlock(t, type, business, true);
      if (t === 'equipment' && texts.note != null) b.data.notes = texts.note;
      return b;
    });
    // Гарантії в КП немає навмисно (власник, 23.12.2026): за кожен строк довелося б відповідати.
    // Сторінка з цінами стоїть окремо: цифри й контакти завжди з нової сторінки
    const afterPrice = blocks.find((b) => ['about', 'contacts'].includes(b.type));
    if (afterPrice) afterPrice.newPage = true;
    const data = Object.assign({}, U.clone(input), {
      system: { type, business, title, subtitle, showPower: true, highlight: '', auto: true, pvKw: null, invKw: null, batKwh: null },
      blocks,
      theme: { accent: settings.defaults.accent, coverStyle: 'photo', coverImage: D.COVERS[0].ref, coverFit: 'cover', thumbs: false, numbering: true, headerFooter: true },
    });
    data.pricing = Object.assign({
      mode: 'full', base: 'USD', equivalent: false, discountType: 'percent', vat: 'none', vatRate: 20,
      totalLabel: settings.defaults.totalLabel, totalNote: settings.defaults.totalNote,
    }, input.pricing);
    return D.normalize(data, settings);
  }

  function fit() {
    const w = doc.offsetWidth || 794;
    const s = Math.min(1, Math.max(0.3, (document.documentElement.clientWidth - 24) / w));
    doc.style.transform = `scale(${s})`;
    stage.style.width = `${Math.round(w * s)}px`;
    stage.style.height = `${Math.round(doc.offsetHeight * s)}px`;
  }

  let last = null;
  function render(input) {
    last = input;
    const res = KP.doc.render(doc, build(input), settings);
    fit();
    return res.pages;
  }

  // Документ, готовий до друку чи PDF: шрифти на місці, сторінки перераховано, картинки завантажено
  async function prepare(input) {
    if (input) render(input);
    if (document.fonts) { try { await Promise.all([...document.fonts].map((f) => f.load())); } catch (e) { /* без шрифтів теж друкуємо */ } }
    if (last) render(last);
    await Promise.all([...doc.querySelectorAll('img')].map((img) => (img.complete ? null : new Promise((r) => { img.onload = img.onerror = r; }))));
  }

  async function print(title) {
    await prepare();
    document.title = title || 'Комерційна пропозиція';
    window.focus();
    window.print();
  }

  window.addEventListener('resize', fit);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (last) render(last); });

  window.KPV = { render, prepare, print };
  window.parent.postMessage({ kpPreviewReady: true }, window.location.origin);
})();

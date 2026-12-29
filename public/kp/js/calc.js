/* Розрахунки: суми, знижки, ПДВ, валюти, ключові параметри системи, окупність. */
(function () {
  'use strict';
  const KP = window.KP;
  const U = KP.util;
  const C = {};
  const num = U.num;

  C.rate = (p, cur) => (cur === 'UAH' ? 1 : num(p.rates && p.rates[cur]) || 1);
  // ціни зберігаються в базовій валюті (p.base), показуються у валюті документа (p.currency)
  C.conv = (v, p, to) => (num(v) * C.rate(p, p.base)) / C.rate(p, to || p.currency);
  C.toBase = (v, p, from) => (num(v) * C.rate(p, from || p.currency)) / C.rate(p, p.base);

  C.itemAmount = (it) => {
    const m = it.mode || 'normal';
    if (m === 'actual' || m === 'included') return 0;
    if (m === 'lump') return num(it.price);
    return num(it.qty) * num(it.price);
  };
  C.groupAmount = (g) => (g.items || []).reduce((s, it) => s + C.itemAmount(it), 0);

  C.totals = (data) => {
    const p = data.pricing;
    const sub = (data.groups || []).reduce((s, g) => s + C.groupAmount(g), 0);
    let disc = 0;
    const dv = num(p.discount);
    if (dv > 0) disc = p.discountType === 'amount' ? Math.min(sub, C.toBase(dv, p)) : (sub * Math.min(dv, 100)) / 100;
    const after = sub - disc;
    const r = num(p.vatRate);
    const vat = p.vat === 'added' ? (after * r) / 100 : 0;
    const vatIncluded = p.vat === 'included' ? (after * r) / (100 + r) : 0;
    const actual = [];
    (data.groups || []).forEach((g) => g.items.forEach((it) => { if (it.mode === 'actual') actual.push(it); }));
    return { sub, disc, after, vat, vatIncluded, total: after + vat, actual };
  };

  C.params = (data) => {
    let pv = 0, inv = 0, bat = 0, panels = 0, phases = 1, panelW = 0;
    (data.groups || []).forEach((g) => g.items.forEach((it) => {
      const q = num(it.qty), s = it.specs || {};
      if (it.kind === 'panel' && s.w) { pv += (q * num(s.w)) / 1000; panels += q; panelW = num(s.w); }
      if (it.kind === 'inverter' && s.kw) { inv += q * num(s.kw); if (num(s.phases) === 3) phases = 3; }
      if (it.kind === 'battery' && s.kwh) bat += q * num(s.kwh);
    }));
    const sys = data.system || {};
    const auto = sys.auto !== false;
    const r2 = (x) => Math.round(x * 100) / 100;
    return {
      pvKw: r2(auto ? pv : num(sys.pvKw)),
      invKw: r2(auto ? inv : num(sys.invKw)),
      batKwh: r2(auto ? bat : num(sys.batKwh)),
      auto: { pvKw: r2(pv), invKw: r2(inv), batKwh: r2(bat) },
      panels, panelW, phases,
    };
  };

  // Рядок-акцент у заголовку обкладинки (напр. «6,2 кВт»)
  C.highlight = (data) => {
    const sys = data.system || {};
    if (!sys.showPower) return '';
    if (sys.highlight) return sys.highlight;
    const pr = C.params(data);
    if (pr.pvKw > 0) return U.fmt(pr.pvKw) + ' кВт';
    if (pr.invKw > 0) return U.fmt(pr.invKw) + ' кВт';
    return '';
  };

  // Типовий розподіл генерації по місяцях для 50–51° пн. ш. (кВт·год на 1 кВт панелей)
  C.MONTHS = ['Січ', 'Лют', 'Бер', 'Кві', 'Тра', 'Чер', 'Лип', 'Сер', 'Вер', 'Жов', 'Лис', 'Гру'];
  C.MONTHS_FULL = ['Січень', 'Лютий', 'Березень', 'Квітень', 'Травень', 'Червень', 'Липень', 'Серпень', 'Вересень', 'Жовтень', 'Листопад', 'Грудень'];
  const MW = [40, 60, 95, 125, 140, 140, 145, 135, 100, 75, 40, 30];
  const MWS = MW.reduce((a, b) => a + b, 0);

  C.economics = (data, b) => {
    const pr = C.params(data);
    const p = data.pricing;
    const gen = pr.pvKw * num(b.yield);
    const self = Math.min(100, Math.max(0, num(b.selfUse))) / 100;
    const save1 = gen * self * num(b.tariff) + gen * (1 - self) * num(b.exportPrice);
    const costUAH = C.totals(data).total * C.rate(p, p.base);
    const g = num(b.growth) / 100;
    let payback = null;
    if (save1 > 0 && costUAH > 0) {
      let cum = 0, s = save1;
      for (let y = 1; y <= 40; y++) {
        if (cum + s >= costUAH) { payback = y - 1 + (costUAH - cum) / s; break; }
        cum += s; s *= 1 + g;
      }
    }
    return { gen, self: self * 100, save1, costUAH, payback, monthly: MW.map((w) => (gen * w) / MWS) };
  };

  // Підпис кількості: «10 шт», «Набір», «—»
  C.qtyText = (it) => {
    if (it.mode === 'lump') return '—';
    const q = num(it.qty);
    const unit = it.unit || '';
    if (!q) return it.mode === 'actual' ? (unit ? `1 ${unit}` : '—') : '—';
    if (q === 1 && /^(набір|компл\.?|послуга|комплект)$/i.test(unit)) return unit.charAt(0).toUpperCase() + unit.slice(1);
    return `${U.fmt(q)} ${unit}`.trim();
  };

  KP.calc = C;
})();

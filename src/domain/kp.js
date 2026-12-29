// =====================================================================
//  K-CORE · Комерційна пропозиція: розрахунок
//
//  Чернетка КП — клієнт, обладнання зі складу, роботи, кабель, знижка.
//  Усі ціни в чернетці — у доларах; у документі й угоді — у валюті КП
//  за курсом КП. Тут немає ні бази, ні екрана, лише цифри:
//   • роботи рахуються від потужності (база + ставка за кВт), доки
//     людина не вписала свою ціну;
//   • кабель: вказано метри — у суму, порожньо — «за фактом»;
//   • тип станції визначається сам з обладнання.
// =====================================================================

export const DEFAULT_RULES = Object.freeze({
    work: { base: 725, perKw: 36 },
    mounting: { base: 0, perKw: 66 },
    protection: { base: 375, perKw: 3.5 },
    logistics: { base: 180, perKw: 0 },
    dc: 2.05,
    ac: 6.8,
    round: 5,
});

export const mergeRules = (x) => {
    const out = JSON.parse(JSON.stringify(DEFAULT_RULES));
    if (!x) return out;
    ['work', 'mounting', 'protection', 'logistics'].forEach((k) => { if (x[k]) Object.assign(out[k], x[k]); });
    ['dc', 'ac', 'round'].forEach((k) => { if (x[k] != null) out[k] = x[k]; });
    return out;
};

export const WORKS = [
    { key: 'mounting', label: 'Конструкція', name: 'Конструкція', model: 'Метал (оцинкований), кріплення', unit: 'набір', mode: 'normal' },
    { key: 'work', label: 'Монтаж і запуск', name: 'Робота', model: 'Встановлення та запуск сонячної станції', unit: 'послуга', mode: 'lump' },
    { key: 'protection', label: 'Електрозахист', name: 'Електричний захист', model: 'Система захисту AC і DC, автоматика, комутація', unit: 'набір', mode: 'normal' },
    { key: 'logistics', label: 'Логістика', name: 'Логістика', model: 'Доставка обладнання', unit: 'послуга', mode: 'lump' },
];

export const CABLES = [
    { key: 'dc', label: 'Кабель DC', name: 'Сонячний кабель', model: 'Кабель КВЕ DB+ 6 мм² у подвійній ізоляції', category: 'dc_cable' },
    { key: 'ac', label: 'Кабель AC', name: 'Електрика', model: 'Силовий кабель + двостінна гофра', category: 'ac_cable' },
];

export const n = (v) => { const x = parseFloat(String(v ?? '').replace(/\s/g, '').replace(',', '.')); return Number.isFinite(x) ? x : 0; };
const r2 = (v) => Math.round(n(v) * 100) / 100;

/* ---------- конструкція ---------- */

// value — той самий «Тип монтажу», що в картці об'єкта й аналітиці
export const MOUNT_TYPES = [
    { value: 'Дахове кріплення (Скатний дах)', label: 'Скатний дах' },
    { value: 'Дахове кріплення (Плоский дах)', label: 'Плоский дах' },
    { value: 'Наземне кріплення', label: 'Наземна' },
    { value: 'Дах/Земля', label: 'Дах і земля' },
    { value: 'Трекерна система', label: 'Трекер' },
    { value: 'Інше', label: 'Інше' },
];
export const MOUNT_METALS = [
    { value: 'galv', label: 'Оцинкований', text: 'метал (оцинкований)' },
    { value: 'black', label: 'Чорний', text: 'метал (чорний)' },
    { value: 'mixed', label: 'Оцинк. + чорний', text: 'метал (оцинкований та чорний)' },
    { value: 'client', label: 'Метал замовника', text: 'матеріали для конструкції — замовника' },
];

/** Опис конструкції в документі: «Плоский дах: метал (оцинкований), кріплення» */
export const mountText = (spec) => {
    const s = spec || {};
    const type = MOUNT_TYPES.find((x) => x.value === s.type);
    const metal = MOUNT_METALS.find((x) => x.value === (s.metal || 'galv'));
    const parts = [metal?.text, 'кріплення'].filter(Boolean).join(', ');
    return type ? `${type.label}: ${parts}` : parts.charAt(0).toUpperCase() + parts.slice(1);
};

/** Назва й опис робіт у документі: своє, якщо вписано, інакше стандартне */
export const workName = (w, x) => String(x?.name || '').trim() || w.name;
export const workModel = (w, x) => String(x?.model || '').trim() || (w.key === 'mounting' ? mountText(x?.spec) : w.model);

/* ---------- що й як показує документ ---------- */

export const DOC_DEFAULTS = Object.freeze({
    title: '',
    subtitle: '',
    note: 'Комплектацію можна змінити (виробник, марка, потужність) залежно від потреб замовника.',
    totalLabel: 'Орієнтовна вартість системи',
    totalNote: 'Ціни актуальні на дату формування пропозиції.',
    blocks: { solution: true, scheme: true, about: true },
    priceMode: 'full',       // full — позиції й підсумок, lines — лише позиції, total — лише підсумок
    showOther: false,        // показати суму ще й в іншій валюті з курсом
});

export const PRICE_MODES = [
    { value: 'full', label: 'Позиції й підсумок' },
    { value: 'lines', label: 'Лише позиції' },
    { value: 'total', label: 'Лише підсумок' },
];

export const docOf = (draft) => {
    const d = draft?.doc || {};
    const priceMode = PRICE_MODES.some((m) => m.value === d.priceMode) ? d.priceMode : (d.priceMode === 'groups' ? 'total' : 'full');
    return { ...DOC_DEFAULTS, ...d, priceMode, blocks: { ...DOC_DEFAULTS.blocks, ...d.blocks } };
};

export const STATION_TITLE = {
    hybrid: { title: 'Гібридна СЕС', subtitle: 'для власного споживання та резервного живлення' },
    ongrid: { title: 'Мережева СЕС', subtitle: 'для власного споживання' },
    green: { title: 'Мережева СЕС', subtitle: 'під «зелений» тариф: продаж електроенергії в мережу' },
    offgrid: { title: 'Автономна СЕС', subtitle: 'енергонезалежність без підключення до мережі' },
    backup: { title: 'Система резервного живлення', subtitle: 'безперебійна робота під час відключень' },
};

export const ruleAmount = (rules, key, kw) => {
    const x = rules[key];
    const step = n(rules.round) || 1;
    return Math.round((n(x.base) + n(x.perKw) * kw) / step) * step;
};

export const emptyDraft = ({ rules, rate, manager }) => ({
    client: null,            // { custom_id, id, name, company_name, phone, oblast, populated_place, object_type } або { isNew: true, ... }
    target: 'new',           // 'new' або custom_id наявного об'єкта
    objectName: '',
    gridUse: 'self',         // для мережевої: self — власне споживання, green — «зелений» тариф
    company: '',
    responsible: manager?.custom_id ?? '',
    equipment: [],           // { key, nomenclatureId, kind, name, model, desc, qty, unit, price, specs }
    works: Object.fromEntries(WORKS.map((w) => [w.key, {
        on: true, price: 0, manual: false, name: '', model: '',
        ...(w.key === 'mounting' ? { spec: { type: '', metal: 'galv' } } : {}),
    }])),
    cable: {
        dc: { m: '', price: n(rules.dc), manual: false, nomenclatureId: null, label: '' },
        ac: { m: '', price: n(rules.ac), manual: false, nomenclatureId: null, label: '' },
    },
    extra: [],               // { key, name, model, qty, unit, price }
    doc: { ...DOC_DEFAULTS, blocks: { ...DOC_DEFAULTS.blocks } },
    discount: '',
    currency: 'USD',
    rate: rate || 41.5,
    validDays: 14,
    date: new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10),
    manager: { name: manager?.name || '', phone: manager?.phone || '' },
});

/** Потужність і склад станції з обладнання */
export const paramsOf = (draft) => {
    let pvKw = 0, invKw = 0, batKwh = 0, panels = 0, phases = 1;
    (draft.equipment || []).forEach((e) => {
        const q = n(e.qty), s = e.specs || {};
        if (e.kind === 'panel') { pvKw += (q * n(s.w)) / 1000; panels += q; }
        if (e.kind === 'inverter') { invKw += q * n(s.kw); if (n(s.phases) === 3) phases = 3; }
        if (e.kind === 'battery') batKwh += q * n(s.kwh);
    });
    return { pvKw: r2(pvKw), invKw: r2(invKw), batKwh: r2(batKwh), panels, phases };
};

export const systemTypeOf = (draft) => {
    const has = (k) => (draft.equipment || []).some((e) => e.kind === k && n(e.qty) > 0);
    if (has('battery')) return has('panel') ? 'hybrid' : 'backup';
    const inv = (draft.equipment || []).filter((e) => e.kind === 'inverter');
    if (inv.length && inv.every((e) => /мережев/i.test(e.name))) return 'ongrid';
    return has('panel') && !inv.length ? 'ongrid' : 'hybrid';
};

/** Мережева буває двох видів: з обладнання їх не розрізнити, тому обирає людина (draft.gridUse) */
export const GRID_USES = [
    { value: 'self', label: 'Власне споживання' },
    { value: 'green', label: '«Зелений» тариф' },
];

/** Тип для документа. В угоді й аналітиці обидва види — просто «Мережева» */
export const docTypeOf = (draft) => {
    const type = systemTypeOf(draft);
    return type === 'ongrid' && draft.gridUse === 'green' ? 'green' : type;
};

export const STATION_LABEL = { hybrid: 'Гібридна', ongrid: 'Мережева', backup: 'Інвертор + АКБ', offgrid: 'Автономна' };

/** Роботи й кабель за правилами. Ціну, вписану вручну, не чіпає. Повертає нову чернетку */
export const applyRules = (draft, rules) => {
    const par = paramsOf(draft);
    const kw = par.pvKw || par.invKw || 0;
    const works = { ...draft.works };
    WORKS.forEach(({ key }) => {
        const w = works[key];
        if (!w.manual) works[key] = { ...w, price: kw > 0 ? ruleAmount(rules, key, kw) : 0 };
    });
    const cable = { ...draft.cable };
    CABLES.forEach(({ key }) => { if (!cable[key].manual) cable[key] = { ...cable[key], price: n(rules[key]) }; });
    return { ...draft, works, cable };
};

/** Усі рядки КП по групах, як у документі */
export const groupsOf = (draft) => {
    const main = (draft.equipment || []).map((e) => ({
        kind: e.kind, name: e.name, model: e.model, desc: e.desc || '', qty: n(e.qty), unit: e.unit || 'шт',
        price: n(e.price), mode: 'normal', specs: e.specs || {}, nomenclatureId: e.nomenclatureId || null,
    }));
    const install = [];
    WORKS.forEach((w) => {
        const x = draft.works[w.key];
        if (x?.on) install.push({ kind: w.key === 'work' ? 'work' : w.key, name: workName(w, x), model: workModel(w, x), qty: 1, unit: w.unit, price: n(x.price), mode: w.mode, specs: {} });
    });
    CABLES.forEach((c) => {
        const x = draft.cable[c.key];
        const m = n(x.m);
        install.push({
            kind: 'cable', cableKey: c.key, name: String(x.name || '').trim() || c.name, model: x.label || c.model, qty: m, unit: 'м',
            price: n(x.price), mode: m > 0 ? 'normal' : 'actual', specs: {}, nomenclatureId: x.nomenclatureId || null,
        });
    });
    (draft.extra || []).filter((x) => x.name.trim()).forEach((x) => {
        install.push({ kind: 'other', name: x.name.trim(), model: String(x.model || '').trim(), qty: n(x.qty) || 1, unit: x.unit || 'шт', price: n(x.price), mode: 'normal', specs: {} });
    });
    return [
        { id: 'main', title: 'Ключове обладнання', items: main },
        { id: 'install', title: 'Монтаж та інженерія', items: install },
    ];
};

const lineAmount = (it) => (it.mode === 'actual' ? 0 : it.mode === 'lump' ? n(it.price) : n(it.qty) * n(it.price));

/** Суми в доларах */
export const totalsOf = (draft) => {
    const groups = groupsOf(draft);
    const equipment = groups[0].items.reduce((s, it) => s + lineAmount(it), 0);
    const install = groups[1].items.reduce((s, it) => s + lineAmount(it), 0);
    const sub = equipment + install;
    const disc = (sub * Math.min(Math.max(n(draft.discount), 0), 100)) / 100;
    return { equipment, install, sub, disc, total: sub - disc };
};

export const inCurrency = (usd, draft) => (draft.currency === 'UAH' ? usd * n(draft.rate) : usd);

/** Своя КП: людина веде цього клієнта або вказана менеджером у документі */
export const isOwnOffer = (rec, me) => !!me && (Number(rec?.draft?.responsible) === Number(me.custom_id) || (!!me.name && rec?.draft?.manager?.name === me.name));

export const clientName = (c) => (c ? (c.company_name || c.name || '') : '');

/** Дані для сторінки-документа (public/kp) */
export const toDocInput = (draft, number) => {
    const c = draft.client || {};
    const objectType = c.object_type || '';
    const doc = docOf(draft);
    return {
        number: number || '',
        date: draft.date,
        validDays: n(draft.validDays),
        client: { name: clientName(c), phone: c.phone || '', location: c.populated_place || '', object: objectType },
        manager: { name: draft.manager?.name || '', phone: draft.manager?.phone || '' },
        system: { type: docTypeOf(draft), business: !!objectType && !/будин|котедж|дач/i.test(objectType), title: doc.title, subtitle: doc.subtitle },
        blocks: doc.blocks,
        texts: { note: doc.note },
        groups: groupsOf(draft).map((g) => ({ ...g, items: g.items.map((it) => ({ ...it, image: '' })) })),
        pricing: {
            mode: doc.priceMode,
            currency: draft.currency,
            rates: { USD: n(draft.rate) || 1, EUR: 48, UAH: 1 },
            discount: n(draft.discount),
            equivalent: !!doc.showOther,
            totalLabel: doc.totalLabel,
            totalNote: doc.totalNote,
        },
    };
};

/** Рядки для commercial_offers: звідти працюють вартість угоди й потреба об'єкта */
export const toOffer = (draft, number) => {
    const par = paramsOf(draft);
    const cur = draft.currency === 'UAH' ? 'UAH' : 'USD';
    const m = (v) => r2(inCurrency(n(v), draft));
    const LABEL = { panel: 'Сонячні панелі', inverter: 'Інвертори', battery: 'Акумулятори', mounting: 'Конструкції', protection: 'Захист і автоматика', cable: 'Кабель', work: 'Роботи', logistics: 'Логістика', other: 'Інше' };
    const items = [];
    groupsOf(draft).forEach((g) => g.items.forEach((it) => {
        const byFact = it.mode === 'actual';
        const lump = it.mode === 'lump';
        const category = it.kind === 'cable' ? CABLES.find((c) => c.key === it.cableKey).category : it.kind;
        items.push({
            sort_order: items.length + 1,
            category_key: category,
            category_label: LABEL[it.kind] || 'Інше',
            name: it.name,
            model: it.model || null,
            quantity: lump ? 1 : (n(it.qty) || null),
            unit: it.unit || null,
            unit_price: n(it.price) ? m(it.price) : null,
            amount: byFact ? null : m(lineAmount(it)),
            is_by_fact: byFact,
            is_merged: false,
            nomenclature_id: it.nomenclatureId || null,
        });
    }));
    const t = totalsOf(draft);
    if (t.disc > 0) {
        items.push({ sort_order: items.length + 1, category_key: 'other', category_label: 'Інше', name: `Знижка ${n(draft.discount)}%`, model: null, quantity: 1, unit: null, unit_price: -m(t.disc), amount: -m(t.disc), is_by_fact: false, is_merged: false, nomenclature_id: null });
    }
    return {
        phases: par.invKw ? par.phases : null,
        head: {
            source_file_name: `${number || 'КП'} (створено в K-Core)`,
            total_amount: m(t.total),
            currency: cur,
            capacity_kw: par.pvKw || null,
            inverter_kw: par.invKw || null,
            battery_kwh: par.batKwh || null,
            station_type: STATION_LABEL[systemTypeOf(draft)] || null,
            mount_type: draft.works?.mounting?.on ? (draft.works.mounting.spec?.type || null) : null,
        },
        items,
    };
};

/** КП, створена в першій версії генератора → чернетка нової форми */
export const fromLegacy = (rec, { rules, rate }) => {
    const d = rec.data || {};
    const draft = emptyDraft({ rules, rate, manager: d.manager });
    if (d.client?.name) {
        draft.client = { isNew: true, name: d.client.name, phone: d.client.phone || '', oblast: '', populated_place: d.client.location || '', object_type: d.client.object || '' };
    }
    draft.date = d.date || draft.date;
    draft.validDays = d.validDays ?? draft.validDays;
    draft.discount = d.pricing?.discount || '';
    draft.currency = d.pricing?.currency === 'UAH' ? 'UAH' : 'USD';
    draft.rate = n(d.pricing?.rates?.USD) || draft.rate;
    const AUTO = { 'c-work-install': 'work', 'c-mount-roof': 'mounting', 'c-protect-acdc': 'protection', 'c-logistics': 'logistics' };
    (d.groups || []).forEach((g) => (g.items || []).forEach((it, i) => {
        const w = AUTO[it.catalogId];
        if (w) { draft.works[w] = { on: true, price: n(it.price), manual: !!it.manualPrice }; return; }
        if (it.catalogId === 'c-cable-pv6' || it.catalogId === 'c-cable-ac') {
            const k = it.catalogId === 'c-cable-pv6' ? 'dc' : 'ac';
            draft.cable[k] = { ...draft.cable[k], m: n(it.qty) || '', price: n(it.price) || draft.cable[k].price, manual: !!it.manualPrice };
            return;
        }
        if (['panel', 'inverter', 'battery'].includes(it.kind)) {
            draft.equipment.push({ key: `old${i}${it.id || ''}`, nomenclatureId: it.nomenclatureId || null, kind: it.kind, name: it.name, model: it.model, desc: it.desc || '', qty: n(it.qty), unit: it.unit || 'шт', price: n(it.price), specs: it.specs || {} });
        } else if (it.name || it.model) {
            draft.extra.push({ key: `old${i}${it.id || ''}`, name: [it.name, it.model].filter(Boolean).join(' — '), qty: n(it.qty) || 1, unit: it.unit || 'шт', price: n(it.price) });
        }
    }));
    return draft;
};

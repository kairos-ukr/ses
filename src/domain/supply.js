// =====================================================================
//  K-CORE · Маршрут матеріалів — ОДИН розрахунок на всю програму
//
//  Специфікація → На складі / Докупити → Резерв → Видано.
//
//  «Виїзди», «Об'єкти», «Що докупити», «Залишки», «Резерви» і вкладка
//  «Матеріали» в картці об'єкта беруть цифри звідси, тож та сама позиція
//  всюди має той самий стан і ту саму назву стану (LINE_STATES).
//
//  ГОЛОВНЕ ПРАВИЛО — товар не обіцяємо двічі. Вільний залишок ділиться
//  між об'єктами по черзі: спершу хто раніше їде, далі об'єкти в монтажі,
//  на комплектації, «Запуск», до погодження, призупинені. Кому не
//  вистачило — тому «Докупити», і видно, хто попереду. Це підказка, а не
//  заборона: видати чи відкласти чуже-вільне можна вручну.
//
//  Кожна позиція об'єкта розкладається без остачі:
//    треба = видано + резерв + є на складі + в дорозі + докупити
//
//  Тут лише обчислення (без бази), тести — supply.test.js. Дані збирає
//  utils/supplyData.js.
// =====================================================================

import { nomFullName, unitShort } from './nomenclature';
import { normalizeGroupKey } from './stages';

const n0 = (v) => Number(v) || 0;
export const r3 = (v) => Math.round(n0(v) * 1000) / 1000;
const EPS = 1e-6;

/* ---------------------------------------------------------------------
 *  СЛОВА: стан позиції. Порядок — за тим, що треба зробити першим
 * ------------------------------------------------------------------- */

export const LINE_STATES = [
    { key: 'buy', label: 'Докупити', tone: 'danger' },
    { key: 'way', label: 'В дорозі', tone: 'info' },
    { key: 'stock', label: 'Є на складі', tone: 'warn' },
    { key: 'reserved', label: 'У резерві', tone: 'accent' },
    { key: 'done', label: 'Видано', tone: 'ok' },
];
export const lineState = (key) => LINE_STATES.find(s => s.key === key) || LINE_STATES[0];

/* ---------------------------------------------------------------------
 *  ДЕ ОБ'ЄКТ ЗАРАЗ
 * ------------------------------------------------------------------- */

export const PHASES = [
    { key: 'trip', label: 'Їдуть', hint: 'є в графіку на сьогодні чи далі' },
    { key: 'work', label: 'В роботі', hint: 'комплектація, закупівля, монтаж' },
    { key: 'finish', label: 'Запуск', hint: 'змонтовано, лишився запуск' },
    { key: 'early', label: 'До погодження', hint: 'заміри, проект, КП' },
    { key: 'hold', label: 'Призупинені', hint: '' },
    { key: 'closed', label: 'Завершені', hint: '' },
];
export const phaseInfo = (key) => PHASES.find(p => p.key === key) || PHASES[1];

const EARLY = ['tech_review', 'project', 'proposal'];
const STAGE_RANK = { installation: 0, complectation: 1, equipment: 2 };

/** Етап до погодження: виїзд на ньому — заміри, а не монтаж */
export const normalizeEarly = (stage) => { const st = normalizeGroupKey(stage); return !st || EARLY.includes(st); };

/** hasVisit — чи є об'єкт у графіку від сьогодні */
export function phaseOf(status, stage, hasVisit) {
    if (['completed', 'cancelled', 'lost'].includes(status)) return 'closed';
    if (status === 'on_hold' || status === 'pending') return hasVisit && !normalizeEarly(stage) ? 'trip' : 'hold';
    const st = normalizeGroupKey(stage);
    // Виїзд до погодження — це заміри: комплект на нього не збираємо
    if (normalizeEarly(stage)) return 'early';
    if (hasVisit) return 'trip';
    return ['monitoring_setup', 'documents', 'grid_connection'].includes(st) ? 'finish' : 'work';
}

/** Черга на вільний товар: менше — раніше */
export function compareQueue(a, b) {
    const rank = { trip: 0, work: 1, finish: 2, early: 3, hold: 4, closed: 5 };
    return rank[a.phase] - rank[b.phase]
        || String(a.visit?.date || '9999').localeCompare(String(b.visit?.date || '9999'))
        || (STAGE_RANK[normalizeGroupKey(a.stage)] ?? 3) - (STAGE_RANK[normalizeGroupKey(b.stage)] ?? 3)
        || String(a.createdAt || '').localeCompare(String(b.createdAt || ''))
        || a.id - b.id;
}

/* ---------------------------------------------------------------------
 *  НАСТУПНИЙ КРОК об'єкта — одна дія, а не п'ять лічильників
 * ------------------------------------------------------------------- */

export function nextStep(o) {
    const c = o.counts;
    if (!o.lines.length) {
        if (o.phase === 'closed') return { key: 'none', label: 'Без специфікації', tone: 'neutral' };
        if (['early', 'hold'].includes(o.phase)) return { key: 'early', label: 'Специфікація ще не потрібна', tone: 'neutral' };
        return { key: 'spec', label: 'Потрібна специфікація', tone: 'danger' };
    }
    if (o.phase === 'closed') {
        return c.done === c.all ? { key: 'done', label: 'Усе видано', tone: 'ok' }
            : { key: 'none', label: `Видано ${c.done} з ${c.all}`, tone: 'neutral' };
    }
    if (c.done === c.all) return { key: 'done', label: 'Усе видано', tone: 'ok' };
    if (c.stock > 0 && o.phase !== 'trip') return { key: 'reserve', label: `Відкласти ${c.stock}`, tone: 'warn' };
    if (c.stock + c.reserved > 0) return { key: 'issue', label: `Видати ${c.give}`, tone: 'accent' };
    if (c.buy > 0) return { key: 'buy', label: `Докупити ${c.buy}`, tone: 'danger' };
    return { key: 'way', label: 'Чекаємо поставку', tone: 'info' };
}

/* ---------------------------------------------------------------------
 *  РОЗРАХУНОК
 * ------------------------------------------------------------------- */

const push = (map, key, value) => { if (!map.has(key)) map.set(key, []); map.get(key).push(value); };

/** Довідник: id → { id, name (повна), sku, unit, catId } */
export function indexNomenclature(nomenclature, categories) {
    const cat = new Map((categories || []).map(c => [c.id, c]));
    return new Map((nomenclature || []).map(n => {
        const path = [];
        let id = n.category_id, root = null, guard = 0;
        while (id && guard++ < 20) {
            const c = cat.get(id);
            if (!c) break;
            path.unshift(c.name);
            root = c.name;
            id = c.parent_id;
        }
        return [n.id, { id: n.id, name: nomFullName(path, n.name), sku: n.sku || '', unit: unitShort(n.unit?.name), catId: n.category_id, root }];
    }));
}

/**
 * raw — рядки з бази (див. utils/supplyData.js); today — 'РРРР-ММ-ДД'; myId — custom_id працівника.
 * → { objects, byId, items, stock, warehouses, nom }
 */
export function buildSupply(raw, { today, myId = null } = {}) {
    const nom = indexNomenclature(raw.nomenclature, raw.categories);
    const nomOf = (id, name) => nom.get(id) || { id, name: name || `Позиція #${id}`, sku: '', unit: 'шт', catId: null, root: null };
    const warehouses = raw.warehouses || [];
    const active = warehouses.filter(w => w.is_active !== false);
    const usable = new Map((active.length ? active : warehouses).map(w => [w.id, w]));

    /* --- Склади: що є і що вільно --- */
    const stock = new Map();     // nomId → [{ whId, name, onHand, free }]
    (raw.stock || []).forEach(s => {
        const w = usable.get(s.warehouse_id);
        if (!w) return;
        push(stock, s.nomenclature_id, { whId: w.id, name: w.name, onHand: r3(s.quantity_on_hand), free: Math.max(0, r3(s.quantity_available)) });
    });
    stock.forEach(list => list.sort((a, b) => b.free - a.free || a.name.localeCompare(b.name, 'uk')));
    const freeOf = (id) => r3((stock.get(id) || []).reduce((s, x) => s + x.free, 0));

    /* --- Графік --- */
    const person = new Map((raw.employees || []).map(e => [Number(e.custom_id), e]));
    const visitsBy = new Map();  // objId → Map(date → [employee])
    (raw.visits || []).forEach(v => {
        if (!v.installation_custom_id || v.work_date < today) return;
        if (!visitsBy.has(v.installation_custom_id)) visitsBy.set(v.installation_custom_id, new Map());
        const m = visitsBy.get(v.installation_custom_id);
        const e = person.get(Number(v.employee_custom_id));
        if (!m.has(v.work_date)) m.set(v.work_date, []);
        if (e && !m.get(v.work_date).includes(e)) m.get(v.work_date).push(e);
    });
    const visitsOf = (id) => [...(visitsBy.get(id) || new Map()).entries()]
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([date, crew]) => ({
            date,
            crew: crew.slice().sort((a, b) => Number(b.tier === 1) - Number(a.tier === 1) || a.name.localeCompare(b.name, 'uk'))
                .map(e => ({ id: e.custom_id, name: e.name, lead: e.tier === 1 })),
        }));

    /* --- Резерви, видане, замовлене --- */
    const reservedAt = new Map(); // 'obj:nom' → [{ whId, qty }]
    (raw.reservations || []).forEach(r => {
        const qty = r3(n0(r.reserved_quantity) - n0(r.released_quantity));
        if (!r.installation_custom_id || qty <= 0) return;
        const key = `${r.installation_custom_id}:${r.nomenclature_id}`;
        const list = reservedAt.get(key) || [];
        const same = list.find(x => x.whId === r.warehouse_id);
        if (same) same.qty = r3(same.qty + qty); else list.push({ whId: r.warehouse_id, name: warehouses.find(w => w.id === r.warehouse_id)?.name || 'склад', qty });
        reservedAt.set(key, list);
    });

    const wayOwn = new Map();    // замовлено саме під об'єкт: 'obj:nom' → к-сть
    const wayAny = new Map();    // замовлено на склад без об'єкта: nom → к-сть
    (raw.orders || []).forEach(o => (o.items || []).forEach(i => {
        const got = (i.movements || []).filter(m => m.operation_type === 'purchase').reduce((s, m) => s + n0(m.quantity), 0);
        const rest = Math.max(0, r3(n0(i.quantity) - got));
        if (!rest || !i.nomenclature_id) return;
        const [map, key] = o.installation_custom_id ? [wayOwn, `${o.installation_custom_id}:${i.nomenclature_id}`] : [wayAny, i.nomenclature_id];
        map.set(key, r3((map.get(key) || 0) + rest));
    }));

    const reqBy = new Map();     // 'obj:nom' → [заявка]
    (raw.requests || []).forEach(r => push(reqBy, `${r.installation_custom_id}:${r.nomenclature_id}`, r));

    const needBy = new Map();
    (raw.needs || []).forEach(x => push(needBy, x.installation_custom_id, x));
    const siteBy = new Map();
    (raw.site || []).forEach(s => { if (n0(s.issued_quantity) > 0) push(siteBy, s.installation_custom_id, s); });
    const backBy = new Map();
    (raw.leftovers || []).forEach(l => backBy.set(l.installation_custom_id, (backBy.get(l.installation_custom_id) || 0) + 1));

    /* --- Об'єкти --- */
    const objects = (raw.objects || []).map(i => {
        const visits = visitsOf(i.custom_id);
        const phase = phaseOf(i.status, i.workflow_stage, visits.length > 0);
        const needs = needBy.get(i.custom_id) || [];
        const inSpec = new Set(needs.map(x => x.nomenclature_id));
        const extra = (siteBy.get(i.custom_id) || []).filter(s => !inSpec.has(s.nomenclature_id))
            .map(s => ({ ...nomOf(s.nomenclature_id, s.nomenclature_name), qty: r3(s.issued_quantity) }));
        const managerId = Number(i.responsible_emp_id) || null;
        const leadId = Number(i.brigadier_emp_id) || null;
        return {
            id: i.custom_id, name: i.name || `Об'єкт #${i.custom_id}`, status: i.status, stage: i.workflow_stage, createdAt: i.created_at,
            client: i.client?.company_name || i.client?.name || '', clientName: i.client?.name || '', place: i.client?.populated_place || '',
            phase, visits, visit: visits[0] || null,
            phone: i.client?.phone || null,
            managerId, manager: managerId ? person.get(managerId)?.name || null : null,
            mine: myId != null && (managerId === Number(myId) || leadId === Number(myId)),
            extra, leftovers: backBy.get(i.custom_id) || 0,
            lines: needs.map(x => {
                const nomInfo = nomOf(x.nomenclature_id, x.nomenclature_name);
                const need = r3(x.required_quantity), issued = r3(x.issued_quantity), reserved = r3(x.reserved_quantity);
                return {
                    nomId: x.nomenclature_id, specItemId: x.specification_item_id ?? null,
                    name: nomInfo.name, sku: nomInfo.sku, unit: nomInfo.unit,
                    need, issued, reserved, left: Math.max(0, r3(x.outstanding_need)),
                    reservedAt: reservedAt.get(`${i.custom_id}:${x.nomenclature_id}`) || [],
                    stock: 0, way: 0, buy: 0, ahead: [],
                    requests: (reqBy.get(`${i.custom_id}:${x.nomenclature_id}`) || []).filter(r => ['requested', 'ordered'].includes(r.status)),
                    similar: nomInfo.catId ? extra.filter(e => e.catId === nomInfo.catId).map(e => ({ name: e.name, qty: e.qty, unit: e.unit })) : [],
                };
            }),
        };
    }).sort(compareQueue);

    /* --- Ділимо вільне по черзі --- */
    const pool = new Map();
    const wayPool = new Map(wayAny);
    const takers = new Map();    // nomId → [{ id, name, qty }] хто вже взяв зі спільного
    const poolOf = (id) => (pool.has(id) ? pool.get(id) : freeOf(id));
    const allocate = (o, line) => {
        const free = poolOf(line.nomId);
        line.stock = r3(Math.min(line.left, free));
        // Поруч лежить ще, але вже обіцяне тим, хто раніше
        if (line.left - line.stock > EPS && freeOf(line.nomId) - line.stock > EPS) line.ahead = [...(takers.get(line.nomId) || [])];
        if (line.stock > 0) {
            pool.set(line.nomId, r3(free - line.stock));
            push(takers, line.nomId, { id: o.id, name: o.name, qty: line.stock });
        }
        let rest = r3(line.left - line.stock);
        // «Замовлено» — це замовлення постачальнику під об'єкт або позначка на заявці, не сума обох
        const own = Math.max(wayOwn.get(`${o.id}:${line.nomId}`) || 0,
            line.requests.filter(r => r.status === 'ordered').reduce((s, r) => s + n0(r.quantity), 0));
        const fromOwn = Math.min(rest, own);
        line.wayOwn = r3(fromOwn);
        rest = r3(rest - fromOwn);
        const shared = wayPool.get(line.nomId) || 0;
        const fromShared = Math.min(rest, shared);
        if (fromShared > 0) wayPool.set(line.nomId, r3(shared - fromShared));
        line.way = r3(fromOwn + fromShared);
        line.buy = r3(rest - fromShared);
    };

    objects.forEach(o => {
        // Завершені в черзі не стоять: їм лише показуємо, що вільне зараз є
        if (o.phase === 'closed') o.lines.forEach(l => { l.stock = r3(Math.min(l.left, freeOf(l.nomId))); l.buy = r3(l.left - l.stock); });
        else o.lines.forEach(l => allocate(o, l));

        o.lines.forEach(l => {
            l.give = r3(l.reserved + l.stock);
            l.state = l.left <= EPS && l.reserved <= EPS ? 'done' : l.buy > EPS ? 'buy' : l.way > EPS ? 'way' : l.stock > EPS ? 'stock' : 'reserved';
        });
        o.lines.sort((a, b) => LINE_STATES.findIndex(s => s.key === a.state) - LINE_STATES.findIndex(s => s.key === b.state) || a.name.localeCompare(b.name, 'uk'));
        const count = (f) => o.lines.filter(f).length;
        o.counts = {
            all: o.lines.length, done: count(l => l.state === 'done'), buy: count(l => l.buy > EPS), way: count(l => l.way > EPS),
            stock: count(l => l.stock > EPS), reserved: count(l => l.reserved > EPS), give: count(l => l.give > EPS),
        };
        o.step = nextStep(o);
    });

    /* --- З КП: продано клієнту, але в потребу ще не зайшло --- */
    const byId = new Map(objects.map(o => [o.id, o]));
    const offerDone = new Set((raw.offerNeeds || []).filter(x => ['confirmed', 'superseded'].includes(x.need_status)).map(x => x.installation_custom_id));
    const offerLines = [];
    (raw.offers || []).forEach(x => {
        const o = byId.get(x.installation_custom_id);
        if (!o || o.phase === 'closed' || offerDone.has(o.id) || !x.nomenclature_id || !(n0(x.quantity) > 0)) return;
        const info = nomOf(x.nomenclature_id, x.nomenclature_name);
        offerLines.push({ o, line: { nomId: info.id, name: info.name, sku: info.sku, unit: info.unit, need: r3(x.quantity), issued: 0, reserved: 0, left: r3(x.quantity), requests: [], similar: [], ahead: [], stock: 0, way: 0, buy: 0 } });
    });
    offerLines.sort((a, b) => compareQueue(a.o, b.o)).forEach(({ o, line }) => allocate(o, line));

    /* --- Той самий розрахунок від товару --- */
    const items = new Map();
    const addItem = (o, l, source) => {
        if (l.left <= EPS && l.reserved <= EPS) return;
        if (!items.has(l.nomId)) items.set(l.nomId, { nomId: l.nomId, name: l.name, sku: l.sku, unit: l.unit, root: nom.get(l.nomId)?.root || null, free: freeOf(l.nomId), objects: [] });
        items.get(l.nomId).objects.push({
            id: o.id, name: o.name, phase: o.phase, visit: o.visit, source, need: l.need, issued: l.issued, left: l.left,
            reserved: l.reserved, stock: l.stock, way: l.way, wayOwn: l.wayOwn || 0, buy: l.buy, requests: l.requests, similar: l.similar,
        });
    };
    objects.forEach(o => { if (o.phase !== 'closed') o.lines.forEach(l => addItem(o, l, 'spec')); });
    offerLines.forEach(({ o, line }) => addItem(o, line, 'offer'));

    return { objects, byId, items, stock, warehouses: [...usable.values()], nom, today, people: new Map([...person].map(([id, e]) => [id, e.name])) };
}

/* ---------------------------------------------------------------------
 *  «ЩО ДОКУПИТИ»: від товару, для вибраних груп об'єктів
 * ------------------------------------------------------------------- */

export function buyList(supply, phases) {
    const on = new Set(phases);
    const out = [];
    supply.items.forEach(it => {
        const objects = it.objects.filter(o => on.has(o.phase) && (o.buy > EPS || o.way > EPS));
        const buy = r3(objects.reduce((s, o) => s + o.buy, 0));
        const way = r3(objects.reduce((s, o) => s + o.way, 0));
        if (buy <= EPS && way <= EPS) return;
        const dates = objects.map(o => o.visit?.date).filter(Boolean).sort();
        out.push({
            ...it, objects, buy, way, firstTrip: dates[0] || null,
            // Скільки з цього — там, де вже видали щось схоже: спершу перевірити
            doubt: r3(objects.filter(o => o.similar.length).reduce((s, o) => s + o.buy, 0)),
            asked: objects.some(o => o.requests.some(r => r.status === 'requested' && r.source !== 'auto_protection')),
        });
    });
    return out.sort((a, b) => String(a.firstTrip || '9999').localeCompare(String(b.firstTrip || '9999'))
        || Number(b.buy > 0) - Number(a.buy > 0) || b.objects.length - a.objects.length || a.name.localeCompare(b.name, 'uk'));
}

/** Скільки записати в позначку «Замовлено», щоб позиція об'єкта вийшла з «докупити» */
export const orderedQty = (o) => r3(o.buy + (o.wayOwn || 0)
    - (o.requests || []).filter(r => r.status === 'ordered').reduce((s, r) => s + n0(r.quantity), 0));

/* ---------------------------------------------------------------------
 *  КОМПЛЕКТ: що, скільки і з якого складу взяти — одразу на всі позиції
 *
 *  mode 'reserve' — відкласти під об'єкт; 'issue' — видати (спершу своє
 *  відкладене, далі вільне). Обидва склади разом. Те, що обіцяне іншим
 *  об'єктам, теж показуємо, але з вимкненою позначкою (rival).
 * ------------------------------------------------------------------- */

export function planKit(lines, stock, mode) {
    const steps = [];
    lines.forEach(l => {
        const places = (stock.get(l.nomId) || []).map(p => ({ ...p, take: 0 }));
        const mine = new Map();
        if (mode === 'issue') l.reservedAt.forEach(r => mine.set(r.whId, { name: r.name, qty: r.qty }));

        const walk = (limit, put) => {
            let rest = limit;
            places.forEach(p => {
                const qty = r3(Math.min(rest, p.free - p.take));
                if (qty <= EPS) return;
                p.take = r3(p.take + qty);
                rest = r3(rest - qty);
                put(p, qty);
            });
            return rest;
        };
        // Спершу — звідки вже лежить наш резерв, щоб не ходити на два склади
        places.sort((a, b) => Number(mine.has(b.whId)) - Number(mine.has(a.whId)) || b.free - a.free);

        const own = new Map([...mine].map(([whId, x]) => [whId, { whName: x.name, qty: x.qty }]));
        walk(Math.min(l.stock, l.left), (p, qty) => {
            const cur = own.get(p.whId) || { whName: p.name, qty: 0 };
            own.set(p.whId, { ...cur, qty: r3(cur.qty + qty) });
        });
        const base = { nomId: l.nomId, specItemId: l.specItemId, name: l.name, sku: l.sku, unit: l.unit };
        own.forEach((x, whId) => steps.push({ ...base, key: `${l.nomId}:${whId}`, whId, whName: x.whName, qty: x.qty, max: x.qty, on: true, rival: false }));
        walk(r3(l.left - Math.min(l.stock, l.left)), (p, qty) => steps.push({
            ...base, key: `${l.nomId}:${p.whId}:rival`, whId: p.whId, whName: p.name, qty, max: qty, on: false, rival: true, ahead: l.ahead,
        }));
    });
    return steps;
}

/* ---------------------------------------------------------------------
 *  РЕЗЕРВИ, які варто переглянути
 * ------------------------------------------------------------------- */

export const STALE_DAYS = 21;

/** Чому резерв варто переглянути; null — усе гаразд */
export function reserveIssue({ status, days, hasVisit }) {
    if (status === 'completed') return "об'єкт уже завершено";
    if (status === 'cancelled' || status === 'lost') return "об'єкт не відбувся";
    if (status === 'on_hold') return "об'єкт призупинено";
    if (days >= STALE_DAYS && !hasVisit) return `лежить ${days} дн, виїзду в графіку немає`;
    return null;
}

/* Дати — коротко й людською мовою */
export const dayDiff = (iso, today) => Math.round((new Date(`${iso}T12:00:00`) - new Date(`${today}T12:00:00`)) / 86400000);
export function tripLabel(iso, today) {
    const d = dayDiff(iso, today);
    if (d === 0) return 'сьогодні';
    if (d === 1) return 'завтра';
    return new Date(`${iso}T12:00:00`).toLocaleDateString('uk-UA', { weekday: 'short', day: 'numeric', month: 'short' });
}

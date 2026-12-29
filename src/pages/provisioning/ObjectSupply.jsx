// =====================================================================
//  K-CORE · Матеріали одного об'єкта
//
//  Один вигляд у двох місцях: «Склад → Об'єкти» і вкладка «Матеріали» в
//  картці об'єкта (embedded). Зверху — маршрут: Специфікація → Докупити →
//  Взяти зі складу → Видано; крок маршруту — це й фільтр позицій. Під ним
//  одна головна дія: внести комплектацію / видати / відкласти / докупити.
//   • Позиції — таблицею, групами за станом (domain/supply); видане
//     згорнуте. Натиснули на рядок — цифри по складах і дії на місці.
//   • «Після зміни специфікації» — що зі старої версії вже видано чи
//     зарезервовано, а тепер не потрібно (v_object_spec_leftovers).
//   • Нижче, згорнуто: видано поза специфікацією (можна повернути), що
//     змінилось у версіях, заявки, обладнання з КП для звірки.
//  Працює і для завершених об'єктів: довидача, повернення залишків.
//  Стан і кількості рахує domain/supply — тут лише дії над ними.
// =====================================================================

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    FaChevronLeft, FaChevronDown, FaLock, FaUnlock, FaArrowUp, FaUndo, FaShoppingCart, FaClipboardList,
    FaLayerGroup, FaFileInvoiceDollar, FaExclamationTriangle, FaTrash, FaCheck, FaTimes,
    FaBoxOpen, FaSearch, FaHistory, FaExchangeAlt, FaMapPin, FaChevronRight,
} from '../../ui/icons';

import { supabase } from '../../supabaseClient';
import { useAuth } from '../../AuthProvider';
import { Dots, T, Btn, IconBtn, Chip, Card, EmptyState, Tip, useToast, useConfirm, humanError, num, useAutoFocus } from '../../ui';
import { getStageGroupLabel } from '../../domain/stages';
import { LINE_STATES } from '../../domain/supply';
import { nomFullName, unitShort } from '../../domain/nomenclature';
import ManualSpecBuilder from '../ManualSpecBuilder';
import { KitPanel, PhaseChip, SimilarNote, StateChip, SupplyRoute, posWord } from '../supply/parts';

const OPS = {
    reserve: { label: 'Відкласти під об’єкт', short: 'Відкласти', icon: FaLock, variant: 'accent' },
    issue: { label: 'Видати на об’єкт', short: 'Видати', icon: FaArrowUp, variant: 'ok' },
    unreserve: { label: 'Зняти резерв', short: 'Зняти резерв', icon: FaUnlock, variant: 'soft' },
    return: { label: 'Повернути на склад', short: 'Повернути', icon: FaUndo, variant: 'softWarn' },
    order: { label: 'Попросити закупити', short: 'Попросити закупити', icon: FaShoppingCart, variant: 'softWarn' },
    keep: { label: 'Лишити на об’єкті', short: 'Лишити', icon: FaMapPin, variant: 'soft' },
};

// Види специфікацій — як їх називають на етапах
const SPEC_KINDS = [
    { key: 'complectation', label: 'Комплектація матеріалів', short: 'Матеріали' },
    { key: 'comp_protection', label: 'Комплектація ел. захисту', short: 'Ел. захист' },
    { key: 'commercial_proposal', label: 'Потреба з КП', short: 'З КП' },
];
const fmtDate = (d) => (d ? new Date(d).toLocaleDateString('uk-UA', { day: '2-digit', month: '2-digit', year: '2-digit' }) : '');

const REQ_STATUS = {
    requested: { label: 'Просять закупити', tone: 'warn' },
    ordered: { label: 'Замовлено', tone: 'info' },
    stock_confirmed: { label: 'Є на складі', tone: 'ok' },
    done: { label: 'Закрито', tone: 'neutral' },
    rejected: { label: 'Відхилено', tone: 'danger' },
};

/* Ручне внесення: звичайна комплектація чи специфікація захисту (з нагадування) */
const MANUAL_TASK = {
    spec: { taskId: 'complectation', title: 'Комплектація матеріалів' },
    protection: { taskId: 'comp_protection', title: 'Специфікація електрозахисту' },
};
const EMPTY = Object.freeze({ onHand: 0, reserved: 0, available: 0 });

/** Позиція маршруту у вигляді, з яким працюють дії нижче */
const lineItem = (l) => ({ nomenclature_id: l.nomId, specification_item_id: l.specItemId, issued_quantity: l.issued, nomenclature_name: l.name, __line: l });

/**
 * o, supply — об'єкт і весь розрахунок (domain/supply); onChanged — оновити розрахунок;
 * startWith — 'spec' | 'protection': одразу відкрити внесення комплектації;
 * embedded — у картці об'єкта: без назви й кнопки «Усі об'єкти».
 */
export default function ObjectSupply({ o, supply, onBack, backLabel, onChanged, alertsNode, startWith = null, onStarted, embedded = false }) {
    const { employee, can } = useAuth();
    // Доступи → «Матеріали об'єктів»: резерв, видача, повернення, заявки, специфікації
    const canProv = can('provisioning', 'edit');
    const canIssue = canProv || can('stock', 'add');
    const { warehouses } = supply;
    const navigate = useNavigate();
    const toast = useToast();
    const confirm = useConfirm();
    const autoFocus = useAutoFocus();

    const [loading, setLoading] = useState(true);
    const [reservations, setReservations] = useState([]);
    const [offSpec, setOffSpec] = useState([]);       // видане на об'єкт складом — це можна повернути
    const [leftIds, setLeftIds] = useState(() => new Set());
    const [requests, setRequests] = useState([]);
    const [offerEquip, setOfferEquip] = useState([]);
    const [offerNeed, setOfferNeed] = useState(null);
    const [requestsOpen, setRequestsOpen] = useState(false);
    const [extraOpen, setExtraOpen] = useState(false);
    const [closed, setClosed] = useState({});     // згорнуті групи позицій
    const [kit, setKit] = useState(null);         // комплект: 'reserve' | 'issue'
    const [manual, setManual] = useState(null);   // ручне внесення комплектації
    const [nomIndex, setNomIndex] = useState(new Map());
    const [leftovers, setLeftovers] = useState([]);   // зайве після зміни специфікації
    const [versions, setVersions] = useState([]);     // [{ kind, cur, prev, diff }]
    const [versionsOpen, setVersionsOpen] = useState(false);

    const [open, setOpen] = useState(null);       // розгорнута позиція (nomenclature_id)
    const [form, setForm] = useState(null);       // { mode, item, warehouse_id, quantity, reason, note }
    const [busy, setBusy] = useState(false);
    const [posFilter, setPosFilter] = useState('all');   // крок маршруту: all | buy | give | done
    const [q, setQ] = useState('');
    const [backBulk, setBackBulk] = useState(null); // повернути все зайве: { whId, steps, done }
    const [offerOpen, setOfferOpen] = useState(false);

    /* ---------------- ЗАВАНТАЖЕННЯ ---------------- */

    const load = useCallback(async () => {
        try {
            const [resRes, movRes, reqRes, offEqRes, offNeedRes, leftRes, specRes] = await Promise.all([
                supabase.from('reservations')
                    .select('id, warehouse_id, nomenclature_id, reserved_quantity, released_quantity')
                    .eq('installation_custom_id', o.id).eq('status', 'active'),
                supabase.from('stock_movements')
                    .select('nomenclature_id, quantity, operation_type')
                    .eq('installation_custom_id', o.id)
                    .in('operation_type', ['issue', 'return']),
                supabase.from('procurement_requests').select('*')
                    .eq('installation_custom_id', o.id)
                    .order('created_at', { ascending: false }),
                // До міграції db/2026-09_offer_to_need.sql цих переглядів немає — це не привід ламати екран
                supabase.from('v_object_offer_equipment').select('*').eq('installation_custom_id', o.id).order('sort_order'),
                supabase.from('v_object_offer_need').select('*').eq('installation_custom_id', o.id).maybeSingle(),
                // До міграції 2026-11_spec_versions.sql цього представлення немає — тоді без блоку
                supabase.from('v_object_spec_leftovers').select('*').eq('installation_custom_id', o.id),
                supabase.from('specifications')
                    .select('id, version, status, notes, name, created_at, confirmed_at, created_by, items:specification_items(nomenclature_id, quantity, original_name)')
                    .eq('installation_custom_id', o.id).in('status', ['confirmed', 'archived'])
                    .order('version', { ascending: false }),
            ]);

            // Версії: чинна кожного виду і попередня — щоб показати, що змінилось
            const specs = specRes.data || [];
            const authorIds = [...new Set(specs.map(s => s.created_by).filter(Boolean))];
            const authors = authorIds.length
                ? new Map(((await supabase.from('employees').select('id, name').in('id', authorIds)).data || []).map(e => [e.id, e.name]))
                : new Map();
            const sumBy = (items) => {
                const m = new Map();
                (items || []).forEach(it => {
                    if (!it.nomenclature_id) return;
                    const cur = m.get(it.nomenclature_id) || { q: 0, name: it.original_name };
                    m.set(it.nomenclature_id, { q: cur.q + (parseFloat(it.quantity) || 0), name: cur.name || it.original_name });
                });
                return m;
            };
            const vers = SPEC_KINDS.map(k => {
                const ofKind = specs.filter(s => s.notes === k.key);
                const cur = ofKind.find(s => s.status === 'confirmed');
                if (!cur) return null;
                const prev = ofKind.find(s => s.status === 'archived' && s.version < cur.version) || null;
                const a = sumBy(prev?.items), b = sumBy(cur.items);
                const diff = prev ? [...new Set([...a.keys(), ...b.keys()])].map(id => ({
                    id, name: (b.get(id) || a.get(id)).name, old: a.get(id)?.q || 0, now: b.get(id)?.q || 0,
                })).filter(d => Math.abs(d.old - d.now) > 1e-9) : [];
                return {
                    kind: k, cur: { ...cur, author: authors.get(cur.created_by) || null },
                    prev, archived: ofKind.filter(s => s.status === 'archived').length, diff,
                };
            }).filter(Boolean);

            // Видане поза специфікацією видно лише з рухів об'єкта
            const net = {};
            (movRes.data || []).forEach(m => {
                const sign = m.operation_type === 'issue' ? 1 : -1;
                net[m.nomenclature_id] = (net[m.nomenclature_id] || 0) + sign * parseFloat(m.quantity || 0);
            });
            const extra = Object.entries(net)
                .filter(([id, qty]) => qty > 0.0001 && Number(id))
                .map(([id, qty]) => ({ nomenclature_id: parseInt(id, 10), quantity: qty }));

            // Зайве після зміни специфікації — окремим блоком, тож з «поза специфікацією» його прибираємо
            const left = leftRes.error ? [] : leftRes.data || [];
            const leftSet = new Set(left.map(l => l.nomenclature_id));

            // Повні назви з категоріями — лише для позицій цього екрана
            const allIds = [...new Set([...extra.map(e => e.nomenclature_id), ...(reqRes.data || []).map(r => r.nomenclature_id),
                ...left.map(l => l.nomenclature_id), ...vers.flatMap(v => v.diff.map(d => d.id))])];
            let map = new Map();
            if (allIds.length) {
                const [nomRes, catRes] = await Promise.all([
                    supabase.from('nomenclature').select('id, name, sku, category_id, tracking_mode, lot_unit_name, unit:units(name)').in('id', allIds),
                    supabase.from('categories').select('id, name, parent_id'),
                ]);
                const catById = new Map((catRes.data || []).map(c => [c.id, c]));
                map = new Map((nomRes.data || []).map(n => {
                    const path = [];
                    let id = n.category_id, guard = 0;
                    while (id && guard++ < 20) {
                        const c = catById.get(id);
                        if (!c) break;
                        path.unshift(c.name);
                        id = c.parent_id;
                    }
                    return [n.id, { ...n, fullName: nomFullName(path, n.name) }];
                }));
            }

            setReservations(resRes.data || []);
            setRequests(reqRes.data || []);
            setOffSpec(extra);
            setLeftIds(leftSet);
            setOfferEquip(offEqRes.data || []);
            setOfferNeed(offNeedRes.data || null);
            setNomIndex(map);
            setLeftovers(left);
            setVersions(vers);
        } catch (e) {
            toast(humanError(e), 'error');
        } finally {
            setLoading(false);
        }
    }, [o.id, toast]);

    useEffect(() => { load(); }, [load]);
    useEffect(() => {
        if (!startWith || !MANUAL_TASK[startWith] || !canProv) return;
        setManual(MANUAL_TASK[startWith]);
        onStarted?.();
    }, [startWith, canProv, onStarted]);

    const refresh = useCallback(async () => { await load(); onChanged?.(); }, [load, onChanged]);

    /* ---------------- ЗАЛИШКИ ---------------- */

    const activeWarehouses = warehouses;
    const whName = useCallback((id) => warehouses.find(w => String(w.id) === String(id))?.name || 'склад', [warehouses]);

    const stockAt = useCallback((nomId, whId) => {
        const s = (supply.stock.get(nomId) || []).find(x => String(x.whId) === String(whId));
        return s ? { onHand: s.onHand, available: s.free, reserved: Math.max(0, s.onHand - s.free) } : EMPTY;
    }, [supply]);

    /** Зарезервовано під цей об'єкт — усього або на конкретному складі */
    const myReserved = useCallback((nomId, whId = null) => reservations
        .filter(r => String(r.nomenclature_id) === String(nomId) && (whId === null || String(r.warehouse_id) === String(whId)))
        .reduce((s, r) => s + (parseFloat(r.reserved_quantity) - parseFloat(r.released_quantity)), 0), [reservations]);

    /** Скільки фізично можна видати звідси: наявність мінус ЧУЖІ резерви */
    const issuableAt = useCallback((nomId, whId) => {
        const s = stockAt(nomId, whId);
        return Math.max(0, s.onHand - (s.reserved - myReserved(nomId, whId)));
    }, [stockAt, myReserved]);

    const nomOf = useCallback((id) => nomIndex.get(id) || (supply.nom.has(id) ? { id, sku: supply.nom.get(id).sku, fullName: supply.nom.get(id).name, unit: { name: supply.nom.get(id).unit } } : null), [nomIndex, supply]);
    const unitOf = useCallback((id) => unitShort(nomOf(id)?.unit?.name), [nomOf]);

    /* ---------------- СТАН ПОЗИЦІЇ ---------------- */

    /** Цифри для дій. mine — резерв саме під цей об'єкт */
    const stateOf = (item) => {
        const l = item.__line;
        return { left: l.left, issued: l.issued, mine: myReserved(l.nomId), inc: l.way, buy: l.buy, free: l.free };
    };
    const lines = useMemo(() => o.lines.map(l => ({ ...l, free: (supply.stock.get(l.nomId) || []).reduce((s, x) => s + x.free, 0) })), [o.lines, supply]);

    const shown = useMemo(() => {
        const term = q.trim().toLowerCase();
        const fits = { all: () => true, buy: l => l.buy > 0 || l.way > 0, give: l => l.give > 0, done: l => l.state === 'done' }[posFilter];
        return lines.filter(l => fits(l) && (!term || l.name.toLowerCase().includes(term) || l.sku.toLowerCase().includes(term)));
    }, [lines, posFilter, q]);

    /** Чому дію не можна виконати. Порожньо — можна */
    const blockedReason = (mode, s) => {
        switch (mode) {
            case 'reserve': return s.left <= 0 ? 'Усе потрібне вже видано або відкладено' : s.free <= 0 ? 'На складах немає вільного' : null;
            case 'issue': return s.mine <= 0 && s.left <= 0 ? 'Усе потрібне вже видано' : s.mine <= 0 && s.free <= 0 ? 'На складах немає вільного' : null;
            case 'unreserve': return s.mine > 0 ? null : 'Нічого не відкладено';
            case 'return': return s.issued > 0 ? null : 'Ще нічого не видавали';
            case 'order': return s.buy <= 0 ? 'Докуповувати не треба' : null;
            default: return null;
        }
    };

    /* ---------------- ФОРМА ДІЇ (на місці) ---------------- */

    const startOp = (mode, item) => {
        if (!canProv && !(mode === 'issue' && canIssue)) return;
        const nomId = item.nomenclature_id;
        const s = item.__offSpec || item.__left ? { left: 0, issued: item.issued_quantity, mine: 0, inc: 0 } : stateOf(item);
        if (mode === 'order') {
            setForm({ mode, item, quantity: String(num(s.buy)), note: '' });
            return;
        }
        if (mode === 'keep') {
            setForm({ mode, item, quantity: String(num(item.issued_quantity)), reason: '' });
            return;
        }
        let list = activeWarehouses;
        if (mode === 'reserve') list = list.filter(w => stockAt(nomId, w.id).available > 0).sort((a, b) => stockAt(nomId, b.id).available - stockAt(nomId, a.id).available);
        if (mode === 'issue') list = list.filter(w => issuableAt(nomId, w.id) > 0).sort((a, b) => myReserved(nomId, b.id) - myReserved(nomId, a.id) || issuableAt(nomId, b.id) - issuableAt(nomId, a.id));
        if (mode === 'unreserve') list = list.filter(w => myReserved(nomId, w.id) > 0);
        if (!list.length) { toast('Немає складу, з якого це можна зробити', 'warning'); return; }
        const wh = list[0];
        let qty = 0;
        if (mode === 'reserve') qty = Math.min(s.left, stockAt(nomId, wh.id).available);
        else if (mode === 'issue') { const here = myReserved(nomId, wh.id); qty = Math.min(here > 0 ? here : s.left, issuableAt(nomId, wh.id)); }
        else if (mode === 'unreserve') qty = item.__left ? Math.min(myReserved(nomId, wh.id), item.release_quantity) : myReserved(nomId, wh.id);
        else qty = s.issued;
        setForm({ mode, item, warehouse_id: String(wh.id), quantity: qty > 0 ? String(num(qty)) : '', reason: '' });
    };

    const overPlan = (f) => {
        if (!f) return 0;
        const qty = parseFloat(f.quantity) || 0;
        if (f.mode === 'reserve' || f.mode === 'issue') {
            const s = f.item.__offSpec || f.item.__left ? { left: 0, mine: 0 } : stateOf(f.item);
            const ref = f.mode === 'issue' ? s.left + myReserved(f.item.nomenclature_id) : s.left;
            return Math.max(0, qty - ref);
        }
        if (f.mode === 'return') return Math.max(0, qty - (parseFloat(f.item.issued_quantity) || 0));
        return 0;
    };

    const runForm = async () => {
        const f = form;
        const qty = parseFloat(f.quantity);
        if (!qty || qty <= 0) { toast('Вкажіть кількість більшу за 0', 'error'); return; }
        const over = overPlan(f);
        if (over > 0 && !(f.reason || '').trim()) { toast('Понад план — вкажіть причину', 'warning'); return; }
        const nomId = f.item.nomenclature_id;
        const unit = unitOf(nomId);
        setBusy(true);
        try {
            if (f.mode === 'order') {
                const { error } = await supabase.from('procurement_requests').insert([{
                    installation_custom_id: o.id, nomenclature_id: nomId, quantity: qty,
                    note: (f.note || '').trim() || null, requested_by: employee?.id ?? null, status: 'requested',
                }]);
                if (error) throw error;
                toast('Заявку на закупівлю створено — її видно в «Закупівлях»', 'success');
            } else if (f.mode === 'keep') {
                if (qty > (parseFloat(f.item.issued_quantity) || 0) + 1e-9) throw new Error(`Лишити можна не більше ${num(f.item.issued_quantity)} ${unit}`);
                const { error } = await supabase.from('spec_leftover_kept').insert([{
                    installation_custom_id: o.id, nomenclature_id: nomId, quantity: qty,
                    note: (f.reason || '').trim() || null, created_by: employee?.id ?? null,
                }]);
                if (error) throw error;
                toast(`Лишили на об'єкті: ${num(qty)} ${unit}`, 'success');
            } else if (f.mode === 'unreserve') {
                const targets = reservations
                    .filter(r => String(r.warehouse_id) === String(f.warehouse_id) && String(r.nomenclature_id) === String(nomId))
                    .map(r => ({ id: r.id, active: parseFloat(r.reserved_quantity) - parseFloat(r.released_quantity) }))
                    .filter(r => r.active > 0);
                const total = targets.reduce((s, t) => s + t.active, 0);
                if (qty > total + 1e-9) throw new Error(`На цьому складі в резерві лише ${num(total)}`);
                let left = qty;
                for (const t of targets) {
                    if (left <= 0) break;
                    const take = Math.min(t.active, left);
                    // eslint-disable-next-line no-await-in-loop
                    const { data, error } = await supabase.rpc('release_reservation', { p_reservation_id: t.id, p_qty: take, p_emp: employee?.id ?? null });
                    if (error) throw error;
                    if (data?.ok === false) throw new Error(data.message);
                    left -= take;
                }
                toast(`Резерв знято: ${num(qty)} ${unit}`, 'success');
            } else {
                const rpc = f.mode === 'reserve' ? 'reserve_for_object' : f.mode === 'issue' ? 'issue_to_object' : 'return_from_object';
                const args = f.mode === 'reserve'
                    ? { p_installation: o.id, p_warehouse: parseInt(f.warehouse_id, 10), p_nomenclature: nomId, p_spec_item: f.item.specification_item_id ?? null, p_qty: qty, p_emp: employee?.id ?? null }
                    : { p_installation: o.id, p_warehouse: parseInt(f.warehouse_id, 10), p_nomenclature: nomId, p_qty: qty, p_reason: (f.reason || '').trim() || null, p_emp: employee?.id ?? null };
                const { data, error } = await supabase.rpc(rpc, args);
                if (error) throw error;
                if (data?.ok === false) throw new Error(data.message);
                toast(`${OPS[f.mode].short}: ${num(qty)} ${unit} · ${whName(f.warehouse_id)}`, 'success');
            }
            setForm(null);
            await refresh();
        } catch (e) {
            toast(humanError(e), 'error');
        } finally {
            setBusy(false);
        }
    };

    /* ---------------- ПІСЛЯ ЗМІНИ СПЕЦИФІКАЦІЇ ---------------- */

    const leftItem = (l) => ({
        __left: true, nomenclature_id: l.nomenclature_id, specification_item_id: null,
        issued_quantity: parseFloat(l.to_return) || 0, release_quantity: parseFloat(l.to_release) || 0,
        nomenclature_name: l.name,
    });
    const toReturn = leftovers.filter(l => parseFloat(l.to_return) > 0);

    const openBackBulk = () => setBackBulk(b => (b && !b.done ? null : {
        whId: activeWarehouses[0]?.id ?? null,
        steps: toReturn.map(l => ({ key: String(l.nomenclature_id), item: leftItem(l), qty: parseFloat(l.to_return) || 0, on: true })),
    }));

    const runBackBulk = async () => {
        const steps = backBulk.steps.filter(x => x.on && !x.result);
        if (!steps.length || !backBulk.whId) return;
        setBusy(true);
        const results = {};
        for (const st of steps) {
            // eslint-disable-next-line no-await-in-loop
            const { data, error } = await supabase.rpc('return_from_object', {
                p_installation: o.id, p_warehouse: Number(backBulk.whId), p_nomenclature: st.item.nomenclature_id,
                p_qty: st.qty, p_reason: 'Зміна специфікації', p_emp: employee?.id ?? null,
            });
            results[st.key] = error ? { ok: false, msg: humanError(error) } : data?.ok === false ? { ok: false, msg: data.message } : { ok: true };
        }
        const okCount = Object.values(results).filter(r => r.ok).length;
        const failCount = Object.values(results).length - okCount;
        setBackBulk(b => ({ ...b, done: true, steps: b.steps.map(x => (results[x.key] ? { ...x, result: results[x.key] } : x)) }));
        setBusy(false);
        toast(failCount ? `Повернуто ${okCount}, не вдалося ${failCount} — причина біля позиції` : `Повернуто на склад: ${okCount} поз.`, failCount ? 'warning' : 'success');
        await refresh();
    };

    /* ---------------- ЗАЯВКИ ---------------- */

    const setRequestStatus = async (id, status) => {
        const { error } = await supabase.from('procurement_requests')
            .update({ status, resolved_by: employee?.id ?? null, updated_at: new Date().toISOString() }).eq('id', id);
        if (error) { toast(humanError(error), 'error'); return; }
        toast('Статус заявки оновлено');
        refresh();
    };

    const deleteRequest = async (req) => {
        if (!can('provisioning', 'delete')) { toast('Видаляти заявки вам не відкрито', 'error'); return; }
        const ok = await confirm({
            title: 'Видалити заявку?', tone: 'danger', confirmLabel: 'Видалити',
            message: nomOf(req.nomenclature_id)?.fullName || `Номенклатура #${req.nomenclature_id}`,
            details: [`${num(req.quantity)} ${unitOf(req.nomenclature_id)}`, 'Закупівельник більше не побачить цю потребу.'],
        });
        if (!ok) return;
        const { error } = await supabase.from('procurement_requests').delete().eq('id', req.id);
        if (error) { toast(humanError(error), 'error'); return; }
        toast('Заявку видалено');
        refresh();
    };

    /* ---------------- ЧАСТИНИ ---------------- */

    /** Форма дії під рядком: склад, кількість, причина / коментар */
    const renderForm = (item) => {
        if (!form || form.item.nomenclature_id !== item.nomenclature_id
            || !!form.item.__offSpec !== !!item.__offSpec || !!form.item.__left !== !!item.__left) return null;
        const nomId = item.nomenclature_id;
        const unit = unitOf(nomId);
        const over = overPlan(form);
        const isOrder = form.mode === 'order';
        const isKeep = form.mode === 'keep';
        const whHint = (w) => {
            if (form.mode === 'reserve') return `вільно ${num(stockAt(nomId, w.id).available)}`;
            if (form.mode === 'issue') return `можна ${num(issuableAt(nomId, w.id))}${myReserved(nomId, w.id) > 0 ? `, відкладено ${num(myReserved(nomId, w.id))}` : ''}`;
            if (form.mode === 'unreserve') return `відкладено ${num(myReserved(nomId, w.id))}`;
            return '';
        };
        return (
            <div className="mt-2.5 p-3 rounded-lg border border-indigo-200 bg-white space-y-2.5">
                <div className="text-[13px] font-bold text-slate-900 inline-flex items-center gap-2">
                    {React.createElement(OPS[form.mode].icon, { size: 11, className: 'text-indigo-500' })} {OPS[form.mode].label}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_160px] gap-2">
                    {!isOrder && !isKeep && (
                        <label className="block min-w-0">
                            <span className="text-[12px] font-semibold text-slate-500">{form.mode === 'return' ? 'На склад' : 'Склад'}</span>
                            <select className={`${T.select} mt-1`} value={form.warehouse_id} onChange={e => setForm(x => ({ ...x, warehouse_id: e.target.value }))}>
                                {activeWarehouses.map(w => <option key={w.id} value={w.id}>{w.name}{whHint(w) ? ` — ${whHint(w)}` : ''}</option>)}
                            </select>
                        </label>
                    )}
                    <label className={`block ${isOrder || isKeep ? 'sm:col-span-2 sm:max-w-[200px]' : ''}`}>
                        <span className="text-[12px] font-semibold text-slate-500">Кількість, {unit}</span>
                        <input type="number" min="0" step="any" inputMode="decimal" autoFocus={autoFocus}
                            className={`${T.input} mt-1 text-[15px] font-bold tabular-nums ${over > 0 ? 'border-amber-400 bg-amber-50' : ''}`}
                            value={form.quantity} onChange={e => setForm(x => ({ ...x, quantity: e.target.value }))}
                            onKeyDown={e => { if (e.key === 'Enter') runForm(); if (e.key === 'Escape') setForm(null); }} />
                    </label>
                </div>
                {over > 0 && !isKeep && (
                    <div className="text-[12px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                        Більше, ніж за специфікацією, на {num(over)} {unit} — провести можна, але вкажіть причину.
                    </div>
                )}
                {isOrder ? (
                    <input className={T.input} placeholder="Коментар для закупівлі (необов’язково)" value={form.note}
                        onChange={e => setForm(x => ({ ...x, note: e.target.value }))} />
                ) : form.mode !== 'unreserve' && (
                    <input className={T.input}
                        placeholder={isKeep ? 'Чому лишаємо: пішло в роботу, запас… (необов’язково)' : over > 0 ? 'Причина — обов’язково' : 'Коментар (необов’язково)'}
                        value={form.reason}
                        onChange={e => setForm(x => ({ ...x, reason: e.target.value }))} />
                )}
                <div className="flex justify-end gap-2">
                    <Btn size="sm" variant="ghost" onClick={() => setForm(null)}>Скасувати</Btn>
                    <Btn size="sm" variant={OPS[form.mode].variant === 'soft' ? 'primary' : OPS[form.mode].variant === 'softWarn' ? 'accent' : OPS[form.mode].variant}
                        icon={FaCheck} onClick={runForm} disabled={busy}>
                        {busy ? 'Проводимо…' : isOrder ? 'Створити заявку' : isKeep ? 'Лишити' : 'Провести'}
                    </Btn>
                </div>
            </div>
        );
    };

    /* Рядок: на комп'ютері — колонки, на телефоні — те саме словами */
    const COLS = 'lg:grid lg:grid-cols-[minmax(0,1fr)_76px_76px_76px_84px_84px_14px] lg:gap-3 lg:items-center';
    const renderPosition = (l) => {
        const item = lineItem(l);
        const isOpen = open === l.nomId;
        const s = stateOf(item);
        const nom = nomOf(l.nomId);
        const asked = l.requests.find(r => r.status === 'requested' && r.source !== 'auto_protection');
        const cell = (v, tone) => <span className={`hidden lg:block text-right text-[13.5px] tabular-nums ${v > 0 ? `font-bold ${tone}` : 'text-slate-300'}`}>{v > 0 ? num(v) : '—'}</span>;
        const short = l.buy > 0 ? { v: l.buy, t: 'text-rose-700' } : { v: l.way, t: 'text-sky-700' };
        return (
            <li key={l.nomId} className={isOpen ? 'bg-slate-50' : ''}>
                <button type="button" onClick={() => { setOpen(isOpen ? null : l.nomId); setForm(null); }} aria-expanded={isOpen}
                    className={`w-full text-left px-3.5 py-2.5 hover:bg-slate-50 ${COLS}`}>
                    <span className="block min-w-0">
                        <span className="flex items-start gap-2">
                            <span className="min-w-0 flex-1 text-[13.5px] font-semibold text-slate-900 leading-snug break-words">{l.name}</span>
                            <b className="lg:hidden text-[13.5px] tabular-nums text-slate-900 whitespace-nowrap">{num(l.need)} {l.unit}</b>
                        </span>
                        {l.state !== 'done' && (
                            <span className="lg:hidden block text-[12.5px] mt-0.5 leading-snug">
                                <Dots items={[[l.issued, 'видано', 'text-emerald-700'], [l.reserved, 'у резерві', 'text-indigo-700'], [l.stock, 'є на складі', 'text-amber-800'], [l.way, 'в дорозі', 'text-sky-700'], [l.buy, 'докупити', 'text-rose-700']]
                                    .filter(x => x[0] > 0).map(([v, t, c]) => <span className={c}>{t} <b className="tabular-nums">{num(v)}</b></span>)} />
                            </span>
                        )}
                        {l.ahead.length > 0 && l.buy > 0 && (
                            <span className="block text-[12px] text-slate-500 break-words leading-snug">На складі є, але раніше потрібне: СЕС-{l.ahead[0].id} {l.ahead[0].name}{l.ahead.length > 1 ? ` і ще ${l.ahead.length - 1}` : ''}</span>
                        )}
                        {l.buy > 0 && <SimilarNote list={l.similar} />}
                        {(asked || nom?.tracking_mode === 'lot') && (
                            <span className="flex flex-wrap gap-1.5 mt-1">
                                {asked && <Chip tone="info">просили закупити</Chip>}
                                {nom?.tracking_mode === 'lot' && <Chip tone="neutral" icon={FaLayerGroup}>{nom.lot_unit_name || 'бухти'}</Chip>}
                            </span>
                        )}
                    </span>
                    <span className="hidden lg:block text-right text-[13.5px] font-bold tabular-nums text-slate-900">{num(l.need)} <span className="text-[11.5px] font-medium text-slate-500">{l.unit}</span></span>
                    {cell(l.issued, 'text-emerald-700')}{cell(l.reserved, 'text-indigo-700')}{cell(l.stock, 'text-amber-800')}
                    <span className={`hidden lg:block text-right text-[13.5px] tabular-nums ${short.v > 0 ? `font-bold ${short.t}` : 'text-slate-300'}`}>{short.v > 0 ? num(short.v) : '—'}{l.buy <= 0 && l.way > 0 && <span className="block text-[11px] font-medium">їде</span>}</span>
                    <FaChevronDown size={10} className={`hidden lg:block text-slate-400 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                </button>

                {isOpen && (
                    <div className="px-3.5 pb-3">
                        <div className="text-[12.5px] text-slate-600 break-words">
                            {l.sku && <span className={`${T.mono} mr-2`}>{l.sku}</span>}
                            <Dots text={(supply.stock.get(l.nomId) || []).filter(w => w.onHand > 0).map(w => `${w.name}: лежить ${num(w.onHand)}, вільно ${num(w.free)}`).join(' · ') || 'На складах немає'} />
                        </div>
                        {(canProv || canIssue) && (
                            <div className="mt-2 flex flex-wrap gap-1.5">
                                {(canProv ? ['issue', 'reserve', 'order', 'unreserve', 'return'] : ['issue']).filter(mode => !blockedReason(mode, s)).map(mode => {
                                    const on = form?.mode === mode && form.item.nomenclature_id === l.nomId && !form.item.__offSpec && !form.item.__left;
                                    return (
                                        <Btn key={mode} size="sm" variant={on ? 'on' : 'outline'} icon={OPS[mode].icon} disabled={mode === 'order' && !!asked}
                                            title={mode === 'order' && asked ? 'Уже просили' : OPS[mode].label} onClick={() => (on ? setForm(null) : startOp(mode, item))}>
                                            {OPS[mode].short}
                                        </Btn>
                                    );
                                })}
                            </div>
                        )}
                        {renderForm(item)}
                    </div>
                )}
            </li>
        );
    };

    const c = o.counts;
    const extra = o.extra.filter(e => !leftIds.has(e.id));
    const mainAction = (() => {
        if (o.phase === 'closed' || !o.lines.length) return null;
        const issueBtn = canIssue && c.give > 0 && { key: 'issue', label: `Видати · ${c.give}`, icon: FaArrowUp, variant: 'ok', run: () => setKit('issue') };
        const reserveBtn = canIssue && c.stock > 0 && { key: 'reserve', label: `Відкласти · ${c.stock}`, icon: FaLock, variant: 'accent', run: () => setKit('reserve') };
        const buyBtn = c.buy > 0 && { key: 'buy', label: `Докупити · ${c.buy}`, icon: FaShoppingCart, variant: 'outline', run: () => navigate(`/provisioning?tab=need&obj=${o.id}`) };
        // Перед виїздом головне — видати, заздалегідь — відкласти
        const list = (o.phase === 'trip' ? [issueBtn, reserveBtn, buyBtn] : [reserveBtn, issueBtn, buyBtn]).filter(Boolean);
        return list.map((b, i) => <Btn key={b.key} variant={i === 0 ? b.variant : 'outline'} icon={b.icon} onClick={b.run}>{b.label}</Btn>);
    })();

    return (
        <div className="space-y-3">
            <Card pad="p-3.5" className="space-y-3">
                {!embedded && (
                    <div>
                        {/* Прийшли з іншої сторінки — назад веде кнопка в шапці, другої не треба */}
                        {!backLabel && <button type="button" onClick={onBack} className="h-8 -ml-1 px-1 text-[13px] font-semibold text-indigo-700 hover:underline inline-flex items-center gap-1.5">
                            <FaChevronLeft size={10} /> Усі об'єкти
                        </button>}
                        <div className="flex flex-wrap items-start gap-x-3 gap-y-2">
                            <div className="min-w-0 flex-1 basis-[240px]">
                                <h2 className="text-[18px] font-bold text-slate-900 leading-snug break-words">{o.name}</h2>
                                <div className="text-[13px] text-slate-500 break-words"><Dots items={[`СЕС-${o.id}`, o.client, o.place, o.manager]} /></div>
                                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                                    <PhaseChip o={o} today={supply.today} />
                                    {o.stage && o.phase !== 'closed' && <Chip tone="neutral">етап «{getStageGroupLabel(o.stage)}»</Chip>}
                                </div>
                            </div>
                            <Btn onClick={() => navigate(`/project/${o.id}`)}>Картка об'єкта <FaChevronRight size={9} /></Btn>
                        </div>
                    </div>
                )}
                <SupplyRoute o={o} picked={posFilter === 'all' ? null : posFilter} onPick={c.all > 0 ? setPosFilter : undefined} />
                {(mainAction?.length > 0 || canProv) && (
                    <div className="flex flex-wrap items-center gap-2">
                        {mainAction}
                        {canProv && (
                            <Btn variant={c.all ? 'ghost' : o.step.key === 'spec' ? 'accent' : 'outline'} icon={FaClipboardList} onClick={() => setManual(MANUAL_TASK.spec)}>
                                {c.all ? 'Змінити комплектацію' : 'Внести комплектацію'}
                            </Btn>
                        )}
                    </div>
                )}
                {kit && <KitPanel key={kit} o={o} stock={supply.stock} mode={kit} onClose={() => setKit(null)} onDone={refresh} />}
            </Card>

            {alertsNode}

            {/* Після зміни специфікації: що зі старої версії вже на об'єкті чи в резерві */}
            {!loading && leftovers.length > 0 && (
                <div className={`${T.card} overflow-hidden border-amber-200`}>
                    <div className="px-3 sm:px-4 py-2.5 border-b border-amber-100 bg-amber-50/60 flex flex-wrap items-center gap-2">
                        <FaExchangeAlt className="text-amber-600" size={12} />
                        <span className="text-[13.5px] font-bold text-slate-900">Після зміни специфікації</span>
                        <Tip text="Позиції, яких у новій версії менше або немає, а за старою їх уже видали чи зарезервували. Поверніть на склад, зніміть резерв або лишіть на об'єкті, якщо вони пішли в роботу." />
                        <span className="mr-auto" />
                        {toReturn.length > 0 && canProv && (
                            <Btn size="sm" variant={backBulk && !backBulk.done ? 'primary' : 'softWarn'} icon={FaUndo} onClick={openBackBulk}>
                                Повернути все · {toReturn.length}
                            </Btn>
                        )}
                    </div>

                    {backBulk && (
                        <div className="px-3 sm:px-4 py-2.5 border-b border-slate-200/80 space-y-2">
                            <label className="flex flex-wrap items-center gap-2 text-[12.5px] font-semibold text-slate-600">
                                На склад
                                <select className={`${T.select} !w-auto`} value={backBulk.whId ?? ''} disabled={backBulk.done || busy}
                                    onChange={e => setBackBulk(b => ({ ...b, whId: e.target.value }))}>
                                    {activeWarehouses.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}
                                </select>
                            </label>
                            <ul className="divide-y divide-slate-200/70 rounded-lg border border-slate-200">
                                {backBulk.steps.map(st => (
                                    <li key={st.key} className="px-3 py-2 flex items-start gap-2.5">
                                        <input type="checkbox" checked={st.on} disabled={!!st.result || busy}
                                            onChange={() => setBackBulk(b => ({ ...b, steps: b.steps.map(x => (x.key === st.key ? { ...x, on: !x.on } : x)) }))}
                                            className="mt-1 w-4 h-4 accent-indigo-600 flex-shrink-0" aria-label={st.item.nomenclature_name} />
                                        <div className="min-w-0 flex-1">
                                            <div className="text-[13px] font-semibold text-slate-800 break-words">{nomOf(st.item.nomenclature_id)?.fullName || st.item.nomenclature_name}</div>
                                            <div className="text-[12px] text-slate-500">{num(st.qty)} {unitOf(st.item.nomenclature_id)}</div>
                                            {st.result && !st.result.ok && <div className="text-[12px] font-semibold text-rose-600 break-words">{st.result.msg}</div>}
                                        </div>
                                        {st.result && (st.result.ok ? <Chip tone="ok" icon={FaCheck}>готово</Chip> : <Chip tone="danger" icon={FaTimes}>не вдалося</Chip>)}
                                    </li>
                                ))}
                            </ul>
                            <div className="flex justify-end gap-2">
                                <Btn size="sm" variant="ghost" onClick={() => setBackBulk(null)}>{backBulk.done ? 'Закрити' : 'Скасувати'}</Btn>
                                {!backBulk.done && (
                                    <Btn size="sm" variant="accent" icon={FaCheck} onClick={runBackBulk} disabled={busy || !backBulk.whId || !backBulk.steps.some(x => x.on)}>
                                        {busy ? 'Проводимо…' : `Повернути · ${backBulk.steps.filter(x => x.on).length}`}
                                    </Btn>
                                )}
                            </div>
                        </div>
                    )}

                    <ul className="divide-y divide-slate-200/70">
                        {leftovers.map(l => {
                            const item = leftItem(l);
                            const unit = unitOf(l.nomenclature_id);
                            const back = parseFloat(l.to_return) || 0;
                            const release = parseFloat(l.to_release) || 0;
                            return (
                                <li key={l.nomenclature_id} className="px-3 sm:px-4 py-2.5">
                                    <div className="flex flex-wrap items-start gap-2">
                                        <div className="min-w-0 flex-1 basis-[220px]">
                                            <div className="text-[13px] font-semibold text-slate-900 break-words">{nomOf(l.nomenclature_id)?.fullName || l.name}</div>
                                            <div className="text-[12px] text-slate-500 break-words">
                                                <Dots items={[`було ${num(l.old_q)} → стало ${num(l.new_q)}`, `видано ${num(l.issued)}`, parseFloat(l.kept) > 0 && `лишили на об'єкті ${num(l.kept)}`]} />
                                            </div>
                                            <div className="mt-1 flex flex-wrap gap-1.5">
                                                {back > 0 && <Chip tone="warn">повернути {num(back)} {unit}</Chip>}
                                                {release > 0 && <Chip tone="accent">зняти резерв {num(release)} {unit}</Chip>}
                                            </div>
                                        </div>
                                        {canProv && (
                                            <div className="flex flex-wrap gap-1.5">
                                                {back > 0 && ['return', 'keep'].map(mode => {
                                                    const on = form?.mode === mode && form.item.__left && form.item.nomenclature_id === l.nomenclature_id;
                                                    return (
                                                        <Btn key={mode} size="sm" variant={on ? 'on' : OPS[mode].variant} icon={OPS[mode].icon}
                                                            onClick={() => (on ? setForm(null) : startOp(mode, item))}>{OPS[mode].short}</Btn>
                                                    );
                                                })}
                                                {release > 0 && (() => {
                                                    const on = form?.mode === 'unreserve' && form.item.__left && form.item.nomenclature_id === l.nomenclature_id;
                                                    return (
                                                        <Btn size="sm" variant={on ? 'on' : OPS.unreserve.variant} icon={OPS.unreserve.icon}
                                                            onClick={() => (on ? setForm(null) : startOp('unreserve', item))}>{OPS.unreserve.short}</Btn>
                                                    );
                                                })()}
                                            </div>
                                        )}
                                    </div>
                                    {renderForm(item)}
                                </li>
                            );
                        })}
                    </ul>
                </div>
            )}

            {!o.lines.length ? (
                <Card>
                    <EmptyState icon={FaBoxOpen} title={o.step.key === 'early' ? 'Специфікація ще не потрібна' : 'Специфікації немає'}
                        hint={o.step.key === 'early' ? 'Вона з\'явиться, коли клієнт погодить пропозицію.' : 'Завантажте її на етапі «Комплектація» в картці об\'єкта або внесіть вручну.'} />
                </Card>
            ) : (
                <div className={`${T.card} overflow-hidden`}>
                    {lines.length > 8 && (
                        <div className="p-2.5 border-b border-slate-200/80 relative">
                            <FaSearch className="absolute left-5 top-1/2 -translate-y-1/2 text-slate-400" size={12} />
                            <input className={`${T.input} pl-8`} value={q} onChange={e => setQ(e.target.value)} placeholder="Знайти позицію…" aria-label="Знайти позицію" />
                        </div>
                    )}
                    <div className={`hidden ${COLS} px-3.5 py-2 bg-slate-50 border-b border-slate-200 text-[12px] font-semibold text-slate-500`}>
                        <span>Позиція</span><span className="text-right">Треба</span><span className="text-right">Видано</span><span className="text-right">У резерві</span><span className="text-right">Є на складі</span><span className="text-right">Докупити</span><span />
                    </div>
                    {shown.length === 0 ? <div className="px-4 py-6 text-center text-[13px] text-slate-500">Тут позицій немає</div> : LINE_STATES.map(st => {
                        const rows = shown.filter(l => l.state === st.key);
                        if (!rows.length) return null;
                        const active = posFilter !== 'all' || !!q.trim();
                        const hide = closed[st.key] ?? (st.key === 'done' && !active && shown.some(l => l.state !== 'done'));
                        return (
                            <section key={st.key} className="border-b border-slate-200 last:border-b-0">
                                <button type="button" onClick={() => setClosed(x => ({ ...x, [st.key]: !hide }))} aria-expanded={!hide}
                                    className="w-full px-3.5 min-h-[40px] flex items-center gap-2 text-left hover:bg-slate-50">
                                    <StateChip state={st.key} /> <span className="text-[13px] text-slate-600">{rows.length} {posWord(rows.length)}</span>
                                    <FaChevronDown size={10} className={`ml-auto text-slate-400 transition-transform ${hide ? '' : 'rotate-180'}`} />
                                </button>
                                {!hide && <ul className="divide-y divide-slate-200/70 border-t border-slate-200/80">{rows.map(renderPosition)}</ul>}
                            </section>
                        );
                    })}
                </div>
            )}

            {/* Версії специфікацій: чинна кожного виду і що змінилось проти попередньої */}
            {!loading && versions.length > 0 && (
                <div className={`${T.card} overflow-hidden`}>
                    <button type="button" onClick={() => setVersionsOpen(v => !v)} aria-expanded={versionsOpen}
                        className="w-full px-3 sm:px-4 py-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-left hover:bg-slate-50">
                        <FaHistory className="text-slate-500" size={12} />
                        <span className="text-[13.5px] font-bold text-slate-900">Версії специфікацій</span>
                        <span className="text-[12px] text-slate-500 break-words"><Dots items={versions.map(v => `${v.kind.short} V.${v.cur.version}`)} /></span>
                        {versions.some(v => v.diff.length) && <Chip tone="warn">змінювались</Chip>}
                        <FaChevronDown size={10} className={`ml-auto text-slate-400 transition-transform ${versionsOpen ? 'rotate-180' : ''}`} />
                    </button>
                    {versionsOpen && (
                        <ul className="divide-y divide-slate-200/70 border-t border-slate-200/80">
                            {versions.map(v => (
                                <li key={v.kind.key} className="px-3 sm:px-4 py-2.5">
                                    <div className="text-[13px] font-bold text-slate-900">{v.kind.label}: V.{v.cur.version}</div>
                                    <div className="text-[12px] text-slate-500 break-words">
                                        <Dots items={[fmtDate(v.cur.confirmed_at || v.cur.created_at), v.cur.author, v.cur.name, v.prev ? `замість V.${v.prev.version} від ${fmtDate(v.prev.confirmed_at || v.prev.created_at)}` : 'перша версія', v.archived > 1 && `в архіві ${v.archived}`]} />
                                    </div>
                                    {v.prev && (v.diff.length === 0 ? (
                                        <div className="text-[12px] text-slate-400 mt-1">Позиції ті самі</div>
                                    ) : (
                                        <ul className="mt-1.5 space-y-0.5">
                                            {v.diff.map(d => {
                                                const added = d.old === 0, removed = d.now === 0;
                                                return (
                                                    <li key={d.id} className="text-[12.5px] flex items-start gap-2">
                                                        <span className={`w-4 flex-shrink-0 font-black text-center ${added ? 'text-emerald-600' : removed ? 'text-rose-600' : 'text-amber-600'}`}>
                                                            {added ? '+' : removed ? '−' : '±'}
                                                        </span>
                                                        <span className="min-w-0 flex-1 break-words text-slate-800">{nomOf(d.id)?.fullName || d.name || `Позиція #${d.id}`}</span>
                                                        <span className="tabular-nums whitespace-nowrap text-slate-600">
                                                            {added ? num(d.now) : removed ? `було ${num(d.old)}` : `${num(d.old)} → ${num(d.now)}`} {unitOf(d.id)}
                                                        </span>
                                                    </li>
                                                );
                                            })}
                                        </ul>
                                    ))}
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            )}

            {/* Заявки на закупівлю */}
            {!loading && requests.length > 0 && (
                <div className={`${T.card} overflow-hidden`}>
                    <button type="button" onClick={() => setRequestsOpen(v => !v)} aria-expanded={requestsOpen} className="w-full px-3.5 min-h-[44px] flex items-center gap-2 text-left hover:bg-slate-50">
                        <FaShoppingCart className="text-slate-500" size={12} />
                        <span className="text-[13.5px] font-bold text-slate-900">Заявки на закупівлю</span>
                        <span className="text-[12.5px] text-slate-500">{requests.length}</span>
                        <FaChevronDown size={10} className={`ml-auto text-slate-400 transition-transform ${requestsOpen ? 'rotate-180' : ''}`} />
                    </button>
                    {requestsOpen && <ul className="divide-y divide-slate-200/70 border-t border-slate-200/80">
                        {requests.map(r => {
                            const closed = ['done', 'rejected'].includes(r.status);
                            return (
                                <li key={r.id} className={`px-3 sm:px-4 py-2.5 flex items-center gap-2 flex-wrap ${closed ? 'opacity-60' : ''}`}>
                                    <div className="min-w-0 flex-1 basis-[200px]">
                                        <div className="text-[13px] font-semibold text-slate-900 break-words">{nomOf(r.nomenclature_id)?.fullName || `Номенклатура #${r.nomenclature_id}`}</div>
                                        <div className="text-[12px] text-slate-400 break-words">
                                            <Dots items={[new Date(r.created_at).toLocaleDateString('uk-UA'), r.source === 'auto_protection' ? 'автоматично (захист)' : r.note]} />
                                        </div>
                                    </div>
                                    <span className="text-[13px] font-bold tabular-nums text-amber-700">{num(r.quantity)} <span className="text-[11px] text-amber-500">{unitOf(r.nomenclature_id)}</span></span>
                                    <select className={`${T.select} !w-44`} value={r.status} disabled={!canProv} onChange={e => setRequestStatus(r.id, e.target.value)}>
                                        {Object.entries(REQ_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                                    </select>
                                    {can('provisioning', 'delete') && <IconBtn icon={FaTrash} label="Видалити заявку" className="hover:!text-rose-600" onClick={() => deleteRequest(r)} />}
                                </li>
                            );
                        })}
                    </ul>}
                </div>
            )}

            {/* Видано поза специфікацією — можна повернути */}
            {extra.length > 0 && (
                <div className={`${T.card} overflow-hidden`}>
                    <button type="button" onClick={() => setExtraOpen(v => !v)} aria-expanded={extraOpen} className="w-full px-3.5 min-h-[44px] flex items-center gap-2 text-left hover:bg-slate-50">
                        <FaExclamationTriangle className="text-amber-500" size={12} />
                        <span className="text-[13.5px] font-bold text-slate-900">{o.lines.length ? 'Видано поза специфікацією' : 'Видано без специфікації'}</span>
                        <span className="text-[12.5px] text-slate-500">{extra.length}</span>
                        <FaChevronDown size={10} className={`ml-auto text-slate-400 transition-transform ${extraOpen ? 'rotate-180' : ''}`} />
                    </button>
                    {extraOpen && (
                        <ul className="divide-y divide-slate-200/70 border-t border-slate-200/80">
                            {extra.map(e => {
                                const back = offSpec.find(x => x.nomenclature_id === e.id)?.quantity || 0;
                                const item = { __offSpec: true, nomenclature_id: e.id, issued_quantity: back, specification_item_id: null, nomenclature_name: e.name };
                                const on = form?.item?.__offSpec && form.item.nomenclature_id === e.id;
                                return (
                                    <li key={e.id} className="px-3.5 py-2.5">
                                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                                            <span className="text-[13px] font-semibold text-slate-900 flex-1 basis-[200px] min-w-0 break-words">{e.name}</span>
                                            <b className="text-[13px] tabular-nums text-slate-900">{num(e.qty)} {e.unit}</b>
                                            {canProv && back > 0 && <Btn size="sm" variant={on ? 'on' : 'outline'} icon={FaUndo} onClick={() => (on ? setForm(null) : startOp('return', item))}>Повернути</Btn>}
                                        </div>
                                        {renderForm(item)}
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                </div>
            )}

            {/* Обладнання з КП — для звірки, що саме продали клієнту */}
            {!loading && offerEquip.length > 0 && (
                <div className={`${T.card} overflow-hidden`}>
                    <button type="button" onClick={() => setOfferOpen(v => !v)} aria-expanded={offerOpen}
                        className="w-full px-3 sm:px-4 py-2.5 flex items-center gap-2 text-left hover:bg-slate-50">
                        <FaFileInvoiceDollar className="text-indigo-500" size={12} />
                        <span className="text-[13.5px] font-bold text-slate-900">Обладнання з КП</span>
                        <Chip tone="accent">{offerEquip.length}</Chip>
                        {offerNeed?.need_status === 'confirmed' && <Chip tone="ok">у потребі об'єкта</Chip>}
                        {offerNeed?.need_status === 'superseded' && <Chip tone="neutral">замінено комплектацією</Chip>}
                        {!['confirmed', 'superseded'].includes(offerNeed?.need_status) && <Chip tone="warn">не в потребі</Chip>}
                        <FaChevronDown size={10} className={`ml-auto text-slate-400 transition-transform ${offerOpen ? 'rotate-180' : ''}`} />
                    </button>
                    {offerOpen && (
                        <ul className="divide-y divide-slate-200/70 border-t border-slate-200/80">
                            {offerEquip.map(o => (
                                <li key={o.offer_item_id} className="px-3 sm:px-4 py-2 flex items-start gap-2">
                                    <div className="min-w-0 flex-1">
                                        <div className="text-[13px] font-semibold text-slate-900 break-words">{o.nomenclature_name || <span className="text-rose-600">не впізнано складом</span>}</div>
                                        <div className="text-[12px] text-slate-500 break-words"><Dots items={[o.category_label, o.offer_name, o.match_source === 'fuzzy' && 'за схожістю']} /></div>
                                    </div>
                                    <span className="text-[13px] font-bold tabular-nums text-slate-900">{num(o.quantity)} <span className="text-[11px] text-slate-400">{o.unit_code || o.unit || ''}</span></span>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            )}

            {manual && (
                <ManualSpecBuilder key={manual.taskId} isOpen onClose={() => setManual(null)} onSuccess={refresh}
                    installationId={o.id} taskId={manual.taskId} title={manual.title} showToast={toast} />
            )}
        </div>
    );
}

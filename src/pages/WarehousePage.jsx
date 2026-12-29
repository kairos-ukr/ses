// =====================================================================
//  Залишки складу.
//
//  Десктоп — щільна таблиця: рядок 40px замість 76px, тож на екран
//  влазить не 8 позицій, а понад 20. Колонка «Склади» показує розклад
//  по локаціях одразу в рядку — не треба нічого розгортати, щоб
//  зрозуміти, де саме лежить товар.
//
//  Телефон — список карток: знайшов позицію, тапнув, побачив усе
//  і зробив дію. Деталі відкриваються шухлядою знизу, під палець.
//
//  Резерв (warehouse/ItemReserves): за яким об'єктом чи клієнтом, скільки,
//  з якого дня — у картці товару на телефоні й у розгорнутому рядку на
//  комп'ютері; у списку на телефоні — коротко «за: …» під позицією.
//  Тут же зарезервувати (клієнту без об'єкта або під об'єкт), продати
//  клієнту з резерву, зняти резерв.
// =====================================================================

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
    FaChevronDown, FaPlus, FaMinus, FaExchangeAlt, FaWarehouse, FaTimes,
    FaFileExcel, FaMapMarkerAlt, FaEdit, FaBox, FaHistory,
    FaClipboardList, FaBoxes, FaLayerGroup, FaSlidersH, FaLock,
    FaCompressArrowsAlt, FaEllipsisH, FaArchive, FaUndo, FaArrowDown,
} from '../ui/icons';
import * as XLSX from 'xlsx';
import { supabase } from '../supabaseClient';
import { nomFullName, unitShort } from '../domain/nomenclature';
import { phaseInfo, tripLabel } from '../domain/supply';
import { useAuth } from '../AuthProvider';
import { NomenclatureModal } from './NomenclatureModal';
import ItemMovementHistoryModal from './ItemMovementHistoryModal';
import LotsPanel from './warehouse/LotsPanel';
import DuplicatesModal from './warehouse/DuplicatesModal';
import ItemReserves, { reserveTarget } from './warehouse/ItemReserves';
import { printInventorySheet } from '../utils/inventorySheetPdf';
import { hasStockRules } from '../utils/features';
import { restoreNomenclature } from '../utils/nomenclatureOps';
import { Dots,
    T, Btn, IconBtn, Chip, Card, Field, Segmented, EmptyState,
    Skeleton, Pagination, Modal, Metric, useToast, useConfirm,
    humanError, num, useIsMobile, useAutoFocus,
} from '../ui';

/**
 * Повний шлях категорії та її корінь — рахуємо один раз при
 * завантаженні, а не в кожному рендері.
 */
const decorate = (list, cats) => {
    const catById = new Map(cats.map(c => [c.id, c]));
    return list.map(item => {
        const path = [];
        let id = item.category_id, root = item.category_id, guard = 0;
        while (id && guard++ < 20) {
            const c = catById.get(id);
            if (!c) break;
            path.unshift(c.name);
            root = c.id;
            id = c.parent_id;
        }
        return {
            ...item,
            fullName: nomFullName(path, item.name),
            rootCategoryId: root,
            isLot: item.tracking_mode === 'lot',
        };
    }).sort((a, b) => a.fullName.localeCompare(b.fullName, 'uk'));
};

const EMPTY_BALANCE = Object.freeze({ onHand: 0, reserved: 0, available: 0 });
const round3 = (v) => Math.round((parseFloat(v) || 0) * 1000) / 1000;
const fileDateStr = () => new Date().toISOString().slice(0, 10);

const safeSheetName = (name, used) => {
    const base = (name || 'Склад').replace(/[\\/?*[\]:]/g, '-').trim().slice(0, 31) || 'Склад';
    let candidate = base, i = 2;
    while (used.has(candidate)) {
        const suffix = ` (${i})`;
        candidate = base.slice(0, 31 - suffix.length) + suffix;
        i += 1;
    }
    used.add(candidate);
    return candidate;
};

const ITEMS_PER_PAGE = 25;

/** Кому потрібен товар: черга об'єктів з domain/supply — той самий розрахунок, що в «Об'єктах» і «Що докупити» */
const Wanted = ({ entry, supply }) => {
    const [all, setAll] = useState(false);
    if (!entry) return null;
    const list = all ? entry.objects : entry.objects.slice(0, 5);
    return (
        <div className={`${T.cardFlat} overflow-hidden`}>
            <div className="px-3 py-2 border-b border-slate-200/80 bg-slate-50 text-[12.5px] font-bold text-slate-800">Кому потрібно · {entry.objects.length}</div>
            <ul className="divide-y divide-slate-200/70">
                {list.map(o => (
                    <li key={`${o.id}:${o.source}`} className="px-3 py-2 flex items-start gap-3">
                        <div className="min-w-0 flex-1">
                            <a href={`#/provisioning?obj=${o.id}`} className="text-[13px] font-semibold text-slate-900 hover:text-indigo-700 hover:underline break-words">{o.name}</a>
                            <div className="text-[12px] text-slate-500 break-words"><Dots items={[`СЕС-${o.id}`, o.phase === 'trip' ? `їдуть ${tripLabel(o.visit.date, supply.today)}` : phaseInfo(o.phase).label.toLowerCase(), o.source === 'offer' && 'з КП']} /></div>
                        </div>
                        <div className="text-right flex-shrink-0 text-[12.5px]">
                            <b className="text-[13.5px] tabular-nums text-slate-900">{num(o.left + o.reserved)} {entry.unit}</b>
                            {o.buy > 0 && <div className="text-rose-700">не вистачає {num(o.buy)}</div>}
                            {o.reserved > 0 && <div className="text-indigo-700">відкладено {num(o.reserved)}</div>}
                        </div>
                    </li>
                ))}
            </ul>
            {entry.objects.length > 5 && (
                <button type="button" onClick={() => setAll(v => !v)} className="w-full h-10 border-t border-slate-200/80 text-[12.5px] font-semibold text-indigo-700 hover:bg-slate-50">
                    {all ? 'Згорнути' : `Ще ${entry.objects.length - 5}`}
                </button>
            )}
        </div>
    );
};

export default function WarehousePage({ externalSearch = '', externalActionTrigger = 0, initialStockMode = null, supply = null }) {
    const { employee, loading: authLoading, can } = useAuth();
    // Доступи → «Склад»: прихід, списання, переміщення, картка товару
    const canStock = can('stock', 'edit');
    const toast = useToast();
    const confirm = useConfirm();
    // Картки замість таблиці на всьому, що вужче за ноутбук (і телефон в альбомній орієнтації)
    const isMobile = useIsMobile(1024);
    const autoFocus = useAutoFocus();   // на сенсорі клавіатура не вискакує сама

    // Дані
    const [items, setItems] = useState([]);
    const [categories, setCategories] = useState([]);
    const [warehouses, setWarehouses] = useState([]);
    const [balances, setBalances] = useState([]);
    const [loading, setLoading] = useState(true);

    // Фільтри
    const [warehouseFilter, setWarehouseFilter] = useState('all');
    // Типово — лише позиції, що є на складі; «Усі позиції» — вручну
    const [stockMode, setStockMode] = useState(initialStockMode || 'instock');   // instock | all | belowmin
    // Посилання ?stock=… (напр. з повідомлення бота «нижче мінімуму»)
    useEffect(() => { if (initialStockMode) setStockMode(initialStockMode); }, [initialStockMode]);
    const [rootCategoryFilter, setRootCategoryFilter] = useState('');
    const [toolsOpen, setToolsOpen] = useState(false);       // «Ще»: рідкісні дії
    const [filtersOpen, setFiltersOpen] = useState(false);   // на телефоні фільтри згорнуті
    const [currentPage, setCurrentPage] = useState(1);

    // Розкриття
    const [expandedId, setExpandedId] = useState(null);      // десктоп: рядок
    const [sheetItem, setSheetItem] = useState(null);        // телефон: шухляда

    // Модалки
    const [whModal, setWhModal] = useState(false);
    const [whForm, setWhForm] = useState({ id: null, name: '', address: '', is_active: true });
    const [adjust, setAdjust] = useState(null);              // { op, item, whId, whName, qty, doc, note }
    const [reserveBy, setReserveBy] = useState(new Map());   // позиція → [{ label, qty, whId }] — за ким резерв
    const [nomModal, setNomModal] = useState({ open: false, item: null });
    const [history, setHistory] = useState(null);
    const [busy, setBusy] = useState(false);
    const [pdfBusy, setPdfBusy] = useState(false);

    // Мінімуми, архів і дублікати — з'являються після міграції stock_rules
    const [rulesReady, setRulesReady] = useState(false);
    const [archiveMode, setArchiveMode] = useState(false);
    const [archived, setArchived] = useState([]);
    const [dupOpen, setDupOpen] = useState(false);

    /* ---------------- ЗАВАНТАЖЕННЯ ---------------- */

    const loadData = useCallback(async () => {
        setLoading(true);
        try {
            const [nomRes, catRes, whRes, balRes, rules] = await Promise.all([
                supabase.from('nomenclature').select('*, unit:units(name)').eq('is_active', true),
                supabase.from('categories').select('*'),
                supabase.from('warehouses').select('*').order('name'),
                supabase.from('v_warehouse_stock_available').select('*'),
                hasStockRules(),
            ]);
            if (nomRes.error) throw nomRes.error;

            const cats = catRes.data || [];
            setCategories(cats);
            setWarehouses(whRes.data || []);
            setBalances(balRes.data || []);
            setRulesReady(rules);
            setItems(decorate(nomRes.data || [], cats));
        } catch (e) {
            toast(humanError(e), 'error');
        } finally {
            setLoading(false);
        }
    }, [toast]);

    useEffect(() => { if (!authLoading) loadData(); }, [authLoading, loadData]);

    // Архів тягнемо лише коли його відкрили: у щоденній роботі він не потрібен
    const loadArchived = useCallback(async () => {
        const { data, error } = await supabase.from('nomenclature')
            .select('*, unit:units(name)')
            .eq('is_active', false)
            .order('archived_at', { ascending: false, nullsFirst: false });
        if (error) return toast(humanError(error), 'error');
        setArchived(decorate(data || [], categories));
    }, [categories, toast]);

    useEffect(() => { if (archiveMode) loadArchived(); }, [archiveMode, loadArchived]);

    const refreshBalances = useCallback(async () => {
        const { data } = await supabase.from('v_warehouse_stock_available').select('*');
        setBalances(data || []);
    }, []);

    // За ким резерв — коротко для списку (активних резервів небагато, беремо всі)
    const loadReserveBy = useCallback(async () => {
        const { data } = await supabase.from('reservations')
            .select('nomenclature_id, warehouse_id, reserved_quantity, released_quantity, installation:installations(custom_id, name), client:clients(name, company_name)')
            .eq('status', 'active');
        const m = new Map();
        (data || []).forEach(r => {
            const qty = Number(r.reserved_quantity) - Number(r.released_quantity);
            if (!(qty > 0)) return;
            if (!m.has(r.nomenclature_id)) m.set(r.nomenclature_id, []);
            m.get(r.nomenclature_id).push({ label: reserveTarget(r), qty, whId: r.warehouse_id });
        });
        setReserveBy(m);
    }, []);
    useEffect(() => { if (!authLoading) loadReserveBy(); }, [authLoading, loadReserveBy]);
    const reservesChanged = useCallback(() => { refreshBalances(); loadReserveBy(); }, [refreshBalances, loadReserveBy]);

    // Сигнал «додати позицію» з оболонки складу
    const prevTrigger = useRef(externalActionTrigger);
    useEffect(() => {
        if (externalActionTrigger > prevTrigger.current) setNomModal({ open: true, item: null });
        prevTrigger.current = externalActionTrigger;
    }, [externalActionTrigger]);

    /* ---------------- ІНДЕКСИ ЗАЛИШКІВ ---------------- */

    const balanceMap = useMemo(() => {
        const m = new Map();
        (balances || []).forEach(b => m.set(`${b.nomenclature_id}:${b.warehouse_id}`, {
            onHand: round3(b.quantity_on_hand),
            reserved: round3(b.quantity_reserved),
            available: round3(b.quantity_available),
        }));
        return m;
    }, [balances]);

    const totalsMap = useMemo(() => {
        const m = new Map();
        (balances || []).forEach(b => {
            const cur = m.get(b.nomenclature_id) || { onHand: 0, reserved: 0, available: 0 };
            cur.onHand += parseFloat(b.quantity_on_hand || 0);
            cur.reserved += parseFloat(b.quantity_reserved || 0);
            cur.available += parseFloat(b.quantity_available || 0);
            m.set(b.nomenclature_id, cur);
        });
        m.forEach((v, k) => m.set(k, {
            onHand: round3(v.onHand), reserved: round3(v.reserved), available: round3(v.available),
        }));
        return m;
    }, [balances]);

    const totalsOf = useCallback(id => totalsMap.get(id) || EMPTY_BALANCE, [totalsMap]);
    const atWarehouse = useCallback((id, whId) => balanceMap.get(`${id}:${whId}`) || EMPTY_BALANCE, [balanceMap]);

    const activeWarehouses = useMemo(() => warehouses.filter(w => w.is_active), [warehouses]);
    const rootCategories = useMemo(
        () => categories.filter(c => c.parent_id === null && c.is_active),
        [categories]
    );

    const isScoped = warehouseFilter !== 'all';
    const scopedId = isScoped ? Number(warehouseFilter) : null;
    const scopedWh = isScoped ? warehouses.find(w => w.id === scopedId) : null;

    const shownBalance = useCallback(
        id => (isScoped ? atWarehouse(id, scopedId) : totalsOf(id)),
        [isScoped, scopedId, atWarehouse, totalsOf]
    );

    /** Розклад по складах — те, заради чого не треба нічого розгортати */
    const spread = useCallback((id) => activeWarehouses
        .map(w => ({ wh: w, bal: atWarehouse(id, w.id) }))
        .filter(x => x.bal.onHand !== 0 || x.bal.reserved !== 0),
        [activeWarehouses, atWarehouse]);

    /* ---------------- ФІЛЬТРАЦІЯ ---------------- */

    /** Мінімум — на всю компанію, тому порівнюємо з вільним по всіх складах */
    const isBelowMin = useCallback((item) => {
        const min = parseFloat(item.min_stock);
        return min > 0 && totalsOf(item.id).available < min;
    }, [totalsOf]);

    const belowMinCount = useMemo(
        () => (rulesReady ? items.filter(isBelowMin).length : 0),
        [rulesReady, items, isBelowMin]
    );

    const stockOptions = useMemo(() => [
        { value: 'instock', label: 'Із залишком' },
        { value: 'all', label: 'Усі позиції' },
        ...(rulesReady ? [{ value: 'belowmin', label: belowMinCount ? `Нижче мін. · ${belowMinCount}` : 'Нижче мін.' }] : []),
    ], [rulesReady, belowMinCount]);

    const filtered = useMemo(() => {
        const term = externalSearch.trim().toLowerCase();
        return (archiveMode ? archived : items).filter(item => {
            if (term && !item.fullName.toLowerCase().includes(term)
                && !(item.sku && item.sku.toLowerCase().includes(term))) return false;
            if (rootCategoryFilter && item.rootCategoryId !== parseInt(rootCategoryFilter)) return false;
            if (archiveMode) return true;
            if (stockMode === 'instock') {
                const b = shownBalance(item.id);
                if (b.onHand === 0 && b.reserved === 0) return false;
            }
            if (stockMode === 'belowmin' && !isBelowMin(item)) return false;
            return true;
        });
    }, [items, archived, archiveMode, externalSearch, rootCategoryFilter, stockMode, shownBalance, isBelowMin]);

    const totalPages = Math.ceil(filtered.length / ITEMS_PER_PAGE);
    const paged = filtered.slice((currentPage - 1) * ITEMS_PER_PAGE, currentPage * ITEMS_PER_PAGE);

    useEffect(() => { setCurrentPage(1); setExpandedId(null); },
        [externalSearch, rootCategoryFilter, warehouseFilter, stockMode, archiveMode]);

    const restoreItem = async (item) => {
        setBusy(true);
        try {
            await restoreNomenclature(item.id, employee?.id);
            toast('Позицію повернуто в довідник');
            setArchived(prev => prev.filter(i => i.id !== item.id));
            loadData();
        } catch (e) {
            toast(humanError(e), 'error');
        } finally { setBusy(false); }
    };

    const pickWarehouse = (value) => {
        setWarehouseFilter(value);
        // Обрали конкретний склад — показуємо, що там лежить, а не весь довідник.
        // Перемикач лишається видимим, його можна повернути.
        setStockMode(value === 'all' ? 'all' : 'instock');
    };

    /** Скільки ще треба об'єктам (не видано): відкладене й невідкладене разом */
    const wantedOf = (id) => (supply?.items.get(id)?.objects || []).filter(o => o.source === 'spec').reduce((s, o) => s + o.left + o.reserved, 0);
    const wantedBlock = (item) => <Wanted entry={supply?.items.get(item.id)} supply={supply} />;

    const activeFilterCount = (isScoped ? 1 : 0) + (rootCategoryFilter ? 1 : 0) + (stockMode !== 'all' ? 1 : 0);

    /* ---------------- ЕКСПОРТ ---------------- */

    const scopeText = () => {
        const parts = [isScoped ? `склад «${scopedWh?.name || scopedId}»` : 'усі склади'];
        const cat = rootCategories.find(c => String(c.id) === String(rootCategoryFilter));
        if (cat) parts.push(`категорія «${cat.name}»`);
        if (externalSearch.trim()) parts.push(`пошук «${externalSearch.trim()}»`);
        parts.push(stockMode === 'instock' ? 'лише позиції із залишком' : 'усі позиції номенклатури');
        return parts.join('; ');
    };

    const exportBalances = () => {
        if (!filtered.length) return toast('За цими фільтрами порожньо', 'error');
        const wb = XLSX.utils.book_new();
        const used = new Set();

        if (isScoped) {
            const rows = filtered.map(item => {
                const b = atWarehouse(item.id, scopedId);
                return {
                    'Найменування': item.fullName, 'SKU': item.sku || '',
                    'Од. вим.': item.unit?.name || 'шт',
                    'Фізично': b.onHand, 'У резерві': b.reserved, 'Вільно': b.available,
                };
            });
            const ws = XLSX.utils.json_to_sheet(rows);
            ws['!cols'] = [{ wch: 52 }, { wch: 16 }, { wch: 10 }, { wch: 12 }, { wch: 12 }, { wch: 12 }];
            XLSX.utils.book_append_sheet(wb, ws, safeSheetName(scopedWh?.name, used));
        } else {
            const summary = filtered.map(item => {
                const t = totalsOf(item.id);
                return {
                    'Найменування': item.fullName, 'SKU': item.sku || '',
                    'Од. вим.': item.unit?.name || 'шт',
                    'Фізично (всього)': t.onHand, 'У резерві': t.reserved, 'Вільно': t.available,
                };
            });
            const wsS = XLSX.utils.json_to_sheet(summary);
            wsS['!cols'] = [{ wch: 52 }, { wch: 16 }, { wch: 10 }, { wch: 16 }, { wch: 12 }, { wch: 12 }];
            XLSX.utils.book_append_sheet(wb, wsS, safeSheetName('Зведено', used));

            const rows = [];
            filtered.forEach(item => activeWarehouses.forEach(w => {
                const b = atWarehouse(item.id, w.id);
                if (b.onHand === 0 && b.reserved === 0) return;
                rows.push({
                    'Склад': w.name, 'Найменування': item.fullName, 'SKU': item.sku || '',
                    'Од. вим.': item.unit?.name || 'шт',
                    'Фізично': b.onHand, 'У резерві': b.reserved, 'Вільно': b.available,
                });
            }));
            const wsB = XLSX.utils.json_to_sheet(rows.length ? rows : [{ 'Склад': '—', 'Найменування': 'Немає залишків' }]);
            wsB['!cols'] = [{ wch: 24 }, { wch: 52 }, { wch: 16 }, { wch: 10 }, { wch: 12 }, { wch: 12 }, { wch: 12 }];
            XLSX.utils.book_append_sheet(wb, wsB, safeSheetName('По складах', used));
        }

        const suffix = isScoped ? `_${(scopedWh?.name || '').replace(/\s+/g, '_')}` : '';
        XLSX.writeFile(wb, `Залишки${suffix}_${fileDateStr()}.xlsx`);
        toast('Файл залишків сформовано');
    };

    const exportInventory = async () => {
        const targets = isScoped ? (scopedWh ? [scopedWh] : []) : activeWarehouses;
        if (!targets.length) return toast('Немає складів для інвентаризації', 'error');

        const sections = targets.map(w => ({
            warehouse: { name: w.name, address: w.address },
            rows: filtered
                .map(item => ({ item, bal: atWarehouse(item.id, w.id) }))
                .filter(({ bal }) => stockMode === 'all' || bal.onHand !== 0 || bal.reserved !== 0)
                .map(({ item, bal }) => ({
                    sku: item.sku, name: item.fullName,
                    unit: item.unit?.name || 'шт', onHand: bal.onHand,
                })),
        })).filter(s => s.rows.length);

        if (!sections.length) return toast('За цими фільтрами порожньо', 'error');

        const total = sections.reduce((s, x) => s + x.rows.length, 0);
        const suffix = isScoped ? `_${(scopedWh?.name || '').replace(/\s+/g, '_')}` : '';

        setPdfBusy(true);
        try {
            toast(`${total} позицій — у діалозі оберіть «Зберегти як PDF»`, 'info');
            await printInventorySheet({
                sections, scopeText: scopeText(), compiledBy: employee?.name,
                docTitle: `Інвентаризація${suffix}_${fileDateStr()}`,
            });
        } catch (e) {
            toast(`Не вдалося сформувати документ: ${humanError(e)}`, 'error');
        } finally { setPdfBusy(false); }
    };

    /* ---------------- ОПЕРАЦІЇ ---------------- */

    const openAdjust = (item, wh, op) => setAdjust({
        op, item, whId: wh.id, whName: wh.name,
        qty: '', toId: '', doc: '', note: '',
    });

    const submitAdjust = async () => {
        const qty = parseFloat(adjust.qty);
        if (!qty || qty <= 0) return toast('Вкажіть кількість більшу за 0', 'error');
        if (adjust.op === 'transfer' && !adjust.toId) return toast('Оберіть склад призначення', 'error');

        if (adjust.op !== 'purchase') {
            const avail = atWarehouse(adjust.item.id, adjust.whId).available;
            if (qty > avail) return toast(`Вільно лише ${num(avail)} — більше не списати`, 'error');
        }
        if (adjust.op === 'writeoff' && !adjust.note.trim()) {
            return toast('Списання без причини не проводимо', 'error');
        }

        const unit = adjust.item.unit?.name || 'шт';
        const targetName = warehouses.find(w => String(w.id) === String(adjust.toId))?.name;
        const ok = await confirm({
            title: { purchase: 'Провести прихід?', writeoff: 'Списати?', transfer: 'Перемістити?' }[adjust.op],
            tone: adjust.op === 'writeoff' ? 'danger' : 'accent',
            confirmLabel: { purchase: 'Провести', writeoff: 'Списати', transfer: 'Перемістити' }[adjust.op],
            message: adjust.item.fullName,
            details: [
                `${num(qty)} ${unit}`,
                adjust.op === 'transfer'
                    ? `${adjust.whName} → ${targetName}`
                    : `${adjust.op === 'purchase' ? 'на склад' : 'зі складу'} ${adjust.whName}`,
                ...(adjust.note.trim() ? [`Причина: ${adjust.note.trim()}`] : []),
            ],
        });
        if (!ok) return;

        setBusy(true);
        try {
            const { error } = await supabase.from('stock_movements').insert([{
                operation_type: adjust.op,
                nomenclature_id: adjust.item.id,
                quantity: qty,
                warehouse_from_id: adjust.op !== 'purchase' ? adjust.whId : null,
                warehouse_to_id: adjust.op === 'transfer' ? Number(adjust.toId)
                    : adjust.op === 'purchase' ? adjust.whId : null,
                reference_document: adjust.doc.trim() || null,
                notes: adjust.note.trim() || null,
                performed_by: employee?.id, created_by: employee?.id,
            }]);
            if (error) throw error;
            toast('Операцію проведено');
            setAdjust(null);
            await refreshBalances();
        } catch (e) {
            toast(humanError(e), 'error');
        } finally { setBusy(false); }
    };

    /** Блок «Резерв» позиції: за ким, скільки; зарезервувати / продати / зняти — тут же */
    const reservesOf = (item) => (
        <ItemReserves item={item} scopedId={isScoped ? scopedId : null} canStock={canStock} onChanged={reservesChanged}
            stock={activeWarehouses.map(w => ({ id: w.id, name: w.name, available: atWarehouse(item.id, w.id).available }))} />
    );

    /** «за: СЕС-6055 Обласна… — 2 · Клієнт: Петренко — 1» — для списку на телефоні */
    const reserveLine = (item) => (reserveBy.get(item.id) || [])
        .filter(r => !isScoped || r.whId === scopedId)
        .map(r => `${r.label} — ${num(r.qty)}`).join(' · ');

    const saveWarehouse = async (e) => {
        e.preventDefault();
        if (!whForm.name.trim()) return toast('Введіть назву складу', 'error');
        setBusy(true);
        try {
            const payload = {
                name: whForm.name.trim(), address: whForm.address.trim() || null,
                is_active: whForm.is_active, updated_by: employee?.id,
            };
            const { error } = whForm.id
                ? await supabase.from('warehouses').update(payload).eq('id', whForm.id)
                : await supabase.from('warehouses').insert([{ ...payload, created_by: employee?.id }]);
            if (error) throw error;
            toast(whForm.id ? 'Склад оновлено' : 'Склад створено');
            setWhForm({ id: null, name: '', address: '', is_active: true });
            await loadData();
        } catch (e2) {
            toast(humanError(e2), 'error');
        } finally { setBusy(false); }
    };

    /* ---------------- ЧАСТИНИ ІНТЕРФЕЙСУ ---------------- */

    const unitOf = (item) => unitShort(item.unit?.name);

    /** Розклад по складах у рядку таблиці — компактні бейджі */
    const SpreadBadges = ({ item, max = 3 }) => {
        const list = spread(item.id);
        if (!list.length) return <span className="text-[11px] text-slate-300">—</span>;
        const shown = list.slice(0, max);
        return (
            <span className="inline-flex items-center gap-1 flex-wrap">
                {shown.map(({ wh, bal }) => (
                    <span
                        key={wh.id}
                        title={`${wh.name}: фізично ${num(bal.onHand)}, резерв ${num(bal.reserved)}`}
                        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[12px] font-bold whitespace-nowrap
                            ${isScoped && wh.id === scopedId
                                ? 'bg-indigo-50 border-indigo-200 text-indigo-700'
                                : 'bg-slate-50 border-slate-200 text-slate-600'}`}
                    >
                        {wh.name}
                        <b className="tabular-nums text-slate-900">{num(bal.onHand)}</b>
                        {bal.reserved > 0 && <span className="text-amber-700 font-semibold tabular-nums">резерв {num(bal.reserved)}</span>}
                    </span>
                ))}
                {list.length > max && (
                    <span className="text-[12px] font-bold text-slate-400">+{list.length - max}</span>
                )}
            </span>
        );
    };

    /** Дії над позицією на конкретному складі */
    const WarehouseActions = ({ item, wh }) => (
        <div className="flex items-center gap-1">
            <IconBtn variant="ghost" icon={FaHistory} label={`Рух по складу «${wh.name}»`}
                onClick={() => setHistory({ item, warehouseId: wh.id })} />
            {canStock && <IconBtn variant="softOk" icon={FaPlus} label="Ручний прихід"
                onClick={() => openAdjust(item, wh, 'purchase')} />}
            {canStock && <IconBtn variant="softDanger" icon={FaMinus} label="Списання"
                onClick={() => openAdjust(item, wh, 'writeoff')} />}
            {canStock && activeWarehouses.length > 1 && (
                <IconBtn variant="soft" icon={FaExchangeAlt} label="Переміщення"
                    onClick={() => openAdjust(item, wh, 'transfer')} />
            )}
        </div>
    );

    /** Деталі позиції: розклад по складах + носії. Один блок для десктопа й телефона. */
    const ItemDetails = ({ item }) => {
        const list = isScoped
            ? activeWarehouses.filter(w => w.id === scopedId)
            : activeWarehouses;

        return (
            <div className="space-y-2">
                {list.map(wh => {
                    const bal = atWarehouse(item.id, wh.id);
                    return (
                        <div key={wh.id} className={`${T.cardFlat} px-3 py-2.5`}>
                            <div className="flex items-center gap-2 flex-wrap mb-2">
                                <FaMapMarkerAlt className="text-slate-400" size={11} />
                                <span className="text-[12.5px] font-bold text-slate-800">{wh.name}</span>
                                {isScoped && wh.id === scopedId && <Chip tone="accent">обраний</Chip>}
                                <div className="ml-auto flex items-center gap-3">
                                    <Metric label="Лежить" value={num(bal.onHand)} />
                                    <Metric label="У резерві" value={num(bal.reserved)} tone={bal.reserved > 0 ? 'warn' : 'neutral'} />
                                    <Metric label="Вільно" value={num(bal.available)} tone={bal.available > 0 ? 'ok' : 'danger'} />
                                </div>
                            </div>

                            <div className="flex items-center justify-end">
                                <WarehouseActions item={item} wh={wh} />
                            </div>

                            {item.isLot && (
                                <div className="mt-2.5 pt-2.5 border-t border-slate-200/80">
                                    <LotsPanel
                                        item={item}
                                        warehouseId={wh.id}
                                        warehouses={warehouses}
                                        onChanged={refreshBalances}
                                    />
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>
        );
    };

    if (authLoading) return <div className="flex-1 flex items-center justify-center text-slate-500 text-[13px]">Завантаження…</div>;

    /* ---------------- РЕНДЕР ---------------- */

    return (
        <div className="flex flex-col h-full w-full gap-2.5">

            {/* ---------- ФІЛЬТРИ ---------- */}
            <Card pad="p-2.5" className="flex-none">
                {/* Один рядок: селекти зліва фіксованої ширини, дії — притиснуті вправо.
                    Без flex-1 на селектах, інакше склад роздувається на пів екрана,
                    а категорія стискається до «Кабе…» */}
                <div className="flex items-center gap-2">
                    <select
                        value={warehouseFilter}
                        onChange={e => pickWarehouse(e.target.value)}
                        className={`${T.select} flex-1 md:flex-none md:w-56 min-w-0 ${isScoped ? 'bg-indigo-50 border-indigo-300 text-indigo-800' : ''}`}
                    >
                        <option value="all">Усі склади (зведено)</option>
                        {activeWarehouses.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}
                        {warehouses.filter(w => !w.is_active).map(w =>
                            <option key={w.id} value={w.id}>{w.name} — неактивний</option>)}
                    </select>

                    <select
                        value={rootCategoryFilter}
                        onChange={e => setRootCategoryFilter(e.target.value)}
                        className={`${T.select} hidden md:block md:w-48 flex-none ${rootCategoryFilter ? 'bg-indigo-50 border-indigo-300 text-indigo-800' : ''}`}
                    >
                        <option value="">Всі категорії</option>
                        {rootCategories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>

                    {!archiveMode && (
                        <Segmented
                            className="hidden md:inline-flex flex-none"
                            value={stockMode}
                            onChange={setStockMode}
                            options={stockOptions}
                        />
                    )}

                    <Btn
                        variant={filtersOpen || activeFilterCount > 1 ? 'on' : 'outline'}
                        icon={FaSlidersH}
                        onClick={() => setFiltersOpen(v => !v)}
                        className="md:hidden flex-none"
                    >
                        {activeFilterCount > 1 ? activeFilterCount - 1 : ''}
                    </Btn>

                    {/* Рідкісні дії — в окремому рядку під «Ще»: фільтри лишаються на місці й нічого не обрізається */}
                    <Btn variant={toolsOpen ? 'on' : 'outline'} icon={FaEllipsisH} aria-expanded={toolsOpen}
                        onClick={() => setToolsOpen(v => !v)} className="hidden md:inline-flex ml-auto flex-none">Ще</Btn>
                </div>

                {toolsOpen && (
                    <div className="hidden md:flex flex-wrap items-center gap-1.5 mt-2.5 pt-2.5 border-t border-slate-200/80">
                        <Btn icon={FaClipboardList} onClick={exportInventory} disabled={pdfBusy}>{pdfBusy ? 'Готуємо…' : 'Відомість для перерахунку'}</Btn>
                        <Btn icon={FaFileExcel} onClick={exportBalances}>Залишки в Excel</Btn>
                        <Btn icon={FaWarehouse} onClick={() => setWhModal(true)}>Склади</Btn>
                        {rulesReady && <Btn icon={FaCompressArrowsAlt} onClick={() => setDupOpen(true)}>Дублікати</Btn>}
                        {rulesReady && <Btn variant={archiveMode ? 'on' : 'outline'} icon={FaArchive} onClick={() => setArchiveMode(v => !v)}>Архів позицій</Btn>}
                    </div>
                )}

                {/* Телефон: розгорнуті фільтри */}
                {filtersOpen && (
                    <div className="md:hidden mt-2.5 pt-2.5 border-t border-slate-200/80 space-y-2.5">
                        <select
                            value={rootCategoryFilter}
                            onChange={e => setRootCategoryFilter(e.target.value)}
                            className={T.select}
                        >
                            <option value="">Всі категорії</option>
                            {rootCategories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                        </select>
                        {!archiveMode && (
                            <Segmented
                                className="w-full overflow-x-auto"
                                value={stockMode}
                                onChange={setStockMode}
                                options={stockOptions}
                            />
                        )}
                        <div className="grid grid-cols-3 gap-1.5">
                            <Btn variant="outline" icon={FaWarehouse} onClick={() => setWhModal(true)}>Склади</Btn>
                            <Btn variant="softOk" icon={FaFileExcel} onClick={exportBalances}>Excel</Btn>
                            <Btn variant="softWarn" icon={FaClipboardList} onClick={exportInventory} disabled={pdfBusy}>
                                Відомість
                            </Btn>
                            {rulesReady && (
                                <>
                                    <Btn variant="outline" icon={FaCompressArrowsAlt} onClick={() => setDupOpen(true)}>Дублікати</Btn>
                                    <Btn variant={archiveMode ? 'on' : 'outline'} icon={FaArchive}
                                        onClick={() => setArchiveMode(v => !v)}>
                                        Архів
                                    </Btn>
                                </>
                            )}
                        </div>
                    </div>
                )}

                {archiveMode && (
                    <div className="mt-2 pt-2 border-t border-slate-200/80 flex items-center gap-2">
                        <FaArchive className="text-slate-500 flex-shrink-0" size={11} />
                        <span className="text-[12px] font-bold text-slate-800">Архів позицій</span>
                        <span className="text-[11px] text-slate-400 truncate hidden sm:inline">
                            прибрані з довідника й обʼєднані дублікати — історія збережена
                        </span>
                        <button
                            onClick={() => setArchiveMode(false)}
                            className="ml-auto text-[11px] font-bold text-slate-500 hover:text-slate-900 flex items-center gap-1 flex-shrink-0"
                        >
                            <FaTimes size={9} /> до довідника
                        </button>
                    </div>
                )}

                {isScoped && (
                    <div className="mt-2 pt-2 border-t border-slate-200/80 flex items-center gap-2">
                        <FaMapMarkerAlt className="text-indigo-500 flex-shrink-0" size={11} />
                        <span className="text-[12px] font-bold text-slate-800 truncate">{scopedWh?.name}</span>
                        {scopedWh?.address && <span className="text-[11px] text-slate-400 truncate hidden sm:inline">{scopedWh.address}</span>}
                        <button
                            onClick={() => pickWarehouse('all')}
                            className="ml-auto text-[11px] font-bold text-slate-500 hover:text-slate-900 flex items-center gap-1 flex-shrink-0"
                        >
                            <FaTimes size={9} /> усі склади
                        </button>
                    </div>
                )}
            </Card>

            {/* ---------- СПИСОК ---------- */}
            <div className={`${T.card} flex-1 flex flex-col overflow-hidden min-h-0`}>
                {loading ? <Skeleton rows={8} /> : paged.length === 0 ? (
                    <EmptyState
                        icon={FaBoxes}
                        title={isScoped && stockMode === 'instock'
                            ? `На складі «${scopedWh?.name}» порожньо`
                            : 'Нічого не знайдено'}
                        hint={isScoped && stockMode === 'instock'
                            ? 'Тут немає позицій із залишком за поточними фільтрами.'
                            : 'Спробуйте змінити фільтри або пошуковий запит.'}
                    >
                        {stockMode === 'instock' && (
                            <Btn variant="soft" onClick={() => setStockMode('all')}>Показати всі позиції</Btn>
                        )}
                        {can('stock', 'add') && (
                            <Btn variant="accent" icon={FaPlus} onClick={() => setNomModal({ open: true, item: null })}>
                                Додати позицію
                            </Btn>
                        )}
                    </EmptyState>
                ) : archiveMode ? (
                    /* ---------- АРХІВ: і на телефоні, і на ПК — простий список ---------- */
                    <div className="flex-1 overflow-y-auto divide-y divide-slate-200/70">
                        {paged.map(item => {
                            const t = totalsOf(item.id);
                            // Історія обʼєднаної позиції вже переїхала — показуємо її там, де вона тепер
                            const mergedTarget = item.merged_into_id
                                ? items.find(i => i.id === item.merged_into_id) || null
                                : null;
                            return (
                                <div key={item.id} className="px-3 py-2.5 flex items-center gap-2">
                                    <div className="min-w-0 flex-1">
                                        <div className="text-[13px] font-semibold text-slate-700 leading-snug">{item.fullName}</div>
                                        <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                                            {item.sku && <span className={T.mono}>{item.sku}</span>}
                                            <Chip tone={item.merged_into_id ? 'accent' : 'neutral'}>
                                                {item.merged_into_id ? 'обʼєднано' : 'в архіві'}
                                            </Chip>
                                            {item.archive_reason && (
                                                <span className="text-[11px] text-slate-500">{item.archive_reason}</span>
                                            )}
                                            {item.archived_at && (
                                                <span className="text-[10.5px] text-slate-400">
                                                    {new Date(item.archived_at).toLocaleDateString('uk-UA')}
                                                </span>
                                            )}
                                            {t.onHand !== 0 && <Chip tone="danger">на складі {num(t.onHand)}</Chip>}
                                        </div>
                                    </div>
                                    {mergedTarget && (
                                        <span className="hidden sm:inline text-[11px] text-slate-500 truncate max-w-[220px]">
                                            → {mergedTarget.fullName}
                                        </span>
                                    )}
                                    <IconBtn variant="ghost" icon={FaHistory}
                                        label={mergedTarget ? `Історія — тепер у «${mergedTarget.fullName}»` : 'Історія руху'}
                                        onClick={() => setHistory({ item: mergedTarget || item, warehouseId: null })} />
                                    {/* Обʼєднану не відновлюємо: її історія вже живе в іншій позиції */}
                                    {!item.merged_into_id && (
                                        <Btn size="sm" variant="softOk" icon={FaUndo} disabled={busy}
                                            onClick={() => restoreItem(item)}>
                                            Відновити
                                        </Btn>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                ) : isMobile ? (
                    /* ---------- ТЕЛЕФОН: КАРТКИ (в альбомній орієнтації — у дві колонки) ---------- */
                    <div className="flex-1 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 content-start">
                        {paged.map(item => {
                            const b = shownBalance(item.id);
                            return (
                                <button
                                    key={item.id}
                                    onClick={() => setSheetItem(item)}
                                    className="w-full text-left px-3 py-2.5 border-b border-slate-200/80 sm:odd:border-r active:bg-slate-50 transition-colors"
                                >
                                    <div className="flex items-start gap-2 mb-1.5">
                                        <span className="min-w-0 text-[13.5px] font-semibold text-slate-900 leading-snug flex-1 break-words">
                                            {item.fullName}
                                        </span>
                                        <span className="text-[15px] font-black tabular-nums text-slate-900 flex-shrink-0">
                                            {num(b.onHand)}
                                            <span className="text-[12px] font-bold text-slate-400 ml-0.5">{unitOf(item)}</span>
                                        </span>
                                    </div>
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                        {rulesReady && isBelowMin(item) && (
                                            <Chip tone="danger" icon={FaArrowDown}>мін. {num(item.min_stock)}</Chip>
                                        )}
                                        {item.isLot && <Chip tone="info" icon={FaLayerGroup}>{item.lot_unit_name || 'бухти'}</Chip>}
                                        {b.reserved > 0 && <Chip tone="warn" icon={FaLock}>резерв {num(b.reserved)}</Chip>}
                                        <Chip tone={b.available > 0 ? 'ok' : 'danger'}>вільно {num(b.available)}</Chip>
                                        {wantedOf(item.id) > 0 && <Chip tone={wantedOf(item.id) > totalsOf(item.id).onHand ? 'danger' : 'neutral'}>треба об'єктам {num(wantedOf(item.id))}</Chip>}
                                        {!isScoped && <SpreadBadges item={item} max={2} />}
                                    </div>
                                    {b.reserved > 0 && reserveLine(item) && (
                                        <div className="mt-1.5 text-[12px] leading-snug text-amber-800 flex items-start gap-1.5">
                                            <FaLock size={10} className="mt-[3px] flex-shrink-0" />
                                            <span className="min-w-0"><Dots items={reserveLine(item).split(' · ')} /></span>
                                        </div>
                                    )}
                                </button>
                            );
                        })}
                    </div>
                ) : (
                    /* ---------- ДЕСКТОП: ЩІЛЬНА ТАБЛИЦЯ ---------- */
                    <div className="flex-1 overflow-auto custom-scrollbar">
                        <table className="w-full border-collapse min-w-[880px]">
                            <thead className="sticky top-0 z-10">
                                <tr className="border-b border-slate-200">
                                    <th className={`${T.th} !normal-case text-left`}>Товар</th>
                                    <th className={`${T.th} !normal-case text-left w-[20%]`}>
                                        {isScoped ? `На складі «${scopedWh?.name}»` : 'Де лежить'}
                                    </th>
                                    <th className={`${T.th} !normal-case text-right w-[76px]`}>Лежить</th>
                                    <th className={`${T.th} !normal-case text-right w-[88px]`}>У резерві</th>
                                    <th className={`${T.th} !normal-case text-right w-[76px]`}>Вільно</th>
                                    <th className={`${T.th} !normal-case text-right w-[120px]`}>Треба об'єктам</th>
                                    <th className={`${T.th} text-right w-[96px]`}></th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-200/70">
                                {paged.map(item => {
                                    const b = shownBalance(item.id);
                                    const t = totalsOf(item.id);
                                    const open = expandedId === item.id;
                                    return (
                                        <React.Fragment key={item.id}>
                                            <tr className={`hover:bg-slate-50 transition-colors ${open ? 'bg-indigo-50/40' : ''}`}>
                                                <td className={T.td}>
                                                    <button
                                                        onClick={() => setHistory({ item, warehouseId: isScoped ? scopedId : null })}
                                                        title="Історія руху товару"
                                                        className="text-left group"
                                                    >
                                                        <span className="font-semibold text-slate-900 group-hover:text-indigo-700 group-hover:underline decoration-indigo-300 underline-offset-2">
                                                            {item.fullName}
                                                        </span>
                                                    </button>
                                                    <span className="mt-0.5 flex flex-wrap items-center gap-1.5 empty:hidden">
                                                        {item.sku && <span className={T.mono}>{item.sku}</span>}
                                                        {item.isLot && <Chip tone="info" icon={FaLayerGroup}>{item.lot_unit_name || 'бухти'}</Chip>}
                                                        {rulesReady && isBelowMin(item) && (
                                                            <Chip tone="danger" icon={FaArrowDown}>мін. {num(item.min_stock)}</Chip>
                                                        )}
                                                    </span>
                                                </td>

                                                <td className={T.td}><SpreadBadges item={item} /></td>

                                                <td className={`${T.td} text-right`}>
                                                    <span className={T.num}>{num(b.onHand)}</span>
                                                    <span className="text-[12px] text-slate-400 ml-0.5">{unitOf(item)}</span>
                                                    {isScoped && t.onHand !== b.onHand && (
                                                        <div className="text-[11px] text-slate-500 tabular-nums">усього {num(t.onHand)}</div>
                                                    )}
                                                </td>

                                                <td className={`${T.td} text-right`}>
                                                    {b.reserved > 0 ? (
                                                        <button onClick={() => setExpandedId(open ? null : item.id)}
                                                            title={`За ким: ${reserveLine(item) || '…'}`}
                                                            className="font-black tabular-nums text-amber-700 hover:underline decoration-amber-400 underline-offset-2">
                                                            {num(b.reserved)}
                                                        </button>
                                                    ) : <span className="text-slate-300">—</span>}
                                                </td>

                                                <td className={`${T.td} text-right`}>
                                                    <span className={`font-black tabular-nums ${b.available > 0 ? 'text-emerald-700' : 'text-rose-600'}`}>
                                                        {num(b.available)}
                                                    </span>
                                                </td>

                                                <td className={`${T.td} text-right`}>
                                                    {wantedOf(item.id) > 0 ? (
                                                        <button type="button" onClick={() => setExpandedId(open ? null : item.id)} title="Кому потрібно"
                                                            className={`font-bold tabular-nums hover:underline underline-offset-2 ${wantedOf(item.id) > t.onHand ? 'text-rose-700' : 'text-slate-900'}`}>
                                                            {num(wantedOf(item.id))}
                                                        </button>
                                                    ) : <span className="text-slate-300">—</span>}
                                                </td>

                                                <td className={`${T.td} text-right whitespace-nowrap`}>
                                                    {canStock && <IconBtn variant="ghost" icon={FaEdit} label="Редагувати позицію"
                                                        onClick={() => setNomModal({ open: true, item })} />}
                                                    {item.isLot ? (
                                                        <Btn
                                                            size="sm"
                                                            variant={open ? 'accent' : 'outline'}
                                                            icon={FaLayerGroup}
                                                            className="ml-1"
                                                            onClick={() => setExpandedId(open ? null : item.id)}
                                                        >
                                                            {item.lot_unit_name === 'бухта' ? 'Бухти' : 'Носії'}
                                                        </Btn>
                                                    ) : (
                                                        <IconBtn
                                                            variant={open ? 'accent' : 'outline'}
                                                            icon={FaChevronDown}
                                                            label={open ? 'Згорнути' : 'Розгорнути: склади та операції'}
                                                            className={`ml-1 ${open ? 'rotate-180' : ''} transition-transform`}
                                                            onClick={() => setExpandedId(open ? null : item.id)}
                                                        />
                                                    )}
                                                </td>
                                            </tr>

                                            {open && (
                                                <tr>
                                                    <td colSpan={7} className="p-0 bg-slate-50 border-b border-slate-200">
                                                        <div className="p-2.5 grid gap-2.5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-start">
                                                            <ItemDetails item={item} />
                                                            <div className="space-y-2.5">{reservesOf(item)}{wantedBlock(item)}</div>
                                                        </div>
                                                    </td>
                                                </tr>
                                            )}
                                        </React.Fragment>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            {!loading && filtered.length > 0 && (
                <Pagination
                    page={currentPage} pages={totalPages} total={filtered.length}
                    from={(currentPage - 1) * ITEMS_PER_PAGE + 1}
                    to={Math.min(currentPage * ITEMS_PER_PAGE, filtered.length)}
                    onPage={setCurrentPage}
                />
            )}

            {/* ---------- ШУХЛЯДА ПОЗИЦІЇ (телефон) ---------- */}
            <Modal
                isOpen={!!sheetItem}
                onClose={() => setSheetItem(null)}
                title={sheetItem?.fullName || ''}
                subtitle={sheetItem?.sku ? `SKU ${sheetItem.sku}` : undefined}
                size="md"
                footer={<>
                    <Btn variant="outline" icon={FaHistory}
                        onClick={() => { setHistory({ item: sheetItem, warehouseId: isScoped ? scopedId : null }); setSheetItem(null); }}>
                        Історія
                    </Btn>
                    {canStock && <Btn variant="soft" icon={FaEdit}
                        onClick={() => { setNomModal({ open: true, item: sheetItem }); setSheetItem(null); }}>
                        Редагувати
                    </Btn>}
                </>}
            >
                {sheetItem && (
                    <div className="space-y-2.5">
                        <ItemDetails item={sheetItem} />
                        {reservesOf(sheetItem)}
                        {wantedBlock(sheetItem)}
                    </div>
                )}
            </Modal>

            {/* ---------- РУЧНА ОПЕРАЦІЯ ---------- */}
            <Modal
                isOpen={!!adjust}
                onClose={() => setAdjust(null)}
                title={{ purchase: 'Ручний прихід', writeoff: 'Списання', transfer: 'Переміщення' }[adjust?.op] || ''}
                subtitle={adjust?.item.fullName}
                tone={adjust?.op === 'purchase' ? 'ok' : adjust?.op === 'writeoff' ? 'danger' : 'accent'}
                size="sm"
                footer={<>
                    <Btn variant="outline" onClick={() => setAdjust(null)}>Скасувати</Btn>
                    <Btn
                        variant={adjust?.op === 'purchase' ? 'ok' : adjust?.op === 'writeoff' ? 'danger' : 'accent'}
                        onClick={submitAdjust} disabled={busy}
                    >
                        {busy ? 'Проводимо…' : 'Провести'}
                    </Btn>
                </>}
            >
                {adjust && (
                    <div className="space-y-3">
                        <div className={`${T.inset} px-3 py-2 flex items-center gap-2 text-[12.5px]`}>
                            <FaWarehouse className="text-slate-400" size={12} />
                            <span className="text-slate-500">{adjust.op === 'purchase' ? 'Прихід на' : 'Зі складу'}</span>
                            <b className="text-slate-900">{adjust.whName}</b>
                            <span className="ml-auto text-slate-500">
                                вільно <b className="text-slate-900 tabular-nums">
                                    {num(atWarehouse(adjust.item.id, adjust.whId).available)}
                                </b>
                            </span>
                        </div>

                        {adjust.op === 'transfer' && (
                            <Field label="Куди переміщуємо" required>
                                <select className={T.select} value={adjust.toId}
                                    onChange={e => setAdjust({ ...adjust, toId: e.target.value })}>
                                    <option value="">Оберіть склад…</option>
                                    {activeWarehouses.filter(w => w.id !== adjust.whId)
                                        .map(w => <option key={w.id} value={w.id}>{w.name}</option>)}
                                </select>
                            </Field>
                        )}

                        <Field label={`Кількість, ${unitOf(adjust.item)}`} required>
                            <input type="number" min="0" step="any" inputMode="decimal" autoFocus={autoFocus}
                                className={`${T.input} text-lg font-black tabular-nums`} placeholder="0"
                                value={adjust.qty}
                                onChange={e => setAdjust({ ...adjust, qty: e.target.value })} />
                        </Field>

                        <div className="grid grid-cols-2 gap-2.5">
                            <Field label="Документ">
                                <input className={T.input} placeholder="№ акту"
                                    value={adjust.doc}
                                    onChange={e => setAdjust({ ...adjust, doc: e.target.value })} />
                            </Field>
                            <Field label={adjust.op === 'writeoff' ? 'Причина' : 'Коментар'}
                                required={adjust.op === 'writeoff'}>
                                <input className={T.input} placeholder={adjust.op === 'writeoff' ? 'Обов’язково' : 'Необов’язково'}
                                    value={adjust.note}
                                    onChange={e => setAdjust({ ...adjust, note: e.target.value })} />
                            </Field>
                        </div>
                    </div>
                )}
            </Modal>

            {/* ---------- ДОВІДНИК СКЛАДІВ ---------- */}
            <Modal
                isOpen={whModal}
                onClose={() => { setWhModal(false); setWhForm({ id: null, name: '', address: '', is_active: true }); }}
                title="Довідник складів"
                size="lg"
            >
                <div className="grid md:grid-cols-2 gap-5">
                    <form onSubmit={saveWarehouse} className="space-y-3">
                        <div className={T.label}>{whForm.id ? 'Редагувати склад' : 'Новий склад'}</div>
                        <Field label="Назва" required>
                            <input className={T.input} required value={whForm.name}
                                onChange={e => setWhForm({ ...whForm, name: e.target.value })}
                                placeholder="Напр. Склад Острог" />
                        </Field>
                        <Field label="Адреса">
                            <input className={T.input} value={whForm.address}
                                onChange={e => setWhForm({ ...whForm, address: e.target.value })}
                                placeholder="Місто, вулиця…" />
                        </Field>
                        <label className={`${T.inset} px-3 py-2.5 flex items-center gap-2 cursor-pointer`}>
                            <input type="checkbox" checked={whForm.is_active}
                                onChange={e => setWhForm({ ...whForm, is_active: e.target.checked })}
                                className="w-4 h-4 rounded text-indigo-600" />
                            <span className="text-[12.5px] font-bold text-slate-700">Активний склад</span>
                        </label>
                        <div className="flex gap-2">
                            {whForm.id && (
                                <Btn variant="soft" className="flex-1"
                                    onClick={() => setWhForm({ id: null, name: '', address: '', is_active: true })}>
                                    Новий
                                </Btn>
                            )}
                            <button type="submit" disabled={busy}
                                className="flex-1 h-10 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold text-[12.5px] disabled:opacity-50 transition-colors">
                                {busy ? '…' : 'Зберегти'}
                            </button>
                        </div>
                    </form>

                    <div className="md:border-l md:border-slate-200 md:pl-5">
                        <div className={`${T.label} mb-2`}>Наявні склади</div>
                        <div className="space-y-1.5 sm:max-h-72 sm:overflow-y-auto">
                            {warehouses.map(w => (
                                <div key={w.id}
                                    className={`${T.cardFlat} px-3 py-2 flex items-center gap-2 ${w.is_active ? '' : 'opacity-55'}`}>
                                    <div className="min-w-0 flex-1">
                                        <div className="text-[12.5px] font-bold text-slate-900 truncate">{w.name}</div>
                                        {w.address && <div className="text-[10.5px] text-slate-400 truncate">{w.address}</div>}
                                    </div>
                                    <IconBtn variant="softOk" icon={FaBox} label="Переглянути залишки"
                                        onClick={() => { pickWarehouse(String(w.id)); setWhModal(false); }} />
                                    <IconBtn variant="ghost" icon={FaEdit} label="Редагувати"
                                        onClick={() => setWhForm({ id: w.id, name: w.name, address: w.address || '', is_active: w.is_active })} />
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </Modal>

            <NomenclatureModal
                isOpen={nomModal.open}
                onClose={() => setNomModal({ open: false, item: null })}
                onSuccess={loadData}
                showToast={toast}
                editingItem={nomModal.item}
            />

            {rulesReady && (
                <DuplicatesModal
                    isOpen={dupOpen}
                    onClose={() => setDupOpen(false)}
                    items={items}
                    totalsOf={totalsOf}
                    onChanged={loadData}
                />
            )}

            <ItemMovementHistoryModal
                isOpen={!!history}
                onClose={() => setHistory(null)}
                item={history ? { ...history.item, unitName: unitOf(history.item) } : null}
                warehouseId={history?.warehouseId || null}
            />
        </div>
    );
}

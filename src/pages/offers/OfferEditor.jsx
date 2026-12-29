// =====================================================================
//  K-CORE · Комерційна пропозиція — одна проста форма
//
//  Зверху вниз: клієнт (з бази або новий) → обладнання зі складу
//  (ціна з «Прайсу», вільний залишок) → монтаж, захист, кабель (самі
//  рахуються від кВт і метражу) → сума → угода. Праворуч — готовий
//  документ A4, з нього ж PDF (друк браузера, тож текст копіюється).
//  «Для бухгалтера» — та сама КП таблицею в гривні: Word або Excel.
//  Тип станції й тексти підбираються самі.
//
//  «Оформити угоду»: новий об'єкт клієнта або наявний. КП стає поточною
//  пропозицією об'єкта: вартість угоди, обладнання в забезпеченні.
//  Адреса: /offers/new?client=<ID>&object=<СЕС> — одразу з клієнтом.
//  /offers/new?lead=<ID> — КП для заявки з «Лідів»: замість угоди тут
//  «Надіслано клієнту» (варіант іде в історію заявки, domain/kpVersions),
//  а клієнта й об'єкт створює екран заявки.
// =====================================================================

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
    FaArrowLeft, FaBolt, FaCheck, FaChevronDown, FaExternalLinkAlt, FaEye, FaFileExcel, FaFileInvoiceDollar, FaFileWord, FaPen, FaPlus, FaDownload, FaSearch, FaSyncAlt, FaTimes, FaUndo, FaUserPlus,
} from '../../ui/icons';

import Layout from '../../Layout';
import { useAuth } from '../../AuthProvider';
import { Dots, glue, T, Btn, Chip, IconBtn, Picker, Segmented, Skeleton, Switch, Tip, useToast, useConfirm, humanError } from '../../ui';
import { COMPANY_NAMES, formatMoney, getObjectStatus } from '../../domain/objects';
import { getStageGroupLabel } from '../../domain/stages';
import {
    CABLES, GRID_USES, MOUNT_METALS, MOUNT_TYPES, PRICE_MODES, STATION_LABEL, STATION_TITLE, WORKS, applyRules, clientName, docOf, docTypeOf, emptyDraft, fromLegacy, inCurrency, isOwnOffer, mountText, n, paramsOf, systemTypeOf, toDocInput, toOffer, totalsOf, workModel,
} from '../../domain/kp';
import { invoiceOf } from '../../domain/kpInvoice';
import { diffDrafts, freezeVersion } from '../../domain/kpVersions';
import { canSeeLead, getLead } from '../leads/leadsData';
import { timeText } from '../leads/LeadFeed';
import {
    addVersion, clientOfLead, leadOffers,
    clientObjects, createObject, ensureClient, findClients, getClient, getOffer, loadEquipment, loadManagers, loadRate, loadRules, newId, nextNumber, putOffer, savePrice, writeOffer,
} from './kpApi';

const SECTIONS = [
    { kind: 'panel', title: 'Сонячні панелі', add: 'Додати панелі' },
    { kind: 'inverter', title: 'Інвертор', add: 'Додати інвертор' },
    { kind: 'battery', title: 'Акумулятори', add: 'Додати АКБ' },
    { kind: 'other', title: 'Інше зі складу', add: 'Знайти на складі' },
];
const usd = (v) => formatMoney(Math.round(n(v) * 100) / 100, 'USD');
const onlyNum = (v) => String(v).replace(/[^\d.,]/g, '');

const Section = ({ no, title, right, children }) => (
    <section className={T.card}>
        <header className="px-3.5 py-2.5 border-b border-slate-200/80 flex items-center gap-2">
            <span className="w-6 h-6 rounded-md bg-indigo-50 text-indigo-700 text-[12px] font-bold flex items-center justify-center flex-shrink-0">{no}</span>
            <h2 className="text-[16px] font-bold tracking-[-0.015em] text-slate-900 mr-auto">{title}</h2>
            {right}
        </header>
        <div className="p-3.5 space-y-3">{children}</div>
    </section>
);

/** Вибір одного з варіантів кнопками */
const Choice = ({ label, options, value, onChange, disabled }) => (
    <div>
        <div className={`${T.label} mb-1`}>{label}</div>
        <div className="flex flex-wrap gap-1">
            {options.map((o) => {
                const on = String(value ?? '') === String(o.value);
                return (
                    <button key={o.value} type="button" disabled={disabled} aria-pressed={on} onClick={() => onChange(on && o.value !== '' ? '' : o.value)}
                        className={`min-h-8 px-2.5 py-1 rounded-md border text-[12.5px] font-semibold transition-colors ${on ? 'border-indigo-400 bg-indigo-50 text-indigo-700' : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'}`}>
                        {o.label}
                    </button>
                );
            })}
        </div>
    </div>
);

/** Поле зі стандартним текстом: натиснули — текст можна правити; лишили як було — знову автоматичний */
const AutoText = ({ label, value, auto, onChange, disabled }) => (
    <label className="block min-w-0">
        <span className={T.label}>{label}</span>
        <input disabled={disabled} value={value || ''} placeholder={auto}
            onFocus={() => { if (!value) onChange(auto); }}
            onBlur={() => { if (String(value || '').trim() === auto) onChange(''); }}
            onChange={(e) => onChange(e.target.value)} className={`${T.input} mt-0.5`} />
    </label>
);

/* ---------- 1. Клієнт ---------- */
function ClientBlock({ draft, set, readOnly }) {
    const c = draft.client;
    const [q, setQ] = useState('');
    const [found, setFound] = useState([]);
    const [similar, setSimilar] = useState([]);

    useEffect(() => {
        if (c) return undefined;
        let alive = true;
        const t = setTimeout(() => findClients(q).then(r => { if (alive) setFound(r); }), 200);
        return () => { alive = false; clearTimeout(t); };
    }, [q, c]);

    // Новий клієнт: якщо такий уже є — покажемо, щоб не завести вдруге
    const newName = c?.isNew ? c.name : '';
    const newPhone = c?.isNew ? c.phone : '';
    useEffect(() => {
        if (!c?.isNew) { setSimilar([]); return undefined; }
        let alive = true;
        const t = setTimeout(async () => {
            const digits = String(newPhone || '').replace(/\D/g, '');
            const r = await findClients(digits.length >= 5 ? digits : newName);
            if (alive) setSimilar(r);
        }, 300);
        return () => { alive = false; clearTimeout(t); };
    }, [c?.isNew, newName, newPhone]); // eslint-disable-line react-hooks/exhaustive-deps

    const pick = (x) => set(d => ({ ...d, client: x, target: 'new', company: x.working_company && COMPANY_NAMES.includes(x.working_company) ? x.working_company : d.company }));
    const patch = (p) => set(d => ({ ...d, client: { ...d.client, ...p } }));
    const startNew = () => {
        const digits = q.replace(/\D/g, '');
        const isPhone = digits.length >= 5 && digits.length === q.replace(/[\s+()-]/g, '').length;
        set(d => ({ ...d, client: { isNew: true, name: isPhone ? '' : q.trim(), phone: isPhone ? q.trim() : '', oblast: '', populated_place: '', object_type: 'Приватний будинок' }, target: 'new' }));
    };

    if (c && !c.isNew) {
        return (
            <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                    <div className="text-[16px] font-bold tracking-[-0.015em] text-slate-900 break-words">{clientName(c)}</div>
                    <div className="text-[12.5px] text-slate-500 break-words"><Dots items={[`ID ${c.custom_id}`, c.phone, c.populated_place, c.oblast]} /></div>
                </div>
                {!readOnly && <Btn size="sm" variant="ghost" icon={FaPen} onClick={() => { setQ(''); set(d => ({ ...d, client: null, target: 'new' })); }}>Інший</Btn>}
            </div>
        );
    }

    if (c?.isNew) {
        return (
            <div className="space-y-2.5">
                <div className="flex items-center gap-2">
                    <Chip tone="accent" icon={FaUserPlus}>Новий клієнт</Chip>
                    {!readOnly && <button type="button" onClick={() => { setQ(c.name || ''); set(d => ({ ...d, client: null })); }} className="ml-auto text-[12.5px] font-semibold text-indigo-600 hover:underline">Шукати в базі</button>}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <label className="block"><span className={T.label}>Ім'я або компанія *</span><input className={`${T.input} mt-1`} disabled={readOnly} value={c.name} onChange={e => patch({ name: e.target.value })} /></label>
                    <label className="block"><span className={T.label}>Телефон</span><input className={`${T.input} mt-1`} inputMode="tel" disabled={readOnly} value={c.phone} onChange={e => patch({ phone: e.target.value })} placeholder="+380…" /></label>
                    <label className="block"><span className={T.label}>Область</span><input className={`${T.input} mt-1`} disabled={readOnly} value={c.oblast} onChange={e => patch({ oblast: e.target.value })} placeholder="Рівненська" /></label>
                    <label className="block"><span className={T.label}>Населений пункт</span><input className={`${T.input} mt-1`} disabled={readOnly} value={c.populated_place} onChange={e => patch({ populated_place: e.target.value })} /></label>
                </div>
                <label className="block"><span className={T.label}>Тип об'єкта</span>
                    <select className={`${T.select} mt-1`} disabled={readOnly} value={c.object_type || ''} onChange={e => patch({ object_type: e.target.value })}>
                        {['Приватний будинок', "Комерційний об'єкт", 'Промислове підприємство', 'Офісна будівля'].map(x => <option key={x} value={x}>{x}</option>)}
                    </select>
                </label>
                {similar.length > 0 && !readOnly && (
                    <div className="rounded-lg border border-amber-200 bg-amber-50 p-2.5">
                        <div className="text-[12.5px] font-semibold text-amber-900 mb-1.5">Схожі клієнти вже є в базі</div>
                        <div className="space-y-1">
                            {similar.slice(0, 4).map(x => (
                                <button key={x.custom_id} type="button" onClick={() => pick(x)} className="w-full text-left rounded-md bg-white border border-amber-200 px-2.5 py-1.5 hover:border-indigo-300">
                                    <span className="block text-[13px] font-semibold text-slate-900 break-words">{clientName(x)}</span>
                                    <span className="block text-[12px] text-slate-500 break-words"><Dots text={[x.phone, x.populated_place].filter(Boolean).join(' · ') || `ID ${x.custom_id}`} /></span>
                                </button>
                            ))}
                        </div>
                    </div>
                )}
            </div>
        );
    }

    return (
        <div className="space-y-2">
            <div className="relative">
                <FaSearch size={12} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                <input className={`${T.input} pl-8`} value={q} disabled={readOnly} onChange={e => setQ(e.target.value)} placeholder="Ім'я, компанія, телефон або місто" aria-label="Пошук клієнта" />
            </div>
            {found.length > 0 && (
                <div className="rounded-lg border border-slate-200 divide-y divide-slate-200/70 overflow-hidden">
                    {found.map(x => (
                        <button key={x.custom_id} type="button" onClick={() => pick(x)} className="w-full text-left px-3 py-2 hover:bg-indigo-50">
                            <span className="block text-[13.5px] font-semibold text-slate-900 break-words">{clientName(x)}</span>
                            <span className="block text-[12px] text-slate-500 break-words"><Dots items={[`ID ${x.custom_id}`, x.phone, x.populated_place]} /></span>
                        </button>
                    ))}
                </div>
            )}
            {!readOnly && <Btn variant="soft" icon={FaUserPlus} onClick={startNew}>{q.trim() ? `Новий клієнт: ${q.trim()}` : 'Новий клієнт'}</Btn>}
        </div>
    );
}

/* ---------- 2. Рядок обладнання ---------- */
function EquipmentRow({ e, stock, onChange, onRemove, readOnly, canPrice, catalogPrice, onSavePrice }) {
    const [edit, setEdit] = useState(false);
    const short = stock != null && n(e.qty) > stock;
    const noPrice = !(n(e.price) > 0);
    const canWritePrice = canPrice && e.nomenclatureId && n(e.price) > 0 && n(e.price) !== n(catalogPrice);
    return (
        <div className="rounded-lg border border-slate-200 p-2.5">
            <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                    <div className="text-[13.5px] font-semibold text-slate-900 break-words">{e.model || e.name}</div>
                    <div className="text-[12px] text-slate-500 break-words"><Dots items={[e.name, e.desc]} /></div>
                </div>
                {!readOnly && <IconBtn icon={FaPen} label="Змінити текст позиції" onClick={() => setEdit(v => !v)} />}
                {!readOnly && <IconBtn icon={FaTimes} label="Прибрати" onClick={onRemove} />}
            </div>
            {edit && !readOnly && (
                <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <label className="block"><span className={T.label}>Позиція в КП</span>
                        <input value={e.name || ''} onChange={x => onChange({ name: x.target.value })} className={`${T.input} mt-0.5`} /></label>
                    <label className="block"><span className={T.label}>Модель</span>
                        <input value={e.model || ''} onChange={x => onChange({ model: x.target.value })} className={`${T.input} mt-0.5`} /></label>
                    <label className="block"><span className={T.label}>Опис</span>
                        <input value={e.desc || ''} onChange={x => onChange({ desc: x.target.value })} className={`${T.input} mt-0.5`} /></label>
                    <label className="block"><span className={T.label}>Одиниця</span>
                        <input value={e.unit || ''} onChange={x => onChange({ unit: x.target.value })} className={`${T.input} mt-0.5`} /></label>
                </div>
            )}
            <div className="mt-2 flex flex-wrap items-end gap-2">
                <label className="block w-[76px]"><span className={T.label}>К-сть</span>
                    <input inputMode="decimal" disabled={readOnly} value={e.qty} onChange={x => onChange({ qty: onlyNum(x.target.value) })} className={`${T.input} mt-0.5 tabular-nums`} /></label>
                <label className="block w-[100px]"><span className={T.label}>Ціна, $</span>
                    <input inputMode="decimal" disabled={readOnly} value={e.price || ''} onChange={x => onChange({ price: onlyNum(x.target.value) })} className={`${T.input} mt-0.5 tabular-nums ${noPrice ? '!border-amber-400 bg-amber-50' : ''}`} /></label>
                <div className="ml-auto text-right">
                    <div className="text-[14px] font-bold tabular-nums text-slate-900">{usd(n(e.qty) * n(e.price))}</div>
                    {stock != null && <div className={`text-[11.5px] font-semibold ${short ? 'text-rose-600' : 'text-emerald-700'}`}>{stock > 0 ? `на складі ${String(stock).replace('.', ',')}` : 'на складі немає'}</div>}
                </div>
            </div>
            {noPrice && <div className="mt-1 text-[12px] font-semibold text-amber-700">У «Прайсі» ціни немає — впишіть</div>}
            {canWritePrice && !readOnly && (
                <button type="button" onClick={onSavePrice} className="mt-1 text-[12px] font-semibold text-indigo-600 hover:underline">Записати {usd(e.price)} у «Прайс»</button>
            )}
        </div>
    );
}

/* ---------- 3. Робота або конструкція ---------- */
function WorkRow({ w, x, readOnly, onChange }) {
    const [edit, setEdit] = useState(false);
    const isMount = w.key === 'mounting';
    const spec = x.spec || {};
    const setSpec = (p) => onChange({ spec: { metal: spec.metal || 'galv', type: spec.type || '', ...p }, model: '' });
    const autoDesc = isMount ? mountText(spec) : w.model;
    return (
        <div className="py-2 space-y-2">
            <div className="flex flex-wrap sm:flex-nowrap items-center gap-x-2 gap-y-1.5">
                <Switch on={x.on} disabled={readOnly} label={w.label} onClick={() => onChange({ on: !x.on })} />
                <div className="min-w-0 flex-1 basis-[calc(100%-60px)] sm:basis-0">
                    <div className={`text-[13.5px] font-semibold break-words ${x.on ? 'text-slate-800' : 'text-slate-400'}`}>{String(x.name || '').trim() || w.label}</div>
                    {x.on && !isMount && <div className="text-[12px] text-slate-500 break-words">{workModel(w, x)}</div>}
                </div>
                <span className={`ml-auto flex items-center gap-2 ${x.on ? '' : 'hidden'}`}>
                {x.manual && !readOnly && <IconBtn icon={FaUndo} label="Повернути ціну за кВт" onClick={() => onChange({ manual: false })} />}
                {x.on && (
                    <label className="flex items-center gap-1">
                        <span className="text-[12.5px] text-slate-400">$</span>
                        <input aria-label={`${w.label}: ціна`} inputMode="decimal" disabled={readOnly} value={x.price || ''} onChange={e => onChange({ price: onlyNum(e.target.value), manual: true })}
                            className={`${T.input} !w-24 tabular-nums text-right ${x.manual ? '!border-amber-400' : ''}`} />
                    </label>
                )}
                {x.on && !isMount && !readOnly && <IconBtn icon={FaPen} label="Змінити текст" onClick={() => setEdit(v => !v)} />}
                </span>
            </div>
            {x.on && isMount && (
                <div className="rounded-lg bg-slate-50 p-2.5 space-y-2">
                    <Choice label="Тип" options={MOUNT_TYPES} value={spec.type || ''} disabled={readOnly} onChange={(v) => setSpec({ type: v })} />
                    <Choice label="Метал" options={MOUNT_METALS} value={spec.metal || 'galv'} disabled={readOnly} onChange={(v) => setSpec({ metal: v || 'galv' })} />
                    <AutoText label="Опис у КП" value={x.model} auto={autoDesc} disabled={readOnly} onChange={(v) => onChange({ model: v })} />
                </div>
            )}
            {x.on && !isMount && edit && !readOnly && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <AutoText label="Назва в КП" value={x.name} auto={w.name} onChange={(v) => onChange({ name: v })} />
                    <AutoText label="Опис у КП" value={x.model} auto={autoDesc} onChange={(v) => onChange({ model: v })} />
                </div>
            )}
        </div>
    );
}

/* ---------- 3. Кабель ---------- */
function CableCard({ c, x, stockList, readOnly, onChange }) {
    const [edit, setEdit] = useState(false);
    const m = n(x.m);
    return (
        <div className="rounded-lg border border-slate-200 p-2.5 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] font-semibold text-slate-800 mr-auto">{c.label}</span>
                <b className="text-[12.5px] tabular-nums text-slate-700">{m > 0 ? usd(m * n(x.price)) : 'за фактом'}</b>
                {!readOnly && <IconBtn icon={FaPen} label={`${c.label}: змінити текст`} onClick={() => setEdit(v => !v)} />}
            </div>
            <div className="grid grid-cols-2 gap-1.5">
                <label className="block"><span className={T.label}>Метрів</span>
                    <input inputMode="decimal" disabled={readOnly} value={x.m} onChange={e => onChange({ m: onlyNum(e.target.value) })} placeholder="за фактом" className={`${T.input} mt-0.5 tabular-nums`} /></label>
                <label className="block"><span className={T.label}>$ за м</span>
                    <input inputMode="decimal" disabled={readOnly} value={x.price || ''} onChange={e => onChange({ price: onlyNum(e.target.value), manual: true })} className={`${T.input} mt-0.5 tabular-nums`} /></label>
            </div>
            {!readOnly && (
                <Picker options={[...(x.nomenclatureId ? [{ id: '', label: 'Без прив\'язки до складу' }] : []), ...stockList.map(i => ({ id: i.nomenclatureId, label: `${i.name}${i.available > 0 ? ` · є ${i.available} ${i.unit}` : ''}` }))]}
                    value={x.nomenclatureId ?? ''} placeholder="Марка зі складу" searchPlaceholder="ПВ, ВВГ, Solar…"
                    onChange={(v) => { const it = stockList.find(i => i.nomenclatureId === Number(v)); onChange({ nomenclatureId: it ? it.nomenclatureId : null, label: it ? it.name : '' }); }} />
            )}
            {edit && !readOnly && (
                <div className="space-y-1.5">
                    <AutoText label="Назва в КП" value={x.name} auto={c.name} onChange={(v) => onChange({ name: v })} />
                    <AutoText label="Опис у КП" value={x.label} auto={c.model} onChange={(v) => onChange({ label: v })} />
                </div>
            )}
        </div>
    );
}

/* ---------- Документ A4 ---------- */
function Preview({ input, frameRef, onPages }) {
    const [ready, setReady] = useState(false);
    useEffect(() => {
        const on = (e) => { if (e.origin === window.location.origin && e.data?.kpPreviewReady) setReady(true); };
        window.addEventListener('message', on);
        return () => window.removeEventListener('message', on);
    }, []);
    useEffect(() => {
        if (!ready) return undefined;
        const t = setTimeout(() => {
            const w = frameRef.current?.contentWindow;
            if (w?.KPV) onPages(w.KPV.render(input));
        }, 180);
        return () => clearTimeout(t);
    }, [ready, input, frameRef, onPages]);
    return <iframe ref={frameRef} title="Документ КП" src={`${process.env.PUBLIC_URL}/kp/preview.html`} className="block w-full h-full border-0 bg-slate-200" />;
}

/* ================================================================== */
export default function OfferEditor() {
    const { id } = useParams();
    const [params] = useSearchParams();
    const navigate = useNavigate();
    const auth = useAuth();
    const toast = useToast();
    const confirm = useConfirm();
    const me = auth.employee;
    const startedNew = useRef(id === 'new');    // хто має право лише створювати, дописує свою нову КП до кінця
    const readOnly = !(auth.can('offers', 'edit') || (startedNew.current && auth.can('offers', 'add')));
    const canPrice = auth.can('price', 'edit');

    const [rules, setRules] = useState(null);
    const [stock, setStock] = useState(null);
    const [managers, setManagers] = useState([]);
    const [rec, setRec] = useState(null);       // { id, number, createdAt, deal }
    const [draft, setDraftRaw] = useState(null);
    const [objects, setObjects] = useState([]);
    const [saveState, setSaveState] = useState('');
    const [pages, setPages] = useState(0);
    const [mobileView, setMobileView] = useState('form');
    const [busy, setBusy] = useState(false);
    const [dealError, setDealError] = useState('');
    const [nbuRate, setNbuRate] = useState(0);
    const [showTexts, setShowTexts] = useState(false);
    const [showInvoice, setShowInvoice] = useState(false);
    const [lead, setLead] = useState(null);             // заявка, для якої ця КП
    const [versions, setVersions] = useState([]);       // що вже надіслали клієнту, новіші першими
    const [sending, setSending] = useState(false);
    const frameRef = useRef(null);
    const recRef = useRef(null);
    const dirtyRef = useRef(false);
    const createdClientRef = useRef(null);      // клієнт створився, а об'єкт ні — повтор не заведе його вдруге
    const rulesRef = useRef(null);
    const allocRef = useRef(null);
    const mountedRef = useRef(true);
    recRef.current = rec;
    rulesRef.current = rules;

    const set = useCallback((fn) => {
        dirtyRef.current = true;
        setDraftRaw(d => applyRules(typeof fn === 'function' ? fn(d) : { ...d, ...fn }, rulesRef.current));
    }, []);

    /* ---- Завантаження ---- */
    useEffect(() => {
        if (recRef.current?.id === id) return undefined;   // щойно створена КП: адреса оновилась, дані вже тут
        let alive = true;
        (async () => {
            try {
                const rate = await loadRate();
                const [r, eq, mg] = await Promise.all([loadRules(), loadEquipment(rate), loadManagers()]);
                if (!alive) return;
                rulesRef.current = r;
                setRules(r); setStock(eq); setManagers(mg); setNbuRate(n(rate));
                if (id === 'new') {
                    let d = emptyDraft({ rules: r, rate, manager: me });
                    const cid = Number(params.get('client'));
                    const lid = Number(params.get('lead'));
                    const l = lid ? await getLead(lid) : null;
                    if (l && !canSeeLead(l, { leadsAll: auth.canAll('leads'), me: me?.custom_id })) { toast('Цього клієнта веде інший менеджер', 'warning'); navigate('/leads', { replace: true }); return; }
                    if (l) {
                        // Заявка має одну КП, далі в ній варіанти: наявну відкриваємо, другу не заводимо
                        const { drafts } = await leadOffers(lid);
                        if (!alive) return;
                        if (drafts[0]) { navigate(`/offers/${drafts[0].id}`, { replace: true }); return; }
                        const c = await clientOfLead(l);
                        d = { ...d, client: c, company: COMPANY_NAMES.includes(c.working_company) ? c.working_company : '', responsible: l.responsible_emp_id ?? d.responsible };
                        if (alive) setLead(l);
                    } else if (cid) {
                        const c = await getClient(cid);
                        if (c) {
                            d = { ...d, client: c, company: COMPANY_NAMES.includes(c.working_company) ? c.working_company : '' };
                            const obj = Number(params.get('object'));
                            if (obj && (await clientObjects(cid)).some(o => o.custom_id === obj)) d.target = obj;
                        }
                    }
                    if (alive) { setRec({ id: null, number: '', createdAt: Date.now(), deal: null, leadId: l?.id || null }); setDraftRaw(applyRules(d, r)); }
                } else {
                    const x = await getOffer(id);
                    if (!alive) return;
                    if (!x) { toast('КП не знайдено', 'error'); navigate('/offers', { replace: true }); return; }
                    if (!auth.canAll('offers') && !isOwnOffer(x, me)) { toast('Цю КП веде інший менеджер', 'warning'); navigate('/offers', { replace: true }); return; }
                    const dr = x.draft || fromLegacy(x, { rules: r, rate });
                    setRec({ id: x.id, number: x.number || x.data?.number || '', createdAt: x.createdAt, deal: x.deal || null, status: x.status, leadId: x.leadId || null });
                    setDraftRaw(dr);
                    if (x.leadId) {
                        const [l, o] = await Promise.all([getLead(x.leadId), leadOffers(x.leadId)]);
                        if (alive) { setLead(l); setVersions(o.versions); }
                    }
                }
            } catch (e) { toast(humanError(e), 'error'); }
        })();
        return () => { alive = false; };
    }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

    /* ---- Об'єкти обраного клієнта ---- */
    const clientId = draft?.client && !draft.client.isNew ? draft.client.custom_id : null;
    useEffect(() => {
        if (!clientId) { setObjects([]); return; }
        clientObjects(clientId).then(setObjects).catch(() => setObjects([]));
    }, [clientId]);

    /* ---- Автозбереження ---- */
    const persist = useCallback(async (d, patch = {}) => {
        let r = { ...recRef.current, ...patch };
        if (!r.id) {
            // Два збереження поспіль не повинні забрати два номери
            allocRef.current = allocRef.current || nextNumber().then(number => ({ id: newId(), number }));
            r = { ...r, ...(await allocRef.current) };
        }
        const value = { id: r.id, number: r.number, createdAt: r.createdAt || Date.now(), updatedAt: Date.now(), status: r.deal ? 'deal' : 'draft', deal: r.deal || undefined, leadId: r.leadId || undefined, draft: d };
        await putOffer(value, me?.id);
        recRef.current = r;
        setRec(r);
        if (id === 'new' && mountedRef.current) navigate(`/offers/${r.id}`, { replace: true });
        return r;
    }, [id, me?.id, navigate]);

    // Вийшли зі сторінки одразу після правки — дописуємо, щоб нічого не пропало
    const latestRef = useRef({});
    latestRef.current = { draft, persist, readOnly };
    useEffect(() => {
        mountedRef.current = true;
        return () => {
            mountedRef.current = false;
            const { draft: d, persist: save, readOnly: ro } = latestRef.current;
            if (dirtyRef.current && !ro && d && (d.client || d.equipment.length)) {
                dirtyRef.current = false;
                save(d).catch(() => {});
            }
        };
    }, []);

    useEffect(() => {
        if (!draft || !dirtyRef.current || readOnly) return undefined;
        const meaningful = draft.client || draft.equipment.length;
        if (!meaningful) return undefined;
        setSaveState('saving');
        const t = setTimeout(async () => {
            try { dirtyRef.current = false; await persist(draft); setSaveState('saved'); }
            catch (e) { setSaveState('error'); toast(humanError(e), 'error'); }
        }, 800);
        return () => clearTimeout(t);
    }, [draft, readOnly, persist, toast]);

    /* ---- Похідне ---- */
    const docInput = useMemo(() => (draft ? toDocInput(draft, rec?.number) : null), [draft, rec?.number]);
    const onPages = useCallback((p) => setPages(p), []);
    const par = draft ? paramsOf(draft) : null;
    const t = draft ? totalsOf(draft) : null;
    const money = (v) => formatMoney(Math.round(inCurrency(v, draft)), draft.currency);
    const target = draft?.target === 'new' ? null : objects.find(o => o.custom_id === Number(draft?.target));
    const defaultObjectName = draft ? [draft.client?.populated_place, clientName(draft.client)].filter(Boolean).join(', ') + (par?.pvKw ? ` ${String(par.pvKw).replace('.', ',')} кВт` : '') : '';

    const pickerFor = useCallback((kind) => {
        const list = stock?.[kind] || [];
        const used = new Set((draft?.equipment || []).map(e => e.nomenclatureId));
        return list.filter(x => !used.has(x.nomenclatureId))
            .sort((a, b) => Number(b.available > 0) - Number(a.available > 0) || Number(b.price > 0) - Number(a.price > 0) || a.model.localeCompare(b.model, 'uk'))
            .map(x => ({
                id: x.nomenclatureId,
                label: [x.model || x.name, x.desc, x.price ? usd(x.price) : 'без ціни'].filter(Boolean).join(' · '),
                hint: x.available > 0 ? null : 'на складі немає',
            }));
    }, [stock, draft?.equipment]);

    const addEquipment = (kind, nid) => {
        const x = stock[kind].find(i => i.nomenclatureId === Number(nid));
        if (!x) return;
        const qty = kind === 'panel' ? 10 : 1;
        set(d => ({ ...d, equipment: [...d.equipment, { key: `e${x.nomenclatureId}`, nomenclatureId: x.nomenclatureId, kind: x.kind, name: x.name, model: x.model, desc: x.desc || '', qty, unit: x.unit, price: x.price || '', specs: x.specs }] }));
    };
    const changeEq = (key, p) => set(d => ({ ...d, equipment: d.equipment.map(e => (e.key === key ? { ...e, ...p } : e)) }));
    const removeEq = (key) => set(d => ({ ...d, equipment: d.equipment.filter(e => e.key !== key) }));
    const catalogItem = (e) => (e.nomenclatureId ? (stock?.[e.kind] || []).find(x => x.nomenclatureId === e.nomenclatureId) : null);

    const writePrice = async (e) => {
        try {
            await savePrice(e.nomenclatureId, n(e.price));
            setStock(s => ({ ...s, [e.kind]: s[e.kind].map(x => (x.nomenclatureId === e.nomenclatureId ? { ...x, price: n(e.price) } : x)) }));
            toast(`Ціну ${usd(e.price)} записано в «Прайс»`, 'success');
        } catch (er) { toast(humanError(er), 'error'); }
    };

    const setWork = (key, p) => set(d => ({ ...d, works: { ...d.works, [key]: { ...d.works[key], ...p } } }));
    const setCable = (key, p) => set(d => ({ ...d, cable: { ...d.cable, [key]: { ...d.cable[key], ...p } } }));
    const setDoc = (p) => set(d => ({ ...d, doc: { ...docOf(d), ...p } }));

    /* ---- PDF ---- */
    const fileName = () => [rec?.number || 'КП', draft.client?.populated_place || clientName(draft.client), par.pvKw ? `${String(par.pvKw).replace('.', ',')} кВт` : ''].filter(Boolean).join(' ');
    const [pdfBusy, setPdfBusy] = useState(false);
    const savePdf = async () => {
        setPdfBusy(true);
        try {
            const { downloadKpPdf } = await import('../../utils/kpPdf');
            await downloadKpPdf(docInput, fileName());
        } catch (e) {
            // Старий браузер не зміг скласти файл — лишається друк
            console.error('PDF', e);
            toast('Файл не склався. У вікні друку оберіть «Зберегти як PDF»', 'info');
            printPdf();
        } finally { setPdfBusy(false); }
    };
    const printPdf = () => {
        const w = frameRef.current?.contentWindow;
        if (!w?.KPV) { toast('Документ ще готується', 'info'); return; }
        const name = fileName();
        const prev = document.title;
        document.title = name;
        const back = () => { document.title = prev; w.removeEventListener('afterprint', back); };
        w.addEventListener('afterprint', back);
        w.KPV.print(name);
    };

    /* ---- Файл для бухгалтера ---- */
    const invoice = useMemo(() => (draft && showInvoice ? invoiceOf(draft, rec?.number) : null), [draft, showInvoice, rec?.number]);
    const saveInvoice = async (kind) => {
        try {
            const { downloadInvoice } = await import('../../utils/kpInvoiceFiles');
            downloadInvoice(invoice, kind, `${fileName()} для рахунку`);
        } catch (e) { toast(humanError(e), 'error'); }
    };

    /* ---- КП для заявки: «Надіслано клієнту» фіксує варіант ---- */
    const last = versions[0] || null;
    const changed = useMemo(() => (draft && last ? diffDrafts(last.draft, draft) : []), [draft, last]);
    const forLead = !!lead && !rec?.deal;       // уже стала об'єктом — далі звичайна «Угода»
    const canSend = forLead && t?.total > 0 && (!last || changed.length > 0);
    const markSent = async () => {
        setSending(true);
        try {
            dirtyRef.current = false;
            const r = await persist(draft);
            const v = freezeVersion({ rec: { id: r.id, number: r.number, draft }, leadId: lead.id, versions, by: me?.custom_id, at: new Date().toISOString() });
            await addVersion(v, me?.id);
            toast(`Варіант ${v.no} записано в історію`, 'success');
            navigate(`/leads/${lead.id}`);
        } catch (e) { toast(humanError(e), 'error'); } finally { if (mountedRef.current) setSending(false); }
    };

    /* ---- Угода ---- */
    const makeDeal = async () => {
        setDealError('');
        const c = draft.client;
        if (!c) { setDealError('Оберіть клієнта'); return; }
        if (c.isNew && !c.name.trim()) { setDealError('Вкажіть ім\'я клієнта'); return; }
        if (!(t.total > 0)) { setDealError('Додайте обладнання й ціни'); return; }
        const isNewObject = draft.target === 'new';
        const company = draft.company || (COMPANY_NAMES.includes(c.working_company) ? c.working_company : '');
        if (isNewObject && !company) { setDealError('Оберіть компанію'); return; }
        const objName = (draft.objectName || defaultObjectName).trim();
        if (isNewObject && !objName) { setDealError('Вкажіть назву об\'єкта'); return; }
        const offer = toOffer(draft, rec?.number);

        if (!isNewObject && target && n(target.total_cost) > 0 && Math.abs(n(target.total_cost) - offer.head.total_amount) > 0.5) {
            const ok = await confirm({
                title: `Оновити вартість СЕС-${target.custom_id}?`,
                message: `Зараз ${formatMoney(target.total_cost, target.currency)}, за цією КП — ${formatMoney(offer.head.total_amount, offer.head.currency)}.`,
                confirmLabel: 'Оновити',
                tone: 'accent',
            });
            if (!ok) return;
        }

        setBusy(true);
        try {
            const savedClient = c.isNew ? (createdClientRef.current || await ensureClient(c, company)) : c;
            createdClientRef.current = c.isNew ? savedClient : null;
            const obj = isNewObject
                ? await createObject({ client: savedClient, name: objName, company, responsible: draft.responsible, offer, rate: n(draft.rate) })
                : { custom_id: Number(draft.target), name: target?.name || `СЕС-${draft.target}` };
            const res = await writeOffer(obj.custom_id, offer, me?.id);
            createdClientRef.current = null;
            const deal = { custom_id: obj.custom_id, name: obj.name, offerId: res.offerId, at: Date.now() };
            const next = { ...draft, client: savedClient, target: obj.custom_id };
            dirtyRef.current = false;
            setDraftRaw(next);
            await persist(next, { deal });
            setSaveState('saved');
            clientObjects(savedClient.custom_id).then(setObjects).catch(() => {});
            const need = res.need?.equipment ? ` · обладнання в забезпеченні: ${res.need.mapped} з ${res.need.equipment}` : '';
            toast(`${isNewObject ? 'Створено' : 'Оновлено'} СЕС-${obj.custom_id}${need}`, 'success');
        } catch (e) {
            setDealError(humanError(e));
        } finally {
            setBusy(false);
        }
    };

    if (!draft || !stock) return <Layout><div className="max-w-[1200px] mx-auto p-3 sm:px-7 sm:py-6"><div className={T.card}><Skeleton rows={8} /></div></div></Layout>;

    const stationType = systemTypeOf(draft);
    const docType = docTypeOf(draft);
    const docSettings = docOf(draft);
    const deal = rec?.deal;

    return (
        <Layout>
            <div className="h-full flex flex-col min-h-0">
                {/* Шапка */}
                <div className="bg-white border-b border-slate-200 px-3 sm:px-4 py-2 flex flex-wrap items-center gap-2 flex-shrink-0">
                    <IconBtn icon={FaArrowLeft} label={lead ? `До клієнта: ${lead.contact_name}` : 'До списку КП'} onClick={() => navigate(lead ? `/leads/${lead.id}` : '/offers')} />
                    <div className="min-w-0 mr-auto">
                        <div className="text-[16px] font-bold tracking-[-0.015em] text-slate-900 leading-tight break-words">{rec?.number || 'Нова КП'}{lead && <span className="font-semibold text-slate-500">, {lead.contact_name}{forLead && `, варіант ${(last?.no || 0) + (last && !changed.length ? 0 : 1)}`}</span>}</div>
                        <div className="text-[12px] text-slate-500">
                            <Dots items={[saveState === 'saving' ? 'зберігаю…' : saveState === 'error' ? 'не збережено' : rec?.id ? 'збережено' : 'чернетка', pages && `${pages} стор. A4`]} />
                        </div>
                    </div>
                    {deal && <Chip tone="ok">СЕС-{deal.custom_id}</Chip>}
                    <div className="xl:hidden">
                        <Segmented value={mobileView} onChange={setMobileView} options={[{ value: 'form', label: 'Форма' }, { value: 'doc', label: 'Документ' }]} />
                    </div>
                    <Btn icon={FaFileInvoiceDollar} variant={showInvoice ? 'soft' : 'outline'} aria-expanded={showInvoice} onClick={() => setShowInvoice(v => !v)}>Для бухгалтера</Btn>
                    <Btn icon={FaDownload} variant="outline" disabled={pdfBusy} title="Завантажити PDF" onClick={savePdf}>{pdfBusy ? 'Готую…' : 'PDF'}</Btn>
                </div>

                {/* Таблиця для рахунку: завжди гривня й усі ціни, навіть якщо в КП показано лише підсумок */}
                {invoice && (
                    <div className="bg-white border-b border-slate-200 px-3 sm:px-4 py-2.5 flex flex-wrap items-center gap-x-4 gap-y-2 flex-shrink-0">
                        <div className="min-w-0 mr-auto text-[12.5px] text-slate-600">
                            <div>Таблиця для рахунку: <b className="text-[14px] text-slate-900 tabular-nums">{formatMoney(invoice.total, 'UAH')}</b>{invoice.showRate ? ` за курсом ${String(draft.rate).replace('.', ',')}` : ''}</div>
                            <div className="break-words"><Dots items={[invoice.buyer.name, invoice.buyer.contact, invoice.buyer.phone, invoice.manager.name && `менеджер ${invoice.manager.name}`]} /></div>
                            {invoice.missing.length > 0 && <div className="font-semibold text-amber-700">Не вказано: {invoice.missing.join(', ')}</div>}
                            {invoice.byFact.length > 0 && <div>За фактом, без суми: {invoice.byFact.join(', ')}</div>}
                            {invoice.noPrice.length > 0 && <div className="font-semibold text-amber-700">Немає ціни: {invoice.noPrice.join(', ')}</div>}
                        </div>
                        <div className="flex gap-2">
                            <Btn icon={FaFileWord} variant="accent" disabled={!(invoice.total > 0)} onClick={() => saveInvoice('docx')}>Word</Btn>
                            <Btn icon={FaFileExcel} variant="outline" disabled={!(invoice.total > 0)} onClick={() => saveInvoice('xlsx')}>Excel</Btn>
                        </div>
                    </div>
                )}

                <div className="flex-1 min-h-0 grid grid-rows-1 grid-cols-1 xl:grid-cols-[minmax(0,600px)_minmax(0,1fr)]">
                    {/* Форма */}
                    <div className={`min-h-0 overflow-y-auto p-3 sm:p-4 space-y-3 ${mobileView === 'doc' ? 'hidden xl:block' : ''}`}>
                        <Section no={1} title="Клієнт">
                            <ClientBlock draft={draft} set={set} readOnly={readOnly} />
                        </Section>

                        <Section no={2} title="Обладнання" right={par.pvKw || par.invKw || par.batKwh ? (
                            <span className="text-[12px] font-semibold text-slate-500 text-right">
                                <Dots className="justify-end" items={[par.pvKw ? `${String(par.pvKw).replace('.', ',')} кВт` : null, par.invKw ? `інв. ${String(par.invKw).replace('.', ',')}` : null, par.batKwh ? `АКБ ${String(par.batKwh).replace('.', ',')}` : null, STATION_LABEL[stationType]]} />
                            </span>
                        ) : null}>
                            {stationType === 'ongrid' && draft.equipment.length > 0 && (
                                <div className="space-y-1.5">
                                    <div className={T.label}>Мережева станція</div>
                                    <Segmented value={draft.gridUse === 'green' ? 'green' : 'self'} options={GRID_USES}
                                        onChange={(v) => { if (!readOnly) set(d => ({ ...d, gridUse: v })); }} />
                                </div>
                            )}
                            {SECTIONS.map(({ kind, title, add }) => {
                                const rows = draft.equipment.filter(e => e.kind === kind);
                                return (
                                    <div key={kind} className="space-y-1.5">
                                        <div className={T.label}>{title}</div>
                                        {rows.map(e => (
                                            <EquipmentRow key={e.key} e={e} stock={catalogItem(e)?.available} readOnly={readOnly} canPrice={canPrice} catalogPrice={catalogItem(e)?.price}
                                                onChange={(p) => changeEq(e.key, p)} onRemove={() => removeEq(e.key)} onSavePrice={() => writePrice(e)} />
                                        ))}
                                        {!readOnly && <Picker options={pickerFor(kind)} value="" onChange={(v) => addEquipment(kind, v)} placeholder={add} searchPlaceholder="Модель…" icon={FaPlus} />}
                                    </div>
                                );
                            })}
                        </Section>

                        <Section no={3} title="Монтаж і матеріали" right={<Tip width={280} text="Ціни рахуються самі від потужності. Змінити правила: «Комерційні пропозиції» → «Ціни робіт». Можна вписати свою ціну саме в цій КП." />}>
                            <div className="divide-y divide-slate-200/70 -my-1">
                                {WORKS.map(w => <WorkRow key={w.key} w={w} x={draft.works[w.key]} readOnly={readOnly} onChange={(p) => setWork(w.key, p)} />)}
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                                {CABLES.map(c => <CableCard key={c.key} c={c} x={draft.cable[c.key]} stockList={stock.cable || []} readOnly={readOnly} onChange={(p) => setCable(c.key, p)} />)}
                            </div>
                            {draft.extra.map((x) => {
                                const setExtra = (p) => set(d => ({ ...d, extra: d.extra.map(y => (y.key === x.key ? { ...y, ...p } : y)) }));
                                return (
                                    <div key={x.key} className="rounded-lg border border-slate-200 p-2.5 space-y-1.5">
                                        <div className="flex items-end gap-1.5">
                                            <label className="block flex-1 min-w-0"><span className={T.label}>Своя позиція</span>
                                                <input disabled={readOnly} value={x.name} onChange={e => setExtra({ name: e.target.value })} className={`${T.input} mt-0.5`} /></label>
                                            {!readOnly && <IconBtn icon={FaTimes} label="Прибрати" onClick={() => set(d => ({ ...d, extra: d.extra.filter(y => y.key !== x.key) }))} />}
                                        </div>
                                        <label className="block"><span className={T.label}>Опис</span>
                                            <input disabled={readOnly} value={x.model || ''} onChange={e => setExtra({ model: e.target.value })} className={`${T.input} mt-0.5`} /></label>
                                        <div className="grid grid-cols-3 gap-1.5">
                                            <label className="block"><span className={T.label}>К-сть</span>
                                                <input inputMode="decimal" disabled={readOnly} value={x.qty} onChange={e => setExtra({ qty: onlyNum(e.target.value) })} className={`${T.input} mt-0.5 tabular-nums`} /></label>
                                            <label className="block"><span className={T.label}>Одиниця</span>
                                                <input disabled={readOnly} value={x.unit || ''} onChange={e => setExtra({ unit: e.target.value })} className={`${T.input} mt-0.5`} /></label>
                                            <label className="block"><span className={T.label}>Ціна, $</span>
                                                <input inputMode="decimal" disabled={readOnly} value={x.price} onChange={e => setExtra({ price: onlyNum(e.target.value) })} className={`${T.input} mt-0.5 tabular-nums`} /></label>
                                        </div>
                                    </div>
                                );
                            })}
                            {!readOnly && <Btn size="sm" variant="ghost" icon={FaPlus} onClick={() => set(d => ({ ...d, extra: [...d.extra, { key: `x${Date.now()}`, name: '', model: '', qty: 1, unit: 'шт', price: '' }] }))}>Своя позиція</Btn>}
                        </Section>

                        <Section no={4} title="Сума">
                            <div className="grid grid-cols-2 gap-2 items-end">
                                <label className="block"><span className={T.label}>Знижка, %</span>
                                    <input inputMode="decimal" disabled={readOnly} value={draft.discount} onChange={e => set({ discount: onlyNum(e.target.value) })} className={`${T.input} mt-1 tabular-nums`} placeholder="0" /></label>
                                <label className="block"><span className={T.label}>Дійсна, днів</span>
                                    <input inputMode="numeric" disabled={readOnly} value={draft.validDays} onChange={e => set({ validDays: onlyNum(e.target.value) })} className={`${T.input} mt-1 tabular-nums`} /></label>
                                <div>
                                    <span className={T.label}>Валюта КП</span>
                                    <div className="mt-1"><Segmented value={draft.currency} onChange={(v) => !readOnly && set({ currency: v })} options={[{ value: 'USD', label: 'Долар' }, { value: 'UAH', label: 'Гривня' }]} /></div>
                                </div>
                                <label className="block"><span className={T.label}>Курс, грн за $</span>
                                    <input inputMode="decimal" disabled={readOnly} value={draft.rate} onChange={e => set({ rate: onlyNum(e.target.value) })} className={`${T.input} mt-1 tabular-nums`} /></label>
                            </div>
                            {!readOnly && nbuRate > 0 && n(draft.rate) !== nbuRate && (
                                <button type="button" onClick={() => set({ rate: nbuRate })} className="text-[12.5px] font-semibold text-indigo-600 hover:underline">
                                    Повернути курс НБУ {String(nbuRate).replace('.', ',')}
                                </button>
                            )}
                            <Choice label="Ціни в КП" options={PRICE_MODES} value={docSettings.priceMode} disabled={readOnly}
                                onChange={(v) => setDoc({ priceMode: v || docSettings.priceMode })} />
                            {docSettings.priceMode !== 'lines' && (
                                <div className="flex items-center gap-2">
                                    <Switch on={!!docSettings.showOther} disabled={readOnly} label="Показати суму в другій валюті" onClick={() => setDoc({ showOther: !docSettings.showOther })} />
                                    <span className="text-[13px] font-semibold text-slate-700">У КП показати ще й суму в {draft.currency === 'USD' ? 'гривні' : 'доларах'} з курсом</span>
                                </div>
                            )}
                            <div className="rounded-lg bg-slate-50 px-3 py-2.5 space-y-1 text-[13px]">
                                <div className="flex justify-between gap-3"><span className="text-slate-500">Обладнання</span><b className="tabular-nums">{money(t.equipment)}</b></div>
                                <div className="flex justify-between gap-3"><span className="text-slate-500">Монтаж і матеріали</span><b className="tabular-nums">{money(t.install)}</b></div>
                                {t.disc > 0 && <div className="flex justify-between gap-3"><span className="text-slate-500">Знижка</span><b className="tabular-nums text-rose-600">−{money(t.disc)}</b></div>}
                                <div className="flex justify-between gap-3 pt-1 border-t border-slate-200 text-[16px]"><span className="font-bold text-slate-900">Разом</span><b className="tabular-nums text-slate-900">{money(t.total)}</b></div>
                                <div className="text-right text-[12px] text-slate-500 tabular-nums">
                                    <Dots className="justify-end" items={[
                                        n(draft.rate) > 0 && t.total > 0 ? `≈ ${draft.currency === 'USD' ? formatMoney(Math.round(t.total * n(draft.rate)), 'UAH') : usd(Math.round(t.total))} за курсом ${String(draft.rate).replace('.', ',')}` : null,
                                        par.pvKw > 0 ? `${usd(Math.round(t.total / par.pvKw))} за кВт` : null,
                                    ]} />
                                </div>
                            </div>
                        </Section>

                        <Section no={5} title="Документ">
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                                <label className="block"><span className={T.label}>Менеджер</span>
                                    <select disabled={readOnly} value={draft.responsible ?? ''} className={`${T.select} mt-1`}
                                        onChange={(e) => {
                                            const m = managers.find(x => String(x.id) === e.target.value);
                                            set(d => ({ ...d, responsible: e.target.value, manager: m ? { name: m.label, phone: m.phone } : d.manager }));
                                        }}>
                                        <option value="">—</option>
                                        {managers.map(x => <option key={x.id} value={x.id}>{x.label}</option>)}
                                    </select></label>
                                <label className="block"><span className={T.label}>Ім'я в КП</span>
                                    <input disabled={readOnly} value={draft.manager?.name || ''} onChange={e => set(d => ({ ...d, manager: { ...d.manager, name: e.target.value } }))} className={`${T.input} mt-1`} /></label>
                                <label className="block"><span className={T.label}>Телефон у КП</span>
                                    <input inputMode="tel" disabled={readOnly} value={draft.manager?.phone || ''} onChange={e => set(d => ({ ...d, manager: { ...d.manager, phone: e.target.value } }))} className={`${T.input} mt-1`} /></label>
                            </div>
                            <button type="button" aria-expanded={showTexts} onClick={() => setShowTexts(v => !v)}
                                className="w-full flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 text-[13px] font-semibold text-slate-700 hover:border-slate-300">
                                Тексти й розділи
                                <FaChevronDown size={10} className={`text-slate-400 transition-transform ${showTexts ? 'rotate-180' : ''}`} />
                            </button>
                            {showTexts && (
                                <div className="space-y-2.5">
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                        <AutoText label="Заголовок" value={docSettings.title} auto={STATION_TITLE[docType]?.title || ''} disabled={readOnly} onChange={(v) => setDoc({ title: v })} />
                                        <AutoText label="Підзаголовок" value={docSettings.subtitle} auto={STATION_TITLE[docType]?.subtitle || ''} disabled={readOnly} onChange={(v) => setDoc({ subtitle: v })} />
                                    </div>
                                    <label className="block"><span className={T.label}>Підпис суми</span>
                                        <input disabled={readOnly} value={docSettings.totalLabel} onChange={e => setDoc({ totalLabel: e.target.value })} className={`${T.input} mt-0.5`} /></label>
                                    <label className="block"><span className={T.label}>Примітка під підписом суми</span>
                                        <input disabled={readOnly} value={docSettings.totalNote} onChange={e => setDoc({ totalNote: e.target.value })} className={`${T.input} mt-0.5`} /></label>
                                    <label className="block"><span className={T.label}>Примітки під таблицею</span>
                                        <textarea rows={3} disabled={readOnly} value={docSettings.note} onChange={e => setDoc({ note: e.target.value })} className={`${T.input} mt-0.5 !h-auto py-2`} /></label>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                        {[['solution', 'Рішення'], ['scheme', 'Схема роботи'], ['about', 'Про нас']].map(([k, label]) => (
                                            <div key={k} className="flex items-center gap-2">
                                                <Switch on={docSettings.blocks[k]} disabled={readOnly} label={label} onClick={() => setDoc({ blocks: { ...docSettings.blocks, [k]: !docSettings.blocks[k] } })} />
                                                <span className="text-[13px] font-semibold text-slate-700">{label}</span>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </Section>

                        {forLead ? (
                            <Section no={6} title="Клієнту">
                                {last && <div className="text-[13px] text-slate-600">Варіант {last.no} на {formatMoney(last.total, last.currency)} надіслано {timeText(last.sentAt)}</div>}
                                {changed.length > 0 && <ul className="text-[13px] text-slate-800">{changed.map(x => <li key={x} className="break-words">{x}</li>)}</ul>}
                                {!readOnly && (
                                    <Btn variant="accent" size="lg" className="w-full" icon={FaCheck} onClick={markSent} disabled={sending || !canSend}>
                                        {sending ? 'Записую…' : last && !changed.length ? 'Змін після надсилання немає' : `Надіслано клієнту, варіант ${(last?.no || 0) + 1}`}
                                    </Btn>
                                )}
                                <div className="flex items-start gap-1.5 text-[12.5px] text-slate-500">
                                    <Tip width={280} text="PDF відправляєте самі, як звично. Кнопка записує цей варіант в історію клієнта: далі його вже не змінити, а нові правки підуть у наступний варіант." />
                                    <span>Натисніть, коли відправили PDF</span>
                                </div>
                            </Section>
                        ) : <Section no={6} title="Угода">
                            {deal && (
                                <button type="button" onClick={() => navigate(`/project/${deal.custom_id}`)}
                                    className="w-full text-left rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 flex items-center gap-2 hover:border-emerald-300">
                                    <FaCheck size={12} className="text-emerald-600 flex-shrink-0" />
                                    <span className="min-w-0 flex-1 text-[13.5px] font-semibold text-emerald-900 break-words">СЕС-{deal.custom_id} · {deal.name}</span>
                                    <FaExternalLinkAlt size={10} className="text-emerald-600 flex-shrink-0" />
                                </button>
                            )}
                            {clientId && objects.length > 0 && (
                                <div>
                                    <div className={`${T.label} mb-1`}>Куди записати КП</div>
                                    <div className="space-y-1">
                                        {[{ custom_id: 'new' }, ...objects].map(o => {
                                            const on = String(draft.target) === String(o.custom_id);
                                            return (
                                                <button key={o.custom_id} type="button" disabled={readOnly} onClick={() => set({ target: o.custom_id })} aria-pressed={on}
                                                    className={`w-full text-left rounded-lg border px-3 py-1.5 ${on ? 'border-indigo-400 bg-indigo-50' : 'border-slate-200 bg-white hover:border-slate-300'}`}>
                                                    {o.custom_id === 'new'
                                                        ? <span className="text-[13px] font-semibold text-slate-800">Новий об'єкт</span>
                                                        : (<>
                                                            <span className="block text-[13px] font-semibold text-slate-800 break-words">{glue(o.name)}</span>
                                                            <span className="block text-[11.5px] text-slate-500"><Dots items={[`СЕС-${o.custom_id}`, getStageGroupLabel(o.workflow_stage), getObjectStatus(o.status).label, n(o.total_cost) > 0 ? formatMoney(o.total_cost, o.currency) : null]} /></span>
                                                        </>)}
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}
                            {draft.target === 'new' && (
                                <div className="space-y-2.5">
                                    <label className="block"><span className={T.label}>Назва об'єкта *</span>
                                        <input disabled={readOnly} value={draft.objectName} onChange={e => set({ objectName: e.target.value })} placeholder={defaultObjectName || 'Острог, Іваненко 6,2 кВт'} className={`${T.input} mt-1`} /></label>
                                    <label className="block"><span className={T.label}>Компанія *</span>
                                        <select disabled={readOnly} value={draft.company} onChange={e => set({ company: e.target.value })} className={`${T.select} mt-1`}>
                                            <option value="">Оберіть…</option>
                                            {COMPANY_NAMES.map(x => <option key={x} value={x}>{x}</option>)}
                                        </select></label>
                                </div>
                            )}
                            {dealError && <div className="text-[13px] font-semibold text-rose-600">{dealError}</div>}
                            {!readOnly && (
                                <Btn variant="accent" size="lg" className="w-full" icon={deal && String(draft.target) === String(deal.custom_id) ? FaSyncAlt : FaBolt} onClick={makeDeal} disabled={busy}>
                                    {busy ? 'Записую…'
                                        : draft.target === 'new' ? (draft.client?.isNew ? 'Створити клієнта й об\'єкт' : 'Створити об\'єкт')
                                            : deal && String(draft.target) === String(deal.custom_id) ? `Оновити КП в СЕС-${deal.custom_id}` : `Записати КП у СЕС-${draft.target}`}
                                </Btn>
                            )}
                        </Section>}
                        <div className="xl:hidden">
                            <Btn variant="outline" className="w-full" icon={FaEye} onClick={() => setMobileView('doc')}>Подивитися документ</Btn>
                        </div>
                    </div>

                    {/* Документ. На телефоні під час заповнення він за межами екрана, а не вимкнений: так PDF друкується з будь-якої вкладки */}
                    <div className={`min-h-0 bg-slate-200 ${mobileView === 'form' ? 'fixed left-[-10000px] top-0 w-[900px] h-[800px] xl:static xl:w-auto xl:h-auto' : ''}`}>
                        <Preview input={docInput} frameRef={frameRef} onPages={onPages} />
                    </div>
                </div>
            </div>
        </Layout>
    );
}

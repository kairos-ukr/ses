// =====================================================================
//  K-CORE · Рахунки постачальників з Excel — кілька файлів одразу
//
//  Хто, номер, дата, об'єкт і позиції читаються з файлу самі. Людина
//  відповідає лише на те, чого програма не знає: «це на складі — що?».
//  Кожну назву питаємо один раз на всі файли, відповідь запам'ятовується
//  (supplier_mappings), тож наступного разу питань менше.
//
//  «Лише ціни» — рахунок оновлює ціни закупівлі, поставки не чекаємо.
//  «Чекаємо товар» — ще й стає замовленням «у дорозі».
//  Показується на місці списку замовлень, не вікном.
// =====================================================================

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FaCheck, FaChevronDown, FaExclamationTriangle, FaFileExcel, FaPlus, FaTimes } from '../../ui/icons';

import { supabase } from '../../supabaseClient';
import { Dots, T, Btn, Picker, Segmented, Spinner, useToast, humanError, num } from '../../ui';
import { supplyTargetOptions } from '../../domain/objects';
import { nomFullName } from '../../domain/nomenclature';
import { ampsOf, findDuplicate, findSupplier, guessObject, mergeLines, suggestItems, unitKey } from '../../domain/invoice';
import { findBestNomenclatureMatch, normalizeName } from '../../utils/nameMatching';
import { readInvoiceFile, uploadInvoiceFile } from '../../utils/invoiceFiles';
import { NomenclatureModal } from '../NomenclatureModal';

const NEW = 'new';
const uah = (v) => `${new Intl.NumberFormat('uk-UA', { maximumFractionDigits: 2 }).format(Number(v) || 0)} грн`;
const dayText = (d) => (d ? new Date(`${d}T12:00:00`).toLocaleDateString('uk-UA', { day: 'numeric', month: 'long', year: 'numeric' }) : '');
const newKey = () => Math.random().toString(36).slice(2, 10);

/** «було 40 грн, +25%» — лише коли є з чим порівняти */
const priceChange = (nom, price) => {
    const was = Number(nom?.cost_price);
    if (!was || (nom.cost_currency || 'UAH') !== 'UAH') return null;
    const pct = Math.round(((price - was) / was) * 100);
    return { was, pct, odd: price > was * 2 || price < was / 2 };
};

export default function InvoiceImport({ files, onFilesTaken, dictionaries, orders, employee, priceOnlyReady, onClose, onSaved }) {
    const { suppliers, installations, nomenclatures: baseNoms, categories, systemMemory } = dictionaries;
    const toast = useToast();
    const addRef = useRef(null);
    const taken = useRef(null);         // ці файли вже читаємо

    const [docs, setDocs] = useState([]);           // { key, file, state: reading|ready|failed|saved, inv, supplier, supplierName, number, date, objectId, skip, open }
    const [answers, setAnswers] = useState({});     // назва з рахунку → { id } | { skip: true }
    const [other, setOther] = useState({});         // для якої назви відкрито вибір замість підказки
    const [extraNoms, setExtraNoms] = useState([]);
    const [create, setCreate] = useState(null);     // { key, name } — нова позиція складу
    const [waiting, setWaiting] = useState(!priceOnlyReady);
    const [saving, setSaving] = useState(false);

    useEffect(() => { if (!priceOnlyReady) setWaiting(true); }, [priceOnlyReady]);

    const patch = (key, p) => setDocs(list => list.map(d => (d.key === key ? { ...d, ...p } : d)));

    // Нові файли читаємо по одному; не прочитався один — інші йдуть далі
    useEffect(() => {
        if (!files.length || taken.current === files) return;
        taken.current = files;
        const added = files.map(file => ({ key: newKey(), file, state: 'reading' }));
        setDocs(list => [...list, ...added]);
        onFilesTaken();
        (async () => {
            for (const d of added) {
                try {
                    const inv = await readInvoiceFile(d.file);
                    const supplierId = findSupplier(inv.supplier, suppliers);
                    const dup = findDuplicate(inv, supplierId, orders);
                    patch(d.key, {
                        state: 'ready', inv, number: inv.number, date: inv.date || '', dup, skip: !!dup,
                        supplier: supplierId ?? (inv.supplier ? NEW : ''), supplierName: inv.supplier,
                        objectId: guessObject(d.file.name, installations) || '',
                    });
                } catch (e) {
                    patch(d.key, { state: 'failed', error: e.message });
                }
            }
        })();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [files]);

    const noms = useMemo(() => [...baseNoms.filter(b => !extraNoms.some(e => e.id === b.id)), ...extraNoms], [baseNoms, extraNoms]);
    const nomById = useMemo(() => new Map(noms.map(n => [n.id, n])), [noms]);
    const nomOptions = useMemo(() => noms.map(n => ({ id: n.id, label: n.fullName })), [noms]);
    const objectOptions = useMemo(() => [{ id: '', label: 'На склад, без об\'єкта' }, ...supplyTargetOptions(installations)], [installations]);

    // Кожна назва з усіх рахунків: що це на складі і чи треба спитати
    const names = useMemo(() => {
        const m = new Map();
        docs.filter(d => d.state === 'ready' && !d.skip).forEach(d => d.inv.items.forEach(it => {
            const key = normalizeName(it.name);
            if (!m.has(key)) m.set(key, { key, name: it.name, unit: it.unit, price: it.price, files: new Set() });
            m.get(key).files.add(d.key);
        }));
        m.forEach(x => {
            const hint = findBestNomenclatureMatch(x.name, noms, systemMemory);
            const nom = nomById.get(hint.id) || null;
            const sure = nom && hint.source !== 'fuzzy';
            const a1 = ampsOf(x.name), a2 = nom ? ampsOf(nom.name) : null;
            const units = nom && x.unit && nom.unit?.name && unitKey(x.unit) !== unitKey(nom.unit.name);
            // Схоже за словами, інша одиниця чи інші ампери — ціну без людини не пишемо
            x.why = !sure ? 'new' : units ? 'unit' : a1 && a2 && a1 !== a2 ? 'amps' : null;
            const near = x.why ? suggestItems(x.name, noms) : [];
            // Те, що вказували раніше, лишаємо серед варіантів; слабку схожість — лише коли кращого немає
            x.near = nom && (sure || !near.length) && !near.some(n => n.id === nom.id) ? [nom, ...near].slice(0, 3) : near;
            x.known = nom;
            const a = answers[x.key];
            x.skip = !!a?.skip;
            x.id = a?.id ?? (x.why ? null : nom.id);
            x.answered = !!a;
        });
        return m;
    }, [docs, noms, nomById, systemMemory, answers]);

    const asks = [...names.values()].filter(x => x.why || x.answered);
    const open = asks.filter(x => !x.answered);
    const linesOf = (d) => d.inv.items.map(it => ({ ...it, match: names.get(normalizeName(it.name)) }));
    const known = (l) => !!l.match?.id && !l.match.skip;
    const usable = (d) => linesOf(d).filter(known);
    const toSave = docs.filter(d => d.state === 'ready' && !d.skip);
    const savable = toSave.filter(d => d.supplier && usable(d).length);

    const answer = (key, a) => { setAnswers(s => ({ ...s, [key]: a })); setOther(s => ({ ...s, [key]: false })); };
    const undo = (key) => setAnswers(s => { const n = { ...s }; delete n[key]; return n; });

    const onCreated = (item) => {
        if (item && create) {
            const path = [];
            for (let id = item.category_id, guard = 0; id && guard < 20; guard++) {
                const cid = id;
                const c = categories.find(x => x.id === cid);
                if (!c) break;
                path.unshift(c.name); id = c.parent_id;
            }
            setExtraNoms(l => [...l.filter(n => n.id !== item.id), { ...nomById.get(item.id), ...item, fullName: nomFullName(path, item.name) }]);
            answer(create.key, { id: item.id });
        }
        setCreate(null);
    };

    /* ------------------------------ Запис ------------------------------ */

    const saveOne = async (d, supplierIds) => {
        const lines = usable(d);
        const missed = linesOf(d).filter(l => !known(l)).map(l => l.name);

        let supplierId = d.supplier;
        if (supplierId === NEW) {
            const key = normalizeName(d.supplierName);
            if (!supplierIds.has(key)) {
                const { data, error } = await supabase.from('suppliers').insert([{ name: d.supplierName, created_by: employee?.id }]).select('id').single();
                if (error) throw error;
                supplierIds.set(key, data.id);
            }
            supplierId = supplierIds.get(key);
        }

        const { data: po, error } = await supabase.from('purchase_orders').insert([{
            supplier_id: supplierId, installation_custom_id: d.objectId || null,
            // Лише ціни: рахунок закритий одразу, поставки по ньому не чекаємо
            status: waiting ? 'sent' : 'received', ...(priceOnlyReady ? { price_only: !waiting } : {}),
            currency: 'UAH', payment_form: 'cashless', invoice_number: d.number.trim() || null, invoice_date: d.date || null,
            ...(d.date ? { order_date: d.date } : {}),
            notes: missed.length ? `Не внесено з рахунку: ${missed.join('; ')}` : null,
            created_by: employee?.id, updated_by: employee?.id,
        }]).select('id, order_number').single();
        if (error) throw error;

        const { error: itemsError } = await supabase.from('purchase_order_items').insert(mergeLines(lines.map(l => ({
            purchase_order_id: po.id, nomenclature_id: l.match.id, quantity: l.quantity, unit_price: l.price,
            supplier_item_name: l.name, created_by: employee?.id,
        }))));
        if (itemsError) {
            await supabase.from('purchase_orders').delete().eq('id', po.id);      // порожнє замовлення не лишаємо
            throw itemsError;
        }

        try {
            const fileId = await uploadInvoiceFile(d.file, { objectId: d.objectId, number: d.number, date: d.date, uploadedBy: employee?.name });
            if (fileId) await supabase.from('purchase_orders').update({ invoice_file_id: fileId }).eq('id', po.id);
        } catch {
            toast(`Рахунок № ${d.number || 'б/н'} записано, але сам файл на Диск не зберігся`, 'warning');
        }
        return lines;
    };

    const remember = async (lines) => {
        const rows = new Map();
        lines.forEach(l => {
            const key = normalizeName(l.name);
            const old = systemMemory.find(m => normalizeName(m.supplier_item_name) === key);
            if (old?.nomenclature_id !== l.match.id) rows.set(key, { supplier_item_name: old?.supplier_item_name || l.name, nomenclature_id: l.match.id });
        });
        if (!rows.size) return;
        const { error } = await supabase.from('supplier_mappings').upsert([...rows.values()], { onConflict: 'supplier_item_name' });
        if (error) toast('Рахунки записано, але назви не запам\'ятались: наступного разу програма спитає знову', 'warning');
    };

    const saveAll = async () => {
        setSaving(true);
        const supplierIds = new Map();
        const done = [];
        let ok = 0;
        for (const d of savable) {
            try {
                done.push(...await saveOne(d, supplierIds));
                patch(d.key, { state: 'saved' });
                ok += 1;
            } catch (e) {
                patch(d.key, { error: humanError(e) });
            }
        }
        await remember(done);
        setSaving(false);
        if (!ok) { toast('Не записано. Причина — біля рахунку', 'error'); return; }
        toast(`Записано рахунків: ${ok}, цін: ${new Set(done.map(l => l.match.id)).size}`);
        onSaved(ok === savable.length && savable.length === docs.filter(d => d.state !== 'saved').length);
    };

    /* ------------------------------ Екран ------------------------------ */

    const reading = docs.some(d => d.state === 'reading');
    const left = docs.filter(d => d.state !== 'saved');

    return (
        <div className="flex-1 min-h-0 lg:overflow-y-auto custom-scrollbar">
            <div className="max-w-[1300px] space-y-3 pb-24">
                <div className={`${T.card} px-4 py-3 flex flex-wrap items-center gap-x-4 gap-y-3`}>
                    <h2 className="text-[16px] font-bold text-slate-900 mr-auto">Рахунки з Excel <span className="text-slate-400 tabular-nums">{left.length || ''}</span></h2>
                    <Btn icon={FaPlus} onClick={() => addRef.current?.click()} disabled={saving}>Ще файли</Btn>
                    <Btn icon={FaTimes} onClick={onClose} disabled={saving}>Закрити</Btn>
                    <input ref={addRef} type="file" multiple accept=".xlsx,.xls" className="hidden"
                        onChange={e => { const list = [...(e.target.files || [])]; e.target.value = ''; onFilesTaken(list); }} />
                    {priceOnlyReady && (
                        <div className="basis-full flex flex-wrap items-center gap-x-3 gap-y-1.5">
                            <Segmented options={[{ value: 'prices', label: 'Лише ціни' }, { value: 'wait', label: 'Чекаємо товар' }]} value={waiting ? 'wait' : 'prices'} onChange={v => setWaiting(v === 'wait')} />
                            <span className="text-[13px] text-slate-600">{waiting ? 'Ціни оновляться, а товар стане «у дорозі»: приймете, коли приїде' : 'Оновляться ціни закупівлі. На склад нічого не додається'}</span>
                        </div>
                    )}
                </div>

                {asks.length > 0 && (
                    <section className={T.card}>
                        <div className="px-5 py-3.5 border-b border-slate-200/80">
                            <h3 className="text-[16px] font-bold tracking-[-0.015em] text-slate-900">{open.length ? `Що це на складі? · ${open.length}` : 'Усі назви зрозумілі'}</h3>
                            {open.length > 0 && <p className="text-[13px] text-slate-600">Натисніть на відповідник. Програма запам'ятає його для наступних рахунків</p>}
                        </div>
                        <ul className="divide-y divide-slate-200/70">
                            {asks.map(x => {
                                const chosen = x.id && nomById.get(x.id);
                                const suggest = x.near?.length > 0 && !x.answered && !other[x.key];
                                return (
                                    <li key={x.key} className={`px-4 py-3 flex flex-col lg:flex-row lg:items-center gap-x-5 gap-y-2 ${x.answered ? 'bg-slate-50/60' : ''}`}>
                                        <div className="min-w-0 lg:w-[36%]">
                                            <div className="text-[14px] font-semibold text-slate-900 break-words">{x.name}</div>
                                            <div className="text-[12.5px] text-slate-500"><Dots items={[`${uah(x.price)} за ${x.unit || 'од.'}`, x.files.size > 1 && `у ${x.files.size} рахунках`]} /></div>
                                        </div>
                                        {x.answered ? (
                                            <div className="flex-1 min-w-0 flex items-center gap-2">
                                                <span className="min-w-0 flex-1 text-[13.5px] text-slate-700 break-words">{x.skip ? 'не вносимо' : <span className="flex items-start gap-1.5"><FaCheck size={11} className="mt-[5px] text-emerald-600 flex-shrink-0" /><span className="min-w-0">{chosen?.fullName}</span></span>}</span>
                                                <Btn variant="ghost" onClick={() => undo(x.key)}>Змінити</Btn>
                                            </div>
                                        ) : (
                                            <div className="flex-1 min-w-0 space-y-2">
                                                {suggest ? (
                                                    <>
                                                        {x.why === 'unit' && <p className="text-[12.5px] text-amber-800">Одиниці різні: у рахунку {x.unit}, на складі {x.known.unit?.name?.toLowerCase()}</p>}
                                                        {x.why === 'amps' && <p className="text-[12.5px] text-amber-800">Раніше вказували «{x.known.name}», але ампери не збігаються</p>}
                                                        <div className="flex flex-wrap gap-2">
                                                            {x.near.map(n => (
                                                                <button key={n.id} type="button" onClick={() => answer(x.key, { id: n.id })}
                                                                    className="min-h-[40px] px-3 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 hover:border-emerald-400 text-left text-[13px] font-semibold text-emerald-900 leading-snug">
                                                                    {n.name}
                                                                </button>
                                                            ))}
                                                        </div>
                                                        <div className="flex flex-wrap gap-2">
                                                            <Btn onClick={() => setOther(s => ({ ...s, [x.key]: true }))}>Інше</Btn>
                                                            <Btn variant="ghost" onClick={() => answer(x.key, { skip: true })}>Не вносити</Btn>
                                                        </div>
                                                    </>
                                                ) : (
                                                    <div className="flex flex-wrap items-center gap-2">
                                                        <Picker className="!w-auto flex-1 min-w-[170px]" options={nomOptions} value="" placeholder="Знайти на складі" autoOpen={!!other[x.key]} onCancel={() => setOther(s => ({ ...s, [x.key]: false }))} onChange={id => answer(x.key, { id })} />
                                                        <Btn icon={FaPlus} onClick={() => setCreate({ key: x.key, name: x.name })}>Нова позиція</Btn>
                                                        <Btn variant="ghost" onClick={() => answer(x.key, { skip: true })}>Не вносити</Btn>
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                    </li>
                                );
                            })}
                        </ul>
                    </section>
                )}

                {left.map(d => {
                    if (d.state !== 'ready') {
                        return (
                            <div key={d.key} className={`${T.card} px-4 py-3 flex items-center gap-3 text-[13.5px]`}>
                                {d.state === 'reading' ? <Spinner /> : <FaExclamationTriangle className="text-rose-500 flex-shrink-0" />}
                                <div className="min-w-0 flex-1"><b className="text-slate-900 break-all">{d.file.name}</b>{d.error && <div className="text-rose-700">{d.error}</div>}</div>
                                {d.state === 'failed' && <Btn variant="ghost" onClick={() => setDocs(l => l.filter(x => x.key !== d.key))}>Прибрати</Btn>}
                            </div>
                        );
                    }
                    const lines = linesOf(d);
                    const ready = usable(d).length;
                    return (
                        <section key={d.key} className={`${T.card} ${d.skip ? 'opacity-80' : ''}`}>
                            <div className="px-4 py-3 flex flex-wrap items-center gap-x-3 gap-y-1.5">
                                <FaFileExcel className="text-emerald-600 flex-shrink-0" />
                                <span className="min-w-0 text-[16px] font-bold tracking-[-0.015em] text-slate-900 break-all">{d.file.name}</span>
                                <span className="text-[16px] font-bold tracking-[-0.015em] text-slate-900 tabular-nums ml-auto">{uah(d.inv.total)}</span>
                            </div>
                            {d.dup && (
                                <div className="mx-4 mb-3 px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-[13px] text-amber-900 flex flex-wrap items-center gap-2">
                                    <span className="flex-1 min-w-[200px]">Цей рахунок уже внесено: {d.dup.order_number}, № {d.dup.invoice_number}{d.dup.invoice_date ? ` від ${dayText(d.dup.invoice_date)}` : ''}</span>
                                    <Btn onClick={() => patch(d.key, { skip: !d.skip })}>{d.skip ? 'Внести ще раз' : 'Не вносити'}</Btn>
                                </div>
                            )}
                            {!d.inv.sumOk && <p className="mx-4 mb-3 text-[13px] text-amber-800">Позиції разом дають {uah(d.inv.itemsSum)}, а в рахунку {uah(d.inv.total)}. Перевірте, чи всі рядки прочитались.</p>}
                            {d.error && <p className="mx-4 mb-3 text-[13px] font-semibold text-rose-700">Не записано: {d.error}</p>}
                            {!d.skip && (
                                <>
                                    <div className="px-4 pb-3 grid grid-cols-2 gap-3">
                                        <div className="col-span-2 md:col-span-1"><span className={`${T.label} block mb-1`}>Постачальник{d.supplier === NEW ? ', додамо нового' : ''}</span>
                                            <Picker options={[...(d.supplierName ? [{ id: NEW, label: d.supplierName }] : []), ...suppliers.map(s => ({ id: s.id, label: s.name }))]}
                                                value={d.supplier} placeholder="Хто постачальник" onChange={v => patch(d.key, { supplier: v })}
                                                onAddNew={name => patch(d.key, { supplier: NEW, supplierName: name })} /></div>
                                        <div className="col-span-2 md:col-span-1"><span className={`${T.label} block mb-1`}>Об'єкт</span>
                                            <Picker options={objectOptions} value={d.objectId} onChange={v => patch(d.key, { objectId: v })} /></div>
                                        <label><span className={`${T.label} block mb-1`}>Номер</span><input className={T.input} value={d.number} maxLength={60} onChange={e => patch(d.key, { number: e.target.value })} /></label>
                                        <label><span className={`${T.label} block mb-1`}>Дата</span><input type="date" className={T.input} value={d.date} onChange={e => patch(d.key, { date: e.target.value })} /></label>
                                    </div>
                                    <button type="button" onClick={() => patch(d.key, { open: !d.open })} aria-expanded={!!d.open}
                                        className="w-full px-4 min-h-[44px] border-t border-slate-200/80 flex items-center gap-2 text-left text-[13.5px] font-semibold text-slate-700 hover:bg-slate-50">
                                        <FaChevronDown size={10} className={`text-slate-400 transition-transform ${d.open ? 'rotate-180' : ''}`} />
                                        Позицій {lines.length}{ready < lines.length && <span className="text-amber-700">, зрозумілих {ready}</span>}
                                    </button>
                                    {d.open && (
                                        <ul className="divide-y divide-slate-200/70 border-t border-slate-200/80">
                                            {lines.map((l, i) => {
                                                const nom = l.match?.id ? nomById.get(l.match.id) : null;
                                                const ch = priceChange(nom, l.price);
                                                return (
                                                    <li key={l.name + i} className="px-4 py-2.5 flex flex-wrap items-start gap-x-4 gap-y-1">
                                                        <div className="min-w-0 flex-1 basis-[240px]">
                                                            <div className="text-[13.5px] text-slate-900 break-words">{l.name}</div>
                                                            <div className={`text-[12.5px] break-words ${nom ? 'text-slate-500' : l.match?.skip ? 'text-slate-400' : 'text-amber-700'}`}>{nom ? nom.fullName : l.match?.skip ? 'не вносимо' : 'ще не вказано, що це на складі'}</div>
                                                        </div>
                                                        <div className="text-right text-[13.5px] tabular-nums text-slate-900 ml-auto">
                                                            {num(l.quantity)} {l.unit} × {uah(l.price)}
                                                            {ch && ch.pct !== 0 && <div className={`text-[12.5px] ${ch.odd ? 'font-semibold text-rose-700' : 'text-slate-500'}`}>було {uah(ch.was)}, {ch.pct > 0 ? '+' : ''}{ch.pct}%{ch.odd ? ', перевірте' : ''}</div>}
                                                        </div>
                                                    </li>
                                                );
                                            })}
                                        </ul>
                                    )}
                                </>
                            )}
                        </section>
                    );
                })}

                {toSave.length > 0 && (
                    <div className="sticky bottom-0 bg-white border border-slate-200 rounded-xl shadow-lg px-4 py-3 flex flex-wrap items-center gap-3">
                        <span className="flex-1 min-w-[180px] text-[13.5px] text-slate-600">
                            {open.length ? `Без відповіді назв: ${open.length}. Їх у рахунок не внесемо` : toSave.some(d => !d.supplier) ? 'Вкажіть постачальника' : savable.length < toSave.length ? 'Рахунок без жодної назви не запишемо' : 'Усе готово'}
                        </span>
                        <Btn variant="accent" icon={FaCheck} disabled={saving || reading || !savable.length} onClick={saveAll}>{saving ? 'Записую…' : savable.length > 1 ? `Записати рахунки · ${savable.length}` : 'Записати рахунок'}</Btn>
                    </div>
                )}
            </div>

            <NomenclatureModal isOpen={!!create} onClose={() => setCreate(null)} onSuccess={onCreated} onPickExisting={onCreated} initialName={create?.name || ''} />
        </div>
    );
}

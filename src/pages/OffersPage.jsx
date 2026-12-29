// =====================================================================
//  K-CORE · «Комерційні пропозиції» — список
//
//  Усі КП компанії: номер, клієнт, станція, сума, чи вже є угода.
//  «Нова КП» — форма OfferEditor. Тут же «Ціни робіт»: база + ставка
//  за кВт для монтажу, конструкції, захисту й логістики, ціна кабелю.
// =====================================================================

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FaCheck, FaFileInvoiceDollar, FaPlus, FaSlidersH, FaTrash } from '../ui/icons';

import Layout from '../Layout';
import { useAuth } from '../AuthProvider';
import { T, Btn, Chip, IconBtn, SearchInput, Skeleton, EmptyState, useToast, useConfirm, humanError } from '../ui';
import { formatMoney } from '../domain/objects';
import { WORKS, fromLegacy, inCurrency, mergeRules, n, paramsOf, ruleAmount, totalsOf, clientName, isOwnOffer } from '../domain/kp';
import { deleteOffer, listOffers, loadRate, loadRules, saveRules } from './offers/kpApi';

const fmtDate = (ts) => (ts ? new Date(ts).toLocaleDateString('uk-UA', { day: '2-digit', month: '2-digit', year: '2-digit' }) : '—');

function RulesPanel({ rules, onSaved, onClose, canEdit }) {
    const auth = useAuth();
    const toast = useToast();
    const [f, setF] = useState(rules);
    const [busy, setBusy] = useState(false);
    const setRule = (k, field, v) => setF(x => ({ ...x, [k]: { ...x[k], [field]: v } }));
    const clean = () => {
        const out = mergeRules(null);
        WORKS.forEach(({ key }) => { out[key] = { base: n(f[key].base), perKw: n(f[key].perKw) }; });
        out.dc = n(f.dc); out.ac = n(f.ac); out.round = n(f.round) || 1;
        return out;
    };
    const save = async () => {
        setBusy(true);
        try {
            const v = clean();
            await saveRules(v, auth.employee?.id);
            toast('Ціни робіт збережено. Вже створені КП не змінюються', 'success');
            onSaved(v);
        } catch (e) { toast(humanError(e), 'error'); } finally { setBusy(false); }
    };
    const preview = clean();
    return (
        <section className={`${T.card} p-3.5 space-y-2`}>
            <h2 className="text-[16px] font-bold tracking-[-0.015em] text-slate-900">Ціни робіт, $</h2>
            <div className="hidden sm:grid grid-cols-[minmax(0,1fr)_100px_100px_190px] gap-2 text-[11.5px] font-semibold text-slate-500 px-0.5">
                <span /><span>База</span><span>За 1 кВт</span><span>Приклад</span>
            </div>
            {WORKS.map(({ key, label }) => (
                <div key={key} className="grid grid-cols-2 sm:grid-cols-[minmax(0,1fr)_100px_100px_190px] gap-2 items-center">
                    <span className="col-span-2 sm:col-span-1 text-[13px] font-semibold text-slate-800">{label}</span>
                    <input aria-label={`${label}: база`} inputMode="decimal" disabled={!canEdit} value={f[key].base} onChange={e => setRule(key, 'base', e.target.value)} className={`${T.input} tabular-nums`} />
                    <input aria-label={`${label}: за 1 кВт`} inputMode="decimal" disabled={!canEdit} value={f[key].perKw} onChange={e => setRule(key, 'perKw', e.target.value)} className={`${T.input} tabular-nums`} />
                    <span className="col-span-2 sm:col-span-1 text-[12px] text-slate-500 tabular-nums">6 кВт: ${ruleAmount(preview, key, 6)} · 12 кВт: ${ruleAmount(preview, key, 12)}</span>
                </div>
            ))}
            <div className="grid grid-cols-3 gap-2 pt-1">
                <label className="block"><span className={T.label}>Кабель DC, $/м</span><input inputMode="decimal" disabled={!canEdit} value={f.dc} onChange={e => setF(x => ({ ...x, dc: e.target.value }))} className={`${T.input} mt-1 tabular-nums`} /></label>
                <label className="block"><span className={T.label}>Кабель AC, $/м</span><input inputMode="decimal" disabled={!canEdit} value={f.ac} onChange={e => setF(x => ({ ...x, ac: e.target.value }))} className={`${T.input} mt-1 tabular-nums`} /></label>
                <label className="block"><span className={T.label}>Округлення, $</span><input inputMode="decimal" disabled={!canEdit} value={f.round} onChange={e => setF(x => ({ ...x, round: e.target.value }))} className={`${T.input} mt-1 tabular-nums`} /></label>
            </div>
            <div className="flex gap-2 pt-1">
                {canEdit && <Btn variant="accent" icon={FaCheck} onClick={save} disabled={busy}>{busy ? 'Зберігаю…' : 'Зберегти'}</Btn>}
                <Btn variant="ghost" onClick={onClose}>Закрити</Btn>
            </div>
        </section>
    );
}

const COLS = 'lg:grid-cols-[96px_minmax(0,1.5fr)_90px_minmax(0,1fr)_120px_110px_36px]';

export default function OffersPage() {
    const auth = useAuth();
    const navigate = useNavigate();
    const toast = useToast();
    const confirm = useConfirm();
    const canAdd = auth.can('offers', 'add');
    const canEdit = auth.can('offers', 'edit');
    const canDelete = auth.can('offers', 'delete');
    const seesAll = auth.canAll('offers');      // Доступи → «Комерційні пропозиції»: усі чи лише свої
    const me = auth.employee;
    const [rows, setRows] = useState(null);
    const [rules, setRules] = useState(null);
    const [rate, setRate] = useState(null);
    const [q, setQ] = useState('');
    const [showRules, setShowRules] = useState(false);

    const load = useCallback(async () => {
        try {
            const [list, r, usd] = await Promise.all([listOffers(), loadRules(), loadRate()]);
            setRules(r); setRate(usd); setRows(list);
        } catch (e) { toast(humanError(e), 'error'); setRows([]); }
    }, [toast]);
    useEffect(() => { load(); }, [load]);

    const view = useMemo(() => (rows || []).filter(rec => seesAll || isOwnOffer(rec, me)).map((rec) => {
        const draft = rec.draft || (rules ? fromLegacy(rec, { rules, rate }) : null);
        if (!draft) return null;
        const t = totalsOf(draft), par = paramsOf(draft);
        return {
            rec, client: clientName(draft.client), place: draft.client?.populated_place || '', kw: par.pvKw || par.invKw,
            total: formatMoney(Math.round(inCurrency(t.total, draft)), draft.currency), manager: draft.manager?.name || '',
        };
    }).filter(Boolean).filter(x => {
        const s = q.trim().toLowerCase();
        return !s || [x.rec.number, x.rec.data?.number, x.client, x.place, x.rec.deal?.custom_id].some(v => String(v ?? '').toLowerCase().includes(s));
    }), [rows, rules, rate, q, seesAll, me]);

    const remove = async (e, x) => {
        e.stopPropagation();
        const no = x.rec.number || x.rec.data?.number || 'КП';
        const ok = await confirm({ title: `Видалити ${no}?`, message: x.rec.deal ? `Угода СЕС-${x.rec.deal.custom_id} лишиться, зникне лише цей документ.` : 'Документ зникне для всіх.', confirmLabel: 'Видалити' });
        if (!ok) return;
        try { await deleteOffer(x.rec.id); setRows(list => list.filter(r => r.id !== x.rec.id)); toast('КП видалено'); }
        catch (er) { toast(humanError(er), 'error'); }
    };

    return (
        <Layout>
            <div className="max-w-[1300px] mx-auto p-3 sm:px-7 sm:py-6 space-y-4 pb-24">
                <div className="flex flex-wrap items-center gap-2">
                    <h1 className="text-[24px] sm:text-[27px] leading-tight font-bold text-slate-900 tracking-[-0.03em] mr-auto">Комерційні пропозиції</h1>
                    <Btn icon={FaSlidersH} variant="outline" onClick={() => setShowRules(v => !v)}>Ціни робіт</Btn>
                    {canAdd && <Btn icon={FaPlus} variant="accent" onClick={() => navigate('/offers/new')}>Нова КП</Btn>}
                </div>

                {showRules && rules && <RulesPanel rules={rules} canEdit={canEdit} onClose={() => setShowRules(false)} onSaved={(v) => { setRules(v); setShowRules(false); }} />}

                <SearchInput value={q} onChange={setQ} placeholder="Номер, клієнт, місто або СЕС" className="max-w-md" />

                {rows === null ? <div className={T.card}><Skeleton rows={5} /></div> : view.length === 0 ? (
                    <div className={T.card}>
                        <EmptyState icon={FaFileInvoiceDollar} title={rows.length ? 'Нічого не знайдено' : 'КП ще немає'}>
                            {!rows.length && canAdd && <Btn icon={FaPlus} variant="accent" onClick={() => navigate('/offers/new')}>Нова КП</Btn>}
                        </EmptyState>
                    </div>
                ) : (
                    <div className={`${T.card} overflow-hidden`}>
                        <div aria-hidden="true" className={`${T.head} hidden lg:grid ${COLS} gap-x-4`}>
                            <span>Номер</span><span>Клієнт</span><span>Станція</span><span>Менеджер</span><span>Стан</span><span className="text-right">Вартість</span><span />
                        </div>
                        <div className="divide-y divide-slate-200/70">
                        {view.map((x) => (
                            <div key={x.rec.id} role="link" tabIndex={0} onClick={() => navigate(`/offers/${x.rec.id}`)}
                                onKeyDown={e => { if (e.key === 'Enter') navigate(`/offers/${x.rec.id}`); }}
                                className={`group px-4 lg:px-5 py-3 grid grid-cols-[minmax(0,1fr)_auto] ${COLS} gap-x-4 gap-y-1 items-center cursor-pointer hover:bg-[#fafbff]`}>
                                <span className="order-3 lg:order-none text-[12.5px] lg:text-[13.5px] leading-snug tabular-nums">
                                    <span className="font-semibold text-slate-800">{x.rec.number || x.rec.data?.number || '—'}</span>
                                    <span className="ml-2 lg:ml-0 lg:block lg:text-[12px] text-slate-500">{fmtDate(x.rec.updatedAt)}</span>
                                </span>
                                <span className="order-1 lg:order-none min-w-0">
                                    <span className="block text-[14px] font-semibold text-slate-900 break-words group-hover:text-indigo-700">{x.client || 'Клієнта не обрано'}</span>
                                    {x.place && <span className="block text-[12.5px] text-slate-500 break-words">{x.place}</span>}
                                </span>
                                <span className={`order-5 lg:order-none text-[13px] text-slate-700 tabular-nums ${x.kw ? '' : 'hidden lg:block'}`}>{x.kw ? `${String(x.kw).replace('.', ',')} кВт` : <span className="text-slate-300">—</span>}</span>
                                <span className={`order-6 lg:order-none justify-self-end lg:justify-self-auto text-right lg:text-left text-[13px] text-slate-700 break-words ${x.manager ? '' : 'hidden lg:block'}`}>{x.manager || <span className="text-slate-300">—</span>}</span>
                                <span className="order-4 lg:order-none justify-self-end lg:justify-self-auto">
                                    {x.rec.deal ? <Chip tone="ok">СЕС-{x.rec.deal.custom_id}</Chip> : x.rec.leadId ? <Chip tone="accent">з ліда</Chip> : <Chip>чернетка</Chip>}
                                </span>
                                <b className="order-2 lg:order-none text-[14px] font-semibold tabular-nums text-slate-900 text-right whitespace-nowrap">{x.total}</b>
                                <span className="order-7 lg:order-none col-span-2 lg:col-span-1 justify-self-end">
                                    {canDelete && <IconBtn icon={FaTrash} label="Видалити КП" className="hover:!text-rose-600" onClick={(e) => remove(e, x)} />}
                                </span>
                            </div>
                        ))}
                        </div>
                    </div>
                )}
            </div>
        </Layout>
    );
}

// =====================================================================
//  K-CORE · Закупівлі · «Що докупити»
//
//  Від товару: скільки не вистачає, на які об'єкти і до якого дня.
//  Те, що є на складі чи вже їде, сюди не потрапляє, а вільний товар
//  не рахується двічі (domain/supply). Типово — лише ті, хто їде або в
//  роботі; «Запуск», «До погодження» й «Призупинені» вмикаються окремо.
//   • «Замовлено» — позначка під кожен об'єкт: далі позиція «в дорозі»;
//   • «Замовлення постачальнику» — документ з вибраними позиціями.
//  Сама програма нічого не замовляє — лише показує.
//  «Уже видали схоже» — на об'єкт пішла інша позиція того ж розділу:
//  спершу перевірити, чи справді треба докуповувати.
// =====================================================================

import React, { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { FaShoppingCart, FaCheck, FaChevronDown, FaFileInvoiceDollar, FaTimes, FaUndo } from '../../ui/icons';

import { supabase } from '../../supabaseClient';
import { useAuth } from '../../AuthProvider';
import { Dots, T, Btn, Chip, EmptyState, Skeleton, useToast, humanError, num } from '../../ui';
import { PHASES, buyList, orderedQty, r3, tripLabel, phaseInfo } from '../../domain/supply';
import { LoadError, SimilarNote, posWord, objWord } from './parts';

const GROUPS = PHASES.filter(p => p.key !== 'closed');
const chip = (on) => `h-10 px-3 rounded-lg border text-[13px] font-semibold whitespace-nowrap flex-shrink-0 inline-flex items-center gap-1.5
    ${on ? 'bg-indigo-50 border-indigo-200 text-indigo-700' : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'}`;

export default function BuyPage({ supply, loading, error, reload, search = '', onOrder }) {
    const { can, employee } = useAuth();
    const toast = useToast();
    const navigate = useNavigate();
    const [params, setParams] = useSearchParams();
    const onlyObj = Number(params.get('obj')) || null;
    const [phases, setPhases] = useState(['trip', 'work']);
    const [view, setView] = useState('buy');           // buy — ще не замовлено; way — замовлено
    const [picked, setPicked] = useState(() => new Set());
    const [open, setOpen] = useState(null);
    const [ask, setAsk] = useState(false);             // підтвердження «Замовлено» — на місці
    const [busy, setBusy] = useState(false);

    const canAct = can('provisioning', 'edit') || can('purchases', 'add');
    const canOrder = can('purchases', 'add');

    const all = useMemo(() => {
        if (!supply) return [];
        const list = buyList(supply, onlyObj ? GROUPS.map(p => p.key) : phases);
        if (!onlyObj) return list;
        return list.map(it => {
            const objects = it.objects.filter(o => o.id === onlyObj);
            return { ...it, objects, buy: r3(objects.reduce((s, o) => s + o.buy, 0)), way: r3(objects.reduce((s, o) => s + o.way, 0)) };
        }).filter(it => it.objects.length);
    }, [supply, phases, onlyObj]);

    const rows = useMemo(() => {
        const q = search.trim().toLowerCase();
        return all.filter(it => (view === 'buy' ? it.buy > 0 : it.way > 0)
            && (!q || it.name.toLowerCase().includes(q) || it.sku.toLowerCase().includes(q) || it.objects.some(o => o.name.toLowerCase().includes(q) || String(o.id).includes(q))));
    }, [all, view, search]);

    const groupCount = useMemo(() => Object.fromEntries(GROUPS.map(p => [p.key, supply ? buyList(supply, [p.key]).filter(i => i.buy > 0).length : 0])), [supply]);
    const chosen = rows.filter(r => picked.has(r.nomId));
    const object = onlyObj ? supply?.byId.get(onlyObj) : null;

    const toggle = (id) => { setAsk(false); setPicked(s => { const x = new Set(s); if (x.has(id)) x.delete(id); else x.add(id); return x; }); };
    const allOn = rows.length > 0 && rows.every(r => picked.has(r.nomId));

    /** Позначити «Замовлено» під кожен об'єкт, якому цього бракує */
    const markOrdered = async () => {
        const upd = [], ins = [];
        chosen.forEach(it => it.objects.filter(o => o.buy > 0).forEach(o => {
            const mine = o.requests.filter(r => r.status === 'requested');
            const quantity = orderedQty(o);
            if (mine.length) upd.push({ id: mine[0].id, quantity });
            else ins.push({ installation_custom_id: o.id, nomenclature_id: it.nomId, quantity, status: 'ordered', requested_by: employee?.id ?? null, note: null });
        }));
        setBusy(true);
        try {
            for (const u of upd) {
                // eslint-disable-next-line no-await-in-loop
                const { error: e } = await supabase.from('procurement_requests')
                    .update({ status: 'ordered', quantity: u.quantity, resolved_by: employee?.id ?? null, updated_at: new Date().toISOString() }).eq('id', u.id);
                if (e) throw e;
            }
            if (ins.length) {
                const { error: e } = await supabase.from('procurement_requests').insert(ins);
                if (e) throw e;
            }
            toast(`Позначено «Замовлено»: ${chosen.length} ${posWord(chosen.length)}`, 'success');
            setPicked(new Set());
        } catch (e) { toast(humanError(e), 'error'); } finally { setBusy(false); setAsk(false); reload(); }
    };

    /** Помилились або постачання зірвалось — повернути в «докупити» */
    const unmark = async (o) => {
        const ids = o.requests.filter(r => r.status === 'ordered').map(r => r.id);
        setBusy(true);
        const { error: e } = await supabase.from('procurement_requests').update({ status: 'requested', updated_at: new Date().toISOString() }).in('id', ids);
        setBusy(false);
        if (e) { toast(humanError(e), 'error'); return; }
        toast('Повернуто в «Ще не замовлено»', 'info');
        reload();
    };

    if (error && !supply) return <LoadError error={error} onRetry={reload} />;

    return (
        <div className="max-w-[1300px] w-full space-y-3 pb-20">
            {object ? (
                <div className={`${T.card} px-3.5 py-2.5 flex items-center gap-2`}>
                    <span className="text-[13.5px] text-slate-700 min-w-0 flex-1 break-words">Лише для: <b>{object.name}</b> <span className="text-slate-500">СЕС-{object.id}</span></span>
                    <Btn size="sm" icon={FaTimes} onClick={() => setParams(p => { const x = new URLSearchParams(p); x.delete('obj'); return x; }, { replace: true })}>Усі об'єкти</Btn>
                </div>
            ) : (
                <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Для яких об'єктів рахувати">
                    {GROUPS.map(p => {
                        const on = phases.includes(p.key);
                        return (
                            <button key={p.key} type="button" aria-pressed={on} title={p.hint} className={chip(on)}
                                onClick={() => setPhases(s => (on ? s.filter(k => k !== p.key) : [...s, p.key]))}>
                                {on && <FaCheck size={10} />} {p.label} <span className={on ? 'opacity-70' : 'text-slate-400'}>{groupCount[p.key]}</span>
                            </button>
                        );
                    })}
                </div>
            )}

            <div className="flex gap-4 border-b border-slate-200">
                {[['buy', 'Ще не замовлено'], ['way', 'Замовлено, чекаємо']].map(([k, label]) => (
                    <button key={k} type="button" onClick={() => { setView(k); setPicked(new Set()); setAsk(false); }} aria-pressed={view === k}
                        className={`h-10 text-[13.5px] font-semibold border-b-2 -mb-px ${view === k ? 'border-indigo-600 text-indigo-700' : 'border-transparent text-slate-500 hover:text-slate-800'}`}>
                        {label} <span className="tabular-nums opacity-70">{all.filter(i => (k === 'buy' ? i.buy > 0 : i.way > 0)).length}</span>
                    </button>
                ))}
            </div>

            <div className={`${T.card} overflow-hidden`}>
                {loading ? <Skeleton rows={7} /> : rows.length === 0 ? (
                    <EmptyState icon={FaShoppingCart} title={view === 'buy' ? 'Докуповувати нічого' : 'Замовленого немає'}
                        hint={view === 'buy' ? 'За специфікаціями цих об\'єктів усе є або вже замовлено.' : 'Позначте позиції «Замовлено» — вони з\'являться тут.'} />
                ) : (<>
                    {view === 'buy' && canAct && (
                        <label className="px-3.5 h-11 flex items-center gap-3 border-b border-slate-200/80 bg-slate-50 text-[13px] font-semibold text-slate-600 cursor-pointer">
                            <input type="checkbox" className="w-5 h-5 accent-indigo-600" checked={allOn}
                                onChange={() => { setAsk(false); setPicked(allOn ? new Set() : new Set(rows.map(r => r.nomId))); }} />
                            Вибрати все
                        </label>
                    )}
                    <ul className="divide-y divide-slate-200/70">
                        {rows.map(it => {
                            const isOpen = open === it.nomId;
                            const list = it.objects.filter(o => (view === 'buy' ? o.buy > 0 : o.way > 0));
                            const value = view === 'buy' ? it.buy : it.way;
                            return (
                                <li key={it.nomId} className={picked.has(it.nomId) ? 'bg-indigo-50/40' : ''}>
                                    <div className="px-3.5 py-2.5 flex items-start gap-3">
                                        {view === 'buy' && canAct && (
                                            <input type="checkbox" className="w-5 h-5 mt-0.5 accent-indigo-600 flex-shrink-0" checked={picked.has(it.nomId)} onChange={() => toggle(it.nomId)} aria-label={it.name} />
                                        )}
                                        <button type="button" onClick={() => setOpen(isOpen ? null : it.nomId)} aria-expanded={isOpen} className="min-w-0 flex-1 text-left flex items-start gap-3">
                                            <span className="min-w-0 flex-1">
                                                <span className="block text-[13.5px] font-semibold text-slate-900 leading-snug break-words">{it.name}</span>
                                                <span className="block text-[12.5px] text-slate-500 mt-0.5 break-words">
                                                    <Dots items={[list.length === 1 ? `СЕС-${list[0].id} ${list[0].name}` : `${list.length} ${objWord(list.length)}`, it.free > 0 && `на складі ${num(it.free)}, на всіх не вистачає`]} />
                                                </span>
                                                <span className="flex flex-wrap gap-1.5 mt-1 empty:hidden">
                                                    {it.firstTrip && <Chip tone="accent">потрібно {tripLabel(it.firstTrip, supply.today)}</Chip>}
                                                    {it.asked && view === 'buy' && <Chip tone="info">просять закупити</Chip>}
                                                    {it.doubt > 0 && view === 'buy' && <Chip tone="warn">перевірте: видали схоже</Chip>}
                                                    {list.every(o => o.source === 'offer') && <Chip tone="neutral" icon={FaFileInvoiceDollar}>лише з КП</Chip>}
                                                </span>
                                            </span>
                                            <span className="text-right flex-shrink-0">
                                                <b className={`text-[16px] tabular-nums ${view === 'buy' ? 'text-rose-700' : 'text-sky-700'}`}>{num(value)}</b>
                                                <span className="text-[12px] text-slate-500"> {it.unit}</span>
                                            </span>
                                            <FaChevronDown size={10} className={`mt-2 text-slate-400 flex-shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                                        </button>
                                    </div>
                                    {isOpen && (
                                        <ul className="mx-3.5 mb-3 rounded-lg border border-slate-200 divide-y divide-slate-200/70 bg-white">
                                            {list.map(o => (
                                                <li key={`${o.id}:${o.source}`} className="px-3 py-2 flex flex-wrap items-start gap-x-3 gap-y-1">
                                                    <div className="min-w-0 flex-1 basis-[200px]">
                                                        <button type="button" onClick={() => navigate(`/provisioning?obj=${o.id}`)} className="text-[13px] font-semibold text-indigo-700 hover:underline text-left break-words">{o.name}</button>
                                                        <div className="text-[12px] text-slate-500 break-words">
                                                            <Dots items={[`СЕС-${o.id}`, o.phase === 'trip' ? `їдуть ${tripLabel(o.visit.date, supply.today)}` : phaseInfo(o.phase).label.toLowerCase(), o.source === 'offer' ? 'з КП, ще не у специфікації' : `треба ${num(o.need)}${o.issued > 0 ? `, видано ${num(o.issued)}` : ''}${o.reserved > 0 ? `, у резерві ${num(o.reserved)}` : ''}${o.stock > 0 ? `, є ${num(o.stock)}` : ''}`]} />
                                                        </div>
                                                        {o.requests.filter(r => r.note).map(r => <div key={r.id} className="text-[12px] text-slate-600 break-words">«{r.note}»</div>)}
                                                        <SimilarNote list={o.similar} />
                                                    </div>
                                                    <b className="text-[13.5px] tabular-nums text-slate-900 whitespace-nowrap">{num(view === 'buy' ? o.buy : o.way)} {it.unit}</b>
                                                    {view === 'way' && canAct && o.requests.some(r => r.status === 'ordered') && (
                                                        <Btn size="sm" variant="ghost" icon={FaUndo} disabled={busy} onClick={() => unmark(o)}>Не замовлено</Btn>
                                                    )}
                                                </li>
                                            ))}
                                        </ul>
                                    )}
                                </li>
                            );
                        })}
                    </ul>
                </>)}
            </div>

            {view === 'buy' && chosen.length > 0 && (
                <div className="sticky bottom-2 z-20 rounded-xl border border-slate-200 bg-white shadow-lg px-3.5 py-2.5 flex flex-wrap items-center gap-2">
                    {ask ? (<>
                        <span className="text-[13px] font-semibold text-slate-800 mr-auto">Позначити {chosen.length} {posWord(chosen.length)} як замовлені?</span>
                        <Btn variant="ghost" onClick={() => setAsk(false)} disabled={busy}>Ні</Btn>
                        <Btn variant="accent" icon={FaCheck} onClick={markOrdered} disabled={busy}>{busy ? 'Записуємо…' : 'Так, замовлено'}</Btn>
                    </>) : (<>
                        <span className="text-[13px] font-semibold text-slate-800 mr-auto">Вибрано {chosen.length} {posWord(chosen.length)}</span>
                        {canOrder && onOrder && <Btn icon={FaFileInvoiceDollar} onClick={() => onOrder(chosen.map(it => ({ nomenclature_id: it.nomId, quantity: it.buy })))}>Замовлення постачальнику</Btn>}
                        <Btn variant="accent" icon={FaCheck} onClick={() => setAsk(true)}>Замовлено</Btn>
                    </>)}
                </div>
            )}
        </div>
    );
}

// =====================================================================
//  K-CORE · «Працівники → Ставки» (право «Виплати працівникам»)
//
//  Ставка за день діє з вказаного дня, доки не почнеться наступна.
//  Підвищили — вносимо нову з датою; дні до неї лишаються за старою.
//  Звідси беруть ставку «Виплати» і вартість робіт на об'єкті
//  (v_object_labour_cost). Правила — domain/rates.js.
//
//  «Внести кільком» — одна дата й суми для всіх одразу, без відкривання
//  кожного. ?p=<id> — одразу відкрита людина (сюди ведуть «Виплати»).
// =====================================================================

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { FaCheck, FaChevronDown, FaPen, FaPlus, FaTimes, FaTrash, FaUsers } from '../ui/icons';

import { supabase } from '../supabaseClient';
import { useAuth } from '../AuthProvider';
import { Dots, T, Btn, IconBtn, Skeleton, Tip, useConfirm, useToast, humanError } from '../ui';
import { inSchedule } from '../domain/access';
import { isoDay, rangeText } from '../domain/period';
import { currentRate, rateHistory, wageOf } from '../domain/rates';
import { deleteRate, loadRates, saveRates, updateRate } from '../utils/ratesData';
import { loadWorkDays } from '../utils/scheduleData';
import { getSetting, saveSetting } from '../utils/settings';
import { numOf, uah } from './fleet/fleetData';
import { Amount, days } from './payroll/PersonPay';

const COLS = 'sm:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1.4fr)_14px]';
const digits = (v) => v.replace(/[^\d.,]/g, '');
const nextMonth = (today) => { const [y, m] = today.split('-').map(Number); return isoDay(new Date(y, m, 1, 12)); };
const day = (d, today) => rangeText(d, d, today);

/** Сума + «з якого дня» + кнопки: і для нової ставки, і для виправлення */
function RateForm({ initial, days: worked, history, today, onSave, onCancel, saveLabel }) {
    const [amount, setAmount] = useState(initial.day_rate == null ? '' : String(Number(initial.day_rate)));
    const [from, setFrom] = useState(initial.date_from);
    const [busy, setBusy] = useState(false);
    const ready = amount.trim() !== '' && !!from && !busy;
    const same = history.find(r => r.date_from === from && r.id !== initial.id);
    // Скільки вже відпрацьованих днів перейде на цю ставку
    const until = history.filter(r => r.date_from > from && r.id !== initial.id).map(r => r.date_from).sort()[0];
    const past = worked ? worked.filter(d => d >= from && (!until || d < until)).length : 0;
    const save = async () => { if (!ready) return; setBusy(true); const ok = await onSave({ day_rate: numOf(amount), date_from: from }); setBusy(false); if (ok) onCancel?.(); };
    return (
        <div onKeyDown={e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') save(); if (e.key === 'Escape') onCancel?.(); }}>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-[13.5px] text-slate-700">
                <label className="inline-flex items-center gap-2"><input autoFocus inputMode="decimal" value={amount} aria-label="Ставка за день" placeholder="сума" onChange={e => setAmount(digits(e.target.value))} className={`${T.input} !w-24 text-right tabular-nums`} /> ₴ за день</label>
                <label className="inline-flex items-center gap-2">з <input type="date" value={from} aria-label="З якого дня діє" onChange={e => e.target.value && setFrom(e.target.value)} className={`${T.input} !w-auto tabular-nums`} /></label>
                <Btn variant="accent" icon={FaCheck} disabled={!ready} onClick={save}>{busy ? 'Записую…' : saveLabel}</Btn>
                <Btn variant="ghost" onClick={onCancel}>Скасувати</Btn>
            </div>
            {(same || (from <= today && past > 0)) && (
                <p className="mt-2 text-[13px] text-slate-600">{[same && `Замінить ставку ${uah(same.day_rate)} з того самого дня.`, past > 0 && `За нею порахуються вже відпрацьовані: ${days(past)}.`].filter(Boolean).join(' ')}</p>
            )}
        </div>
    );
}

function Person({ x, list, today, canEdit, nameOf, act }) {
    const [worked, setWorked] = useState(null);
    const [form, setForm] = useState(null);         // 'new' | id ставки, яку виправляють
    useEffect(() => { let on = true; loadWorkDays(x.custom_id, today).then(d => { if (on) setWorked(d); }).catch(() => { if (on) setWorked([]); }); return () => { on = false; }; }, [x.custom_id, today]);

    const history = rateHistory(list);
    const first = history[history.length - 1]?.date_from;
    const before = worked && first ? worked.filter(d => d < first).length : 0;
    return (
        <div className="bg-slate-50 border-t border-slate-200 px-4 sm:px-5 py-2">
            <ul className="divide-y divide-slate-200">
                {history.map(r => {
                    const mine = (worked || []).filter(d => d >= r.date_from && (!r.to || d <= r.to));
                    if (form === r.id && r.id != null) return <li key={r.id} className="py-3"><RateForm initial={r} days={worked} history={list} today={today} saveLabel="Зберегти" onCancel={() => setForm(null)} onSave={(p) => act.update(x, r, p)} /></li>;
                    return (
                        <li key={r.id ?? r.date_from} className="py-2.5 flex items-start gap-x-3">
                            <div className="min-w-0 flex-1">
                                <div className="text-[14.5px] text-slate-900 break-words"><b className="tabular-nums">{uah(r.day_rate)}</b> {r.id == null ? 'на всі дні' : r.to ? rangeText(r.date_from, r.to, today) : `з ${day(r.date_from, today)}`}</div>
                                <div className="text-[13px] text-slate-600 break-words"><Dots items={[
                                    r.date_from > today ? 'ще не почалась' : worked && (mine.length ? `${days(mine.length)}, ${uah(wageOf(mine, list).sum)}` : 'робочих днів не було'),
                                    nameOf(r.saved_by) && `записано: ${nameOf(r.saved_by)}`,
                                ]} /></div>
                            </div>
                            {canEdit && r.id != null && <span className="flex -mr-2">
                                <IconBtn icon={FaPen} label="Виправити" onClick={() => setForm(r.id)} />
                                <IconBtn icon={FaTrash} label="Прибрати ставку" className="hover:!text-rose-600" onClick={() => act.remove(x, r)} />
                            </span>}
                        </li>
                    );
                })}
                {before > 0 && <li className="py-2.5 text-[13.5px] text-slate-600">До {day(first, today)} ставки не було: {days(before)}</li>}
                {!history.length && worked && <li className="py-2.5 text-[13.5px] text-slate-600">Ставки ще не вносили{worked.length ? `, відпрацьовано ${days(worked.length)}` : ''}</li>}
                {canEdit && (
                    <li className="py-3">
                        {form === 'new' ? <RateForm initial={{ day_rate: null, date_from: today }} days={worked} history={list} today={today} saveLabel="Записати" onCancel={() => setForm(null)} onSave={(p) => act.add(x, p)} />
                            : <Btn icon={FaPlus} onClick={() => setForm('new')}>Нова ставка</Btn>}
                    </li>
                )}
            </ul>
        </div>
    );
}

export default function RatesPage() {
    const auth = useAuth();
    const toast = useToast();
    const confirm = useConfirm();
    const me = auth.employee;
    const canPay = auth.can('payroll', 'edit') || auth.can('payroll', 'add');
    const today = isoDay();
    const [params, setParams] = useSearchParams();
    const open = Number(params.get('p')) || null;
    const setOpen = (id) => setParams(prev => { const p = new URLSearchParams(prev); if (id) p.set('p', id); else p.delete('p'); return p; }, { replace: true });

    const [data, setData] = useState(null);
    const [cfg, setCfg] = useState({ perDiem: null, kmRate: null });
    const [rest, setRest] = useState(false);
    const [bulk, setBulk] = useState(null);         // { from, sums: { id: '1200' } }
    const [busy, setBusy] = useState(false);

    const load = useCallback(async () => {
        try {
            const [emps, rates, pd, kr] = await Promise.all([
                supabase.from('employees').select('id, custom_id, name, role, in_schedule, employment_type, hidden_from_list, access_blocked_at').order('name'),
                loadRates(), getSetting('per_diem', { fresh: true }), getSetting('km_rate', { fresh: true }),
            ]);
            if (emps.error) throw emps.error;
            setCfg({ perDiem: pd?.amount ?? null, kmRate: kr?.rate ?? null });
            setData({ people: emps.data || [], ...rates });
        } catch (e) { toast(humanError(e), 'error'); setData(d => d || { people: [], byEmp: new Map(), dated: false }); }
    }, [toast]);
    useEffect(() => { load(); }, [load]);

    const run = async (fn, done) => { try { await fn(); await load(); toast(done); return true; } catch (e) { toast(humanError(e), 'error'); return false; } };
    const saveCfg = (key, field, n) => run(() => saveSetting(key, n == null ? null : { [field]: n }, me?.id), 'Записано');
    const act = {
        add: (x, p) => run(() => saveRates([{ employee_id: x.id, ...p }], me?.id), `${x.name}: ${uah(p.day_rate)} за день з ${day(p.date_from, today)}`),
        // Дату пересунули на день, де вже є інша ставка, — та поступається
        update: (x, r, p) => run(async () => {
            const clash = (data.byEmp.get(x.id) || []).find(z => z.id !== r.id && z.date_from === p.date_from);
            if (clash) { await saveRates([{ employee_id: x.id, ...p }], me?.id); await deleteRate(r.id); } else await updateRate(r.id, p, me?.id);
        }, `${x.name}: ставку виправлено`),
        remove: async (x, r) => {
            const older = (data.byEmp.get(x.id) || []).filter(z => z.date_from < r.date_from).sort((a, b) => b.date_from.localeCompare(a.date_from))[0];
            const ok = await confirm({ title: `Прибрати ставку ${uah(r.day_rate)}?`, message: older ? `${x.name}: з ${day(r.date_from, today)} далі діятиме попередня, ${uah(older.day_rate)}.` : `${x.name}: дні з ${day(r.date_from, today)} лишаться без ставки.`, confirmLabel: 'Прибрати' });
            if (ok) await run(() => deleteRate(r.id), 'Ставку прибрано');
        },
    };

    const nameOf = useMemo(() => { const m = new Map((data?.people || []).map(x => [x.id, x.name])); return (id) => m.get(id); }, [data]);
    if (!data) return <div className="max-w-[1100px] p-3 sm:px-7 sm:pt-1"><div className={T.card}><Skeleton rows={8} /></div></div>;

    const canEdit = canPay && data.dated;
    const main = data.people.filter(x => (inSchedule(x) && !x.access_blocked_at && !x.hidden_from_list) || data.byEmp.has(x.id) || x.id === open);
    const others = data.people.filter(x => !main.includes(x) && !x.access_blocked_at && !x.hidden_from_list);
    const shown = rest ? [...main, ...others] : main;
    const filled = bulk ? shown.filter(x => String(bulk.sums[x.id] || '').trim() !== '') : [];
    const saveBulk = async () => {
        setBusy(true);
        const ok = await run(() => saveRates(filled.map(x => ({ employee_id: x.id, date_from: bulk.from, day_rate: numOf(bulk.sums[x.id]) })), me?.id), `Ставки з ${day(bulk.from, today)} записано: ${filled.length}`);
        setBusy(false);
        if (ok) setBulk(null);
    };

    return (
        <div className="max-w-[1100px] p-3 sm:px-7 sm:pt-1 sm:pb-6 space-y-4 text-slate-800">
            <section className={`${T.card} overflow-clip`}>
                <div className="px-4 sm:px-5 py-3.5 flex flex-wrap items-center gap-x-4 gap-y-2.5 border-b border-slate-200">
                    <h2 className="mr-auto text-[16px] font-bold text-slate-900 inline-flex items-center gap-1.5">Ставка за день
                        <Tip text="Ставка діє з вказаного дня, доки не почнеться наступна. Дні до неї лишаються за старою: і у виплатах, і в собівартості об'єкта. Уже позначені виплати не змінюються." /></h2>
                    {!bulk && canEdit && <Btn icon={FaUsers} onClick={() => { setOpen(null); setBulk({ from: nextMonth(today), sums: {} }); }}>Внести кільком</Btn>}
                    {bulk && <label className="inline-flex items-center gap-2 text-[13.5px] text-slate-700">Діють з <input type="date" value={bulk.from} onChange={e => { const v = e.target.value; if (v) setBulk(b => ({ ...b, from: v })); }} className={`${T.input} !w-auto tabular-nums`} /></label>}
                </div>
                {!data.dated && canPay && <p className="px-4 sm:px-5 py-3 border-b border-amber-200 bg-amber-50 text-[13.5px] text-amber-950">Вносити ставки з датами можна буде після зміни в базі. Поки що видно те, що є зараз.</p>}

                {!bulk && <div className={`hidden sm:grid ${COLS} gap-x-3 px-5 pt-3 text-[12.5px] text-slate-500`}><span>Хто</span><span>Зараз</span><span>Далі</span></div>}
                <ul className="divide-y divide-slate-200/70">
                    {shown.map(x => {
                        const list = data.byEmp.get(x.id) || [];
                        const { now, next } = currentRate(list, today);
                        const on = open === x.id && !bulk;
                        const who = (
                            <span className="min-w-0">
                                <span className="block text-[15px] font-semibold text-slate-900 break-words">{x.name}</span>
                                {(x.hidden_from_list || x.access_blocked_at || x.employment_type === 'temporary') && <span className="block text-[12.5px] text-slate-500">{x.hidden_from_list || x.access_blocked_at ? 'прихований зі списку' : 'тимчасовий'}</span>}
                            </span>
                        );
                        if (bulk) return (
                            <li key={x.id}><label className="px-4 sm:px-5 py-2 flex items-center gap-3">
                                <span className="min-w-0 flex-1">{who}<span className="block text-[13px] text-slate-600">{now ? `зараз ${uah(now.day_rate)}` : 'ставки немає'}{next ? `, з ${day(next.date_from, today)} — ${uah(next.day_rate)}` : ''}</span></span>
                                <input inputMode="decimal" aria-label={`Нова ставка: ${x.name}`} value={bulk.sums[x.id] || ''} onChange={e => { const v = digits(e.target.value); setBulk(b => ({ ...b, sums: { ...b.sums, [x.id]: v } })); }} className={`${T.input} !w-24 text-right tabular-nums`} />
                                <span className="text-[13.5px] text-slate-600">₴</span>
                            </label></li>
                        );
                        return (
                            <li key={x.id}>
                                <button type="button" aria-expanded={on} onClick={() => setOpen(on ? null : x.id)}
                                    className={`w-full text-left px-4 sm:px-5 py-3 grid grid-cols-[minmax(0,1fr)_auto_14px] ${COLS} gap-x-3 gap-y-0.5 items-center transition-colors ${on ? 'bg-slate-50' : 'hover:bg-slate-50'}`}>
                                    {who}
                                    <span className="text-right sm:text-left text-[14.5px]">{now ? <b className="text-slate-900 tabular-nums whitespace-nowrap">{uah(now.day_rate)}</b> : <span className="font-semibold text-amber-800">немає</span>}</span>
                                    <span className="order-last sm:order-none col-span-3 sm:col-span-1 text-[13px] sm:text-[14px] text-slate-600 break-words">{next ? <>з {day(next.date_from, today)} — <b className="text-slate-800">{uah(next.day_rate)}</b></> : ''}</span>
                                    <FaChevronDown size={11} className={`text-slate-400 transition-transform ${on ? 'rotate-180' : ''}`} />
                                </button>
                                {on && <Person x={x} list={list} today={today} canEdit={canEdit} nameOf={nameOf} act={act} />}
                            </li>
                        );
                    })}
                </ul>
                {others.length > 0 && <div className="px-4 sm:px-5 py-2.5 border-t border-slate-200/80"><Btn size="sm" variant="ghost" className="-ml-2.5" onClick={() => setRest(v => !v)}>{rest ? 'Лише монтажники' : `Показати решту працівників (${others.length})`}</Btn></div>}
                {bulk && (
                    <div className="sticky z-10 bottom-[calc(env(safe-area-inset-bottom)-36px)] short:bottom-[calc(env(safe-area-inset-bottom)-20px)] lg:bottom-0 px-4 sm:px-5 py-3 border-t border-slate-200 bg-white flex flex-wrap items-center gap-2">
                        <Btn variant="accent" icon={FaCheck} disabled={!filled.length || busy} onClick={saveBulk}>{busy ? 'Записую…' : filled.length ? `Записати ${filled.length}, діють з ${day(bulk.from, today)}` : 'Записати'}</Btn>
                        <Btn variant="ghost" icon={FaTimes} onClick={() => setBulk(null)}>Скасувати</Btn>
                    </div>
                )}
            </section>

            <section className={`${T.card} px-4 sm:px-5 py-3.5`}>
                <h2 className="text-[16px] font-bold text-slate-900 mb-3">Однакові для всіх</h2>
                <div className="flex flex-wrap gap-x-8 gap-y-3">
                    <Amount value={cfg.perDiem} disabled={!canPay} placeholder="немає" label="Спільні добові" unit="₴ добових за день, якщо для відрядження не вказано інше" onSave={(n) => saveCfg('per_diem', 'amount', n)} />
                    <Amount value={cfg.kmRate} disabled={!canPay} placeholder="немає" label="Ставка за км" unit="₴ за км на своєму авто, для нових заявок" onSave={(n) => saveCfg('km_rate', 'rate', n)} />
                </div>
            </section>
        </div>
    );
}

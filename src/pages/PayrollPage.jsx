// =====================================================================
//  K-CORE · «Працівники → Виплати» (окреме право «Виплати працівникам»)
//
//  Угорі — період з якого по яке, один для всіх (рішення 25.12.2026):
//  показуємо й рахуємо лише те, що в ньому, про раніше не нагадуємо.
//  «До виплати»: одна людина — один рядок; натиснули — видно, з чого
//  сума (payroll/PersonPay). «Позначити виплаченим» — для всіх одразу
//  (payroll/PayAll) або для однієї людини. «Уже виплачено» — історія
//  зі скасуванням.
//
//  Що рахуємо — domain/trips.js:
//   • дні — з графіка (без відпустки й лікарняного), кожен за ставкою
//     того дня («Працівники → Ставки», domain/rates.js);
//   • добові — за кожне відрядження окремо: свої (trip_costs) або спільні;
//   • проживання, за яке людина платила сама, — повернути один раз;
//   • дні, вже позначені виплаченими (pay_periods), удруге не рахуються.
//   • км і пальне за свої гроші — за датою поїздок і чека.
//  db/2026-11_payroll.sql, 2026-12_trip_costs.sql, 2026-12_employee_rates.sql
// =====================================================================

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { FaCheck, FaChevronDown, FaWallet } from '../ui/icons';

import { supabase } from '../supabaseClient';
import { useAuth } from '../AuthProvider';
import { Dots, T, Btn, EmptyState, Skeleton, useToast, humanError } from '../ui';
import PeriodPicker, { usePeriod } from '../ui/PeriodPicker';
import { inSchedule } from '../domain/access';
import { isoDay, rangeText, shiftDay } from '../domain/period';
import { count } from '../domain/words';
import { openRanges, payOf, visitsOf } from '../domain/trips';
import { fetchAll } from '../utils/fetchAll';
import { hasTripCosts } from '../utils/features';
import { loadRates } from '../utils/ratesData';
import { loadAbsences, loadSchedule } from '../utils/scheduleData';
import { getSetting } from '../utils/settings';
import { uah } from './fleet/fleetData';
import PaidHistory from './payroll/PaidHistory';
import PayAll from './payroll/PayAll';
import PersonPay, { days } from './payroll/PersonPay';

// Відрядження могло початись до періоду — читаємо графік із запасом
const BACK_DAYS = 62;
const COLS = 'xl:grid-cols-[minmax(0,1.6fr)_52px_88px_minmax(0,1fr)_84px_100px_100px_92px_14px]';
const NONE = new Map();
const ALL_PARTS = new Set(['days', 'lodging', 'km', 'fuel']);

export default function PayrollPage() {
    const auth = useAuth();
    const [params, setParams] = useSearchParams();
    const [period, setPeriod] = usePeriod();
    const paid = params.get('v') === 'paid';
    const canEdit = auth.can('payroll', 'edit') || auth.can('payroll', 'add');
    const setView = (v) => setParams(prev => { const p = new URLSearchParams(prev); if (v) p.set('v', v); else p.delete('v'); return p; }, { replace: true });

    return (
        <div className="max-w-[1300px] p-3 sm:px-7 sm:pt-1 sm:pb-6 space-y-4 text-slate-800">
            <PeriodPicker value={period} onChange={setPeriod} />
            <div className="flex border-b border-slate-300" role="group" aria-label="Розділ виплат">
                {[{ v: null, l: 'До виплати' }, { v: 'paid', l: 'Уже виплачено' }].map(t => {
                    const on = paid === (t.v === 'paid');
                    return (
                        <button key={t.l} type="button" aria-pressed={on} onClick={() => setView(t.v)} className={`relative min-h-[46px] px-4 text-[14.5px] font-semibold ${on ? 'text-slate-900' : 'text-slate-600 hover:text-slate-900'}`}>
                            {t.l}{on && <span aria-hidden="true" className="absolute inset-x-4 -bottom-px h-[3px] rounded-t bg-indigo-600" />}
                        </button>
                    );
                })}
            </div>
            {paid ? <PaidHistory period={period} canEdit={canEdit} canDelete={auth.can('payroll', 'delete')} />
                : <Due period={period} canEdit={canEdit} me={auth.employee} />}
        </div>
    );
}

function Due({ period, canEdit, me }) {
    const toast = useToast();
    const today = isoDay();
    const { from } = period;
    const to = period.to < today ? period.to : today;       // майбутні дні ще не відпрацьовано
    const [data, setData] = useState(null);
    const [open, setOpen] = useState(null);
    const [bulk, setBulk] = useState(false);
    const [perDiem, setPerDiem] = useState(null);
    const [saving, setSaving] = useState(0);        // поки щось записується, суми ще старі — «Виплачено» чекає
    const req = useRef(0);
    const queue = useRef(Promise.resolve());

    const load = useCallback(async () => {
        const n = ++req.current;
        const start = shiftDay(from, -BACK_DAYS);
        const end = to < from ? from : to;
        try {
            const hasCosts = await hasTripCosts();
            const [emps, schedule, absent, periods, costs, km, pend, fuel, pd, rates] = await Promise.all([
                supabase.from('employees').select('id, custom_id, name, role, tier, in_schedule, employment_type, hidden_from_list, access_blocked_at').order('name'),
                loadSchedule(start, end), loadAbsences(start, end),
                fetchAll(() => supabase.from('pay_periods').select('id, employee_id, period_from, period_to').gte('period_to', start).order('id')),
                hasCosts ? fetchAll(() => supabase.from('trip_costs').select('*').or(`date_to.gte.${start},reimbursed_at.is.null`).order('id')) : [],
                fetchAll(() => supabase.from('payout_requests').select('*').eq('status', 'submitted').order('id')),
                fetchAll(() => supabase.from('car_mileage').select('id, employee_id, work_km, log_date').is('vehicle_id', null).is('request_id', null).gt('work_km', 0).order('id')),
                fetchAll(() => supabase.from('vehicle_expenses').select('id, employee_id, expense_date, amount, liters, receipt_urls, receipt_fids, vehicle:vehicles(name, plate)').eq('paid_by', 'own').is('reimbursed_at', null).order('id')),
                getSetting('per_diem', { fresh: true }), loadRates(),
            ]);
            if (emps.error) throw emps.error;
            if (n !== req.current) return;
            setPerDiem(pd?.amount ?? null);
            setData({ people: emps.data || [], schedule, absent, periods, costs, hasCosts, km, pend, fuel, rates: rates.byEmp });
        } catch (e) { if (n === req.current) { toast(humanError(e), 'error'); setData(d => d || { people: [], schedule: [], absent: NONE, periods: [], costs: [], km: [], pend: [], fuel: [], rates: NONE }); } }
    }, [from, to, toast]);
    useEffect(() => { load(); }, [load]);

    // Куди їздять у відрядження: об'єкт або населений пункт, який уже так позначали
    const tripPlaces = useMemo(() => {
        const s = new Set();
        (data?.schedule || []).forEach(r => { if (r.trip) { if (r.id) s.add(`o${r.id}`); if (r.place) s.add(`p${r.place.toLowerCase()}`); } });
        return s;
    }, [data]);
    const isTripPlace = useCallback((v) => { const r = v.rows[0]; return !!r.id && (tripPlaces.has(`o${r.id}`) || (!!r.place && tripPlaces.has(`p${r.place.toLowerCase()}`))); }, [tripPlaces]);

    const inputsOf = useCallback((x) => ({
        visits: visitsOf(data.schedule.filter(r => r.emp === x.custom_id)), absent: data.absent.get(x.custom_id) || NONE,
        periods: data.periods.filter(p => p.employee_id === x.id), costs: data.costs.filter(c => c.employee_id === x.id),
        rates: data.rates.get(x.id) || [], perDiem: Number(perDiem) || 0, isTripPlace,
    }), [data, perDiem, isTripPlace]);

    const rows = useMemo(() => {
        if (!data) return [];
        const within = (d) => !!d && d >= from && d <= period.to;
        return data.people.map(x => {
            const pay = payOf({ ...inputsOf(x), from, to });
            const km = data.km.filter(k => k.employee_id === x.id && within(k.period_to || isoDay(new Date(k.submitted_at))));
            const pend = data.pend.filter(k => k.employee_id === x.id && within(k.log_date));
            const fuel = data.fuel.filter(k => k.employee_id === x.id && within(k.expense_date));
            const kmSum = km.reduce((s, k) => s + (Number(k.amount) || 0), 0);
            const fuelSum = fuel.reduce((s, k) => s + (Number(k.amount) || 0), 0);
            return {
                x, pay, km, kmSum, fuel, fuelSum,
                kmPending: pend.length ? { km: pend.reduce((s, k) => s + Number(k.work_km), 0), from: pend.map(k => k.log_date).sort()[0] } : null,
                total: pay.total + kmSum + fuelSum,
            };
        });
    }, [data, inputsOf, from, to, period.to]);

    // Є що показати: дні, гроші або вже виплачене в цьому періоді
    const busy = rows.filter(r => r.pay.days.length || r.pay.paidDays || r.total > 0 || r.pay.trips.length || r.kmPending);
    const idle = rows.filter(r => !busy.includes(r) && !r.x.access_blocked_at && !r.x.hidden_from_list && inSchedule(r.x));
    const sum = busy.reduce((s, r) => s + r.total, 0);
    const company = busy.reduce((s, r) => s + r.pay.lodgingCompany, 0);

    /* ---------------------------------- Дії ---------------------------------- */
    // Дії йдуть одна за одною: вписали добові й одразу натиснули далі — друга чекає першу
    const run = (fn, done) => {
        setSaving(n => n + 1);
        const job = queue.current.then(async () => {
            try { const msg = await fn(); await load(); if (msg || done) toast(msg || done); return true; } catch (e) { toast(humanError(e), 'error'); await load(); return false; } finally { setSaving(n => n - 1); }
        });
        queue.current = job;
        return job;
    };
    const must = ({ error }) => { if (error) throw error; };

    const costRow = (emp, trip, more) => ({ employee_id: emp, installation_custom_id: trip.visit.rows[0].id, date_from: trip.from, date_to: trip.visit.to, created_by: me?.id || null, ...more });
    // Свіжий запис із бази, а не з екрана: його могла щойно змінити попередня дія
    const ownOf = async (emp, trip) => {
        const { data: found, error } = await supabase.from('trip_costs').select('*').eq('kind', 'per_diem').eq('employee_id', emp)
            .eq('installation_custom_id', trip.visit.rows[0].id).lte('date_from', trip.visit.to).gte('date_to', trip.from).order('id', { ascending: false }).limit(1);
        if (error) throw error;
        return found?.[0] || null;
    };
    const saveOwn = async (emp, trip, patch) => {
        const own = await ownOf(emp, trip);
        if (own) {
            must(await supabase.from('trip_costs').update({
                ...patch, date_from: own.date_from < trip.from ? own.date_from : trip.from, date_to: own.date_to > trip.visit.to ? own.date_to : trip.visit.to, updated_at: new Date().toISOString(),
            }).eq('id', own.id));
        } else must(await supabase.from('trip_costs').insert(costRow(emp, trip, { kind: 'per_diem', amount: Number(perDiem) || 0, ...patch })));
    };

    /** Записати виплату однієї людини; parts — що саме: days, lodging, km, fuel */
    const payOne = async (r, parts) => {
        const now = new Date().toISOString();
        const { x, pay } = r;
        if (parts.has('days')) {
            // Поки сторінка була відкрита, виплату міг позначити хтось інший
            const fresh = await supabase.from('pay_periods').select('id').eq('employee_id', x.id).gte('period_to', from).lte('period_from', to);
            must(fresh);
            const known = new Set(data.periods.filter(p => p.employee_id === x.id).map(p => p.id));
            if ((fresh.data || []).some(p => !known.has(p.id))) throw new Error('За цей період уже позначили виплату. Сторінку оновлено, перевірте суму.');
            const base = inputsOf(x);
            const list = openRanges(from, to, base.periods).map(g => ({ g, p: payOf({ ...base, ...g }) })).filter(z => z.p.days.length || z.p.perDiemSum);
            if (list.length) must(await supabase.from('pay_periods').insert(list.map(({ g, p }) => ({
                employee_id: x.id, period_from: g.from, period_to: g.to, work_days: p.days.length, trip_days: p.tripDays,
                day_rate: p.wageParts.length === 1 ? p.wageParts[0].rate : null, per_diem: p.trips.length && p.trips.every(t => t.rate === p.trips[0].rate) ? p.trips[0].rate || null : null,
                amount: p.wage + p.perDiemSum || null, paid_by: me?.id || null, paid_at: now,
                // Ставка мінялась посеред періоду — лишаємо, скільки днів за якою
                note: p.wageParts.length > 1 ? p.wageParts.map(w => `${days(w.days)} ${w.rate == null ? 'без ставки' : `× ${uah(w.rate)}`}`).join(', ') : null,
                ...(data.hasCosts ? { per_diem_sum: p.perDiemSum } : {}),
            }))));
        }
        if (parts.has('lodging') && pay.lodgingOwn.length) must(await supabase.from('trip_costs').update({ reimbursed_at: now, reimbursed_by: me?.id || null }).in('id', pay.lodgingOwn.map(c => c.id)).is('reimbursed_at', null));
        if (parts.has('km') && r.km.length) must(await supabase.from('payout_requests').update({ status: 'paid', decided_at: now, decided_by: me?.id || null }).in('id', r.km.map(k => k.id)).eq('status', 'submitted'));
        if (parts.has('fuel') && r.fuel.length) must(await supabase.from('vehicle_expenses').update({ reimbursed_at: now, reimbursed_by: me?.id || null }).in('id', r.fuel.map(k => k.id)).is('reimbursed_at', null));
    };

    const act = {
        // Порожнє поле — знову спільні добові
        setPerDiem: (r, t, patch) => run(async () => {
            if (patch.amount === null) { const own = await ownOf(r.x.id, t); if (own) must(await supabase.from('trip_costs').delete().eq('id', own.id)); return; }
            await saveOwn(r.x.id, t, patch);
        }, 'Добові записано'),
        matesOf: (r, t) => rows.flatMap(o => (o === r ? [] : o.pay.trips.filter(z => z.visit.key === t.visit.key && z.from <= t.to && t.from <= z.to).slice(0, 1).map(z => ({ r: o, t: z })))),
        sameForAll: (r, t, mates) => run(async () => {
            const own = await ownOf(r.x.id, t);
            if (!own) return 'Свої добові прибрано, діють спільні';
            for (const m of mates) {
                // eslint-disable-next-line no-await-in-loop
                await saveOwn(m.r.x.id, m.t, { amount: Number(own.amount), with_weekends: !!own.with_weekends });
            }
            return `Добові ${uah(own.amount)} за день — усім ${mates.length + 1}`;
        }),
        addLodging: (r, t, f, mates) => run(async () => {
            const who = f.split ? [r, ...mates.map(m => m.r)] : [r];
            const each = Math.floor((f.amount * 100) / who.length) / 100;
            must(await supabase.from('trip_costs').insert(who.map((w, i) => costRow(w.x.id, t, {
                kind: 'lodging', paid_by: f.paid_by, date_from: f.from, date_to: f.to, note: f.note.trim() || null,
                amount: i === 0 ? Math.round((f.amount - each * (who.length - 1)) * 100) / 100 : each,       // копійки — першому, щоб сума зійшлась
            }))));
        }, 'Проживання записано'),
        removeCost: (c) => run(async () => must(await supabase.from('trip_costs').delete().eq('id', c.id)), 'Прибрано'),
        // Позначка — на весь день об'єкта, як і в «Плануванні», тож ставимо всій бригаді
        markTrip: (u) => run(async () => {
            const ids = data.schedule.filter(s => s.key === u.visit.key && u.days.includes(s.date) && !s.trip).map(s => s.row);
            must(await supabase.from('installation_workers').update({ business_trip: true }).in('id', ids));
            return `Позначено відрядженням для всієї бригади: ${rangeText(u.days[0], u.days[u.days.length - 1], today)}`;
        }),
        rejectKm: (x, note) => run(async () => must(await supabase.from('payout_requests').update({ status: 'rejected', decided_at: new Date().toISOString(), decided_by: me?.id || null, decision_note: note || null }).eq('id', x.id)), 'Відхилено, км знову можна виправити й подати'),

        pay: (r, parts) => run(() => payOne(r, parts), `${r.x.name}: записано як виплачене`),
        payAll: (list) => run(async () => {
            let n = 0;
            try {
                // eslint-disable-next-line no-await-in-loop
                for (const r of list) { await payOne(r, ALL_PARTS); n += 1; }
            } catch (e) { throw new Error(`Записано ${n} з ${list.length}. ${humanError(e)}`); }
            return `Виплату за ${rangeText(from, to, today)} записано: ${count(n, 'людина', 'людини', 'людей')}`;
        }),
    };

    if (!data) return <div className={T.card}><Skeleton rows={8} /></div>;
    const dash = <span className="text-slate-400">—</span>;
    const payable = busy.filter(r => r.pay.days.length || r.total > 0);

    return (
        <section className={`${T.card} overflow-clip`}>
            <div className="px-4 sm:px-5 py-3.5 flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-slate-200">
                <div className="mr-auto">
                    <div className="text-[13px] text-slate-600">{to < from ? 'Ці дні ще попереду' : `До виплати за ${rangeText(from, to, today)}`}</div>
                    <div className="text-[22px] leading-tight font-bold text-slate-900 tabular-nums">{uah(sum)}</div>
                    {company > 0 && <div className="text-[13px] text-slate-600">проживання, яке оплатила компанія: {uah(company)}</div>}
                </div>
                {canEdit && !bulk && payable.length > 0 && <Btn variant="accent" icon={FaCheck} onClick={() => { setOpen(null); setBulk(true); }}>Позначити виплаченим</Btn>}
            </div>
            {bulk && payable.length > 0 && <PayAll key={`${from}-${to}`} rows={payable} period={{ from, to }} today={today} saving={saving > 0} onPay={act.payAll} onClose={() => setBulk(false)} />}

            {bulk && payable.length > 0 ? null : !busy.length ? <EmptyState icon={FaWallet} title="За цей період нічого виплачувати" /> : <>
                <div className={`hidden xl:grid ${COLS} gap-x-3 px-5 pt-3 text-[12.5px] text-slate-500`}>
                    <span>Хто</span><span className="text-right">Днів</span><span className="text-right">За дні</span><span className="pl-5">Відрядження</span>
                    <span className="text-right">Добові</span><span className="text-right">Проживання</span><span className="text-right">Км і пальне</span><span className="text-right">Разом</span>
                </div>
                <ul className="divide-y divide-slate-200/70">
                    {busy.map(r => {
                        const { x, pay } = r;
                        const on = open === x.id;
                        const car = r.kmSum + r.fuelSum;
                        const missing = pay.unmarked.reduce((s, u) => s + u.days.length, 0);
                        const tripText = pay.tripDays ? `${days(pay.tripDays)}${pay.trips.length > 1 ? `, ${count(pay.trips.length, 'виїзд', 'виїзди', 'виїздів')}` : ''}` : null;
                        return (
                            <li key={x.id}>
                                <button type="button" aria-expanded={on} onClick={() => setOpen(on ? null : x.id)}
                                    className={`w-full text-left px-4 sm:px-5 py-3 grid grid-cols-[minmax(0,1fr)_auto_14px] ${COLS} gap-x-3 gap-y-1 items-center transition-colors ${on ? 'bg-slate-50' : 'hover:bg-slate-50'}`}>
                                    <span className="min-w-0">
                                        <span className="block text-[15px] font-semibold text-slate-900 break-words">{x.name}</span>
                                        {x.employment_type === 'temporary' && <span className="block text-[12.5px] text-slate-500">тимчасовий</span>}
                                        {missing > 0 && <span className="block text-[12.5px] font-semibold text-amber-800">{days(missing)} без позначки відрядження</span>}
                                    </span>
                                    <span className="hidden xl:block text-right text-[14px] tabular-nums">{pay.days.length || (pay.paidDays ? <span className="text-[12.5px] text-emerald-700">виплачено</span> : '')}</span>
                                    <span className="hidden xl:block text-right text-[14px] tabular-nums">{pay.wage ? uah(pay.wage) : pay.noRate ? <span className="text-[12.5px] text-slate-500">без ставки</span> : ''}</span>
                                    <span className="hidden xl:block pl-5 text-[14px]">{tripText}</span>
                                    <span className="hidden xl:block text-right text-[14px] tabular-nums">{pay.perDiemSum ? uah(pay.perDiemSum) : ''}</span>
                                    <span className="hidden xl:block text-right text-[14px] tabular-nums">{pay.lodgingSum ? uah(pay.lodgingSum) : ''}</span>
                                    <span className="hidden xl:block text-right text-[14px] tabular-nums">{car ? uah(car) : ''}</span>
                                    <b className="text-right text-[15px] text-slate-900 tabular-nums whitespace-nowrap">{r.total ? uah(r.total) : dash}</b>
                                    <FaChevronDown size={11} className={`text-slate-400 transition-transform ${on ? 'rotate-180' : ''}`} />
                                    <span className="xl:hidden col-span-3 text-[13px] leading-snug text-slate-600 break-words">
                                        <Dots items={[pay.days.length ? `${days(pay.days.length)}${pay.wage ? ` ${uah(pay.wage)}` : ' без ставки'}` : pay.paidDays ? 'дні виплачено' : null, tripText && `відрядження ${tripText}`, pay.perDiemSum && `добові ${uah(pay.perDiemSum)}`, pay.lodgingSum && `проживання ${uah(pay.lodgingSum)}`, car && `км і пальне ${uah(car)}`]} />
                                    </span>
                                </button>
                                {on && <PersonPay r={r} period={{ from, to }} today={today} canEdit={canEdit} hasCosts={data.hasCosts} perDiem={perDiem} saving={saving > 0} act={act} />}
                            </li>
                        );
                    })}
                </ul>
            </>}
            {idle.length > 0 && busy.length > 0 && <p className="px-4 sm:px-5 py-3 border-t border-slate-200/80 text-[13px] text-slate-600">Не працювали: {idle.map(r => r.x.name).join(', ')}</p>}
        </section>
    );
}

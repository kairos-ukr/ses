// =====================================================================
//  K-CORE · «Графік» на офісному «Сьогодні»
//
//  Хто де працює сьогодні або завтра — рядками на всю ширину:
//  об'єкт, люди, на чому їдуть і хто за кермом. Сьогодні — ще й чи
//  здала бригада звіт (о котрій, гроші, проблема); завтра — чи графік
//  уже надіслано. Знизу — хто вільний і хто відсутній.
//  Об'єкти, де я менеджер чи бригадир (або я сам у бригаді), виділені.
// =====================================================================

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    FaShuttleVan, FaCar, FaPaperPlane, FaArrowRight, FaMoneyBillWave, FaCheckCircle, FaChevronRight, FaClock,
    FaExclamationTriangle, FaUserSlash, FaUserCheck, FaSuitcase,
} from '../ui/icons';

import { supabase } from '../supabaseClient';
import { useAuth } from '../AuthProvider';
import { Dots, T, pill, Chip, Segmented, Skeleton } from '../ui';
import { Portrait } from '../ui/frame';
import { canSeeMoney } from '../domain/objects';
import { inSchedule } from '../domain/access';
import { useEvening } from '../utils/settings';

const isoDay = (d = new Date()) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const shiftDay = (s, n) => { const d = new Date(`${s}T12:00:00`); d.setDate(d.getDate() + n); return isoDay(d); };
const nextWorkday = () => { const t = shiftDay(isoDay(), 1); return new Date(`${t}T12:00:00`).getDay() === 0 ? shiftDay(t, 1) : t; };
const timeOf = (iso) => (iso ? new Date(iso).toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' }) : '');
const trips = (n) => {
    const m10 = n % 10, m100 = n % 100;
    if (m10 === 1 && m100 !== 11) return 'виїзд';
    if (m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20)) return 'виїзди';
    return 'виїздів';
};
/* Колонки рядка: об'єкт · люди · транспорт · звіт */
const COLS = 'lg:grid lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1.25fr)_minmax(0,.95fr)_minmax(118px,.6fr)_16px] lg:gap-5';
const ABSENT = ['OFF', 'VACATION', 'SICK_LEAVE'];
const ABSENT_LABEL = { OFF: 'вихідний', VACATION: 'відпустка', SICK_LEAVE: 'лікарняний' };

export default function TodaySchedule() {
    const navigate = useNavigate();
    const auth = useAuth();
    const myId = auth.employee?.custom_id ?? null;
    const today = isoDay();
    const tomorrow = nextWorkday();
    // До години перемикання (Налаштування, за замовчуванням 19:00) головний —
    // сьогоднішній графік, потім завтрашній. Сторінка перемикається сама,
    // поки людина не обрала день вручну; опівночі вибір скидається.
    const { evening } = useEvening();
    const [picked, setPicked] = useState(null);
    const auto = evening ? tomorrow : today;
    const day = picked === today || picked === tomorrow ? picked : auto;
    const setDay = (v) => setPicked(v === auto ? null : v);
    const [data, setData] = useState(null);
    const [only, setOnly] = useState('all');      // all — усі; waiting — без звіту; mine — мої

    const load = useCallback(async () => {
        const isToday = day === isoDay();
        const [w, t, p, r, a, e] = await Promise.all([
            supabase.from('installation_workers')
                .select('installation_custom_id, employee_custom_id, notes, business_trip, installation:installations(custom_id, name, responsible_emp_id, brigadier_emp_id, client:clients(name, populated_place))')
                .eq('work_date', day),
            supabase.from('trips').select('vehicle_id, own_car_custom_id, driver_custom_id, vehicle:vehicles(name, plate), stops:trip_stops(installation_custom_id, place)')
                .eq('trip_date', day).neq('status', 'cancelled'),
            supabase.from('schedule_publications').select('published_at, saved_at').eq('work_date', day).maybeSingle(),
            isToday
                ? supabase.from('installer_reports').select('installation_custom_id, submitted_at, money_amount, money_payment_id, day_status').eq('work_date', day)
                : Promise.resolve({ data: [] }),
            supabase.from('attendance').select('employee_custom_id, status').eq('work_date', day).in('status', ABSENT),
            supabase.from('employees').select('custom_id, name, role, tier, department, hidden_from_list, access_blocked_at, in_schedule'),
        ]);
        const emps = e.data || [];
        const nameOf = (cid) => emps.find(x => Number(x.custom_id) === Number(cid))?.name || null;

        const groups = new Map();
        (w.data || []).forEach(row => {
            const key = row.installation_custom_id ? `i${row.installation_custom_id}` : `c${(row.notes || '').trim()}`;
            if (!groups.has(key)) {
                groups.set(key, {
                    key, inst: row.installation_custom_id, obj: row.installation || null,
                    title: row.installation?.name || row.notes || 'Завдання',
                    place: row.installation?.client?.populated_place || null,
                    notes: row.installation_custom_id ? (row.notes || null) : null,
                    people: [],
                    away: false,
                });
            }
            if (row.business_trip) groups.get(key).away = true;
            groups.get(key).people.push(Number(row.employee_custom_id));
        });

        const list = [...groups.values()].map(g => {
            const trip = (t.data || []).find(x => (x.stops || []).some(s => (g.inst ? s.installation_custom_id === g.inst : !s.installation_custom_id && s.place === g.title)));
            const rep = g.inst ? (r.data || []).find(x => x.installation_custom_id === g.inst) || null : null;
            const mine = myId != null && (g.people.includes(Number(myId))
                || Number(g.obj?.responsible_emp_id) === Number(myId) || Number(g.obj?.brigadier_emp_id) === Number(myId));
            return {
                ...g, trip, rep, mine,
                names: g.people.map(nameOf).filter(Boolean),
                // Бригадира називаємо першим, якщо він сам їде
                lead: g.people.includes(Number(g.obj?.brigadier_emp_id)) ? nameOf(g.obj.brigadier_emp_id) : null,
                transport: trip ? (trip.vehicle_id ? [trip.vehicle?.name, trip.vehicle?.plate].filter(Boolean).join(' · ') : `своє авто: ${nameOf(trip.own_car_custom_id) || '—'}`) : null,
                driver: trip?.driver_custom_id != null ? nameOf(trip.driver_custom_id) : null,
            };
        }).sort((x, y) => Number(y.away) - Number(x.away) || Number(y.mine) - Number(x.mine) || x.title.localeCompare(y.title, 'uk'));

        const busy = new Set(list.flatMap(g => g.people));
        const off = (a.data || []).map(x => ({ cid: Number(x.employee_custom_id), status: x.status }));
        const offSet = new Set(off.map(x => x.cid));
        const installers = emps.filter(x => !x.hidden_from_list && !x.access_blocked_at && inSchedule(x));
        const free = installers.filter(x => !busy.has(Number(x.custom_id)) && !offSet.has(Number(x.custom_id))).map(x => x.name);

        setData({
            list, pub: p.data || null, free,
            // Сьогодні або графік уже надіслано: хто не в графіку — вихідний
            autoOff: isToday || !!p.data?.published_at,
            off: off.map(x => ({ name: nameOf(x.cid), status: x.status })).filter(x => x.name),
            people: busy.size,
            cars: new Set((t.data || []).map(x => (x.vehicle_id ? `v${x.vehicle_id}` : `o${x.own_car_custom_id}`))).size,
        });
    }, [day, myId]);

    useEffect(() => { setData(null); load(); }, [load]);
    useEffect(() => {
        let tm;
        const ch = supabase.channel(`today-schedule-${day}`);
        ['installation_workers', 'trips', 'schedule_publications', 'installer_reports', 'attendance'].forEach(table =>
            ch.on('postgres_changes', { event: '*', schema: 'public', table }, () => { clearTimeout(tm); tm = setTimeout(load, 600); }));
        ch.subscribe();
        return () => { clearTimeout(tm); supabase.removeChannel(ch); };
    }, [load, day]);

    const isToday = day === today;
    const openCalendar = () => navigate(`/planning?tab=schedule&d=${day}`);
    const pub = data?.pub;
    const sent = pub?.published_at && (!pub.saved_at || new Date(pub.saved_at) <= new Date(pub.published_at));
    const late = (() => { const n = new Date(); return n.getHours() * 60 + n.getMinutes() >= 15 * 60 + 30; })();
    const reported = useMemo(() => (data?.list || []).filter(g => g.rep?.submitted_at).length, [data]);
    const withObject = useMemo(() => (data?.list || []).filter(g => g.inst).length, [data]);

    const all = data?.list || [];
    const waits = (g) => isToday && !!g.inst && !g.rep?.submitted_at;
    const views = [
        { key: 'all', label: 'Усі', n: all.length, fits: () => true },
        { key: 'mine', label: 'Мої', n: all.filter(g => g.mine).length, fits: g => g.mine },
        { key: 'waiting', label: 'Без звіту', n: all.filter(waits).length, fits: waits },
    ].filter(v => v.key === 'all' || (v.n > 0 && v.n < all.length));
    const view = views.find(v => v.key === only) || views[0];
    const list = all.filter(view.fits);
    const open = (g) => (isToday && g.inst ? navigate(`/project/${g.inst}?tab=reports`) : g.inst ? navigate(`/project/${g.inst}`) : openCalendar());

    const reportState = (g) => {
        if (!isToday || !g.inst) return null;
        const done = g.rep?.submitted_at;
        return (
            <span className={`inline-flex items-center gap-1.5 text-[13px] font-medium whitespace-nowrap ${done ? 'text-emerald-700' : late ? 'text-rose-700' : 'text-amber-700'}`}>
                {done ? <FaCheckCircle size={12.5} /> : <FaClock size={12.5} />}
                {done ? `Звіт о ${timeOf(done)}` : late ? 'Звіту немає' : 'Чекаємо звіт'}
            </span>
        );
    };

    return (
        <section className={`${T.card} overflow-hidden`}>
            <div className="px-5 min-h-[62px] py-3 flex flex-wrap items-center gap-x-4 gap-y-2">
                <h2 className={T.h2}>Виїзди {data && <span className="ml-1 text-[13px] font-semibold text-slate-500 tabular-nums">{all.length}</span>}</h2>
                <Segmented value={day} onChange={(v) => { setDay(v); setOnly('all'); }}
                    options={[{ value: today, label: 'Сьогодні' }, { value: tomorrow, label: tomorrow === shiftDay(today, 1) ? 'Завтра' : 'Понеділок' }]} />
                {views.length > 1 && (
                    <div className="flex flex-wrap gap-1.5" role="group" aria-label="Які виїзди показати">
                        {views.map(v => (
                            <button key={v.key} type="button" aria-pressed={v.key === view.key} onClick={() => setOnly(v.key)} className={pill(v.key === view.key, 'h-8 px-2.5 text-[12.5px]')}>
                                {v.label} <span className="tabular-nums">{v.n}</span>
                            </button>
                        ))}
                    </div>
                )}
                {data && !isToday && (sent
                    ? <Chip tone="ok" icon={FaPaperPlane}>надіслано {timeOf(pub.published_at)}</Chip>
                    : pub?.published_at ? <Chip tone="warn">змінено після надсилання</Chip>
                        : <Chip tone={all.length ? 'warn' : 'neutral'}>{all.length ? 'ще не надіслано' : 'ще не складено'}</Chip>)}
                <button type="button" onClick={openCalendar} className={`${T.link} ml-auto`}>
                    {!isToday && !sent ? 'Скласти й надіслати' : 'Календар'} <FaArrowRight size={11} />
                </button>
            </div>

            {data === null ? <Skeleton rows={3} /> : all.length === 0 ? (
                <div className="px-5 pb-7 pt-2 text-[13.5px] text-slate-500">
                    {isToday ? 'На сьогодні графіка немає' : 'Графік на цей день ще не складено'}
                </div>
            ) : (
                <div className="px-5">
                    <div aria-hidden="true" className={`hidden ${COLS} pb-2.5 text-[12.5px] font-medium text-slate-500`}>
                        <span>Об'єкт</span><span>Люди</span><span>Транспорт</span><span>{isToday ? 'Звіт бригади' : ''}</span><span />
                    </div>
                    {list.map(g => {
                        const crew = g.lead ? g.names.filter(n => n !== g.lead) : g.names;
                        return (
                            <button key={g.key} type="button" onClick={() => open(g)}
                                className={`group w-full text-left border-t border-slate-200/80 py-3.5 flex flex-wrap items-center gap-x-4 gap-y-2.5 ${COLS}`}>
                                <span className="min-w-0 w-full lg:w-auto">
                                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                        <span className="text-[15px] font-semibold text-slate-800 leading-snug break-words group-hover:text-indigo-700">{g.title}</span>
                                        {g.mine && <Chip tone="accent">мій</Chip>}
                                        {g.away && <Chip tone="warn" icon={FaSuitcase}>відрядження</Chip>}
                                    </span>
                                    <span className="block mt-0.5 text-[12.5px] text-slate-500 break-words"><Dots items={[g.inst && `СЕС-${g.inst}`, g.place, g.notes]} /></span>
                                </span>
                                <span className="min-w-0 w-full lg:w-auto flex items-center gap-2.5">
                                    {g.lead && <Portrait name={g.lead} />}
                                    <span className="min-w-0 text-[13px] leading-snug text-slate-600 break-words">
                                        {g.lead && <span className="block font-medium text-slate-800">{g.lead}</span>}
                                        {crew.join(', ') || (g.lead ? '' : 'без людей')}
                                    </span>
                                </span>
                                <span className="min-w-0 text-[13px] leading-snug text-slate-600 break-words">
                                    {g.transport ? (
                                        <span className="inline-flex items-start gap-2">
                                            {g.trip?.vehicle_id ? <FaShuttleVan size={13} className="mt-0.5 text-slate-400" /> : <FaCar size={13} className="mt-0.5 text-slate-400" />}
                                            <span>{g.transport}{g.driver && g.trip?.vehicle_id && <span className="block text-[12.5px] text-slate-500">водій {g.driver}</span>}</span>
                                        </span>
                                    ) : <span className="hidden lg:inline text-slate-300">—</span>}
                                </span>
                                <span className="min-w-0 flex flex-col gap-1 ml-auto lg:ml-0">
                                    {reportState(g)}
                                    {isToday && g.rep?.money_amount != null && !g.rep.money_payment_id && canSeeMoney(auth, g.obj) && (
                                        <span className="text-[12.5px] font-medium text-indigo-700 inline-flex items-center gap-1.5"><FaMoneyBillWave size={11.5} /> гроші не внесено</span>
                                    )}
                                    {isToday && g.rep?.day_status && g.rep.day_status !== 'ok' && (
                                        <span className="text-[12.5px] font-medium text-rose-700 inline-flex items-center gap-1.5"><FaExclamationTriangle size={11.5} /> проблема на об'єкті</span>
                                    )}
                                </span>
                                <FaChevronRight size={12.5} className="hidden lg:block text-slate-400 group-hover:text-indigo-600" />
                            </button>
                        );
                    })}
                    <div className="border-t border-slate-200/80 py-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px] text-slate-500">
                        <span><Dots items={[`${all.length} ${trips(all.length)}`, `${data.people} люд.`, data.cars && `${data.cars} авто`]} /></span>
                        {isToday && withObject > 0 && <span className={reported === withObject ? 'text-emerald-700' : late ? 'text-rose-700' : ''}>Звіти бригад: {reported} з {withObject}</span>}
                    </div>
                </div>
            )}

            {data && (data.free.length > 0 || data.off.length > 0) && (
                <div className="px-5 py-3 border-t border-slate-200/80 bg-[#fafbff] grid grid-cols-1 md:grid-cols-[minmax(0,2.6fr)_minmax(0,1fr)] gap-x-6 gap-y-1.5 text-[12.5px]">
                    <div className="flex items-start gap-2 min-w-0">
                        <FaUserCheck size={11} className="mt-1 text-emerald-600 flex-shrink-0" />
                        <span className="min-w-0 break-words text-slate-600">
                            <b className="font-semibold text-slate-800">{data.autoOff ? 'Не в графіку — вихідний' : 'Вільні монтажники'}: {data.free.length}</b>
                            {data.free.length > 0 && ` — ${data.free.join(', ')}`}
                        </span>
                    </div>
                    <div className="flex items-start gap-2 min-w-0">
                        <FaUserSlash size={11} className="mt-1 text-rose-500 flex-shrink-0" />
                        <span className="min-w-0 break-words text-slate-600">
                            <b className="font-semibold text-slate-800">Відсутні: {data.off.length}</b>
                            {data.off.length > 0 && ` — ${data.off.map(x => `${x.name} (${ABSENT_LABEL[x.status]})`).join(', ')}`}
                        </span>
                    </div>
                </div>
            )}
        </section>
    );
}

// =====================================================================
//  K-CORE · «Працівники → Історія» — хто де працював
//
//  Угорі — період з якого по яке. Ліворуч люди з кількістю днів,
//  праворуч — виїзди: «ОСББ Приклад, 8–18 грудня, 10 днів, відрядження».
//  Людину не обрано — видно всі об'єкти періоду і хто там був; обрано —
//  її виїзди, вихідні й відпустки. Виїзд розгортається по днях.
//  Що вважати одним виїздом — domain/trips.js. Період і людина — в адресі.
// =====================================================================

import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { FaArrowRight, FaCheck, FaChevronDown, FaChevronLeft, FaChevronRight, FaHardHat, FaSuitcase } from './ui/icons';

import { supabase } from './supabaseClient';
import { Dots, T, Chip, EmptyState, SearchInput, Skeleton, useToast, humanError } from './ui';
import PeriodPicker, { usePeriod } from './ui/PeriodPicker';
import { inSchedule } from './domain/access';
import { daysBetween, isSunday, isoDay, parseDay, rangeText, shiftDay } from './domain/period';
import { visitsOf } from './domain/trips';
import { count } from './domain/words';
import { fetchAll } from './utils/fetchAll';
import { loadAbsences, loadSchedule } from './utils/scheduleData';

const ABSENCE = { OFF: 'Вихідний', VACATION: 'Відпустка', SICK_LEAVE: 'Лікарняний' };
const days = (n) => count(n, 'день', 'дні', 'днів');
const roleOf = (e) => (e.role === 'installer' ? (Number(e.tier) === 1 ? 'бригадир' : 'монтажник') : e.position || 'офіс');

export default function EmployeeHistoryPage() {
    const [params, setParams] = useSearchParams();
    const [period, setPeriod] = usePeriod();
    const { from, to } = period;
    const today = isoDay();
    const pickedId = Number(params.get('p')) || null;
    const wholeTeam = params.get('p') === 'all';        // на телефоні «Уся команда» — окремий екран
    const pick = (id) => setParams(prev => { const p = new URLSearchParams(prev); if (id) p.set('p', String(id)); else p.delete('p'); return p; });

    const toast = useToast();
    const [people, setPeople] = useState(null);
    const [data, setData] = useState(null);      // { rows, absent, reports } за період
    const [q, setQ] = useState('');

    useEffect(() => {
        supabase.from('employees').select('id, custom_id, name, position, role, tier, in_schedule, hidden_from_list, access_blocked_at')
            .order('name').then(({ data: d }) => setPeople(d || []));
    }, []);
    useEffect(() => {
        let alive = true;
        setData(null);
        Promise.all([
            loadSchedule(from, to), loadAbsences(from, to),
            fetchAll(() => supabase.from('installer_reports').select('id, installation_custom_id, work_date').gte('work_date', from).lte('work_date', to).not('submitted_at', 'is', null).order('id')),
        ]).then(([rows, absent, reports]) => { if (alive) setData({ rows, absent, reports: new Set(reports.map(r => `${r.installation_custom_id}|${r.work_date}`)) }); })
            .catch(e => { if (alive) { toast(humanError(e), 'error'); setData({ rows: [], absent: new Map(), reports: new Set() }); } });
        return () => { alive = false; };
    }, [from, to, toast]);

    const nameOf = useMemo(() => new Map((people || []).map(e => [e.custom_id, e.name])), [people]);
    const byPerson = useMemo(() => {
        const m = new Map();
        (data?.rows || []).forEach(r => {
            if (data.absent.get(r.emp)?.has(r.date)) return;
            if (!m.has(r.emp)) m.set(r.emp, { rows: [], days: new Set(), trips: new Set() });
            const c = m.get(r.emp);
            c.rows.push(r);
            if (r.date <= today) { c.days.add(r.date); if (r.trip) c.trips.add(r.date); }
        });
        return m;
    }, [data, today]);

    // Лише ті, хто в графіку монтажу; прихований (тимчасовий) — якщо працював у цьому періоді
    const list = useMemo(() => (people || [])
        .filter(e => !e.access_blocked_at && inSchedule(e) && (!e.hidden_from_list || byPerson.has(e.custom_id)))
        .filter(e => !q.trim() || e.name.toLowerCase().includes(q.trim().toLowerCase())), [people, byPerson, q]);

    const picked = (people || []).find(e => e.custom_id === pickedId) || null;
    const loading = people === null || data === null;

    // Хто був на тому ж об'єкті того ж дня
    const crewOf = useMemo(() => {
        const m = new Map();
        (data?.rows || []).forEach(r => { const k = `${r.key}|${r.date}`; if (!m.has(k)) m.set(k, new Set()); m.get(k).add(r.emp); });
        return m;
    }, [data]);

    return (
        <div className="max-w-[1300px] p-3 sm:px-7 sm:pt-1 sm:pb-6 space-y-4 text-slate-800">
            <PeriodPicker value={period} onChange={setPeriod} />

            <div className="grid grid-cols-1 lg:grid-cols-[300px_minmax(0,1fr)] gap-4 items-start">
                <section className={`${T.card} overflow-hidden ${picked || wholeTeam ? 'hidden lg:block' : ''}`}>
                    <div className="p-3 border-b border-slate-200/80"><SearchInput value={q} onChange={setQ} placeholder="Пошук людини" /></div>
                    {loading ? <Skeleton rows={8} /> : (
                        <ul className="divide-y divide-slate-200/70 lg:max-h-[calc(100vh-230px)] lg:overflow-y-auto custom-scrollbar">
                            {!q.trim() && (
                                <li>
                                    <button type="button" onClick={() => pick('all')} aria-current={!picked ? 'true' : undefined}
                                        className={`w-full text-left px-4 min-h-[48px] text-[14px] font-semibold ${!picked ? 'bg-indigo-50 text-indigo-800' : 'text-slate-900 hover:bg-slate-50'}`}>Уся команда</button>
                                </li>
                            )}
                            {list.map(e => {
                                const c = byPerson.get(e.custom_id);
                                const on = e.custom_id === pickedId;
                                return (
                                    <li key={e.custom_id}>
                                        <button type="button" onClick={() => pick(e.custom_id)} aria-current={on ? 'true' : undefined}
                                            className={`w-full text-left px-4 py-2.5 min-h-[52px] flex items-center gap-3 ${on ? 'bg-indigo-50' : 'hover:bg-slate-50'}`}>
                                            <span className={`min-w-0 flex-1 text-[14px] font-semibold break-words ${on ? 'text-indigo-800' : 'text-slate-900'}`}>{e.name}</span>
                                            <span className="flex-shrink-0 text-right leading-tight tabular-nums">
                                                <span className={`block text-[13.5px] ${c?.days.size ? 'font-semibold text-slate-900' : 'text-slate-500'}`}>{c?.days.size ? days(c.days.size) : 'не було'}</span>
                                                {c?.trips.size > 0 && <span className="block text-[12.5px] text-amber-800">відрядження {days(c.trips.size)}</span>}
                                            </span>
                                            <FaChevronRight size={10} className="text-slate-300 flex-shrink-0 lg:hidden" />
                                        </button>
                                    </li>
                                );
                            })}
                            {!list.length && <li className="px-4 py-8 text-center text-[13.5px] text-slate-600">Нікого не знайдено</li>}
                        </ul>
                    )}
                </section>

                <div className={`min-w-0 ${picked || wholeTeam ? '' : 'hidden lg:block'}`}>
                    {loading ? <div className={T.card}><Skeleton rows={8} /></div>
                        : picked ? <Person key={picked.custom_id} person={picked} mine={byPerson.get(picked.custom_id)} absent={data.absent.get(picked.custom_id) || new Map()} period={period} today={today}
                            reports={data.reports} crewOf={crewOf} nameOf={nameOf} onBack={() => pick(null)} />
                            : <Team rows={data.rows} absent={data.absent} period={period} today={today} reports={data.reports} crewOf={crewOf} nameOf={nameOf} onBack={() => pick(null)} />}
                </div>
            </div>
        </div>
    );
}

const Back = ({ onClick }) => (
    <button type="button" onClick={onClick} aria-label="До списку людей" className="lg:hidden w-10 h-10 -ml-2.5 -my-1.5 rounded-lg flex items-center justify-center text-slate-600 hover:bg-slate-100 flex-shrink-0"><FaChevronLeft size={13} /></button>
);

/* ------------------------------ Уся команда ------------------------------ */

function Team({ rows, absent, period, today, reports, crewOf, nameOf, onBack }) {
    const visits = useMemo(() => visitsOf(rows.filter(r => r.id && !absent.get(r.emp)?.has(r.date))).sort((a, b) => b.to.localeCompare(a.to) || b.from.localeCompare(a.from)), [rows, absent]);
    return (
        <section className={`${T.card} overflow-hidden`}>
            <div className="px-4 sm:px-5 pt-3.5 pb-1 flex items-center gap-1">
                <Back onClick={onBack} />
                <h2 className="text-[16px] font-bold tracking-[-0.015em] text-slate-900">Де працювали {rangeText(period.from, period.to, today)}</h2>
            </div>
            {visits.length === 0 ? <EmptyState icon={FaHardHat} title="За цей період виїздів немає" /> : (
                <ul className="divide-y divide-slate-200/70">
                    {visits.map(v => <Visit key={`${v.key}-${v.from}`} visit={v} today={today} reports={reports} crewOf={crewOf} nameOf={nameOf} />)}
                </ul>
            )}
        </section>
    );
}

/* ------------------------------ Одна людина ------------------------------ */

function Person({ person, mine, absent, period, today, reports, crewOf, nameOf, onBack }) {
    const { from, to } = period;
    const view = useMemo(() => {
        const rows = mine?.rows || [];
        const worked = new Set(rows.map(r => r.date));
        const end = to < today ? to : today;
        // Вихідні пн–сб до сьогодні: позначені й ті, де людини просто немає в графіку
        const all = from <= end ? daysBetween(from, end).filter(d => !isSunday(d)) : [];
        const off = all.filter(d => absent.get(d) === 'OFF' || (!absent.has(d) && !worked.has(d))).length;
        const leave = [...absent].filter(([, s]) => s !== 'OFF').length;
        // Відпустка й лікарняний — відрізками, поруч із виїздами
        const gone = [];
        [...absent].sort((a, b) => a[0].localeCompare(b[0])).forEach(([date, status]) => {
            const last = gone[gone.length - 1];
            if (last && last.status === status && shiftDay(last.to, 1) === date) last.to = date;
            else gone.push({ status, from: date, to: date });
        });
        return {
            off, leave,
            objects: new Set(rows.filter(r => r.id && r.date <= today).map(r => r.id)).size,
            planned: [...worked].filter(d => d > today).length,
            items: [...visitsOf(rows).map(v => ({ to: v.to, visit: v })), ...gone.map(g => ({ to: g.to, gone: g }))].sort((a, b) => b.to.localeCompare(a.to)),
        };
    }, [mine, absent, from, to, today]);

    const facts = [
        ['Працює', mine?.days.size ? days(mine.days.size) : 'не було'],
        ["Об'єктів", view.objects],
        ['У відрядженні', mine?.trips.size ? days(mine.trips.size) : 'не було'],
        ['Вихідних', view.off],
        ...(view.leave ? [['Відпустка, лікарняний', days(view.leave)]] : []),
        ...(view.planned ? [['Ще заплановано', days(view.planned)]] : []),
    ];

    return (
        <section className={`${T.card} overflow-hidden`}>
            <div className="px-4 sm:px-5 pt-4 pb-4 border-b border-slate-200">
                <div className="flex items-start gap-1">
                    <Back onClick={onBack} />
                    <div className="min-w-0">
                        <h2 className="text-[19px] leading-tight font-bold text-slate-900 break-words">{person.name}</h2>
                        <p className="mt-0.5 text-[13.5px] text-slate-600">{roleOf(person)}, {rangeText(from, to, today)}</p>
                    </div>
                </div>
                <dl className="mt-3.5 flex flex-wrap gap-x-8 gap-y-3">
                    {facts.map(([l, v]) => <div key={l}><dt className="text-[12.5px] text-slate-500">{l === 'Працює' ? "На об'єктах" : l}</dt><dd className="text-[15px] font-semibold text-slate-900 tabular-nums">{v}</dd></div>)}
                </dl>
            </div>
            {view.items.length === 0 ? <EmptyState icon={FaHardHat} title="За цей період виїздів немає" /> : (
                <ul className="divide-y divide-slate-200/70">
                    {view.items.map(it => (it.visit
                        ? <Visit key={`${it.visit.key}-${it.visit.from}`} visit={it.visit} today={today} reports={reports} crewOf={crewOf} nameOf={nameOf} me={person.custom_id} />
                        : (
                            <li key={`g-${it.gone.from}`} className="px-4 sm:px-5 py-3 flex flex-wrap items-baseline gap-x-3 text-[14px]">
                                <span className="sm:w-[190px] font-semibold text-slate-900">{rangeText(it.gone.from, it.gone.to, today)}</span>
                                <span className={it.gone.status === 'OFF' ? 'text-slate-600' : 'font-semibold text-rose-700'}>{ABSENCE[it.gone.status]}</span>
                            </li>
                        )))}
                </ul>
            )}
        </section>
    );
}

/* ------------------------------- Один виїзд ------------------------------ */

function Visit({ visit: v, today, reports, crewOf, nameOf, me = null }) {
    const [open, setOpen] = useState(false);
    const r = v.rows[0];
    const names = (dates) => [...new Set(dates.flatMap(d => [...(crewOf.get(`${v.key}|${d}`) || [])]))].filter(id => id !== me).map(id => nameOf.get(id) || `Працівник ${id}`).sort((a, b) => a.localeCompare(b, 'uk'));
    const crew = names(v.days);
    const done = v.days.filter(d => d <= today);
    const noReport = r.id ? done.filter(d => d < today && !reports.has(`${v.key}|${d}`)) : [];
    const oneDay = v.days.length === 1;
    return (
        <li>
            <button type="button" onClick={() => setOpen(x => !x)} aria-expanded={open} className={`w-full text-left px-4 sm:px-5 py-3 flex items-start gap-3 transition-colors ${open ? 'bg-slate-50' : 'hover:bg-slate-50'}`}>
                <span className="min-w-0 flex-1 sm:grid sm:grid-cols-[190px_minmax(0,1fr)] sm:gap-x-4">
                    <span className="block">
                        <span className="text-[14px] font-semibold text-slate-900 tabular-nums">{rangeText(v.from, v.to, today)}</span>
                        <span className="sm:block text-[13px] text-slate-600">{oneDay ? <><span className="sm:hidden">, </span>{parseDay(v.from).toLocaleDateString('uk-UA', { weekday: 'long' })}</> : <><span className="sm:hidden">, </span>{days(v.days.length)}</>}</span>
                    </span>
                    <span className="block mt-1 sm:mt-0 min-w-0">
                        <span className="block text-[14.5px] font-semibold leading-snug text-slate-900 break-words">{r.title}</span>
                        <span className="block text-[13px] text-slate-600 break-words"><Dots items={[r.id ? `СЕС-${r.id}` : 'завдання без об\'єкта', r.place]} /></span>
                        {crew.length > 0 && <span className="block text-[13px] text-slate-700 break-words">{me ? 'разом: ' : ''}{crew.join(', ')}</span>}
                        {(v.trips.length > 0 || v.from > today || noReport.length > 0) && (
                            <span className="mt-1.5 flex flex-wrap gap-1.5">
                                {v.trips.length > 0 && <Chip tone="warn" icon={FaSuitcase}>відрядження{v.trips.length < v.days.length ? `, ${days(v.trips.length)}` : ''}</Chip>}
                                {v.from > today && <Chip tone="info">заплановано</Chip>}
                                {noReport.length > 0 && <Chip tone="neutral">без звіту {days(noReport.length)}</Chip>}
                            </span>
                        )}
                    </span>
                </span>
                <FaChevronDown size={11} className={`mt-1.5 text-slate-400 flex-shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
            </button>
            {open && (
                <div className="px-4 sm:px-5 pb-3 bg-slate-50 sm:pl-[calc(1.25rem+190px+1rem)]">
                    <ul className="divide-y divide-slate-200/70 border-t border-slate-200/70">
                        {v.days.map(d => {
                            const notes = [...new Set(v.rows.filter(x => x.date === d && x.note).map(x => x.note))];
                            const with_ = names([d]);
                            return (
                                <li key={d} className="py-2 flex flex-wrap items-baseline gap-x-3 gap-y-0.5 text-[13px]">
                                    <span className="w-[86px] font-semibold text-slate-900 tabular-nums">{parseDay(d).toLocaleDateString('uk-UA', { weekday: 'short', day: 'numeric', month: 'short' }).replace('.', '')}</span>
                                    <span className="min-w-0 flex-1 basis-[160px] text-slate-700 break-words"><Dots items={[with_.join(', '), ...notes]} /></span>
                                    {v.trips.includes(d) && v.trips.length < v.days.length && <span className="text-amber-800">відрядження</span>}
                                    {r.id && d <= today && (reports.has(`${v.key}|${d}`) ? <span className="inline-flex items-center gap-1 text-emerald-700"><FaCheck size={9} /> звіт</span> : d < today && <span className="text-slate-500">без звіту</span>)}
                                </li>
                            );
                        })}
                    </ul>
                    {r.id && <a href={`#/project/${r.id}`} className="mt-2 min-h-[36px] inline-flex items-center gap-1.5 text-[13px] font-semibold text-indigo-600 hover:underline">Відкрити об'єкт <FaArrowRight size={9} /></a>}
                </div>
            )}
        </li>
    );
}

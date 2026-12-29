// =====================================================================
//  K-CORE · Матеріали по об'єктах
//
//  Список за тим, де об'єкт зараз: «Їдуть» (є в графіку) → «В роботі» →
//  «Запуск» → «До погодження» → «Призупинені» → «Завершені». У кожного —
//  один наступний крок (domain/supply nextStep), а не набір лічильників.
//  Фільтр «Що зробити» працює поверх групи. Усе — в адресі
//  (?st=&f=&mine=&obj=), тож «Назад» і посилання повертають те саме.
//  Відкритий об'єкт — ObjectSupply (той самий, що у вкладці «Матеріали»
//  картки об'єкта).
// =====================================================================

import React, { useCallback, useMemo, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { FaHardHat, FaBell, FaChevronDown, FaChevronRight, FaCog, FaUndo, FaShieldAlt } from '../../ui/icons';

import { useAuth } from '../../AuthProvider';
import { Dots, T, Btn, Chip, Card, EmptyState, Skeleton } from '../../ui';
import { PHASES, tripLabel } from '../../domain/supply';
import { useBack } from '../../utils/navHistory';
import { getStageGroupLabel } from '../../domain/stages';
import ObjectSupply from '../provisioning/ObjectSupply';
import SupplyAutomation from '../SupplyAutomation';
import useSupplyAlerts from './useSupplyAlerts';
import { LoadError } from './parts';

const TODO = [
    { key: 'any', label: 'Усі', test: () => true },
    { key: 'spec', label: 'Потрібна специфікація', test: o => o.step.key === 'spec' },
    { key: 'give', label: 'Є що взяти зі складу', test: o => o.counts.give > 0 },
    { key: 'buy', label: 'Треба докупити', test: o => o.counts.buy > 0 },
    { key: 'way', label: 'Чекаємо поставку', test: o => o.counts.way > 0 },
    { key: 'back', label: 'Повернути зайве', test: o => o.leftovers > 0 },
    { key: 'done', label: 'Усе видано', test: o => o.step.key === 'done' },
];
// Старі посилання (?st=active&f=missing) теж працюють
const OLD_ST = { active: 'now', completed: 'closed', all: 'open' };
const OLD_F = { act: 'give', missing: 'buy', waiting: 'way', ready: 'done', nospec: 'spec', leftover: 'back' };

export default function ObjectsPage({ supply, loading, error, reload, search = '' }) {
    const { can } = useAuth();
    const navigate = useNavigate();
    const location = useLocation();
    const [params, setParams] = useSearchParams();
    const [autoOpen, setAutoOpen] = useState(false);
    const [alertsOpen, setAlertsOpen] = useState(false);
    const [limit, setLimit] = useState(40);

    const st = OLD_ST[params.get('st')] || params.get('st') || 'now';
    const f = OLD_F[params.get('f')] || params.get('f') || 'any';
    const mine = params.get('mine') === '1';
    const obj = Number(params.get('obj')) || null;
    const patch = useCallback((changes, options) => setParams(prev => {
        const p = new URLSearchParams(prev);
        Object.entries(changes).forEach(([k, v]) => { if (v == null || v === false) p.delete(k); else p.set(k, String(v)); });
        return p;
    }, options), [setParams]);

    const openObject = useCallback((id, extra = {}) => patch({ obj: id, ...extra }, { state: { fromList: true } }), [patch]);
    // Відкрили зі списку чи з іншої сторінки (Планування, картка) — повертаємось саме туди
    const { prev } = useBack('/provisioning');
    const fromElsewhere = !location.state?.fromList && prev && !/^\/provisioning\?.*obj=/.test(prev.path) ? prev : null;
    const closeObject = () => { if (location.state?.fromList || fromElsewhere) navigate(-1); else patch({ obj: null, do: null }, { replace: true }); };

    const alerts = useSupplyAlerts({ onOpen: openObject, onSpec: (id) => openObject(id, { do: 'protection' }) });

    // «Зараз» — хто їде й хто в роботі: це щоденний список
    const inGroup = useCallback((o, key) => (key === 'now' ? ['trip', 'work'].includes(o.phase) : key === 'open' ? o.phase !== 'closed' : o.phase === key), []);
    const base = useMemo(() => {
        const q = search.trim().toLowerCase().replace(/^сес-?\s*/, '');
        return (supply?.objects || []).filter(o => (!mine || o.mine)
            && (!q || o.name.toLowerCase().includes(q) || String(o.id).includes(q) || o.client.toLowerCase().includes(q) || o.clientName.toLowerCase().includes(q) || o.place.toLowerCase().includes(q)));
    }, [supply, mine, search]);
    // Шукають — отже, по всіх групах: інакше «не знайдено», хоча об'єкт є
    const searching = search.trim().length > 0;
    const scoped = useMemo(() => (searching ? base : base.filter(o => inGroup(o, st))), [base, st, searching, inGroup]);
    const list = useMemo(() => scoped.filter((TODO.find(t => t.key === f) || TODO[0]).test), [scoped, f]);

    if (error && !supply) return <LoadError error={error} onRetry={reload} />;
    if (loading) return <div className={T.card}><Skeleton rows={7} /></div>;

    const selected = obj ? supply.byId.get(obj) : null;
    if (obj && selected) {
        return (
            <div className="max-w-[1300px] w-full">
                <ObjectSupply key={obj} o={selected} supply={supply} onBack={closeObject} backLabel={fromElsewhere?.name} onChanged={() => { reload(); alerts.reload(); }}
                    startWith={params.get('do')} onStarted={() => patch({ do: null }, { replace: true, state: location.state })}
                    alertsNode={alerts.byObject.has(obj) && (
                        <Card pad="p-0" className="border-amber-200 overflow-hidden"><div className="divide-y divide-slate-200/70">{alerts.byObject.get(obj).map(a => alerts.render(a, true))}</div></Card>
                    )} />
            </div>
        );
    }

    const groupBtn = (key, label, hint) => (
        <button key={key} type="button" title={hint || undefined} aria-pressed={st === key && !searching} onClick={() => { patch({ st: key === 'now' ? null : key }, { replace: true }); setLimit(40); }}
            className={`h-10 px-3 rounded-lg border text-[13px] font-semibold whitespace-nowrap flex-shrink-0 ${st === key && !searching ? 'bg-indigo-50 border-indigo-200 text-indigo-700' : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'}`}>
            {label} <span className={`tabular-nums ${st === key && !searching ? 'opacity-70' : 'text-slate-400'}`}>{base.filter(o => inGroup(o, key)).length}</span>
        </button>
    );

    return (
        <div className="max-w-[1300px] w-full space-y-3">
            {obj && !selected && <div className={`${T.card} p-3.5 text-[13.5px] text-slate-700`}>Об'єкт СЕС-{obj} скасовано або втрачено — у матеріалах його немає. <button type="button" className="font-semibold text-indigo-700 hover:underline" onClick={() => navigate(`/project/${obj}`)}>Картка об'єкта</button></div>}

            <div className="flex flex-wrap items-center gap-1.5">
                {groupBtn('now', 'Зараз', 'їдуть і в роботі')}
                {PHASES.filter(p => p.key !== 'trip' && p.key !== 'work').map(p => groupBtn(p.key, p.label, p.hint))}
                <button type="button" aria-pressed={mine} onClick={() => patch({ mine: mine ? null : 1 }, { replace: true })}
                    className={`h-10 px-3 rounded-lg border text-[13px] font-semibold flex-shrink-0 ml-auto ${mine ? 'bg-indigo-50 border-indigo-200 text-indigo-700' : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'}`}>Мої</button>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1" role="group" aria-label="Що зробити">
                {TODO.map(t => {
                    const n = scoped.filter(t.test).length;
                    if (!n && f !== t.key) return null;
                    return (
                        <button key={t.key} type="button" aria-pressed={f === t.key} onClick={() => patch({ f: t.key === 'any' ? null : t.key }, { replace: true })}
                            className={`h-9 text-[13px] font-semibold border-b-2 ${f === t.key ? 'border-indigo-600 text-indigo-700' : 'border-transparent text-slate-500 hover:text-slate-800'}`}>
                            {t.label} <span className="tabular-nums opacity-70">{n}</span>
                        </button>
                    );
                })}
            </div>

            {alerts.alerts.length > 0 && (
                <Card pad="p-0" className="border-amber-200 overflow-hidden">
                    <button type="button" onClick={() => setAlertsOpen(v => !v)} aria-expanded={alertsOpen} className="w-full px-3.5 min-h-[44px] bg-amber-50 flex items-center gap-2 text-left">
                        <FaBell className="text-amber-600 flex-shrink-0" size={12} />
                        <span className="text-[13px] font-bold text-amber-900">Нагадування про ел. захист · {alerts.alerts.length}</span>
                        {alerts.overdue > 0 && <Chip tone="danger">{alerts.overdue} прострочено</Chip>}
                        <FaChevronDown size={11} className={`ml-auto text-amber-500 transition-transform ${alertsOpen ? 'rotate-180' : ''}`} />
                    </button>
                    {alertsOpen && <div className="divide-y divide-slate-200/70 border-t border-amber-100">{alerts.alerts.map(a => alerts.render(a))}</div>}
                </Card>
            )}

            <div className={`${T.card} overflow-hidden`}>
                {list.length === 0 ? <EmptyState icon={FaHardHat} title="Об'єктів не знайдено" hint="Змініть групу або пошук." /> : (
                    <ul className="divide-y divide-slate-200/70">
                        {list.slice(0, limit).map((o, i) => {
                            const c = o.counts;
                            const head = (i === 0 || list[i - 1].phase !== o.phase) && (st === 'now' || st === 'open' || searching);
                            const more = [c.buy > 0 && o.step.key !== 'buy' && `докупити ${c.buy}`, c.way > 0 && o.step.key !== 'way' && `в дорозі ${c.way}`, c.reserved > 0 && `у резерві ${c.reserved}`].filter(Boolean).join(' · ');
                            return (
                                <React.Fragment key={o.id}>
                                    {head && <li className="px-3.5 py-1.5 bg-slate-50 text-[12px] font-semibold text-slate-500">{PHASES.find(p => p.key === o.phase).label}</li>}
                                    <li>
                                        <button type="button" onClick={() => openObject(o.id)}
                                            className="w-full text-left px-3.5 py-3 grid gap-x-4 gap-y-2 md:grid-cols-[minmax(0,1fr)_170px_250px_14px] md:items-center hover:bg-slate-50 active:bg-slate-100">
                                            <span className="min-w-0">
                                                <span className="block text-[14px] font-bold text-slate-900 break-words leading-snug">{o.name}</span>
                                                <span className="block text-[12.5px] text-slate-500 break-words mt-0.5">
                                                    <Dots items={[`СЕС-${o.id}`, o.place, o.stage && getStageGroupLabel(o.stage), o.manager]} />
                                                </span>
                                                {(o.visit || o.leftovers > 0 || alerts.byObject.has(o.id)) && (
                                                    <span className="flex flex-wrap gap-1.5 mt-1.5">
                                                        {o.phase === 'trip' && <Chip tone="accent">їдуть {tripLabel(o.visit.date, supply.today)}</Chip>}
                                                        {o.leftovers > 0 && <Chip tone="warn" icon={FaUndo}>повернути зайве: {o.leftovers}</Chip>}
                                                        {alerts.byObject.has(o.id) && <Chip tone="warn" icon={FaShieldAlt}>ел. захист</Chip>}
                                                    </span>
                                                )}
                                            </span>
                                            <span className="block">
                                                {c.all > 0 ? (<>
                                                    <span className="flex justify-between text-[12.5px] text-slate-500"><span>видано</span><b className="tabular-nums text-slate-800">{c.done} з {c.all}</b></span>
                                                    <span className="mt-1 h-1.5 rounded-full bg-slate-200 overflow-hidden flex"><span className="bg-emerald-500 h-full" style={{ width: `${(c.done / c.all) * 100}%` }} /></span>
                                                </>) : o.extra.length > 0 && <span className="text-[12.5px] text-slate-500">видано без специфікації: {o.extra.length}</span>}
                                            </span>
                                            <span className="flex md:flex-col md:items-start flex-wrap gap-x-2 gap-y-1 items-center">
                                                {o.step.key !== 'none' && (o.step.key === 'early' ? <span className="text-[12.5px] text-slate-400">{o.step.label}</span> : <Chip tone={o.step.tone}>{o.step.label}</Chip>)}
                                                {o.step.key === 'none' && <span className="text-[12.5px] text-slate-500">{o.step.label}</span>}
                                                {more && <span className="text-[12px] text-slate-500"><Dots text={more} /></span>}
                                            </span>
                                            <FaChevronRight size={10} className="hidden md:block text-slate-300" />
                                        </button>
                                    </li>
                                </React.Fragment>
                            );
                        })}
                    </ul>
                )}
                {list.length > limit && (
                    <button type="button" onClick={() => setLimit(n => n + 60)} className="w-full h-11 border-t border-slate-200/80 text-[13px] font-semibold text-indigo-700 hover:bg-slate-50">Показати ще · {list.length - limit}</button>
                )}
            </div>

            {can('provisioning', 'edit') && (
                <div>
                    <Btn size="sm" variant="ghost" icon={FaCog} onClick={() => setAutoOpen(v => !v)} aria-expanded={autoOpen}>Що програма робить сама</Btn>
                    {autoOpen && <Card pad="p-0" className="overflow-hidden mt-2"><SupplyAutomation bare onChanged={alerts.reload} /></Card>}
                </div>
            )}
        </div>
    );
}

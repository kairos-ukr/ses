// =====================================================================
//  K-CORE · Склад · «Виїзди»
//
//  День комірника: хто їде за графіком і що кому дати. Для кожного об'єкта
//  — список по складах (що взяти), чого немає і що чекаємо назад.
//   • «Відкласти» (звечора) — ставить комплект у резерв під об'єкт;
//   • «Видати» (зранку) — усе одним списком з обох складів, одна накладна;
//   • «Аркуш» — той самий список на папір, із колонкою «Взято».
//  Винятки: немає специфікації — видати вручну або внести комплектацію;
//  виїзд на заміри — матеріали не потрібні; терміновий виїзд поза
//  графіком — «Інша видача».
//  Цифри — domain/supply (ті самі, що в «Об'єктах» і «Що докупити»).
// =====================================================================

import React, { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { FaTruckLoading, FaArrowUp, FaLock, FaUsers, FaPrint, FaClipboardList, FaUndo, FaCheck, FaShoppingCart, FaChevronRight } from '../../ui/icons';

import { useAuth } from '../../AuthProvider';
import { Dots, T, Btn, Chip, Skeleton, EmptyState, useIsMobile, useToast, humanError, num } from '../../ui';
import { dayDiff, normalizeEarly, planKit, r3, tripLabel } from '../../domain/supply';
import { printPickingList } from '../../utils/pickingListPrint';
import { KitPanel, LoadError, SimilarNote, posWord, objWord } from '../supply/parts';
import DirectSaleModal from '../DirectSaleModal';

const longDay = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString('uk-UA', { weekday: 'long', day: 'numeric', month: 'long' });
const plusDay = (iso) => { const d = new Date(`${iso}T12:00:00`); d.setDate(d.getDate() + 1); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };

const Head = ({ children, tone = 'text-slate-500' }) => <div className={`text-[12px] font-semibold ${tone} pt-2 pb-0.5`}>{children}</div>;
const Row = ({ name, qty, unit, children, tone = 'text-slate-900' }) => (
    <li className="py-1.5 flex items-start gap-3 text-[13px]">
        <span className={`min-w-0 flex-1 break-words leading-snug ${tone}`}>{name}{children}</span>
        <b className="tabular-nums whitespace-nowrap">{num(qty)} {unit}</b>
    </li>
);

export default function DispatchPage({ supply, raw, today, loading, error, reload }) {
    const { can, employee } = useAuth();
    const toast = useToast();
    const navigate = useNavigate();
    const [params, setParams] = useSearchParams();
    const tomorrow = plusDay(today);

    const dates = useMemo(() => {
        const set = new Set([today, tomorrow]);
        (supply?.objects || []).forEach(o => o.visits.forEach(v => set.add(v.date)));
        return [...set].filter(d => d >= today).sort();
    }, [supply, today, tomorrow]);
    // Після обіду комплект збирають уже на завтра
    const asked = params.get('day');
    const date = dates.includes(asked) ? asked : (new Date().getHours() >= 13 ? tomorrow : today);
    const setDate = (d) => setParams(p => { const x = new URLSearchParams(p); x.set('day', d); return x; }, { replace: true });

    const [kit, setKit] = useState(null);         // { id, mode }
    const [issue, setIssue] = useState(null);     // форма довільної видачі: { installationId }

    const canIssue = can('stock', 'add');
    const canReserve = can('stock', 'add') || can('provisioning', 'edit');

    const given = useMemo(() => {
        const m = new Map();
        (raw?.given || []).forEach(g => { if (!m.has(g.installation_custom_id)) m.set(g.installation_custom_id, new Set()); m.get(g.installation_custom_id).add(g.nomenclature_id); });
        return m;
    }, [raw]);

    const trips = useMemo(() => {
        const order = { spec: 0, issue: 1, buy: 2, way: 3, done: 4 };
        return (supply?.objects || []).filter(o => o.visits.some(v => v.date === date)).map(o => {
            const survey = normalizeEarly(o.stage);
            const plan = planKit(o.lines, supply.stock, 'issue');
            const byWh = new Map();
            plan.filter(p => p.on).forEach(p => { if (!byWh.has(p.whName)) byWh.set(p.whName, []); byWh.get(p.whName).push(p); });
            return {
                o, survey, crew: o.visits.find(v => v.date === date).crew,
                byWh: [...byWh.entries()].sort((a, b) => b[1].length - a[1].length),
                give: plan.filter(p => p.on).length,
                toReserve: o.lines.filter(l => l.stock > 0).length,
                absent: o.lines.filter(l => l.buy > 0 || l.way > 0),
                back: (raw?.leftovers || []).filter(l => l.installation_custom_id === o.id && Number(l.to_return) > 0),
            };
        }).sort((a, b) => Number(a.survey) - Number(b.survey) || (order[a.o.step.key] ?? 5) - (order[b.o.step.key] ?? 5) || b.give - a.give);
    }, [supply, raw, date]);

    // Дві колонки без порожніх дір: наступна картка йде туди, де зараз коротше
    const narrow = useIsMobile(1100);
    const columns = useMemo(() => {
        if (narrow) return [trips];
        const cols = [[], []], size = [0, 0];
        trips.forEach(t => {
            const i = size[0] <= size[1] ? 0 : 1;
            cols[i].push(t);
            size[i] += 6 + (t.survey ? 0 : t.give + t.absent.length * 1.5 + t.back.length);
        });
        return cols;
    }, [trips, narrow]);

    const print = async (t) => {
        const rows = planKit(t.o.lines, supply.stock, 'issue').filter(p => p.on)
            .map(p => ({ name: p.name, sku: p.sku, unit: p.unit, outstanding: p.qty, available: r3((supply.stock.get(p.nomId) || []).find(s => s.whId === p.whId)?.onHand ?? p.qty), note: `склад «${p.whName}»` }));
        const absent = t.absent.map(l => ({ name: l.name, sku: l.sku, unit: l.unit, outstanding: r3(l.buy + l.way), available: 0, note: l.buy > 0 ? 'докупити' : 'в дорозі' }));
        try {
            await printPickingList({
                doc: {
                    number: `СЕС-${t.o.id}`, date: new Date().toISOString(), neededBy: date, warehouse: t.byWh.map(([n]) => n).join(', '),
                    recipient: `${t.o.name}${t.o.place ? `, ${t.o.place}` : ''}`, purpose: "Видача під об'єкт", requestedBy: employee?.name,
                    notes: t.crew.length ? `Бригада: ${t.crew.map(p => (p.lead ? `${p.name} (бригадир)` : p.name)).join(', ')}` : '',
                },
                rows: [...rows, ...absent],
            });
        } catch (e) { toast(humanError(e), 'error'); }
    };

    if (error && !supply) return <LoadError error={error} onRetry={reload} />;
    if (loading) return <div className={T.card}><Skeleton rows={6} /></div>;

    const real = trips.filter(t => !t.survey);
    const noSpec = real.filter(t => !t.o.lines.length).length;
    const giveAll = real.reduce((s, t) => s + t.give, 0);
    const buyAll = real.reduce((s, t) => s + t.o.counts.buy, 0);

    return (
        <div className="max-w-[1300px] w-full space-y-3">
            <div className="flex flex-wrap items-center gap-2">
                <div className="flex flex-wrap gap-1.5">
                    {dates.map(d => (
                        <button key={d} type="button" onClick={() => { setDate(d); setKit(null); }} aria-pressed={d === date}
                            className={`h-10 px-3.5 rounded-lg border text-[13px] font-semibold whitespace-nowrap first-letter:uppercase flex-shrink-0
                                ${d === date ? 'bg-indigo-50 border-indigo-200 text-indigo-700' : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'}`}>
                            {dayDiff(d, today) <= 1 ? (d === today ? 'Сьогодні' : 'Завтра') : tripLabel(d, today)}
                        </button>
                    ))}
                </div>
                <span className="text-[13px] text-slate-500 first-letter:uppercase">{longDay(date)}</span>
                {canIssue && (
                    <Btn icon={FaArrowUp} className="ml-auto" onClick={() => setIssue({ installationId: null })}>Інша видача</Btn>
                )}
            </div>

            {real.length > 0 && (
                <p className="text-[13.5px] text-slate-700">
                    <Dots items={[
                        <b>{real.length} {objWord(real.length)}</b>,
                        giveAll > 0 && <>взяти зі складу <b>{giveAll}</b> {posWord(giveAll)}</>,
                        buyAll > 0 && <span className="text-rose-700">немає на складі <b>{buyAll}</b></span>,
                        noSpec > 0 && <span className="text-rose-700">без специфікації <b>{noSpec}</b></span>,
                    ]} />
                </p>
            )}

            {trips.length === 0 ? (
                <div className={T.card}>
                    <EmptyState icon={FaTruckLoading} title="Виїздів на цей день ще немає" hint="Графік складають у «Планування»." />
                </div>
            ) : (
                <div className={narrow ? 'space-y-3' : 'grid grid-cols-2 gap-3 items-start'}>
                    {columns.map((col, ci) => <div key={ci} className="space-y-3 min-w-0">{col.map(t => {
                        const { o } = t;
                        const open = kit?.id === o.id;
                        const today_ = given.get(o.id)?.size || 0;
                        const allReserved = t.give > 0 && t.toReserve === 0;
                        return (
                            <section key={o.id} className={`${T.card} p-3.5`}>
                                <div className="flex items-start gap-2">
                                    <div className="min-w-0 flex-1">
                                        <div className="text-[16px] font-bold tracking-[-0.015em] text-slate-900 leading-snug break-words">{o.name}</div>
                                        <div className="text-[12.5px] text-slate-500 break-words"><Dots items={[`СЕС-${o.id}`, o.place]} /></div>
                                        {t.crew.length > 0 && (
                                            <div className="text-[12.5px] text-slate-700 mt-0.5 flex items-start gap-1.5 break-words">
                                                <FaUsers size={11} className="mt-1 flex-shrink-0 text-slate-400" />
                                                <span>{t.crew.map(p => (p.lead ? `${p.name} (бригадир)` : p.name)).join(', ')}</span>
                                            </div>
                                        )}
                                    </div>
                                    {can('provisioning') && (
                                        <button type="button" onClick={() => navigate(`/provisioning?obj=${o.id}`)}
                                            className="h-9 px-2 -mr-1 rounded-lg text-[12.5px] font-semibold text-indigo-600 hover:bg-indigo-50 inline-flex items-center gap-1 flex-shrink-0">
                                            Об'єкт <FaChevronRight size={9} />
                                        </button>
                                    )}
                                </div>

                                {(today_ > 0 || allReserved || t.survey || (o.lines.length > 0 && o.counts.done === o.counts.all)) && (
                                    <div className="flex flex-wrap gap-1.5 mt-2">
                                        {t.survey && <Chip tone="neutral">ще до погодження — комплект не потрібен</Chip>}
                                        {!t.survey && o.lines.length > 0 && o.counts.done === o.counts.all && <Chip tone="ok" icon={FaCheck}>за специфікацією все видано</Chip>}
                                        {!t.survey && allReserved && <Chip tone="accent" icon={FaLock}>комплект відкладено</Chip>}
                                        {today_ > 0 && <Chip tone="ok" icon={FaCheck}>сьогодні видано {today_} {posWord(today_)}</Chip>}
                                    </div>
                                )}

                                {!t.survey && !o.lines.length && (
                                    <div className="mt-2.5 rounded-lg border border-rose-200 bg-rose-50/60 px-3 py-2.5">
                                        <div className="text-[13px] font-semibold text-rose-900">Специфікації немає — що брати, програма не знає</div>
                                        <div className="text-[12.5px] text-rose-900/80">
                                            {o.extra.length ? `Раніше на об'єкт уже видали ${o.extra.length} ${posWord(o.extra.length)}.` : "На об'єкт ще нічого не видавали."}
                                        </div>
                                        <div className="flex flex-wrap gap-2 mt-2">
                                            {can('provisioning', 'edit') && <Btn size="sm" variant="accent" icon={FaClipboardList} onClick={() => navigate(`/provisioning?obj=${o.id}&do=spec`)}>Внести комплектацію</Btn>}
                                            {canIssue && <Btn size="sm" icon={FaArrowUp} onClick={() => setIssue({ installationId: o.id })}>Видати вручну</Btn>}
                                        </div>
                                    </div>
                                )}

                                {!t.survey && !open && (
                                    <>
                                        {t.byWh.map(([name, rows]) => (
                                            <div key={name}>
                                                <Head>Взяти: склад «{name}»</Head>
                                                <ul className="divide-y divide-slate-200/70">{rows.map(p => <Row key={p.key} name={p.name} qty={p.qty} unit={p.unit} />)}</ul>
                                            </div>
                                        ))}
                                        {t.absent.length > 0 && (
                                            <div>
                                                <Head tone="text-rose-700">Немає на складі</Head>
                                                <ul className="divide-y divide-slate-200/70">
                                                    {t.absent.map(l => (
                                                        <Row key={l.nomId} name={l.name} qty={r3(l.buy + l.way)} unit={l.unit} tone="text-slate-700">
                                                            {l.buy <= 0 && <span className="text-sky-700"> в дорозі</span>}
                                                            <SimilarNote list={l.similar} />
                                                        </Row>
                                                    ))}
                                                </ul>
                                            </div>
                                        )}
                                        {t.back.length > 0 && (
                                            <div>
                                                <Head tone="text-amber-800"><span className="flex items-start gap-1.5"><FaUndo size={10} className="mt-[4px] flex-shrink-0" />Забрати назад: специфікацію змінили</span></Head>
                                                <ul className="divide-y divide-slate-200/70">
                                                    {t.back.map(l => <Row key={l.nomenclature_id} name={supply.nom.get(l.nomenclature_id)?.name || l.name} qty={l.to_return} unit={supply.nom.get(l.nomenclature_id)?.unit || l.unit} tone="text-slate-700" />)}
                                                </ul>
                                            </div>
                                        )}
                                    </>
                                )}

                                {open && (
                                    <div className="mt-3">
                                        <KitPanel key={`${o.id}:${kit.mode}`} o={o} stock={supply.stock} mode={kit.mode} onClose={() => setKit(null)} onDone={reload} />
                                    </div>
                                )}

                                {!t.survey && !open && o.lines.length > 0 && (t.give > 0 || t.absent.length > 0) && (
                                    <div className="flex flex-wrap items-center gap-2 mt-3">
                                        {canIssue && t.give > 0 && <Btn variant="ok" icon={FaArrowUp} onClick={() => setKit({ id: o.id, mode: 'issue' })}>Видати · {t.give}</Btn>}
                                        {canReserve && t.toReserve > 0 && <Btn icon={FaLock} onClick={() => setKit({ id: o.id, mode: 'reserve' })}>Відкласти · {t.toReserve}</Btn>}
                                        <Btn variant="ghost" icon={FaPrint} onClick={() => print(t)}>Аркуш</Btn>
                                        {o.counts.buy > 0 && (can('purchases') || can('provisioning')) && (
                                            <Btn variant="ghost" icon={FaShoppingCart} onClick={() => navigate(`/provisioning?tab=need&obj=${o.id}`)}>Докупити · {o.counts.buy}</Btn>
                                        )}
                                    </div>
                                )}
                            </section>
                        );
                    })}</div>)}
                </div>
            )}

            <DirectSaleModal isOpen={!!issue} onClose={() => setIssue(null)} onSuccess={reload} presetInstallationId={issue?.installationId || null} />
        </div>
    );
}

// =====================================================================
//  K-CORE · Підсумок по заявках: скільки прийшло і що з ними стало
// =====================================================================

import React, { useMemo, useState } from 'react';

import { T, Segmented, Tip } from '../../ui';
import { leadCameAt, leadSummary, waitLabel } from '../../domain/leads';
import { formatMoney } from '../../domain/objects';

// Від першого дзвінка до об'єкта: що далі, то насиченіше
const STEP_FILL = ['bg-indigo-300', 'bg-indigo-400', 'bg-indigo-500', 'bg-indigo-600', 'bg-emerald-600'];

const PERIODS = [{ value: '30', label: '30 днів' }, { value: '90', label: '3 місяці' }, { value: 'all', label: 'Увесь час' }];
const pct = (n, all) => (all ? Math.round((n / all) * 100) : 0);

function Rows({ head, rows }) {
    return (
        <div className={`${T.card} overflow-hidden`}>
            {/* Телефон: кожен рядок — ім'я і числа з підписами, без гортання вбік */}
            <ul className="lg:hidden divide-y divide-slate-200/70">
                {rows.map(r => (
                    <li key={r[0]} className="px-4 py-3">
                        <b className="block text-[14.5px] font-semibold text-slate-900 break-words">{r[0]}</b>
                        <span className="mt-1 grid grid-cols-2 sm:grid-cols-4 gap-x-5 gap-y-1">
                            {r.slice(1).map((c, i) => (
                                <span key={head[i + 1]} className="flex justify-between gap-2 text-[13px] text-slate-600">{head[i + 1]}<b className={`tabular-nums ${c ? 'text-slate-900' : 'font-normal text-slate-400'}`}>{c || 0}</b></span>
                            ))}
                        </span>
                    </li>
                ))}
            </ul>
            <div className="hidden lg:block">
                <table className="w-full text-left text-[13.5px]">
                    <thead><tr className="border-b border-slate-200">
                        {head.map((h, i) => <th key={h} className={`px-3 sm:px-4 py-2.5 text-[12px] font-semibold text-slate-500 ${i ? 'text-right' : ''}`}>{h}</th>)}
                    </tr></thead>
                    <tbody className="divide-y divide-slate-200/70">
                        {rows.map(r => (
                            <tr key={r[0]}>
                                {r.map((c, i) => <td key={head[i]} className={`px-3 sm:px-4 py-2.5 ${i ? 'text-right tabular-nums text-slate-700' : 'font-semibold text-slate-900 min-w-[120px]'}`}>{c || (i ? <span className="text-slate-300">0</span> : '')}</td>)}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
}

export default function LeadSummary({ leads, events, versionsOf, showMoney, empName }) {
    const [period, setPeriod] = useState('30');
    const s = useMemo(() => {
        const from = period === 'all' ? 0 : Date.now() - Number(period) * 86400000;
        return leadSummary(leads.filter(l => new Date(leadCameAt(l)).getTime() >= from), events, versionsOf);
    }, [leads, events, versionsOf, period]);

    const steps = [
        { label: 'Прийшло заявок', n: s.total, tone: 'bg-slate-400' },
        { label: 'Взяли в роботу', n: s.taken, tone: STEP_FILL[0] },
        { label: 'Поговорили', n: s.talked, tone: STEP_FILL[1] },
        { label: 'Надіслали КП', n: s.offered, tone: STEP_FILL[2] },
        { label: 'Погодили КП', n: s.agreed, tone: STEP_FILL[3] },
        { label: "Стали об'єктами", n: s.converted, tone: STEP_FILL[4] },
        { label: 'Відмови', n: s.lost, tone: 'bg-rose-400' },
    ];

    return (
        <div className="space-y-4">
            <Segmented options={PERIODS} value={period} onChange={setPeriod} />

            <div className={`${T.card} p-4 sm:p-5`}>
                <ul className="space-y-3">
                    {steps.map(x => (
                        <li key={x.label} className="grid grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[170px_minmax(0,1fr)_96px] gap-x-3 gap-y-1 items-center">
                            <span className="text-[13.5px] font-semibold text-slate-700">{x.label}</span>
                            <span className="col-span-2 sm:col-span-1 order-last sm:order-none h-3.5 rounded-[3px] bg-slate-100 overflow-hidden">
                                <span className={`block h-full rounded-[3px] ${x.tone}`} style={{ width: `${pct(x.n, s.total)}%` }} />
                            </span>
                            <span className="text-right text-[16px] font-bold tracking-[-0.015em] text-slate-900 tabular-nums">{x.n}
                                {x.label !== 'Прийшло заявок' && <span className="ml-1.5 text-[12.5px] font-medium text-slate-500">{pct(x.n, s.total)}%</span>}
                            </span>
                        </li>
                    ))}
                </ul>
                <div className="mt-4 pt-3 border-t border-slate-200/80 flex flex-wrap gap-x-6 gap-y-1.5 text-[13.5px] text-slate-600">
                    <span>Ніхто не взяв: <b className={s.free ? 'text-rose-700' : 'text-slate-900'}>{s.free}</b></span>
                    {showMoney && s.agreedSums.length > 0 && <span>Погоджено КП на <b className="text-slate-900">{s.agreedSums.map(x => formatMoney(x.sum, x.currency)).join(' + ')}</b></span>}
                    <span>Дзвінків записано: <b className="text-slate-900">{s.calls}</b></span>
                    <span className="inline-flex items-center gap-1">Заявка чекає, поки візьмуть: <b className="text-slate-900">{waitLabel(s.hoursToTake)}</b>
                        <Tip text="Звичайний час від заявки до «взяли»: половину взяли швидше, половину довше. Лише серед тих, які вже взяли." /></span>
                </div>
            </div>

            {s.people.length > 0 && (
                <div>
                    <h2 className="text-[16px] font-bold tracking-[-0.015em] text-slate-900 mb-2">Хто як працює</h2>
                    <Rows head={['Людина', 'Взято', 'Дзвінків', 'Поговорили', 'КП', 'Погодили', "Об'єктів", 'Відмов', 'Ще в роботі']}
                        rows={s.people.map(p => [empName(p.id) || `№${p.id}`, p.taken, p.calls, p.talked, p.offered, p.agreed, p.converted, p.lost, p.open])} />
                </div>
            )}
            {s.pages.length > 0 && (
                <div>
                    <h2 className="text-[16px] font-bold tracking-[-0.015em] text-slate-900 mb-2">Звідки приходять</h2>
                    <Rows head={['Сторінка сайту чи джерело', 'Заявок', 'Поговорили', "Об'єктів", 'Відмов']}
                        rows={s.pages.map(p => [p.name, p.total, p.talked, p.converted, p.lost])} />
                </div>
            )}
        </div>
    );
}

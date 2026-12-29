// =====================================================================
//  K-CORE · Шлях клієнта: Прийшла → Поговорили → КП → Погодили → Об'єкт
//  (domain/leads → leadStep). П'ять скошених рисок: пройдене — кольорове.
// =====================================================================

import React from 'react';
import { LEAD_STEPS } from '../../domain/leads';

const fill = (i, step, lost) => (i > step ? 'bg-slate-200' : lost ? 'bg-slate-400' : step === LEAD_STEPS.length - 1 ? 'bg-emerald-600' : 'bg-indigo-600');

/** Клітинки для рядка списку */
export function PathMini({ step, lost }) {
    return (
        <span className="inline-flex gap-[3px]" role="img" aria-label={`Крок ${step + 1} з ${LEAD_STEPS.length}: ${LEAD_STEPS[step].label}`}>
            {LEAD_STEPS.map((s, i) => <span key={s.key} className={`w-4 h-1.5 rounded-[1px] -skew-x-[28deg] ${fill(i, step, lost)}`} />)}
        </span>
    );
}

/** Великий шлях на екрані клієнта */
export default function LeadPath({ step, lost }) {
    return (
        <ol className="grid grid-cols-5 gap-1">
            {LEAD_STEPS.map((s, i) => (
                <li key={s.key} aria-current={i === step ? 'step' : undefined} className="min-w-0">
                    <span aria-hidden="true" className={`block h-2 rounded-[2px] -skew-x-[28deg] ${fill(i, step, lost)}`} />
                    <span className={`mt-2 block text-[10.5px] tracking-[-0.01em] sm:text-[13px] sm:tracking-normal leading-tight ${i === step ? 'font-semibold text-indigo-700' : i < step ? 'font-medium text-slate-600' : 'text-slate-500'}`}>{s.label}</span>
                </li>
            ))}
        </ol>
    );
}

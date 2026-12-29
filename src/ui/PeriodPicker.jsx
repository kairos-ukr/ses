// =====================================================================
//  K-CORE · Період «з — по»: дві дати завжди на видноті й швидкий вибір
//  Стан — в адресі (usePeriod), тож посиланням можна поділитися.
// =====================================================================

import React, { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { T } from './index';
import { PRESETS, isDay, isoDay, periodOf } from '../domain/period';

/** [{ from, to, preset }, set({ from, to })] */
export function usePeriod() {
    const [params, setParams] = useSearchParams();
    const today = isoDay();
    const { from, to, preset } = periodOf(params, today);
    const set = useCallback((p) => setParams(prev => {
        const n = new URLSearchParams(prev);
        n.delete('r'); n.set('from', p.from); n.set('to', p.to);
        return n;
    }, { replace: true }), [setParams]);
    return [useMemo(() => ({ from, to, preset }), [from, to, preset]), set];
}

export default function PeriodPicker({ value, onChange, className = '' }) {
    const { from, to, preset } = value;
    const input = `${T.input} !w-auto min-w-0 flex-1 sm:flex-none tabular-nums`;
    return (
        <div className={`flex flex-wrap items-center gap-2 ${className}`}>
            <div className="flex items-center gap-2 w-full sm:w-auto">
                <label className="flex items-center gap-1.5 flex-1 sm:flex-none text-[13.5px] text-slate-600">з
                    <input type="date" value={from} aria-label="Період з" className={input} onChange={e => { const v = e.target.value; if (isDay(v)) onChange({ from: v, to: v > to ? v : to }); }} /></label>
                <label className="flex items-center gap-1.5 flex-1 sm:flex-none text-[13.5px] text-slate-600">по
                    <input type="date" value={to} aria-label="Період по" className={input} onChange={e => { const v = e.target.value; if (isDay(v)) onChange({ from: v < from ? v : from, to: v }); }} /></label>
            </div>
            <select value={preset || ''} aria-label="Швидкий вибір періоду" className={`${T.select} sm:!w-auto`}
                onChange={e => { const p = PRESETS.find(x => x.key === e.target.value); if (p) onChange(p.of(isoDay())); }}>
                {!preset && <option value="">Свій період</option>}
                {PRESETS.map(p => <option key={p.key} value={p.key}>{p.label}</option>)}
            </select>
        </div>
    );
}

// =====================================================================
//  K-CORE · Деталі сторінки: заголовок, смуга показників, рядок картки
//
//  Одна будова для всіх сторінок CRM: назва й дії вгорі, під ними —
//  короткі числа однією смугою (без окремих плиток), далі картки.
// =====================================================================

import React from 'react';
import { Link } from 'react-router-dom';
import { FaArrowRight } from './icons';
import { T, Tip } from './index';
import { Dots } from './';

/** Заголовок сторінки: назва, коротка примітка поруч і дії праворуч */
export const PageHead = ({ title, note, before, children, className = '' }) => (
    <div className={`flex flex-wrap items-center gap-x-4 gap-y-3 ${className}`}>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 min-w-0 mr-auto">
            {before}
            <h1 className={`${T.h1} break-words min-w-0`}>{title}</h1>
            {note && <p className="text-[13px] text-slate-500 sm:border-l sm:border-slate-300 sm:pl-4">{note}</p>}
        </div>
        {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
);

const SUB = { danger: 'text-rose-700', warn: 'text-amber-700', ok: 'text-emerald-700' };
const COLS = { 1: 'sm:grid-cols-1', 2: 'sm:grid-cols-2', 3: 'sm:grid-cols-3', 4: 'lg:grid-cols-4', 5: 'sm:grid-cols-3 xl:grid-cols-5', 6: 'sm:grid-cols-3 xl:grid-cols-6' };

/**
 * Короткі числа однією смугою.
 * items: [{ icon, label, value, sub, subTone, tone, to, onClick, on, hint }]
 */
export function StatStrip({ items, loading = false, className = '' }) {
    const list = items.filter(Boolean);
    if (!list.length) return null;
    return (
        <div className={`${T.card} overflow-hidden ${className}`}>
            {/* Риски між числами: зсув на 1px ховає зайві по краях за будь-якої кількості колонок */}
            <div className={`grid grid-cols-2 ${COLS[Math.min(list.length, 6)]} -ml-px -mt-px`}>
                {list.map(s => {
                    const live = !!(s.to || s.onClick);
                    const body = (
                        <>
                            <span className={`flex items-center gap-2 text-[13px] font-medium text-slate-600 ${live ? 'group-hover:text-indigo-700' : ''}`}>
                                {s.icon && <s.icon size={14} className="text-indigo-600 flex-shrink-0" />}
                                <span className="min-w-0 break-words">{s.label}</span>
                                {s.hint && <Tip text={s.hint} width={300} />}
                                {s.to && <FaArrowRight size={11} className="ml-auto -rotate-45 text-slate-400 group-hover:text-indigo-600 hidden sm:block" />}
                            </span>
                            <span className="mt-1.5 flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                                {loading
                                    ? <span className="h-7 w-20 rounded-md bg-slate-100 animate-pulse" />
                                    : <b className={`text-[22px] sm:text-[24px] leading-tight font-bold tracking-[-0.03em] tabular-nums ${SUB[s.tone] || 'text-slate-800'}`}>{s.value}</b>}
                                {!loading && s.sub && <span className={`text-[12.5px] min-w-0 break-words ${SUB[s.subTone] || 'text-slate-500'}`}><Dots text={s.sub} /></span>}
                            </span>
                        </>
                    );
                    const cls = `group block text-left min-w-0 px-4 sm:px-5 py-3.5 sm:py-4 border-l border-t border-slate-200 ${s.on ? 'bg-indigo-50/70' : ''}`;
                    if (s.to) return <Link key={s.label} to={s.to} className={cls}>{body}</Link>;
                    if (s.onClick) return <button key={s.label} type="button" aria-pressed={!!s.on} onClick={s.onClick} className={cls}>{body}</button>;
                    return <div key={s.label} className={cls}>{body}</div>;
                })}
            </div>
        </div>
    );
}

/** Картка з назвою, кількістю й дією праворуч */
export const Panel = ({ title, count, action, children, className = '', bodyClass = 'px-5 pb-4' }) => (
    <section className={`${T.card} ${className}`}>
        <div className="px-5 min-h-[58px] py-2.5 flex flex-wrap items-center gap-x-3 gap-y-1">
            <h2 className={T.h2}>{title}</h2>
            {count != null && <span className="text-[13px] font-semibold text-slate-500 tabular-nums">{count}</span>}
            {action && <span className="ml-auto flex flex-wrap items-center gap-3">{action}</span>}
        </div>
        <div className={bodyClass}>{children}</div>
    </section>
);

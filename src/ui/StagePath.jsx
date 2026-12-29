// =====================================================================
//  K-CORE · Шлях об'єкта клітинками — від замірів до документів
//  У кожного етапу свій колір; пройдене — спокійним тоном, завершене — зеленим.
// =====================================================================

import React from 'react';
import { STAGE_GROUPS, normalizeGroupKey } from '../domain/stages';

const FILL = ['#507acc', '#7860c2', '#a3589f', '#247f91', '#c28624', '#4065cf', '#198469', '#697891'];

/** Колір етапу; старі етапи поза процесом — сірі */
export const stageColor = (key) => FILL[STAGE_GROUPS.findIndex(g => g.key === normalizeGroupKey(key))] || '#94a3b8';

/** Етап словом із кольоровою крапкою — як колонка на дошці */
export function StageName({ stage, children, className = '' }) {
    return (
        <span className={`inline-flex items-center gap-2 text-[13px] font-medium text-slate-700 ${className}`}>
            <span aria-hidden="true" className="w-2 h-2 rounded-full flex-none" style={{ backgroundColor: stageColor(stage) }} />{children}
        </span>
    );
}

/** Маленький шлях для рядка списку. finished — усе пройдено, off — угода не відбулась */
export default function StagePath({ stage, finished = false, off = false }) {
    const now = STAGE_GROUPS.findIndex(g => g.key === normalizeGroupKey(stage));
    return (
        <span className="inline-flex gap-[3px]" aria-hidden="true">
            {STAGE_GROUPS.map((g, i) => {
                const color = off ? (i <= now ? '#a3adbf' : null) : finished ? '#198469' : i === now ? FILL[i] : i < now ? '#bcc4e6' : null;
                return <span key={g.key} className={`w-3.5 h-1.5 rounded-full ${color ? '' : 'bg-slate-200'}`} style={color ? { backgroundColor: color } : undefined} />;
            })}
        </span>
    );
}

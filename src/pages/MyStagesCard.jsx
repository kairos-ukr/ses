// =====================================================================
//  K-CORE · Картка «Мої кроки» на офісному «Сьогодні»
//
//  Незакриті кроки об'єктів у роботі, за які відповідає людина, — ті, що
//  найдовше стоять, зверху. Натиснули — «Задачі та етапи», де крок можна
//  одразу закрити.
// =====================================================================

import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FaArrowRight } from '../ui/icons';

import { useAuth } from '../AuthProvider';
import { Dots, glue, T, Chip, Skeleton } from '../ui';
import { getTaskLabel, taskStatusMeta } from '../domain/stages';
import { loadOpenSteps } from '../utils/stepsData';

const LIMIT = 5;
const objTitle = (o) => [o?.client?.populated_place, o?.client?.name || o?.name].filter(Boolean).join(', ') || o?.name || "Об'єкт";
const daysAgo = (iso) => (iso ? Math.floor((Date.now() - new Date(iso).getTime()) / 86400000) : null);

/** empId — чиї етапи (custom_id); не вказано — мої */
export default function MyStagesCard({ empId = null }) {
    const navigate = useNavigate();
    const { employee: me } = useAuth();
    const who = empId ?? me?.custom_id ?? null;
    const isMe = who != null && Number(who) === Number(me?.custom_id);
    const [rows, setRows] = useState(null);

    useEffect(() => {
        if (who == null) return undefined;
        let alive = true;
        setRows(null);
        loadOpenSteps(who)
            .then(list => { if (alive) setRows(list.filter(r => !r.passed)); })
            .catch(() => { if (alive) setRows([]); });
        return () => { alive = false; };
    }, [who]);

    if (who == null) return null;
    const open = () => navigate(isMe ? '/tasks' : `/tasks?tab=people&p=${who}`);

    return (
        <div className={T.card}>
            <div className="px-5 min-h-[58px] flex items-center justify-between gap-3">
                <h2 className={T.h2}>{isMe ? 'Мої кроки' : 'Кроки об\'єктів'} {rows && <span className="ml-1 text-[13px] font-semibold text-slate-500 tabular-nums">{rows.length}</span>}</h2>
                <button type="button" onClick={open} className={T.link}>До списку <FaArrowRight size={11} /></button>
            </div>
            {rows === null ? <Skeleton rows={2} /> : rows.length === 0 ? (
                <div className="px-5 pb-6 pt-1 text-[13px] text-slate-500">Відкритих кроків немає</div>
            ) : (
                <ul className="px-5 pb-2">
                    {rows.slice(0, LIMIT).map(r => {
                        const meta = taskStatusMeta(r.task, r.status);
                        const age = daysAgo(r.since);
                        return (
                            <li key={r.key} className="border-t border-slate-200/80">
                                <button type="button" onClick={open} className="group w-full text-left py-3 flex items-start gap-3">
                                    <div className="min-w-0 flex-1">
                                        <div className="text-[14px] font-medium leading-snug text-slate-800 break-words group-hover:text-indigo-700">{getTaskLabel(r.task)}</div>
                                        <div className="mt-0.5 text-[12.5px] text-slate-500 break-words">
                                            <Dots items={[`СЕС-${r.id}`, objTitle(r.obj), age != null && age > 7 && <span className="text-amber-700 font-semibold">{glue(`${age} дн без змін`)}</span>]} />
                                        </div>
                                    </div>
                                    <Chip tone={meta.tone || 'neutral'}>{meta.label}</Chip>
                                </button>
                            </li>
                        );
                    })}
                    {rows.length > LIMIT && (
                        <li className="border-t border-slate-200/80">
                            <button type="button" onClick={open} className="w-full py-2.5 text-[13px] font-medium text-indigo-600 hover:underline">
                                Усі {rows.length}
                            </button>
                        </li>
                    )}
                </ul>
            )}
        </div>
    );
}

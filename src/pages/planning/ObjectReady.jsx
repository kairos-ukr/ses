// =====================================================================
//  K-CORE · Готовність до виїзду поза «Плануванням»
//
//  ObjectReady — у картці об'єкта: чи все є, що сказав менеджер, і
//                відповідь на місці;
//  ReadyStrip  — на «Сьогодні»: скільки моїх об'єктів ще треба довести
//                до ясності, з переходом у «Планування».
// =====================================================================

import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FaCheck, FaExclamationTriangle, FaClipboardCheck, FaArrowRight, FaPen, FaTruck } from '../../ui/icons';

import { useAuth } from '../../AuthProvider';
import { T, Btn, Chip, Skeleton } from '../../ui';
import { useSupply } from '../../utils/supplyData';
import { useReadyMarks, useReadyRows } from '../../utils/readyData';
import { READY_GROUPS } from '../../domain/ready';
import { tripLabel } from '../../domain/supply';
import ReadyAnswer, { ReadyChip } from './ReadyAnswer';

export function ObjectReady({ id, onMaterials }) {
    const { can } = useAuth();
    const { supply, loading } = useSupply();
    const { enabled, marks, save } = useReadyMarks();
    const { byId } = useReadyRows(supply, marks);
    const [open, setOpen] = useState(false);

    if (loading) return <div className={T.card}><Skeleton rows={2} /></div>;
    const row = byId.get(Number(id));
    if (!row) return null;
    const { o, r, mark } = row;
    const canAnswer = enabled && can('objects', 'edit');
    const by = mark && supply.people.get(Number(mark.updated_by));

    return (
        <section className={`${T.card} p-4 flex flex-col items-start gap-3`}>
            <div className="flex flex-wrap items-center gap-2">
                <h2 className={T.h2}>Готовність до виїзду</h2>
                <ReadyChip r={r} />
                {o.visit && <Chip tone="accent" icon={FaTruck}>у графіку {tripLabel(o.visit.date, supply.today)}</Chip>}
            </div>
            <button type="button" onClick={onMaterials} disabled={!onMaterials} className={`text-[13.5px] inline-flex items-center gap-1.5 enabled:hover:underline ${r.materials.ok ? 'text-emerald-700' : 'text-rose-700'}`}>
                {r.materials.ok ? <FaCheck size={11} /> : <FaExclamationTriangle size={11} />} Матеріали: {r.materials.text}
            </button>
            {r.note && <p className="text-[13.5px] text-slate-700 break-words">«{r.note}»</p>}
            {by && <div className="text-[12.5px] text-slate-500">{by}, {new Date(mark.updated_at).toLocaleDateString('uk-UA', { day: 'numeric', month: 'long' })}</div>}
            {canAnswer && (open
                ? <div className="w-full"><ReadyAnswer mark={mark} today={supply.today} onSave={(p) => save(o.id, p)} onDone={() => setOpen(false)} /></div>
                : <Btn icon={mark ? FaPen : FaClipboardCheck} variant={mark ? 'outline' : 'accent'} onClick={() => setOpen(true)}>{mark ? 'Змінити відповідь' : 'Чи можна їхати?'}</Btn>)}
        </section>
    );
}

/** empId — чиї об'єкти (custom_id менеджера); 'all' — уся компанія; не вказано — мої */
export function ReadyStrip({ empId = null }) {
    const { employee } = useAuth();
    const who = empId ?? employee?.custom_id;
    const isMe = Number(who) === Number(employee?.custom_id);
    const navigate = useNavigate();
    const { supply } = useSupply();
    const { marks } = useReadyMarks();
    const { rows } = useReadyRows(supply, marks);
    const mine = rows.filter(x => who === 'all' || (x.o.managerId != null && Number(x.o.managerId) === Number(who)));
    if (!mine.length) return null;
    const soon = mine.filter(x => x.r.soon).length;

    return (
        <button type="button" onClick={() => navigate(`/planning?tab=ready${isMe ? '' : `&m=${who}`}`)}
            className={`${T.card} group w-full relative pl-5 pr-12 py-3.5 text-left flex flex-wrap items-center gap-x-5 gap-y-2 hover:border-indigo-300 transition-colors`}>
            <span className={`${T.h2} inline-flex items-center gap-2.5 group-hover:text-indigo-700`}><FaClipboardCheck size={14.5} className="text-indigo-600" /> {isMe ? "Готовність моїх об'єктів" : "Готовність об'єктів"}</span>
            {soon > 0 && <Chip tone="danger" className="-ml-0.5 sm:ml-0">скоро їдуть без ясності: {soon}</Chip>}
            <span className="w-full sm:w-auto flex flex-wrap gap-x-5 gap-y-1.5">
            {READY_GROUPS.map(g => {
                const n = mine.filter(x => x.r.key === g.key).length;
                return n > 0 && <span key={g.key} className="text-[13px] text-slate-600">{g.short} <b className="text-slate-900 tabular-nums">{n}</b></span>;
            })}
            </span>
            <FaArrowRight size={12} className="absolute right-5 top-5 text-slate-400 group-hover:text-indigo-600" />
        </button>
    );
}

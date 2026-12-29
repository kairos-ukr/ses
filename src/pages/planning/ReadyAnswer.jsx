// =====================================================================
//  K-CORE · Відповідь менеджера: чи можна їхати на об'єкт
//
//  Три відповіді: «Можна їхати», «Чекаємо клієнта», «Є питання». Для
//  перших двох — день (можна не вказувати), для питання — текст.
//  «Можна їхати» без дня зберігається одним натиском.
// =====================================================================

import React, { useState } from 'react';
import { FaCheck, FaUserClock, FaQuestion, FaUndo } from '../../ui/icons';
import { T, Btn, Chip, useToast, humanError } from '../../ui';

const ANSWERS = [
    { key: 'ready', label: 'Можна їхати', icon: FaCheck, on: 'bg-emerald-600 border-emerald-600 text-white' },
    { key: 'wait', label: 'Чекаємо клієнта', icon: FaUserClock, on: 'bg-sky-600 border-sky-600 text-white' },
    { key: 'question', label: 'Є питання', icon: FaQuestion, on: 'bg-rose-600 border-rose-600 text-white' },
];
const plus = (iso, n) => { const d = new Date(`${iso}T12:00:00`); d.setDate(d.getDate() + n); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };

export const ReadyChip = ({ r }) => (
    <Chip tone={r.key === 'go' ? (r.materials.ok ? 'ok' : 'warn') : r.key === 'confirm' ? 'warn' : r.key === 'wait' ? 'info' : 'danger'}>{r.title}</Chip>
);

export default function ReadyAnswer({ mark, today, onSave, onDone }) {
    const toast = useToast();
    const [state, setState] = useState(mark?.state || null);
    const [from, setFrom] = useState(mark?.from_date || '');
    const [note, setNote] = useState(mark?.note || '');
    const [busy, setBusy] = useState(false);

    const save = async (patch) => {
        setBusy(true);
        try {
            await onSave(patch);
            toast(patch ? 'Записано' : 'Відповідь прибрано', 'success');
            onDone?.();
        } catch (e) { toast(humanError(e), 'error'); } finally { setBusy(false); }
    };
    const quick = [{ v: '', label: 'будь-коли' }, { v: plus(today, 1), label: 'завтра' }, { v: plus(today, 2), label: 'післязавтра' }];
    const needNote = state === 'question' && !note.trim();

    return (
        <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2" role="group" aria-label="Чи можна їхати">
                {ANSWERS.map(a => (
                    <button key={a.key} type="button" aria-pressed={state === a.key} onClick={() => setState(a.key)}
                        className={`h-11 px-3 rounded-lg border text-[13.5px] font-semibold inline-flex items-center justify-center gap-2 transition-colors
                            ${state === a.key ? a.on : 'bg-white border-slate-300 text-slate-700 hover:border-slate-400'}`}>
                        <a.icon size={12} /> {a.label}
                    </button>
                ))}
            </div>
            {(state === 'ready' || state === 'wait') && (
                <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[13px] text-slate-600">{state === 'ready' ? 'З якого дня:' : 'Клієнту зручно з:'}</span>
                    {quick.map(q => (state === 'wait' && !q.v ? { ...q, label: 'ще не знаємо' } : q)).map(q => (
                        <button key={q.label} type="button" aria-pressed={from === q.v} onClick={() => setFrom(q.v)}
                            className={`h-9 px-3 rounded-lg border text-[13px] font-semibold ${from === q.v ? 'bg-indigo-50 border-indigo-200 text-indigo-700' : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'}`}>{q.label}</button>
                    ))}
                    <input type="date" value={from} min={today} onChange={e => setFrom(e.target.value)} aria-label="Інший день"
                        className="h-9 px-2 rounded-lg border border-slate-300 bg-white text-[13px] text-slate-800" />
                </div>
            )}
            {state && (
                <textarea rows={2} maxLength={1000} value={note} onChange={e => setNote(e.target.value)} className={`${T.input} h-auto py-2 resize-y`}
                    aria-label="Примітка" placeholder={state === 'question' ? 'Що саме не з’ясовано?' : 'Примітка для бригади й планування (необов’язково)'} />
            )}
            <div className="flex flex-wrap items-center gap-2">
                <Btn variant="accent" icon={FaCheck} disabled={!state || needNote || busy}
                    onClick={() => save({ state, from_date: state === 'question' ? null : from, note })}>{busy ? 'Записуємо…' : 'Записати'}</Btn>
                {onDone && <Btn variant="ghost" onClick={onDone} disabled={busy}>Закрити</Btn>}
                {mark && <Btn variant="ghost" icon={FaUndo} onClick={() => save(null)} disabled={busy} className="sm:ml-auto">Прибрати відповідь</Btn>}
            </div>
        </div>
    );
}

// =====================================================================
//  K-CORE · Доручення: форма, статуси й строки — спільне для вкладок
// =====================================================================

import React, { useState } from 'react';
import { FaCheck, FaHardHat, FaPlus, FaUserTie } from '../../ui/icons';
import { T, Btn, Picker, useAutoFocus } from '../../ui';

export const STATUSES = [
    { key: 'нове', label: 'Нове', tone: 'warn' },
    { key: 'в процесі', label: 'В роботі', tone: 'accent' },
    { key: 'виконано', label: 'Виконано', tone: 'ok' },
    { key: 'скасовано', label: 'Скасовано', tone: 'neutral' },
];
export const statusOf = (key) => STATUSES.find(s => s.key === key) || { key, label: key || '—', tone: 'neutral' };
export const isOpen = (t) => t.status !== 'виконано' && t.status !== 'скасовано';

export const isoDay = (d = new Date()) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
export const addDays = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return isoDay(d); };
export const isOverdue = (t) => isOpen(t) && !!t.due_date && String(t.due_date).slice(0, 10) < isoDay();
export const dueText = (d) => {
    const s = String(d || '').slice(0, 10);
    if (!s) return '';
    if (s === isoDay()) return 'сьогодні';
    if (s === addDays(1)) return 'завтра';
    if (s === addDays(-1)) return 'вчора';
    const x = new Date(`${s}T12:00:00`);
    return x.toLocaleDateString('uk-UA', { day: 'numeric', month: 'long', ...(x.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) });
};

/* ---------------------------------------------------------------------
 *  Форма доручення — та сама для нового й для редагування, на місці
 * ------------------------------------------------------------------- */
export function TaskEditor({ initial, isNew, objectOptions, peopleOptions, onSave, onCancel }) {
    const autoFocus = useAutoFocus();
    const [f, setF] = useState(() => ({
        task_text: initial?.task_text || '',
        installation_id: initial?.installation_id ?? '',
        assigned_to: initial?.assigned_to ?? '',
        due_date: initial?.due_date ? String(initial.due_date).slice(0, 10) : '',
        status: initial?.status || 'нове',
    }));
    const [saving, setSaving] = useState(false);
    const set = (patch) => setF(p => ({ ...p, ...patch }));
    const can = f.task_text.trim().length > 0 && !saving;

    const save = async () => {
        if (!can) return;
        setSaving(true);
        const ok = await onSave(f);
        setSaving(false);
        if (ok && isNew) setF(p => ({ ...p, task_text: '', due_date: '' }));
    };

    const QUICK = [{ v: isoDay(), l: 'Сьогодні' }, { v: addDays(1), l: 'Завтра' }, { v: addDays(7), l: 'За тиждень' }];

    return (
        <div className={`${isNew ? `${T.card} p-3 sm:p-4` : 'px-4 sm:px-5 py-3.5 bg-slate-50'} space-y-2.5`}
            onKeyDown={e => { if (e.key === 'Escape') onCancel(); if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) save(); }}>
            <textarea
                autoFocus={autoFocus}
                rows={f.task_text.length > 80 ? 5 : 3}
                value={f.task_text}
                onChange={e => set({ task_text: e.target.value })}
                placeholder="Що треба зробити?"
                className={`${T.input} h-auto py-2 resize-y text-[14px]`}
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <Picker options={objectOptions} value={f.installation_id} onChange={v => set({ installation_id: v })}
                    placeholder="Об'єкт (необов'язково)" searchPlaceholder="Номер, назва, місто…" icon={FaHardHat} />
                <Picker options={peopleOptions} value={f.assigned_to} onChange={v => set({ assigned_to: v })}
                    placeholder="Кому доручити" searchPlaceholder="Пошук людини…" icon={FaUserTie} />
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
                <span className={`${T.label} mr-0.5`}>Строк</span>
                {QUICK.map(q => (
                    <button key={q.l} type="button" onClick={() => set({ due_date: f.due_date === q.v ? '' : q.v })}
                        className={`h-8 px-2.5 rounded-lg border text-[12px] font-semibold ${f.due_date === q.v ? 'bg-indigo-50 border-indigo-200 text-indigo-700' : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'}`}>
                        {q.l}
                    </button>
                ))}
                <input type="date" value={f.due_date} onChange={e => set({ due_date: e.target.value })}
                    className="h-8 px-2 rounded-lg border border-slate-200 bg-white text-[12.5px] text-slate-700" aria-label="Дата строку" />
                {f.due_date && (
                    <button type="button" onClick={() => set({ due_date: '' })} className="h-8 px-2 rounded-lg text-[12px] font-semibold text-slate-500 hover:bg-slate-100">без строку</button>
                )}
            </div>
            {!isNew && (
                <div className="flex flex-wrap items-center gap-1.5">
                    <span className={`${T.label} mr-0.5`}>Статус</span>
                    {STATUSES.map(s => (
                        <button key={s.key} type="button" onClick={() => set({ status: s.key })}
                            className={`h-8 px-2.5 rounded-lg border text-[12px] font-semibold ${f.status === s.key ? 'bg-indigo-50 border-indigo-200 text-indigo-700' : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'}`}>
                            {s.label}
                        </button>
                    ))}
                </div>
            )}
            <div className="flex flex-wrap items-center gap-2">
                <Btn variant="accent" icon={isNew ? FaPlus : FaCheck} onClick={save} disabled={!can}>
                    {saving ? 'Зберігаємо…' : isNew ? 'Додати доручення' : 'Зберегти'}
                </Btn>
                <Btn variant="ghost" onClick={onCancel} disabled={saving}>Скасувати</Btn>
            </div>
        </div>
    );
}

/** Об'єкти для вибору: спершу ті, що в роботі */
export const objectOptionsOf = (list) => {
    const closed = (o) => ['completed', 'cancelled', 'lost'].includes(o.status);
    return (list || []).slice()
        .sort((a, b) => Number(closed(a)) - Number(closed(b)) || b.custom_id - a.custom_id)
        .map(o => ({ id: o.id, label: [`СЕС-${o.custom_id}`, o.name || o.client?.name, o.client?.populated_place].filter(Boolean).join(' · ') }));
};

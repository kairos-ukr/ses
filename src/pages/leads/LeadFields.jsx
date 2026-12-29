// Поля заявки — одні й ті самі для нового ліда і для «Змінити» на екрані клієнта

import React from 'react';

import { T, Field, Picker } from '../../ui';
import { LEAD_SOURCES } from '../../domain/leads';

export const OBJECT_TYPES = ['Приватний будинок', "Комерційний об'єкт", 'Промислове підприємство', 'Офісна будівля'];
const STATIONS = ['Мережева', 'Гібридна', 'Автономна', 'Інвертор + АКБ'];

export const formOf = (l, me) => ({
    contact_name: '', phone: '', place: '', oblast: '', object_type: '', source: '', request: '', station_type: '', notes: '',
    ...Object.fromEntries(Object.entries(l || {}).map(([k, v]) => [k, v ?? ''])),
    capacity_kw: l?.capacity_kw == null ? '' : String(Number(l.capacity_kw)),
    responsible_emp_id: l ? l.responsible_emp_id ?? '' : me ?? '',
});

export default function LeadFields({ f, set, employees, withDetails, dupes }) {
    const input = (k, props = {}) => <input className={T.input} value={f[k]} onChange={e => set({ [k]: e.target.value })} {...props} />;
    return (
        <div className="space-y-3.5">
            <Field label="Хто звернувся" required>{input('contact_name', { placeholder: "Ім'я або компанія" })}</Field>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Field label="Телефон">{input('phone', { type: 'tel', placeholder: '+380…' })}</Field>
                <Field label="Населений пункт">{input('place')}</Field>
                {withDetails && <Field label="Область">{input('oblast')}</Field>}
                {withDetails && (
                    <Field label="Тип об'єкта">
                        <select className={T.select} value={f.object_type} onChange={e => set({ object_type: e.target.value })}>
                            <option value="">Ще невідомо</option>
                            {OBJECT_TYPES.map(s => <option key={s} value={s}>{s}</option>)}
                        </select>
                    </Field>
                )}
            </div>
            {dupes}
            <Field label="Що хоче">
                <textarea rows="2" className={`${T.input} h-auto py-2 resize-y`} value={f.request} onChange={e => set({ request: e.target.value })}
                    placeholder="Напр. станція на дах, резерв на випадок відключень" />
            </Field>
            <div className="grid grid-cols-2 gap-3">
                <Field label="Потужність, кВт">{input('capacity_kw', { type: 'number', min: 0, step: 0.1 })}</Field>
                <Field label="Тип станції">
                    <select className={T.select} value={f.station_type} onChange={e => set({ station_type: e.target.value })}>
                        <option value="">Ще невідомо</option>
                        {STATIONS.map(s => <option key={s} value={s}>{s}</option>)}
                    </select>
                </Field>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Field label="Звідки дізнався">
                    <select className={T.select} value={f.source} onChange={e => set({ source: e.target.value })}>
                        <option value="">Не вказано</option>
                        {LEAD_SOURCES.map(s => <option key={s.key} value={s.key}>{s.label}</option>)}
                    </select>
                </Field>
                <Field label="Хто веде">
                    <Picker options={employees.map(e => ({ id: e.custom_id, label: e.name }))} value={f.responsible_emp_id}
                        onChange={v => set({ responsible_emp_id: v })} placeholder="Ніхто, заявка вільна" searchPlaceholder="Пошук…" />
                </Field>
            </div>
            <Field label="Нотатки">
                <textarea rows="2" className={`${T.input} h-auto py-2 resize-y`} value={f.notes} onChange={e => set({ notes: e.target.value })} />
            </Field>
        </div>
    );
}

// =====================================================================
//  K-CORE · Клієнт: новий або редагування — висувна панель
//
//  Один телефон — один клієнт: щойно номер дописано, видно, хто його вже
//  має, і зберегти вдруге не можна. Якщо номер під час редагування не
//  змінювали, перевірки немає — старі збіги не заважають правити решту.
//  client — кого редагуємо; null — новий. onSaved(збережений запис).
// =====================================================================

import React, { useEffect, useState } from 'react';
import { supabase } from '../../supabaseClient';
import { T, Btn, Drawer, Field, Switch, useToast, humanError } from '../../ui';
import PhoneTaken from '../../ui/PhoneTaken';
import { COMPANIES } from '../../domain/objects';
import { OBJECT_TYPES, normalizeUaPhone, phoneKey } from '../../domain/clients';
import { requireFreePhone, usePhoneOwners } from '../../utils/clientPhone';

const TEXT = ['name', 'phone', 'company_name', 'oblast', 'populated_place', 'object_type', 'working_company', 'contractor_company', 'notes'];
const formOf = (c) => ({ ...Object.fromEntries(TEXT.map(k => [k, c?.[k] || ''])), is_subcontract: !!c?.is_subcontract });

export default function ClientForm({ isOpen, client, onClose, onSaved }) {
    const toast = useToast();
    const [f, setF] = useState(() => formOf(client));
    const [errors, setErrors] = useState({});
    const [busy, setBusy] = useState(false);
    useEffect(() => { if (isOpen) { setF(formOf(client)); setErrors({}); } }, [isOpen, client]);

    const set = (patch) => { setF(p => ({ ...p, ...patch })); setErrors({}); };
    const input = (key, props = {}) => <input className={T.input} value={f[key]} onChange={e => set({ [key]: e.target.value })} {...props} />;
    const newNumber = !client || phoneKey(f.phone) !== phoneKey(client.phone);
    const owners = usePhoneOwners(isOpen && newNumber ? f.phone : '', client?.custom_id ?? null);

    const save = async () => {
        if (busy) return;
        const bad = {};
        if (!f.name.trim()) bad.name = 'Впишіть ім\'я або назву';
        if (!f.working_company) bad.working_company = 'Оберіть компанію';
        setErrors(bad);
        if (Object.keys(bad).length || owners.length) return;
        setBusy(true);
        try {
            const row = { ...Object.fromEntries(TEXT.map(k => [k, f[k].trim() || null])), is_subcontract: f.is_subcontract };
            row.phone = normalizeUaPhone(f.phone) || null;
            if (!f.is_subcontract) row.contractor_company = null;
            if (newNumber) await requireFreePhone(row.phone, client?.custom_id ?? null);
            const q = client
                ? supabase.from('clients').update({ ...row, updated_at: new Date().toISOString(), telegram_synced: false }).eq('custom_id', client.custom_id)
                : supabase.from('clients').insert([{ ...row, first_contact: new Date().toLocaleDateString('sv-SE') }]);
            const { data, error } = await q.select('*').single();
            if (error) throw error;
            toast(client ? 'Збережено' : `Клієнта додано, ID ${data.custom_id}`);
            onSaved(data);
        } catch (e) { toast(humanError(e), 'error'); } finally { setBusy(false); }
    };

    const Err = ({ k }) => (errors[k] ? <span className="block mt-1 text-[12px] font-semibold text-rose-700">{errors[k]}</span> : null);

    return (
        <Drawer isOpen={isOpen} onClose={onClose} title={client ? 'Дані клієнта' : 'Новий клієнт'} subtitle={client ? `ID ${client.custom_id}` : undefined}
            onSubmit={save} submitHint="зберегти"
            footer={<>
                <Btn onClick={onClose}>Скасувати</Btn>
                <Btn variant="accent" onClick={save} disabled={busy || owners.length > 0}>{busy ? 'Зберігаємо…' : client ? 'Зберегти' : 'Додати клієнта'}</Btn>
            </>}>
            <div className="space-y-4">
                <Field label="Телефон">{input('phone', { type: 'tel', inputMode: 'tel', placeholder: '067 123 45 67', autoComplete: 'off' })}</Field>
                <PhoneTaken owners={owners} />
                <Field label="Ім'я або назва" required>{input('name', { placeholder: 'Прізвище та ім\'я' })}<Err k="name" /></Field>
                <Field label="Юридична назва">{input('company_name', { placeholder: 'ТОВ…' })}</Field>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Field label="Населений пункт">{input('populated_place')}</Field>
                    <Field label="Область">{input('oblast')}</Field>
                    <Field label="Наша компанія" required>
                        <select className={T.select} value={f.working_company} onChange={e => set({ working_company: e.target.value })}>
                            <option value="">Оберіть…</option>
                            {COMPANIES.map(c => <option key={c.key} value={c.key}>{c.key}</option>)}
                        </select>
                        <Err k="working_company" />
                    </Field>
                    <Field label="Тип об'єкта">
                        <select className={T.select} value={f.object_type} onChange={e => set({ object_type: e.target.value })}>
                            <option value="">Не вказано</option>
                            {OBJECT_TYPES.map(t => <option key={t.key} value={t.key}>{t.key}</option>)}
                        </select>
                    </Field>
                </div>
                <div className="space-y-3">
                    <div className="flex items-center gap-3">
                        <Switch on={f.is_subcontract} label="Субпідряд" onClick={() => set({ is_subcontract: !f.is_subcontract })} />
                        <span className="text-[13.5px] font-semibold text-slate-800">Субпідряд</span>
                    </div>
                    {f.is_subcontract && <Field label="Чий підряд">{input('contractor_company', { placeholder: 'Назва підрядника' })}</Field>}
                </div>
                <Field label="Примітки">
                    <textarea rows={4} className={`${T.input} h-auto py-2 resize-y`} value={f.notes} onChange={e => set({ notes: e.target.value })} />
                </Field>
            </div>
        </Drawer>
    );
}

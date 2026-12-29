// =====================================================================
//  K-CORE · Розмова: записати, що вийшло з дзвінка, і вся історія нижче
//
//  Натиснули, що вийшло, → коротко про що → коли дзвонити далі →
//  «Записати». Вільна заявка при цьому сама стає твоєю (функція бази
//  log_lead_contact). «Просто запис» — повідомлення, зустріч, думка.
// =====================================================================

import React, { useState } from 'react';
import { FaCheck, FaPen, FaPhone, FaPhoneSlash, FaTimes } from '../../ui/icons';

import { supabase } from '../../supabaseClient';
import { T, Btn, humanError, useToast } from '../../ui';
import { CONTACT_RESULTS, isLeadActive } from '../../domain/leads';
import { addDays, closeLeads } from './leadsData';
import LeadFeed, { dayText } from './LeadFeed';

const NEXT = [{ l: 'Сьогодні', d: 0 }, { l: 'Завтра', d: 1 }, { l: 'Через 3 дні', d: 3 }, { l: 'Через тиждень', d: 7 }];
const KINDS = [
    ...CONTACT_RESULTS.map(r => ({ ...r, icon: { talked: FaPhone, no_answer: FaPhoneSlash, bad_number: FaTimes }[r.key] })),
    { key: 'note', label: 'Просто запис', next: null, icon: FaPen },
];
const HINT = { talked: 'Про що домовились, що хоче клієнт', no_answer: 'Коментар, якщо треба', bad_number: 'Коментар, якщо треба', note: 'Що записати' };

export default function LeadTalk({ lead, events, versions, changes, me, canWrite, showMoney, empName, onSaved }) {
    const toast = useToast();
    const [kind, setKind] = useState('');
    const [note, setNote] = useState('');
    const [next, setNext] = useState('');
    const [saving, setSaving] = useState(false);

    const free = lead.responsible_emp_id == null;
    const closing = kind === 'bad_number';
    const pick = (k) => {
        const on = kind === k.key;
        setKind(on ? '' : k.key);
        setNext(on || k.next == null ? '' : addDays(k.next));
    };

    const save = async () => {
        setSaving(true);
        try {
            const { data, error } = await supabase.rpc('log_lead_contact', {
                p_lead_id: lead.id, p_result: kind === 'note' ? null : kind, p_note: note.trim() || null, p_next: next || null, p_emp: me,
            });
            if (error) throw error;
            let row = data;
            if (closing) row = (await closeLeads([lead.id], { reason: 'no_contact', comment: note.trim() || 'Номер не той' }))[0] || data;
            setKind(''); setNote(''); setNext('');
            toast(closing ? 'Записано, заявку закрито' : next ? `Записано. Далі: ${dayText(next)}` : 'Записано');
            onSaved(row);
        } catch (e) {
            toast(humanError(e), 'error');      // вписане лишається на місці
        } finally { setSaving(false); }
    };

    return (
        <section className={`${T.card} overflow-hidden`}>
            {isLeadActive(lead.status) && canWrite && (
                <div className="p-4 sm:p-5 border-b border-slate-200 space-y-3">
                    <h2 className="text-[16px] font-bold tracking-[-0.015em] text-slate-900">Що вийшло з дзвінка?</h2>
                    <div className="grid grid-cols-2 xl:grid-cols-4 gap-2">
                        {KINDS.map(k => {
                            const on = kind === k.key;
                            return (
                                <button key={k.key} type="button" onClick={() => pick(k)} aria-pressed={on}
                                    className={`min-h-[44px] px-2.5 rounded-lg border inline-flex items-center justify-center gap-2 text-[13px] font-semibold leading-tight whitespace-nowrap transition-colors
                                        ${on ? 'bg-indigo-50 border-indigo-200 text-indigo-700' : 'bg-white border-slate-300 text-slate-700 hover:border-slate-500'}`}>
                                    <k.icon size={11} className={`flex-shrink-0 ${on ? 'text-indigo-600' : 'text-slate-400'}`} />{k.label}
                                </button>
                            );
                        })}
                    </div>
                    {kind && (
                        <div className="space-y-3">
                            <textarea rows={3} value={note} onChange={e => setNote(e.target.value)} maxLength={2000} aria-label="Запис" className={`${T.input} h-auto py-2 resize-y`} placeholder={HINT[kind]} />
                            {!closing && (
                                <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="text-[13px] text-slate-600 mr-1">Дзвонити далі</span>
                                    {NEXT.map(o => {
                                        const on = next === addDays(o.d);
                                        return (
                                            <button key={o.l} type="button" onClick={() => setNext(on ? '' : addDays(o.d))} aria-pressed={on}
                                                className={`h-9 px-3 rounded-lg border text-[13px] font-semibold transition-colors ${on ? 'bg-indigo-50 border-indigo-200 text-indigo-700' : 'bg-white border-slate-300 text-slate-700 hover:border-slate-500'}`}>
                                                {o.l}
                                            </button>
                                        );
                                    })}
                                    <input type="date" aria-label="Інший день" className={`${T.input} !w-auto !h-9`} value={next} onChange={e => setNext(e.target.value)} />
                                </div>
                            )}
                            <div className="flex flex-wrap items-center gap-2">
                                <Btn variant="accent" icon={FaCheck} onClick={save} disabled={saving || (kind === 'note' && !note.trim())}>
                                    {saving ? 'Записую…' : closing ? 'Записати й закрити заявку' : 'Записати'}
                                </Btn>
                                {free && <span className="text-[12.5px] text-slate-500">Заявка стане вашою</span>}
                            </div>
                        </div>
                    )}
                </div>
            )}
            <div className="p-4 sm:p-5">
                <LeadFeed lead={lead} events={events} versions={versions} changes={changes} empName={empName} showMoney={showMoney} />
            </div>
        </section>
    );
}

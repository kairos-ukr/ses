// =====================================================================
//  K-CORE · Робота із заявкою — розгортається просто в рядку
//
//  Подзвонили → натиснули, що вийшло → коли дзвонити далі → «Записати».
//  Вільна заявка при цьому сама стає твоєю. Праворуч — журнал: хто, коли
//  дзвонив і про що домовились. Журнал лише доповнюється.
// =====================================================================

import React, { useEffect, useMemo, useState } from 'react';
import { FaCheck, FaEdit, FaHardHat, FaTimes, FaUserCheck } from 'react-icons/fa';

import { supabase } from '../../supabaseClient';
import { T, TONE, Btn, humanError, useToast } from '../../ui';
import LostReasonPicker from '../../LostReasonPicker';
import { CONTACT_RESULTS, getContactResult, isLeadActive, leadAdLabel, leadCameAt } from '../../domain/leads';
import { describeChange } from '../../domain/changes';

const isoDay = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
export const addDays = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return isoDay(d); };
export const dayText = (d) => (d ? new Date(d).toLocaleDateString('uk-UA', { day: 'numeric', month: 'long' }) : '');
export const timeText = (d) => (d ? new Date(d).toLocaleString('uk-UA', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) : '');

const NEXT = [{ l: 'Сьогодні', d: 0 }, { l: 'Завтра', d: 1 }, { l: 'Через 3 дні', d: 3 }, { l: 'Через тиждень', d: 7 }];

/** Журнал: дзвінки й записи + хто взяв, відмова (журнал змін) + коли прийшла */
function LeadJournal({ lead, events, empName }) {
    const [changes, setChanges] = useState([]);
    useEffect(() => {
        let live = true;
        supabase.from('change_log').select('id, table_name, record_key, action, changes, actor_name, created_at')
            .eq('table_name', 'leads').eq('record_key', String(lead.id)).order('created_at', { ascending: false }).limit(50)
            .then(({ data }) => { if (live) setChanges(data || []); });
        return () => { live = false; };
    }, [lead.id, lead.updated_at]);

    const rows = useMemo(() => {
        const ctx = { empName, clientName: () => null };
        const list = events.map(e => {
            const r = getContactResult(e.result);
            return {
                key: `e${e.id}`, at: e.created_at, who: empName(e.emp_id) || 'Хтось', tone: r?.tone || 'neutral',
                text: r?.label || 'Запис', note: e.note, next: e.next_action_at,
            };
        });
        changes.filter(c => c.action === 'update').forEach(c => {
            const d = describeChange(c, ctx);
            if (d.lines.length) list.push({ key: `c${c.id}`, at: c.created_at, who: c.actor_name || 'Система', tone: 'neutral', text: d.lines.join('; ') });
        });
        list.push({
            key: 'came', at: leadCameAt(lead), who: lead.source === 'site' ? 'Сайт' : 'K-Core', tone: 'neutral', text: 'Заявка прийшла',
            note: [lead.request, leadAdLabel(lead) ? 'з реклами' : null, lead.site_info?.repeats ? `залишали ще раз: ${lead.site_info.repeats}` : null].filter(Boolean).join(' · '),
        });
        return list.sort((a, b) => new Date(b.at) - new Date(a.at));
    }, [events, changes, lead, empName]);

    return (
        <ul className="space-y-2.5">
            {rows.map(r => (
                <li key={r.key} className="flex gap-2.5">
                    <span className={`mt-1.5 w-2 h-2 rounded-full flex-shrink-0 ${TONE[r.tone].bar}`} />
                    <div className="min-w-0 text-[13px] leading-snug">
                        <div className="break-words"><b className="text-slate-900">{r.text}</b> <span className="text-slate-500">· {r.who}, {timeText(r.at)}</span></div>
                        {r.note && <div className="text-slate-700 whitespace-pre-wrap break-words">{r.note}</div>}
                        {r.next && <div className="text-slate-500">далі: {dayText(r.next)}</div>}
                    </div>
                </li>
            ))}
        </ul>
    );
}

export default function LeadWork({ lead, events, me, canEdit, canConvert, journalOn, empName, onLogged, onLost, onTake, onEdit, onConvert, busy }) {
    const toast = useToast();
    const [result, setResult] = useState('');
    const [note, setNote] = useState('');
    const [next, setNext] = useState('');
    const [saving, setSaving] = useState(false);
    const [lost, setLost] = useState(null);          // { reason, comment } — відкрита «Відмова»
    const [lostError, setLostError] = useState('');

    const active = isLeadActive(lead.status);
    const free = active && lead.responsible_emp_id == null;
    const closing = result === 'bad_number';

    const pick = (r) => {
        const on = result === r.key;
        setResult(on ? '' : r.key);
        setNext(on || r.next == null ? '' : addDays(r.next));
    };

    const save = async () => {
        setSaving(true);
        try {
            const { data, error } = await supabase.rpc('log_lead_contact', {
                p_lead_id: lead.id, p_result: result || null, p_note: note.trim() || null, p_next: next || null, p_emp: me,
            });
            if (error) throw error;
            const row = closing ? await onLost(data, { reason: 'no_contact', comment: note.trim() || 'Номер не той' }, true) : data;
            setResult(''); setNote(''); setNext('');
            onLogged(row || data);
            toast(closing ? 'Записано, заявку закрито' : next ? `Записано. Далі: ${dayText(next)}` : 'Записано');
        } catch (e) {
            toast(humanError(e), 'error');      // вписане лишається на місці
        } finally {
            setSaving(false);
        }
    };

    const saveLost = async () => {
        if (!lost.reason) { setLostError('Оберіть причину'); return; }
        setSaving(true);
        const row = await onLost(lead, lost);
        setSaving(false);
        if (row) setLost(null);
    };

    return (
        <div className="border-t border-slate-100 bg-slate-50/70 px-4 py-4 grid grid-cols-1 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] gap-5">
            <div className="space-y-4 min-w-0">
                {active && canEdit && journalOn && me != null && !lost && (
                    <div className="space-y-3">
                        <div className="text-[14px] font-bold text-slate-900">Що вийшло з дзвінка?</div>
                        <div className="grid grid-cols-3 gap-2">
                            {CONTACT_RESULTS.map(r => (
                                <button key={r.key} type="button" onClick={() => pick(r)} aria-pressed={result === r.key}
                                    className={`min-h-[44px] px-2 rounded-lg border text-[13.5px] font-semibold leading-tight transition-colors
                                        ${result === r.key ? 'bg-slate-900 border-slate-900 text-white' : 'bg-white border-slate-300 text-slate-700 hover:border-slate-400'}`}>
                                    {r.label}
                                </button>
                            ))}
                        </div>
                        <textarea rows={2} value={note} onChange={e => setNote(e.target.value)} maxLength={2000}
                            className={`${T.input} h-auto py-2 resize-y`}
                            placeholder={result === 'no_answer' ? 'Коментар, якщо треба' : 'Про що домовились, що хоче клієнт'} />
                        {result && !closing && (
                            <div>
                                <div className={`${T.label} mb-1.5`}>Коли дзвонити далі</div>
                                <div className="flex flex-wrap items-center gap-1.5">
                                    {NEXT.map(o => (
                                        <button key={o.l} type="button" onClick={() => setNext(addDays(o.d))}
                                            className={`h-9 px-3 rounded-lg border text-[13px] font-semibold transition-colors
                                                ${next === addDays(o.d) ? 'bg-indigo-600 border-indigo-600 text-white' : 'bg-white border-slate-300 text-slate-700 hover:border-slate-400'}`}>
                                            {o.l}
                                        </button>
                                    ))}
                                    <input type="date" aria-label="Інший день" className={`${T.input} !w-auto !h-9`} value={next} onChange={e => setNext(e.target.value)} />
                                </div>
                            </div>
                        )}
                        <div className="flex flex-wrap items-center gap-2">
                            <Btn variant="accent" icon={FaCheck} onClick={save} disabled={saving || (!result && !note.trim())}>
                                {saving ? 'Записую…' : closing ? 'Записати й закрити' : 'Записати'}
                            </Btn>
                            {free && <span className="text-[12.5px] text-slate-500">Заявка стане вашою</span>}
                        </div>
                    </div>
                )}

                {lost && (
                    <div className="bg-white border border-slate-200 rounded-xl p-3.5 space-y-3">
                        <LostReasonPicker reason={lost.reason} comment={lost.comment} error={lostError}
                            onChange={(d) => { setLost(d); if (d.reason) setLostError(''); }} />
                        <div className="flex flex-wrap justify-end gap-2">
                            <Btn onClick={() => setLost(null)}>Скасувати</Btn>
                            <Btn variant="danger" onClick={saveLost} disabled={saving}>Закрити заявку</Btn>
                        </div>
                    </div>
                )}

                {!lost && (
                    <div className={`flex flex-wrap gap-2 ${active && canEdit && journalOn && me != null ? 'pt-3 border-t border-slate-200' : ''}`}>
                        {free && onTake && <Btn icon={FaUserCheck} onClick={() => onTake(lead)} disabled={busy}>Взяти без дзвінка</Btn>}
                        {active && canConvert && <Btn variant="softOk" icon={FaHardHat} onClick={() => onConvert(lead)} disabled={busy}>Створити об'єкт</Btn>}
                        {active && canEdit && <Btn icon={FaTimes} onClick={() => { setLost({ reason: '', comment: '' }); setLostError(''); }}>Відмова</Btn>}
                        <Btn icon={canEdit ? FaEdit : undefined} onClick={() => onEdit(lead)}>{canEdit ? 'Дані й файли' : 'Усі дані'}</Btn>
                    </div>
                )}
            </div>

            <div className="min-w-0">
                <div className="text-[14px] font-bold text-slate-900 mb-2.5">Що було</div>
                {lead.notes && <p className="mb-3 text-[13px] text-slate-700 whitespace-pre-wrap break-words">{lead.notes}</p>}
                <LeadJournal lead={lead} events={events} empName={empName} />
            </div>
        </div>
    );
}

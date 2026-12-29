// =====================================================================
//  K-CORE · Стрічка розмови з клієнтом: усе по порядку, нове згори
//
//  Дзвінки й записи (lead_events), КП — надіслано, погоджено, знято
//  (domain/kpVersions), хто взяв чи передав, відмова (журнал змін), коли
//  прийшла заявка. Лише доповнюється, нічого не правиться.
// =====================================================================

import React, { useMemo } from 'react';
import { FaCheck, FaFileInvoiceDollar, FaGlobe, FaHardHat, FaPen, FaPhone, FaPhoneSlash, FaPlus, FaTimes, FaUndo, FaUserCheck } from '../../ui/icons';

import { leadAdLabel, leadCameAt, getContactResult } from '../../domain/leads';
import { getLostReasonLabel, formatMoney } from '../../domain/objects';
import { Dots } from '../../ui';

export const dayText = (d) => (d ? new Date(String(d).length === 10 ? `${d}T12:00:00` : d).toLocaleDateString('uk-UA', { day: 'numeric', month: 'long' }) : '');
export const timeText = (d) => {
    if (!d) return '';
    const x = new Date(d);
    const time = x.toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' });
    const day = new Date(); day.setHours(0, 0, 0, 0);
    const diff = Math.round((day - new Date(x.getFullYear(), x.getMonth(), x.getDate())) / 86400000);
    const year = x.getFullYear() === day.getFullYear() ? {} : { year: 'numeric' };
    return `${diff === 0 ? 'сьогодні' : diff === 1 ? 'вчора' : x.toLocaleDateString('uk-UA', { day: 'numeric', month: 'long', ...year })}, ${time}`;
};

const LOOK = {
    talked: ['bg-emerald-100 text-emerald-700', FaPhone],
    no_answer: ['bg-amber-100 text-amber-700', FaPhoneSlash],
    bad_number: ['bg-slate-200 text-slate-600', FaPhoneSlash],
    note: ['bg-slate-100 text-slate-500', FaPen],
    sent: ['bg-indigo-100 text-indigo-700', FaFileInvoiceDollar],
    accepted: ['bg-emerald-600 text-white', FaCheck],
    unaccepted: ['bg-amber-100 text-amber-700', FaUndo],
    owner: ['bg-slate-100 text-slate-500', FaUserCheck],
    lost: ['bg-rose-100 text-rose-700', FaTimes],
    object: ['bg-emerald-600 text-white', FaHardHat],
    came: ['bg-sky-100 text-sky-700', FaGlobe],
    added: ['bg-sky-100 text-sky-700', FaPlus],
};

/** Рядки стрічки з усіх джерел */
export function feedRows({ lead, events = [], versions = [], changes = [], empName, showMoney = true }) {
    const rows = events.map(e => ({
        key: `e${e.id}`, at: e.created_at, who: empName(e.emp_id), kind: e.result || 'note',
        text: getContactResult(e.result)?.label || 'Запис', note: e.note, next: e.next_action_at,
    }));
    versions.forEach(v => (v.history || []).forEach((h, i) => {
        const sum = showMoney ? `: ${formatMoney(v.total, v.currency)}` : '';
        rows.push({
            key: `v${v.id}-${i}`, at: h.at, who: empName(h.by), kind: h.what,
            text: h.what === 'sent' ? `КП, варіант ${v.no}${sum}` : h.what === 'accepted' ? `Погодили варіант ${v.no}${sum}` : `Знято погодження з варіанта ${v.no}`,
            lines: h.what === 'sent' ? (showMoney ? v.changes : (v.changes || []).filter(x => !x.includes('$') && !x.includes('₴'))) : null,
        });
    }));
    changes.filter(c => c.action === 'update').forEach(c => {
        const ch = c.changes || {};
        const to = (k) => (Array.isArray(ch[k]) ? ch[k][1] : undefined);
        const from = (k) => (Array.isArray(ch[k]) ? ch[k][0] : undefined);
        const base = { at: c.created_at, who: c.actor_name };
        if (to('status') === 'lost') rows.push({ ...base, key: `c${c.id}l`, kind: 'lost', text: `Відмова: ${getLostReasonLabel(to('lost_reason') ?? lead.lost_reason).toLowerCase()}`, note: lead.status === 'lost' ? lead.lost_comment : null });
        else if (to('status') === 'converted') rows.push({ ...base, key: `c${c.id}o`, kind: 'object', text: `Створено об'єкт${to('installation_custom_id') ? ` СЕС-${to('installation_custom_id')}` : ''}` });
        else if (from('status') === 'lost') rows.push({ ...base, key: `c${c.id}b`, kind: 'unaccepted', text: 'Заявку повернули в роботу' });
        if ('responsible_emp_id' in ch) {
            const [a, b] = [from('responsible_emp_id'), to('responsible_emp_id')];
            rows.push({ ...base, key: `c${c.id}r`, kind: 'owner', text: b == null ? 'Заявка знову вільна' : a == null ? `Веде ${empName(b) || `№${b}`}` : `Передано: ${empName(a) || `№${a}`} → ${empName(b) || `№${b}`}` });
        }
    });
    rows.push({
        key: 'came', at: leadCameAt(lead), kind: lead.source === 'site' ? 'came' : 'added', text: lead.source === 'site' ? 'Заявка із сайту' : 'Заявку додали',
        note: [leadAdLabel(lead) ? 'з реклами' : null, lead.site_info?.page, lead.site_info?.repeats ? `залишали ще раз: ${lead.site_info.repeats}` : null].filter(Boolean).join(' · '),
    });
    return rows.sort((a, b) => new Date(b.at) - new Date(a.at));
}

export default function LeadFeed(props) {
    const { lead, events, versions, changes, empName, showMoney } = props;
    const rows = useMemo(() => feedRows({ lead, events, versions, changes, empName, showMoney }), [lead, events, versions, changes, empName, showMoney]);
    return (
        <ol className="relative">
            {rows.map((r, i) => {
                const [cls, Icon] = LOOK[r.kind] || LOOK.note;
                return (
                    <li key={r.key} className="relative flex gap-3 pb-4 last:pb-0">
                        {i < rows.length - 1 && <span aria-hidden="true" className="absolute left-[13px] top-8 bottom-1 w-px bg-slate-200" />}
                        <span className={`w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 ${cls}`}><Icon size={11} /></span>
                        <div className="min-w-0 pt-0.5 text-[13.5px] leading-snug">
                            <div className="font-semibold text-slate-900 break-words">{r.text}</div>
                            {r.note && <div className="mt-0.5 text-slate-700 whitespace-pre-wrap break-words">{r.note}</div>}
                            {r.lines?.length > 0 && <ul className="mt-0.5 text-slate-700">{r.lines.map((x) => <li key={x} className="break-words">{x}</li>)}</ul>}
                            <div className="mt-0.5 text-[12px] text-slate-500">
                                <Dots items={[timeText(r.at), r.who, r.next && `далі ${dayText(r.next)}`]} />
                            </div>
                        </div>
                    </li>
                );
            })}
        </ol>
    );
}

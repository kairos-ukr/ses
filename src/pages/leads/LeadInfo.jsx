// Дані клієнта на екрані заявки: дивимось і правимо на тому самому місці

import React, { useState } from 'react';
import { FaCheck, FaPen } from '../../ui/icons';

import { T, Btn, Linkify, humanError, useToast } from '../../ui';
import { getLeadSourceLabel, leadAdLabel } from '../../domain/leads';
import LeadFields, { formOf } from './LeadFields';
import { saveLead } from './leadsData';

export default function LeadInfo({ lead, employees, canEdit, withDetails, onSaved }) {
    const toast = useToast();
    const [f, setF] = useState(null);
    const [busy, setBusy] = useState(false);

    const save = async () => {
        if (!f.contact_name.trim()) { toast('Вкажіть, хто звернувся', 'error'); return; }
        setBusy(true);
        try { const row = await saveLead(lead, f, withDetails); setF(null); toast('Збережено'); onSaved(row); }
        catch (e) { toast(humanError(e), 'error'); } finally { setBusy(false); }
    };

    const rows = [
        ['Що хоче', lead.request],
        ['Станція', lead.station_type],
        ['Потужність', lead.capacity_kw ? `${String(Number(lead.capacity_kw)).replace('.', ',')} кВт` : null],
        ['Населений пункт', lead.place],
        ...(withDetails ? [['Область', lead.oblast], ["Тип об'єкта", lead.object_type]] : []),
        ['Звідки', [getLeadSourceLabel(lead.source), leadAdLabel(lead)].filter(Boolean).join(' · ')],
        ['Нотатки', lead.notes],
    ];

    return (
        <section className={`${T.card} p-4 sm:p-5`}>
            <div className="flex items-center gap-2 min-h-[32px] mb-2">
                <h2 className="text-[16px] font-bold tracking-[-0.015em] text-slate-900 mr-auto">Дані</h2>
                {canEdit && !f && <Btn size="sm" icon={FaPen} onClick={() => setF(formOf(lead))}>Змінити</Btn>}
            </div>
            {f ? (
                <div className="space-y-4">
                    <LeadFields f={f} set={p => setF(x => ({ ...x, ...p }))} employees={employees} withDetails={withDetails} />
                    <div className="flex flex-wrap gap-2">
                        <Btn variant="accent" icon={FaCheck} onClick={save} disabled={busy}>{busy ? 'Збереження…' : 'Зберегти'}</Btn>
                        <Btn onClick={() => setF(null)}>Скасувати</Btn>
                    </div>
                </div>
            ) : (
                <dl className="divide-y divide-slate-200/70">
                    {rows.map(([k, v]) => (
                        <div key={k} className="py-1.5 grid grid-cols-[116px_minmax(0,1fr)] gap-3 text-[13.5px]">
                            <dt className="text-slate-500">{k}</dt>
                            <dd className={`break-words whitespace-pre-wrap ${v ? 'text-slate-900' : 'text-slate-400'}`}>{v ? <Linkify>{v}</Linkify> : 'не вказано'}</dd>
                        </div>
                    ))}
                </dl>
            )}
        </section>
    );
}

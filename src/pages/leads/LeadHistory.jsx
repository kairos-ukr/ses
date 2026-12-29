// Розмова з клієнтом до того, як він став об'єктом: у картці об'єкта, лише для читання

import React, { useCallback, useEffect, useState } from 'react';

import { supabase } from '../../supabaseClient';
import { T } from '../../ui';
import { leadOffers } from '../offers/kpApi';
import LeadFeed from './LeadFeed';
import { leadChanges, leadEvents, loadPeople } from './leadsData';

export default function LeadHistory({ installationId, showMoney }) {
    const [d, setD] = useState(null);
    useEffect(() => {
        let live = true;
        setD(null);
        (async () => {
            const { data } = await supabase.from('leads').select('*').eq('installation_custom_id', installationId).order('id', { ascending: false }).limit(1);
            const lead = data?.[0];
            if (!lead) return;
            const [events, changes, offers, people] = await Promise.all([leadEvents(lead.id), leadChanges(lead.id), leadOffers(lead.id).catch(() => ({ versions: [] })), loadPeople()]);
            if (live) setD({ lead, events, changes, versions: offers.versions, people });
        })().catch(() => { /* без історії картка працює */ });
        return () => { live = false; };
    }, [installationId]);
    const empName = useCallback((id) => d?.people.find(e => e.custom_id === Number(id))?.name || null, [d]);
    if (!d) return null;
    return (
        <section className={`${T.card} p-4 sm:p-5`}>
            <h2 className="text-[16px] font-bold tracking-[-0.015em] text-slate-900 mb-3">Розмова з клієнтом до об'єкта</h2>
            {d.lead.request && <p className="mb-3 text-[13.5px] text-slate-700 whitespace-pre-wrap break-words">{d.lead.request}</p>}
            <LeadFeed lead={d.lead} events={d.events} versions={d.versions} changes={d.changes} empName={empName} showMoney={showMoney} />
        </section>
    );
}

// =====================================================================
//  K-CORE · Екран клієнта з «Лідів» (/leads/:id, власник 25.12.2026)
//
//  Угорі — хто це, шлях клієнта, «Подзвонити» і «Створити КП». Ліворуч
//  розмова (LeadTalk), праворуч «Клієнт готовий» (LeadReady), КП
//  (LeadOffers), дані (LeadInfo) й файли. На телефоні — три вкладки.
//  Чужу заявку бачить лише той, у кого в «Доступах» — «Ліди: усі».
// =====================================================================

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { FaArrowLeft, FaCalendarAlt, FaChevronLeft, FaChevronRight, FaFileInvoiceDollar, FaLock, FaTimes, FaUserCheck, FaUndo } from '../../ui/icons';

import Layout from '../../Layout';
import CallLink from '../../ui/CallLink';
import LeadFiles from '../../LeadFiles';
import LostReasonPicker from '../../LostReasonPicker';
import { useAuth } from '../../AuthProvider';
import { Dots, T, Btn, Chip, EmptyState, IconBtn, Person, Segmented, Skeleton, humanError, useToast } from '../../ui';
import { isLeadActive, leadNow, leadStep, leadWants, waitText } from '../../domain/leads';
import { daysSince } from '../../domain/pipeline';
import { hasLeadDetails, hasLeadEvents } from '../../utils/features';
import { leadOffers } from '../offers/kpApi';
import LeadPath from './LeadPath';
import LeadTalk from './LeadTalk';
import LeadInfo from './LeadInfo';
import LeadOffers from './LeadOffers';
import LeadReady, { LeadObjectCard } from './LeadReady';
import { dayText } from './LeadFeed';
import { addDays, canSeeLead, closeLeads, getLead, leadChanges, leadEvents, loadPeople, recallOrder, reopenLead, takeLead } from './leadsData';

const nextChip = (l) => {
    const d = l.next_action_at, today = addDays(0);
    if (!d) return { tone: 'warn', text: 'дзвінок не призначено' };
    if (d < today) return { tone: 'danger', text: `дзвінок прострочено на ${waitText(daysSince(`${d}T00:00:00`) * 24)}` };
    return { tone: d === today ? 'warn' : 'neutral', text: `дзвінок ${d === today ? 'сьогодні' : d === addDays(1) ? 'завтра' : dayText(d)}` };
};

export default function LeadPage() {
    const { id } = useParams();
    const navigate = useNavigate();
    const toast = useToast();
    const auth = useAuth();
    const [params, setParams] = useSearchParams();
    const me = auth.employee?.custom_id ?? null;
    const leadsAll = auth.canAll('leads');
    const canEdit = auth.can('leads', 'edit');
    const seeOffers = auth.can('offers');
    const tab = ['offer', 'info'].includes(params.get('tab')) ? params.get('tab') : 'talk';

    const [data, setData] = useState(null);         // { lead, events, changes, drafts, versions, people }
    const [state, setState] = useState('loading');  // loading | ok | none | foreign | error
    const [withDetails, setWithDetails] = useState(false);
    const [journalOn, setJournalOn] = useState(false);
    const [lost, setLost] = useState(null);         // { reason, comment, error }
    const [busy, setBusy] = useState(false);

    useEffect(() => { hasLeadDetails().then(setWithDetails); hasLeadEvents().then(setJournalOn); }, []);

    const load = useCallback(async () => {
        const lead = await getLead(id);
        if (!lead) { setState('none'); return; }
        if (!canSeeLead(lead, { leadsAll, me })) { setData(null); setState('foreign'); return; }
        const [events, changes, offers, people] = await Promise.all([
            leadEvents(id), leadChanges(id).catch(() => []), leadOffers(id).catch(() => ({ drafts: [], versions: [] })), loadPeople(),
        ]);
        setData({ lead, events, changes, ...offers, people });
        setState('ok');
    }, [id, leadsAll, me]);

    useEffect(() => {
        setState('loading'); setData(null); setLost(null);
        load().catch(e => { setState('error'); toast(humanError(e), 'error'); });
    }, [load, toast]);
    const reload = useCallback(() => load().catch(e => toast(humanError(e), 'error')), [load, toast]);

    const people = data?.people;
    const empName = useCallback((cid) => (cid == null ? null : people?.find(e => e.custom_id === Number(cid))?.name || null), [people]);
    const order = useMemo(() => recallOrder(), []);
    const at = order.ids.indexOf(Number(id));
    const backTo = `/leads${order.back ? `?${order.back}` : ''}`;
    const step = (d) => navigate(`/leads/${order.ids[at + d]}`, { replace: true });

    const run = async (fn) => {
        setBusy(true);
        try { await fn(); await load(); } catch (e) { toast(humanError(e), 'error'); } finally { setBusy(false); }
    };
    const take = () => run(async () => {
        const { row, taken } = await takeLead(id, me);
        toast(taken ? 'Заявка у вас у роботі' : `Цю заявку вже веде ${empName(row?.responsible_emp_id) || 'інший менеджер'}`, taken ? 'success' : 'warning');
    });
    const saveLost = () => {
        if (!lost.reason) { setLost(x => ({ ...x, error: 'Оберіть причину' })); return undefined; }
        return run(async () => { await closeLeads([id], lost); setLost(null); toast('Заявку закрито'); });
    };

    const nav = (
        <div className="flex items-center gap-1">
            <button type="button" onClick={() => navigate(backTo)} className={`${T.link} h-9 mr-auto`}><FaArrowLeft size={12} /> До лідів</button>
            {at >= 0 && order.ids.length > 1 && <>
                <span className="text-[12.5px] text-slate-500 tabular-nums mr-1">{at + 1} з {order.ids.length}</span>
                <IconBtn variant="outline" icon={FaChevronLeft} label="Попередній клієнт" disabled={at === 0} onClick={() => step(-1)} />
                <IconBtn variant="outline" icon={FaChevronRight} label="Наступний клієнт" disabled={at === order.ids.length - 1} onClick={() => step(1)} />
            </>}
        </div>
    );
    const frame = (children) => <Layout><div className="max-w-[1300px] mx-auto p-3 sm:px-7 sm:py-6 space-y-3 sm:space-y-4 text-slate-800">{nav}{children}</div></Layout>;

    if (state === 'loading') return frame(<div className={T.card}><Skeleton rows={6} /></div>);
    if (state !== 'ok') return frame(
        <div className={T.card}><EmptyState icon={state === 'foreign' ? FaLock : FaTimes} title={state === 'foreign' ? 'Цього клієнта веде інший менеджер' : state === 'none' ? 'Такої заявки немає' : 'Не вдалося відкрити заявку'}>
            <Btn onClick={() => navigate(backTo)}>До списку</Btn>
        </EmptyState></div>
    );

    const { lead, events, changes, drafts, versions } = data;
    const active = isLeadActive(lead.status);
    const free = active && lead.responsible_emp_id == null;
    const pathStep = leadStep(lead, { calls: events, versions });
    const now = leadNow(lead, { calls: events, versions });
    const nx = nextChip(lead);
    const wants = leadWants(lead);
    const canOffer = active && seeOffers && !drafts.length && auth.can('offers', 'add');
    const only = (key) => (tab === key ? '' : 'hidden lg:block');

    return frame(<>
        <header>
            <div className="flex flex-wrap items-start gap-x-4 gap-y-3">
                <div className="min-w-0 flex-1 basis-[240px]">
                    <h1 className="text-[24px] sm:text-[27px] leading-tight font-bold text-slate-900 tracking-[-0.03em] break-words">{lead.contact_name}</h1>
                    {wants && <p className="mt-1 text-[13.5px] text-slate-600 break-words"><Dots text={wants} /></p>}
                    <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
                        <Chip tone={now.tone}>{now.text}</Chip>
                        {active && !free && <Chip tone={nx.tone} icon={FaCalendarAlt}>{nx.text}</Chip>}
                        {!free && <Person name={empName(lead.responsible_emp_id)} />}
                    </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    {free && canEdit && me != null && <Btn variant="accent" icon={FaUserCheck} onClick={take} disabled={busy}>Взяти в роботу</Btn>}
                    {canOffer && <Btn variant="accent" icon={FaFileInvoiceDollar} onClick={() => navigate(`/offers/new?lead=${lead.id}`)}>Створити КП</Btn>}
                    <CallLink phone={lead.phone} who="Подзвонити" name={lead.contact_name} />
                    {lead.status === 'lost' && canEdit && <Btn icon={FaUndo} onClick={() => run(async () => { await reopenLead(id); toast('Заявка знову в роботі'); })} disabled={busy}>Повернути в роботу</Btn>}
                </div>
            </div>
            <div className={`${T.card} mt-4 px-4 sm:px-5 py-4`}><LeadPath step={pathStep} lost={lead.status === 'lost'} /></div>
        </header>

        <div className="lg:hidden">
            <Segmented className="w-full [&>button]:flex-1" value={tab} onChange={v => setParams(v === 'talk' ? {} : { tab: v }, { replace: true })}
                options={[{ value: 'talk', label: 'Розмова' }, { value: 'offer', label: seeOffers ? 'КП і об\'єкт' : "Об'єкт" }, { value: 'info', label: 'Дані й файли' }]} />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)] gap-3 sm:gap-4 items-start">
            <div className={`min-w-0 ${only('talk')}`}>
                <LeadTalk key={lead.id} lead={lead} events={events} versions={versions} changes={changes} me={me} canWrite={canEdit && journalOn && me != null}
                    showMoney={seeOffers} empName={empName} onSaved={reload} />
            </div>
            <div className="min-w-0 space-y-3 sm:space-y-4">
                <div className={`space-y-3 sm:space-y-4 ${only('offer')}`}>
                    {lead.status === 'converted' && lead.installation_custom_id && (
                        <LeadObjectCard lead={lead} versions={versions} drafts={drafts} canEdit={canEdit && seeOffers} employeeId={auth.employee?.id} onDone={reload} />
                    )}
                    {seeOffers && (active || versions.length > 0) && (
                        <LeadOffers lead={lead} drafts={drafts} versions={versions} me={me} employeeId={auth.employee?.id} active={active}
                            canAdd={auth.can('offers', 'add')} canEdit={auth.can('offers', 'edit')} onChanged={reload} />
                    )}
                    {active && canEdit && auth.can('objects', 'add') && (
                        <LeadReady key={lead.id} lead={lead} versions={versions} withDetails={withDetails} showMoney={seeOffers} me={me}
                            employeeId={auth.employee?.id} email={auth.user?.email} onDone={reload} />
                    )}
                    {active && canEdit && (lost ? (
                        <section className={`${T.card} p-4 sm:p-5 space-y-3`}>
                            <LostReasonPicker reason={lost.reason} comment={lost.comment} error={lost.error} onChange={d => setLost(d)} />
                            <div className="flex flex-wrap gap-2">
                                <Btn variant="danger" onClick={saveLost} disabled={busy}>Закрити заявку</Btn>
                                <Btn onClick={() => setLost(null)}>Скасувати</Btn>
                            </div>
                        </section>
                    ) : <Btn variant="ghost" icon={FaTimes} className="w-full" onClick={() => setLost({ reason: '', comment: '' })}>Клієнт відмовився</Btn>)}
                </div>
                <div className={`space-y-3 sm:space-y-4 ${only('info')}`}>
                    <LeadInfo key={lead.id} lead={lead} employees={people} canEdit={canEdit} withDetails={withDetails}
                        onSaved={(row) => { if (canSeeLead(row, { leadsAll, me })) reload(); else navigate(backTo); }} />
                    {lead.status !== 'converted' && (
                        <section className={`${T.card} p-4 sm:p-5`}><LeadFiles leadId={lead.id} canEdit={canEdit} uploadedBy={auth.employee?.name} /></section>
                    )}
                </div>
            </div>
        </div>
    </>);
}

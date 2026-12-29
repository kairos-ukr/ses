// =====================================================================
//  K-CORE · «Клієнт готовий» — з заявки з'являються клієнт і об'єкт
//
//  Якщо такий телефон уже є в базі, об'єкт іде до наявного клієнта, і
//  можна обрати його об'єкт, як у формі КП («Куди записати»).
//  Обов'язкова лише компанія; решта, чого бракує, — підказка.
// =====================================================================

import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FaCheck, FaExternalLinkAlt, FaHardHat } from '../../ui/icons';

import { T, Btn, humanError, useConfirm, useToast } from '../../ui';
import { COMPANY_NAMES, formatMoney, getObjectStatus } from '../../domain/objects';
import { getStageGroupLabel } from '../../domain/stages';
import { clientName, n } from '../../domain/kp';
import { acceptedOf } from '../../domain/kpVersions';
import { clientObjects, clientOfLead } from '../offers/kpApi';
import { attachOffer, createFromLead, offerOf } from './leadObject';

const Row = ({ on, onClick, title, sub }) => (
    <button type="button" onClick={onClick} aria-pressed={on} className={`w-full text-left rounded-lg border px-3 py-2 min-h-[44px] flex items-start gap-2.5 transition-colors ${on ? 'border-indigo-500 bg-indigo-50' : 'border-slate-200 bg-white hover:border-slate-400'}`}>
        <span className={`mt-0.5 w-4 h-4 rounded-full border-2 flex-shrink-0 ${on ? 'border-indigo-600 bg-indigo-600 shadow-[inset_0_0_0_2px_white]' : 'border-slate-300'}`} />
        <span className="min-w-0"><span className="block text-[13.5px] font-semibold text-slate-900 break-words">{title}</span>{sub && <span className="block text-[12.5px] text-slate-500 break-words">{sub}</span>}</span>
    </button>
);

export default function LeadReady({ lead, versions, withDetails, showMoney, me, employeeId, email, onDone }) {
    const navigate = useNavigate();
    const toast = useToast();
    const confirm = useConfirm();
    const accepted = acceptedOf(versions), last = versions[0] || null;
    const [open, setOpen] = useState(false);
    const [client, setClient] = useState(null);         // клієнт за телефоном або новий
    const [objects, setObjects] = useState([]);
    const [target, setTarget] = useState('new');
    const [company, setCompany] = useState('');
    const [withOffer, setWithOffer] = useState('');     // id варіанта або 'none', коли ще не погодили
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        if (!open) return undefined;
        let live = true;
        clientOfLead(lead).then(async c => {
            if (!live) return;
            setClient(c);
            const fromOffer = (accepted || last)?.draft?.company;
            setCompany(x => x || (COMPANY_NAMES.includes(c.working_company) ? c.working_company : COMPANY_NAMES.includes(fromOffer) ? fromOffer : ''));
            const list = c.isNew ? [] : await clientObjects(c.custom_id);
            if (live) setObjects(list);
        }).catch(e => { if (live) setError(humanError(e)); });
        return () => { live = false; };
    }, [open, lead.id, lead.phone]); // eslint-disable-line react-hooks/exhaustive-deps

    const missing = useMemo(() => {
        const c = (accepted || last)?.draft?.client || {};      // у КП могли вписати те, чого немає в заявці
        return [
            !lead.phone && !c.phone && 'телефон', !lead.place && !c.populated_place && 'населений пункт',
            withDetails && !lead.oblast && !c.oblast && 'область', withDetails && !lead.object_type && !c.object_type && "тип об'єкта",
            !lead.station_type && !last && 'тип станції',
        ].filter(Boolean);
    }, [lead, accepted, last, withDetails]);

    const version = accepted || versions.find(v => v.id === withOffer) || null;
    const needChoice = !accepted && versions.length > 0;

    const create = async () => {
        if (!client) return;
        if (target === 'new' && !company) { setError('Оберіть компанію'); return; }
        if (needChoice && !withOffer) { setError('Оберіть, з якою КП створити'); return; }
        setError('');
        const obj = objects.find(o => String(o.custom_id) === String(target));
        if (obj && version && n(obj.total_cost) > 0) {
            const head = offerOf(version).head;
            if (Math.abs(n(obj.total_cost) - head.total_amount) > 0.5 && !await confirm({
                title: `Оновити вартість СЕС-${obj.custom_id}?`, tone: 'accent', confirmLabel: 'Оновити',
                message: showMoney ? `Зараз ${formatMoney(obj.total_cost, obj.currency)}, за цією КП — ${formatMoney(head.total_amount, head.currency)}.` : 'У КП інша сума.',
            })) return;
        }
        setBusy(true);
        try {
            const id = await createFromLead({ lead, client: client.isNew ? null : client, target, company, version, me, employeeId, email });
            toast(target === 'new' ? `Створено СЕС-${id}` : `Записано в СЕС-${id}`, 'success', { label: 'Відкрити', onClick: () => navigate(`/project/${id}`) });
            await onDone();
        } catch (e) {
            setError(humanError(e));
            await onDone();     // об'єкт міг уже створитись — екран покаже, що лишилось
        } finally { setBusy(false); }
    };

    return (
        <section className={`rounded-xl border p-4 sm:p-5 ${accepted ? 'border-emerald-300 bg-emerald-50' : 'border-slate-200 bg-white'}`}>
            <h2 className="text-[16px] font-bold tracking-[-0.015em] text-slate-900">{accepted ? 'КП погоджено, клієнт готовий' : 'Клієнт готовий?'}</h2>
            {missing.length > 0 && <p className="mt-0.5 text-[13px] text-slate-600">Ще не вказано: {missing.join(', ')}</p>}
            {!open ? (
                <Btn className="mt-3 w-full" size="md" variant={accepted ? 'ok' : 'outline'} icon={FaHardHat} onClick={() => setOpen(true)}>Створити клієнта й об'єкт</Btn>
            ) : !client ? <p className="mt-3 text-[13px] text-slate-500">{error || 'Шукаю клієнта за телефоном…'}</p> : (
                <div className="mt-3 space-y-3">
                    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-[13.5px]">
                        {client.isNew ? <>Новий клієнт <b className="text-slate-900">{lead.contact_name}</b></>
                            : <>Такий клієнт уже є: <a href={`#/clients/${client.custom_id}`} className="font-bold text-indigo-700 underline underline-offset-2">{clientName(client)}</a>, ID {client.custom_id}</>}
                    </div>
                    {objects.length > 0 && (
                        <div className="space-y-1.5">
                            <div className={T.label}>Куди записати</div>
                            <Row on={target === 'new'} onClick={() => setTarget('new')} title="Новий об'єкт" />
                            {objects.map(o => (
                                <Row key={o.custom_id} on={String(target) === String(o.custom_id)} onClick={() => setTarget(o.custom_id)} title={`СЕС-${o.custom_id} ${o.name || ''}`}
                                    sub={[getStageGroupLabel(o.workflow_stage), getObjectStatus(o.status).label, showMoney && n(o.total_cost) > 0 ? formatMoney(o.total_cost, o.currency) : null].filter(Boolean).join(' · ')} />
                            ))}
                        </div>
                    )}
                    {needChoice && (
                        <div className="space-y-1.5">
                            <div className={T.label}>КП ще не погоджено</div>
                            <Row on={withOffer === last.id} onClick={() => setWithOffer(last.id)} title={`Записати варіант ${last.no}`} sub={showMoney ? formatMoney(last.total, last.currency) : null} />
                            <Row on={withOffer === 'none'} onClick={() => setWithOffer('none')} title="Поки без КП" />
                        </div>
                    )}
                    {target === 'new' && (
                        <label className="block"><span className={T.label}>Компанія *</span>
                            <select className={`${T.select} mt-1`} value={company} onChange={e => { setCompany(e.target.value); setError(''); }}>
                                <option value="">Оберіть…</option>
                                {COMPANY_NAMES.map(x => <option key={x} value={x}>{x}</option>)}
                            </select></label>
                    )}
                    {error && <div role="alert" className="text-[13px] font-semibold text-rose-700">{error}</div>}
                    <div className="flex flex-wrap gap-2">
                        <Btn variant="ok" icon={FaCheck} onClick={create} disabled={busy}>{busy ? 'Створюю…' : target !== 'new' ? `Записати в СЕС-${target}` : client.isNew ? "Створити клієнта й об'єкт" : "Створити об'єкт"}</Btn>
                        <Btn onClick={() => { setOpen(false); setError(''); }} disabled={busy}>Скасувати</Btn>
                    </div>
                </div>
            )}
        </section>
    );
}

/** Заявка вже стала об'єктом: перехід і, якщо КП не дописалась через збій, — дописати */
export function LeadObjectCard({ lead, versions, drafts, canEdit, employeeId, onDone }) {
    const navigate = useNavigate();
    const toast = useToast();
    const [busy, setBusy] = useState(false);
    const accepted = acceptedOf(versions);
    const left = accepted && drafts.some(d => d.id === accepted.proposalId && d.deal?.versionId !== accepted.id);
    const attach = async () => {
        setBusy(true);
        try { await attachOffer(lead.installation_custom_id, accepted, employeeId); toast("КП записано в об'єкт"); await onDone(); }
        catch (e) { toast(humanError(e), 'error'); } finally { setBusy(false); }
    };
    return (
        <section className="rounded-xl border border-emerald-300 bg-emerald-50 p-4 sm:p-5">
            <h2 className="text-[16px] font-bold tracking-[-0.015em] text-slate-900">Клієнт став об'єктом</h2>
            <div className="mt-3 flex flex-wrap gap-2">
                <Btn variant="ok" icon={FaExternalLinkAlt} onClick={() => navigate(`/project/${lead.installation_custom_id}`)}>Відкрити СЕС-{lead.installation_custom_id}</Btn>
                {lead.client_id && <Btn onClick={() => navigate(`/clients/${lead.client_id}`)}>Картка клієнта</Btn>}
                {left && canEdit && <Btn variant="accent" onClick={attach} disabled={busy}>{busy ? 'Записую…' : `Дописати КП, варіант ${accepted.no}`}</Btn>}
            </div>
        </section>
    );
}

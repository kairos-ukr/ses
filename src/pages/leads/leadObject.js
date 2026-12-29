// =====================================================================
//  K-CORE · Заявка → клієнт і об'єкт, разом із КП
//
//  Новий об'єкт створює функція бази convert_lead: клієнт, об'єкт і
//  заявка — одним кроком, а на повторне натискання вона повертає той
//  самий об'єкт. Далі дописуємо компанію, дані станції й КП. Якщо збій
//  стався посередині, повтор продовжує з того самого місця.
// =====================================================================

import { supabase } from '../../supabaseClient';
import { toOffer } from '../../domain/kp';
import { WORKFLOW_UPLOADER_URL } from '../../utils/workflowUpload';
import { getClient, getOffer, putOffer, writeOffer } from '../offers/kpApi';
import { hasLeadTaking } from '../../utils/features';

const must = ({ data, error }) => { if (error) throw error; return data; };

/** КП для об'єкта; у назві видно номер і варіант */
export const offerOf = (version) => toOffer(version.draft, `${version.number}, варіант ${version.no}`);

/** Записати варіант в об'єкт. Позначка deal.versionId ставиться останньою: є вона — усе вже записано */
export async function attachOffer(installationId, version, employeeId) {
    const rec = await getOffer(version.proposalId);
    if (rec?.deal?.versionId === version.id && Number(rec.deal.custom_id) === Number(installationId)) return;
    const { offerId } = await writeOffer(installationId, offerOf(version), employeeId);
    if (!rec) return;
    // Далі ця КП працює як звичайна КП об'єкта: з клієнтом і «Куди записати»
    const obj = must(await supabase.from('installations').select('name, client_id').eq('custom_id', installationId).single());
    const client = obj.client_id ? await getClient(obj.client_id) : null;
    await putOffer({
        ...rec, status: 'deal', deal: { custom_id: Number(installationId), name: obj.name, offerId, versionId: version.id, at: Date.now() },
        draft: { ...rec.draft, ...(client ? { client } : {}), target: Number(installationId) },
    }, employeeId);
}

/** Дописати в клієнта лише порожнє: вписане людьми не чіпаємо */
async function fillClient(clientId, lead, company, fromOffer = {}) {
    const c = must(await supabase.from('clients').select('oblast, populated_place, object_type, working_company').eq('custom_id', clientId).maybeSingle());
    if (!c) return;
    const want = {
        oblast: lead.oblast || fromOffer.oblast, populated_place: lead.place || fromOffer.populated_place,
        object_type: lead.object_type || fromOffer.object_type, working_company: company,
    };
    const patch = Object.fromEntries(Object.entries(want).filter(([k, v]) => v && !c[k]));
    if (Object.keys(patch).length) must(await supabase.from('clients').update(patch).eq('custom_id', clientId));
}

/**
 * target — 'new' або номер наявного об'єкта клієнта; version — варіант КП або null.
 * Повертає номер об'єкта.
 */
export async function createFromLead({ lead, client, target, company, version, me, employeeId, email }) {
    let id = lead.installation_custom_id;
    const isNew = target === 'new';
    if (!id) {
        if (lead.responsible_emp_id == null && me != null) {
            must(await supabase.from('leads').update({ responsible_emp_id: me, ...(await hasLeadTaking() ? { taken_at: new Date().toISOString(), taken_by: me } : {}) }).eq('id', lead.id).is('responsible_emp_id', null));
        }
        if (isNew) {
            id = must(await supabase.rpc('convert_lead', { p_lead_id: lead.id, p_client_id: client?.custom_id || null, p_creator_email: email || null }));
        } else {
            must(await supabase.from('leads').update({
                status: 'converted', client_id: client.custom_id, installation_custom_id: Number(target), converted_at: new Date().toISOString(),
                lost_reason: null, lost_comment: null, lost_at: null,
            }).eq('id', lead.id).is('installation_custom_id', null));
            id = Number(target);
        }
    }

    const obj = must(await supabase.from('installations').select('custom_id, client_id, working_company').eq('custom_id', id).single());
    if (isNew) {
        const offer = version ? offerOf(version) : null;
        const patch = {
            ...(company && !obj.working_company ? { working_company: company } : {}),
            ...(offer ? {
                currency: offer.head.currency,
                ...(Number(version.draft.rate) > 0 ? { exchange_rate: Number(version.draft.rate) } : {}),     // курс із КП стає курсом угоди
                ...(offer.head.station_type ? { station_type: offer.head.station_type } : {}),
                ...(offer.head.capacity_kw ? { capacity_kw: offer.head.capacity_kw } : {}),
                ...(offer.phases ? { quant_phase: String(offer.phases) } : {}),
            } : {}),
        };
        if (Object.keys(patch).length) must(await supabase.from('installations').update(patch).eq('custom_id', id));
    }
    if (obj.client_id) await fillClient(obj.client_id, lead, company, version?.draft?.client || {});
    if (version) await attachOffer(id, version, employeeId);
    // Сервер документів одразу переносить папку заявки (фото, документи) в папку об'єкта
    if (isNew) fetch(`${WORKFLOW_UPLOADER_URL}/documents/${id}`).catch(() => { });
    return id;
}

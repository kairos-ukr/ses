// =====================================================================
//  K-CORE · Кроки об'єктів: завантажити незакриті й записати зміну
//
//  saveStep — ОДИН запис кроку для картки об'єкта й «Задач»: файли на
//  Диск, статус, запис, відповідальний; останній крок етапу сам
//  переводить об'єкт на наступний.
// =====================================================================

import { supabase } from '../supabaseClient';
import { fetchAll } from './fetchAll';
import { uploadWorkflowFiles, resolveActorName } from './workflowUpload';
import { ingestOfferInBackground } from './commercialOffer';
import { openSteps } from '../domain/openSteps';
import { normalizeTaskStatus, stageAfter, taskDefaultStatus } from '../domain/stages';

const ACTIVE = ['planning', 'in_progress', 'pending'];

/** Незакриті кроки об'єктів у роботі. who — custom_id людини; не вказано — усієї команди */
export async function loadOpenSteps(who = null) {
    let q = supabase.from('installations')
        .select('custom_id, name, status, workflow_stage, client:clients(name, company_name, populated_place)').in('status', ACTIVE);
    if (who != null) {
        // Лише об'єкти, де людину хоч раз вказали: решту не тягнемо
        const mine = await fetchAll(() => supabase.from('workflow_events').select('id, installation_custom_id').eq('new_responsible', who).order('id'));
        const ids = [...new Set(mine.map(r => r.installation_custom_id))];
        if (!ids.length) return [];
        q = q.in('custom_id', ids);
    }
    const { data: objects, error } = await q.limit(1000);
    if (error) throw error;
    if (!objects?.length) return [];
    const ids = objects.map(o => o.custom_id);
    const events = await fetchAll(() => supabase.from('workflow_events')
        .select('id, installation_custom_id, stage_key, new_status, new_responsible, comment, created_at')
        .in('installation_custom_id', ids).order('created_at', { ascending: false }).order('id', { ascending: false }));
    const rows = openSteps(objects, events);
    return who == null ? rows : rows.filter(r => r.responsible === Number(who));
}

const write = async (id, key, status, actor, more = {}) => {
    const { error } = await supabase.rpc('update_workflow_stage', {
        p_installation_id: id, p_stage_key: key, p_new_status: status, p_actor: actor, p_comment: '',
        p_photos: [], p_photo_file_ids: [], p_new_responsible: null, p_set_as_global_stage: false, ...more,
    });
    if (error) throw error;
};

/** Поставити об'єкт на етап */
export const setObjectStage = (id, key, actor) => write(id, key, 'active', actor, { p_set_as_global_stage: true });

/**
 * Записати крок. Повертає { next, back, actor }: next — етап, на який
 * об'єкт перейшов (або null), back — звідки.
 */
export async function saveStep({ id, task, status, comment = '', files = [], responsible = null, user, employee, notify }) {
    const actor = await resolveActorName({ user, employee });
    const up = await uploadWorkflowFiles({ files, installationId: id, stageKey: task, uploadedBy: employee?.name });
    // КП оцифровується сама, у фоні: менеджера не тримаємо й нічого в нього не питаємо
    if (task === 'commercial_proposal' && files.length) {
        ingestOfferInBackground({
            files, installationId: id, employeeId: employee?.id || null, notify,
            driveFiles: up.fileIds.map((fileId, i) => ({ fileId, webViewLink: up.links[i] })),
        });
    }
    await write(id, task, status, actor, {
        p_comment: comment, p_photos: up.links, p_photo_file_ids: up.fileIds, p_new_responsible: responsible ? Number(responsible) : null,
    });

    // Етап і статуси беремо з бази зараз: поки сторінка була відкрита, їх міг змінити хтось інший
    const [o, st] = await Promise.all([
        supabase.from('installations').select('workflow_stage, status').eq('custom_id', id).maybeSingle(),
        supabase.from('project_stages').select('stage_key, status').eq('installation_custom_id', id),
    ]);
    if (o.error || st.error || !o.data || o.data.status === 'completed') return { next: null, back: null, actor };
    const now = new Map((st.data || []).map(r => [r.stage_key, r.status]));
    const statusOf = (k) => (now.get(k) ? normalizeTaskStatus(k, now.get(k)) : taskDefaultStatus(k));
    const back = o.data.workflow_stage;
    const next = stageAfter(back, task, status, statusOf);
    if (next) await setObjectStage(id, next, actor);
    return { next, back, actor };
}

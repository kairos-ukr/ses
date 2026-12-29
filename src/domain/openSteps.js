// =====================================================================
//  K-CORE · Незакриті кроки об'єктів: хто за який відповідає
//
//  Стан кроку — остання подія по парі «об'єкт + крок». Подія «active»
//  означає лише, що об'єкт перейшов на етап, статусу кроку вона не
//  змінює. Відповідальний — останній, кого вказали.
//  passed — об'єкт уже пішов далі цього етапу: крок або зроблено й не
//  відмічено, або про нього забули.
// =====================================================================

import { STAGE_GROUPS, getTask, isTaskClosed, normalizeGroupKey, normalizeTaskStatus, taskDefaultStatus } from './stages';

const indexOf = (key) => {
    const i = STAGE_GROUPS.findIndex(g => g.key === normalizeGroupKey(key));
    return i >= 0 ? i : STAGE_GROUPS.findIndex(g => g.key === 'installation');      // стара «Мережа» — як монтаж
};
const NOISE = /^(Changed active stage|(✅ ?)?Специфікацію (успішно|взято)|Позиції специфікації внесено)/;

/** objects — об'єкти в роботі; events — події етапів, новіші першими */
export function openSteps(objects, events) {
    const byId = new Map((objects || []).map(o => [Number(o.custom_id), o]));
    const state = new Map();
    (events || []).forEach(e => {
        const obj = byId.get(Number(e.installation_custom_id));
        const task = getTask(e.stage_key);
        if (!obj || !task || task.legacy) return;
        const key = `${obj.custom_id}__${task.key}`;
        if (!state.has(key)) state.set(key, { key, id: obj.custom_id, task: task.key, obj, status: null, responsible: null, since: e.created_at, note: null });
        const s = state.get(key);
        if (s.status == null && e.new_status && e.new_status !== 'active') { s.status = normalizeTaskStatus(task.key, e.new_status); s.since = e.created_at; }
        if (s.responsible == null && e.new_responsible != null) s.responsible = Number(e.new_responsible);
        if (s.note == null && e.comment && !NOISE.test(e.comment)) s.note = e.comment;
    });
    return [...state.values()]
        .map(s => ({ ...s, status: s.status || taskDefaultStatus(s.task), passed: indexOf(getTask(s.task).group) < indexOf(s.obj.workflow_stage) }))
        .filter(s => s.responsible != null && !isTaskClosed(s.task, s.status))
        .sort((a, b) => new Date(a.since) - new Date(b.since));
}

/**
 * Хто відповідає за кожен крок ОДНОГО об'єкта: { крок: номер людини }.
 * Беремо з подій: база пише людину лише туди, а project_stages.responsible_emp_custom_id
 * із лютого 2026 не оновлюється. saved — ті старі значення, для кроків без подій.
 */
export function responsibleByStep(events, saved = {}) {
    const out = {};
    (events || []).forEach(e => { if (e.new_responsible != null && out[e.stage_key] == null) out[e.stage_key] = Number(e.new_responsible); });
    Object.entries(saved).forEach(([k, v]) => { if (v != null && out[k] == null) out[k] = Number(v); });
    return out;
}

/**
 * Історія без повторів: база не зберігає, хто відповідав раніше, тож кожен
 * запис виглядав як нове призначення. Дописуємо попередню людину з подій
 * того самого кроку. events — новіші першими; порядок лишається.
 */
export function withPeople(events) {
    const now = {};
    return [...(events || [])].reverse().map(e => {
        const old = now[e.stage_key] ?? null;
        const next = e.new_responsible != null ? Number(e.new_responsible) : old;
        now[e.stage_key] = next;
        return { ...e, old_responsible: old, new_responsible: next };
    }).reverse();
}

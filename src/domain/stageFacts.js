// =====================================================================
//  K-CORE · Відповідь по кожному етапу — одним рядком
//
//  Етап — це питання («Чи згоден клієнт?»), а тут — що про це вже знає
//  програма: з відміток, специфікації, складу, графіка й звітів бригад.
//  Лише обчислення, тести — stageFacts.test.js.
// =====================================================================

import { groupProgress, isTaskDone, normalizeTaskStatus, getTask } from './stages';
import { tripLabel } from './supply';

const day = (iso) => new Date(iso).toLocaleDateString('uk-UA', { day: 'numeric', month: 'long' });
const plural = (n, one, few, many) => {
    const a = n % 10, b = n % 100;
    return `${n} ${a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many}`;
};
const items = (n) => plural(n, 'позиція', 'позиції', 'позицій');
const daysAgo = (iso, today) => Math.max(0, Math.round((new Date(`${today}T12:00:00`) - new Date(`${String(iso).slice(0, 10)}T12:00:00`)) / 86400000));

/**
 * ctx: { today, statusOf(task), doneAt(task) — коли крок став нинішнім (ISO або null),
 *   specs: { complectation, comp_protection } — скільки позицій у чинній специфікації,
 *   supply — об'єкт із domain/supply (counts, lines) або null,
 *   panels: { total, done } | null, days: ['РРРР-ММ-ДД'] — дні бригад у графіку,
 *   finished — об'єкт завершено: браку й «0 панелей» уже не показуємо, це лише прогалини обліку }
 * → { text, tone } або null, якщо сказати ще нічого
 */
export function stageAnswer(group, ctx) {
    const { today, statusOf, doneAt, specs = {}, supply = null, panels = null, days = [], finished = false } = ctx;
    const st = (k) => normalizeTaskStatus(k, statusOf(k));
    const at = (k) => (doneAt(k) ? ` ${day(doneAt(k))}` : '');

    if (group === 'tech_review') {
        if (isTaskDone('tech_review', st('tech_review'))) return { text: `Зроблено${at('tech_review')}`, tone: 'ok' };
        return st('tech_review') === 'waiting_client' ? { text: 'Чекаємо дані від клієнта', tone: 'warn' } : null;
    }
    if (group === 'project') {
        if (st('project_approval') === 'selected') return { text: `Варіант затверджено${at('project_approval')}`, tone: 'ok' };
        if (isTaskDone('project_design', st('project_design'))) return { text: `Візуалізація готова${at('project_design')}`, tone: 'ok' };
        return st('project_design') === 'in_progress' ? { text: 'Візуалізацію роблять', tone: 'accent' } : null;
    }
    if (group === 'proposal') {
        const s = st('commercial_proposal');
        if (s === 'approved') return { text: `Клієнт погодив${at('commercial_proposal')}`, tone: 'ok' };
        if (s === 'created') {
            const n = doneAt('commercial_proposal') ? daysAgo(doneAt('commercial_proposal'), today) : null;
            return { text: `КП готова${at('commercial_proposal')}, чекаємо відповіді${n ? ` ${n} дн` : ''}`, tone: 'warn' };
        }
        return s === 'in_progress' ? { text: 'КП готують', tone: 'accent' } : null;
    }
    if (group === 'complectation') {
        const have = [specs.complectation && `матеріали: ${items(specs.complectation)}`, specs.comp_protection && `захист: ${items(specs.comp_protection)}`].filter(Boolean);
        const { left, total } = groupProgress('complectation', statusOf);
        if (!have.length && left.length === total) return null;
        const missing = left.map(t => t.short.toLowerCase());
        const text = have.join(', ') || 'Файли є, а позицій у програмі немає';
        return { text: `${text[0].toUpperCase()}${text.slice(1)}${missing.length ? `. Ще немає: ${missing.join(', ')}` : ''}`, tone: !have.length || missing.length ? 'warn' : 'ok' };
    }
    if (group === 'equipment') {
        const c = supply?.counts;
        if (!c) return isTaskDone('equipment', st('equipment')) ? { text: `Усе є${at('equipment')}`, tone: 'ok' } : null;
        if (!c.all) return { text: 'Спершу потрібна специфікація', tone: 'neutral' };
        if (c.done === c.all) return { text: "Усе видано на об'єкт", tone: 'ok' };
        if (finished) return null;
        const bits = [c.buy && `бракує ${c.buy} із ${c.all}`, c.way && `у дорозі ${c.way}`].filter(Boolean);
        if (bits.length) return { text: `${bits.join(', ')}`.replace(/^./, x => x.toUpperCase()), tone: c.buy ? 'danger' : 'warn' };
        return { text: 'Усе є на складі, купувати не треба', tone: 'ok' };
    }
    if (group === 'installation') {
        const past = days.filter(d => d <= today);
        const next = days.find(d => d > today);
        const bits = [
            panels?.total && !(finished && !Number(panels.done)) ? `панелі ${Number(panels.done) || 0} з ${Number(panels.total)}` : null,
            past.length ? `${plural(past.length, 'день', 'дні', 'днів')} роботи, останній ${day(past[past.length - 1])}` : null,
            next ? `далі їдуть ${tripLabel(next, today)}` : null,
        ].filter(Boolean);
        const { left } = groupProgress('installation', statusOf);
        // Ще не їздили: «0 з 16» нічого не каже, досить скільки їх буде
        if (left.length && !past.length && !next && panels?.total && !Number(panels.done)) return finished ? null : { text: `Панелей за специфікацією: ${Number(panels.total)}`, tone: 'neutral' };
        if (!left.length) return { text: bits.length ? `Змонтовано, ${past.length ? plural(past.length, 'день', 'дні', 'днів') : bits[0]}` : 'Змонтовано', tone: 'ok' };
        if (!bits.length) return null;
        return { text: bits.join(' · ').replace(/^./, x => x.toUpperCase()), tone: 'accent' };
    }
    if (group === 'monitoring_setup') {
        const s = st('monitoring_setup');
        if (isTaskDone('monitoring_setup', s)) return { text: `Станція працює${doneAt('monitoring_setup') ? ` з ${day(doneAt('monitoring_setup'))}` : ''}`, tone: 'ok' };
        return s === 'waiting' ? { text: 'Чекаємо на запуск', tone: 'warn' } : s === 'in_progress' ? { text: 'Запускають', tone: 'accent' } : null;
    }
    if (group === 'documents') {
        const s = st('documents');
        if (isTaskDone('documents', s)) return { text: `Передано${at('documents')}`, tone: 'ok' };
        return s === 'waiting' ? { text: 'Чекаємо документи', tone: 'warn' } : s === 'in_progress' ? { text: 'Готують', tone: 'accent' } : null;
    }
    return null;
}

/** Кроки, які лишились невідміченими на вже пройденому етапі: «Траса DC, Інвертор» */
export const skippedSteps = (group, statusOf) => groupProgress(group, statusOf).left.map(t => getTask(t.key).short);

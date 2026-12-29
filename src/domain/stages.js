// =====================================================================
//  K-CORE · Етапи об'єкта і їхні статуси — ОДИН список на всю програму
//
//  Раніше ті самі етапи були описані окремо в «Моїх етапах»
//  (MyWorkflowDashboard), у вкладці «Етапи та задачі» (pages/stages), у
//  «Партнерстві» та в «Об'єктах», і кожна копія по-своєму вирішувала,
//  що таке «виконано». Через це той самий етап міг бути «done» в одному
//  місці й «completed» в іншому, а лічильники розходились.
//
//  Тепер:
//   • макроетапи (Заміри → Проект → КП → Комплектація → Закупівля →
//     Монтаж → Запуск → Документи) і підетапи описані тут;
//   • у кожного підетапу один набір статусів, і в кожного статусу
//     явна ознака done — саме вона рахує «виконано» всюди;
//   • старі написання («done» замість «completed», «виконано» тощо)
//     перекладаються в правильні через normalizeTaskStatus, тож навіть
//     старі записи показуються й рахуються однаково.
//
//  Новий етап або статус додається ТІЛЬКИ тут.
//  Telegram-бот («tg bot/workflow_monitor.py») має власні підписи —
//  при зміні назв їх треба оновити й там.
// =====================================================================

import {
    FaMapMarkerAlt, FaDraftingCompass, FaFileInvoiceDollar, FaTruckLoading,
    FaBoxOpen, FaSolarPanel, FaBroadcastTower, FaFileSignature, FaFolderOpen,
} from '../ui/icons';

/* ---------------------------------------------------------------------
 *  МАКРОЕТАПИ — порядок має значення
 * ------------------------------------------------------------------- */

/* Порядок — за процесом компанії (власник 24.12.2026): клієнт погодив КП → пишемо, що
 * треба з матеріалів («Комплектація») → докуповуємо, чого бракує («Закупівля») → монтаж.
 * ask — питання, на яке етап дає відповідь; видно в «Етапах», поки відповіді немає. */
export const STAGE_GROUPS = [
    { key: 'tech_review', label: 'Заміри', ask: 'Що там на місці?', icon: FaMapMarkerAlt, tone: 'info' },
    { key: 'project', label: 'Проект', ask: 'Як стоятимуть панелі?', icon: FaDraftingCompass, tone: 'accent' },
    { key: 'proposal', label: 'КП', ask: 'Чи згоден клієнт?', icon: FaFileInvoiceDollar, tone: 'warn' },
    { key: 'complectation', label: 'Комплектація', ask: 'Що треба з матеріалів?', icon: FaBoxOpen, tone: 'info' },
    { key: 'equipment', label: 'Закупівля', ask: 'Чи все є?', icon: FaTruckLoading, tone: 'neutral' },
    { key: 'installation', label: 'Монтаж', ask: 'Що вже змонтовано?', icon: FaSolarPanel, tone: 'accent' },
    { key: 'monitoring_setup', label: 'Запуск', ask: 'Чи працює станція?', icon: FaBroadcastTower, tone: 'ok' },
    // Власник 24.12.2026: документи для клієнта — останній крок. Перелік етапів є й у базі: db/2026-12_stage_documents.sql
    { key: 'documents', label: 'Документи', ask: 'Чи все передали клієнту?', icon: FaFolderOpen, tone: 'info' },
];

// «Мережу» прибрали з робочого процесу, але в частини старих об'єктів
// цей етап лишився. Показуємо його, нових не створюємо.
const LEGACY_GROUPS = [
    { key: 'grid_connection', label: 'Мережа', icon: FaFileSignature, tone: 'warn', legacy: true },
];

const ALL_GROUPS = [...STAGE_GROUPS, ...LEGACY_GROUPS];

// Старі назви макроетапу в installations.workflow_stage
const GROUP_ALIASES = {
    survey: 'tech_review',          // старе значення за замовчуванням у базі
    project_design: 'project',
    commercial_proposal: 'proposal',
    advance_payment: 'proposal',
    tech_measurements: 'tech_review',
    mon_launch_station: 'monitoring_setup',
    installation_finish: 'installation',
};

export const normalizeGroupKey = (key) => GROUP_ALIASES[key] || key;

/** Макроетап за ключем (з урахуванням старих назв) або null. */
export const getStageGroup = (key) => ALL_GROUPS.find(g => g.key === normalizeGroupKey(key)) || null;

/** Перший етап після згоди клієнта: звідси рахуємо борг і питаємо вартість */
export const FIRST_AGREED_STAGE = 'complectation';

export const getStageGroupLabel = (key) => getStageGroup(key)?.label || key || 'Не визначено';

/* ---------------------------------------------------------------------
 *  НАБОРИ СТАТУСІВ
 *  done: true — етап вважається виконаним (лічильники, «Мої етапи»).
 * ------------------------------------------------------------------- */

const TONE_COLOR = {
    neutral: 'bg-slate-50 text-slate-600 border-slate-200',
    warn: 'bg-amber-50 text-amber-700 border-amber-200',
    accent: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    info: 'bg-blue-50 text-blue-700 border-blue-200',
    ok: 'bg-emerald-50 text-emerald-700 border-emerald-200',
};

const S = (key, label, tone, done = false) => ({ key, label, tone, done, color: TONE_COLOR[tone] });

const STATUS_KINDS = {
    simple: [
        S('todo', 'Не почато', 'neutral'),
        S('in_progress', 'В роботі', 'accent'),
        S('done', 'Виконано', 'ok', true),
    ],
    withWaiting: [
        S('todo', 'Не почато', 'neutral'),
        S('waiting', 'Очікуємо', 'warn'),
        S('in_progress', 'В роботі', 'accent'),
        S('done', 'Виконано', 'ok', true),
    ],
    tech_review: [
        S('waiting_client', 'Очікуємо від клієнта', 'warn'),
        S('done_on_site', 'Виконали на виїзді', 'info', true),
        S('completed', 'Виконано', 'ok', true),
    ],
    project: [
        S('waiting', 'Очікуємо', 'warn'),
        S('in_progress', 'В розробці', 'accent'),
        S('created', 'Зроблено', 'info', true),
        S('approved', 'Затверджено', 'ok', true),
    ],
    proposal: [
        S('waiting', 'Очікуємо', 'warn'),
        S('in_progress', 'В процесі', 'accent'),
        S('created', 'Зроблено', 'info', true),
        S('approved', 'Погоджено', 'ok', true),
    ],
    selector: [
        S('selection_needed', 'Необхідно обрати', 'warn'),
        S('selected', 'Обрано', 'ok', true),
    ],
    equipment: [
        S('waiting', 'Не розпочато', 'neutral'),
        S('in_progress', 'В роботі', 'accent'),
        S('ordered', 'Замовлено', 'accent'),
        S('arrived', 'Прибуло', 'ok', true),
    ],
    installation: [
        S('waiting_start', 'Очікуємо старт', 'neutral'),
        S('started', 'Розпочато', 'accent'),
        S('completed', 'Виконано', 'ok', true),
    ],
};

// Старі або «чужі» написання → правильний ключ у межах набору
const DONE_WORDS = ['виконано', 'завершено'];
const STATUS_ALIASES = {
    simple: { completed: 'done', not_started: 'todo', started: 'in_progress', ...words('done') },
    withWaiting: { completed: 'done', not_started: 'todo', started: 'in_progress', ...words('done') },
    tech_review: { done: 'completed', ...words('completed') },
    project: { project_done: 'created', project_approved: 'approved', kp_done: 'created', kp_approved: 'approved', done: 'approved', completed: 'approved', active: 'in_progress' },
    proposal: { kp_done: 'created', kp_approved: 'approved', done: 'approved', completed: 'approved', active: 'in_progress' },
    selector: {},
    equipment: { done: 'arrived', completed: 'arrived', todo: 'waiting', not_started: 'waiting' },
    installation: { done: 'completed', in_progress: 'started', todo: 'waiting_start', not_started: 'waiting_start', ...words('completed') },
};
function words(target) { return Object.fromEntries(DONE_WORDS.map(w => [w, target])); }

/* ---------------------------------------------------------------------
 *  ПІДЕТАПИ (задачі всередині макроетапу)
 *  autoDone — який статус ставити, коли до етапу завантажили файл.
 *  optional — крок не обов'язковий: без нього етап теж вважається пройденим.
 * ------------------------------------------------------------------- */

export const TASKS = [
    { key: 'tech_review', group: 'tech_review', title: 'Проведення замірів', short: 'Заміри', kind: 'tech_review', autoDone: 'completed' },

    { key: 'project_design', group: 'project', title: 'Розробка 3D візуалізації', short: '3D візуалізація', kind: 'project', autoDone: 'created' },
    { key: 'project_approval', group: 'project', title: 'Вибір та затвердження варіанту', short: 'Затвердження дизайну', kind: 'selector', optional: true },

    { key: 'commercial_proposal', group: 'proposal', title: 'Комерційна пропозиція', short: 'КП', kind: 'proposal', autoDone: 'created', uploads: true },

    // Креслення роблять уже після згоди клієнта, разом зі специфікацією: так було на 24 з 26 об'єктів
    { key: 'tech_project', group: 'complectation', title: 'Технічне креслення', short: 'Креслення', kind: 'withWaiting', autoDone: 'done', uploads: true },
    { key: 'complectation', group: 'complectation', title: 'Специфікація матеріалів', short: 'Матеріали', kind: 'simple', autoDone: 'done', uploads: true },
    { key: 'comp_protection', group: 'complectation', title: 'Специфікація ел. захисту', short: 'Ел. захист', kind: 'simple', autoDone: 'done', uploads: true },

    { key: 'equipment', group: 'equipment', title: 'Закупівля', short: 'Закупівля', kind: 'equipment' },

    { key: 'inst_structure', group: 'installation', title: 'Монтаж конструкції', short: 'Конструкція', kind: 'installation' },
    { key: 'inst_panels', group: 'installation', title: 'Встановлення панелей', short: 'Панелі', kind: 'installation' },
    { key: 'inst_cabling', group: 'installation', title: 'Прокладання траси DC', short: 'Траса DC', kind: 'installation' },
    { key: 'inst_inverter', group: 'installation', title: 'Підключення інвертора', short: 'Інвертор', kind: 'installation' },

    { key: 'monitoring_setup', group: 'monitoring_setup', title: 'Запуск станції', short: 'Запуск', kind: 'withWaiting' },

    { key: 'documents', group: 'documents', title: 'Документи для клієнта', short: 'Документи', kind: 'withWaiting', autoDone: 'done', uploads: true },

    // Старі підетапи: у робочому процесі їх уже немає, але записи в базі є
    { key: 'grid_connection', group: 'grid_connection', title: 'Заведення потужності', short: 'Мережа', kind: 'withWaiting', legacy: true },
    { key: 'advance_payment', group: 'proposal', title: 'Авансовий платіж', short: 'Аванс', kind: 'withWaiting', legacy: true },
    { key: 'installation', group: 'installation', title: 'Монтаж', short: 'Монтаж', kind: 'installation', legacy: true },
    { key: 'proposal', group: 'proposal', title: 'КП', short: 'КП', kind: 'proposal', legacy: true },
    { key: 'project', group: 'project', title: 'Проект', short: 'Проект', kind: 'project', legacy: true },
    // Заземлення — не окремий підетап монтажу (власник 18.11); старі записи лишаються історією
    { key: 'inst_grounding', group: 'installation', title: 'Заземлення', short: 'Заземлення', kind: 'installation', legacy: true },
];

const TASK_BY_KEY = Object.fromEntries(TASKS.map(t => [t.key, t]));

/** Підетапи макроетапу в робочому порядку (без старих). */
export const tasksOfGroup = (groupKey) => TASKS.filter(t => t.group === normalizeGroupKey(groupKey) && !t.legacy);

/** Усі актуальні підетапи в порядку процесу. */
export const TASK_ORDER = STAGE_GROUPS.flatMap(g => tasksOfGroup(g.key).map(t => t.key));

export const getTask = (key) => TASK_BY_KEY[key] || null;

export const getTaskLabel = (key) => TASK_BY_KEY[key]?.title || getStageGroup(key)?.label || key || '—';

export const taskHasUploads = (key) => !!TASK_BY_KEY[key]?.uploads;

export const taskAutoDoneStatus = (key) => TASK_BY_KEY[key]?.autoDone || null;

const kindOf = (taskKey) => TASK_BY_KEY[taskKey]?.kind || 'simple';

/** Статуси, які можна обрати для підетапу. */
export const taskStatusOptions = (taskKey) => STATUS_KINDS[kindOf(taskKey)];

/** Привести будь-яке написання статусу до правильного ключа набору. */
export const normalizeTaskStatus = (taskKey, status) => {
    const s = String(status ?? '').trim().toLowerCase();
    if (!s) return s;
    const kind = kindOf(taskKey);
    if (STATUS_KINDS[kind].some(o => o.key === s)) return s;
    return STATUS_ALIASES[kind][s] || s;
};

// Підписи для «порожніх» станів, яких немає в наборі (напр. заміри ще не почались)
const IDLE_LABELS = { '': 'Не почато', todo: 'Не почато', not_started: 'Не розпочато' };

/** Опис статусу: { key, label, tone, done, color }. Невідомий — сірий, не виконаний. */
export const taskStatusMeta = (taskKey, status) => {
    const key = normalizeTaskStatus(taskKey, status);
    return STATUS_KINDS[kindOf(taskKey)].find(o => o.key === key)
        || { key, label: IDLE_LABELS[key] || key, tone: 'neutral', done: false, color: TONE_COLOR.neutral };
};

/**
 * Статус підетапу, якого ще немає в базі. Зазвичай — перший у наборі;
 * для замірів «Не почато», а не «Очікуємо від клієнта», бо ще нічого не чекаємо.
 */
export const taskDefaultStatus = (taskKey) => {
    const kind = kindOf(taskKey);
    if (kind === 'tech_review') return 'todo';
    return STATUS_KINDS[kind][0].key;
};

/** Чи виконаний підетап — ОДНЕ правило для всієї програми. */
export const isTaskDone = (taskKey, status) => taskStatusMeta(taskKey, status).done;

/* ---------------------------------------------------------------------
 *  КРОК ОДНИМ НАТИСКОМ
 *  Головна кнопка каже, що сталося («Клієнт погодив»), а не який
 *  статус обрати. Решта станів — поруч, меншими кнопками.
 * ------------------------------------------------------------------- */

const MAIN_ACTION = {
    tech_review: { completed: 'Заміри зроблено' },
    project_design: { created: 'Візуалізація готова' },
    tech_project: { done: 'Креслення готове' },
    commercial_proposal: { created: 'КП готова', approved: 'Клієнт погодив' },
    complectation: { done: 'Специфікація готова' },
    comp_protection: { done: 'Специфікація захисту готова' },
    equipment: { arrived: 'Усе є' },
    inst_structure: { completed: 'Змонтовано' },
    inst_panels: { completed: 'Встановлено' },
    inst_cabling: { completed: 'Прокладено' },
    inst_inverter: { completed: 'Підключено' },
    monitoring_setup: { done: 'Станція працює' },
    documents: { done: 'Документи передано' },
};

/** Чи крок закрито остаточно: «КП зроблено» — ще ні, чекаємо згоди клієнта */
export const isTaskClosed = (taskKey, status) => isTaskDone(taskKey, status)
    && !(taskKey === 'commercial_proposal' && normalizeTaskStatus(taskKey, status) === 'created');

/** { main: { status, label } | null, also: [{ status, label }] } — що можна зробити з кроком зараз */
export const stepActions = (taskKey, status) => {
    const now = normalizeTaskStatus(taskKey, status);
    const options = taskStatusOptions(taskKey);
    let main = null;
    if (!isTaskClosed(taskKey, now)) {
        const labels = MAIN_ACTION[taskKey] || {};
        const key = Object.keys(labels).find(k => k !== now && options.some(o => o.key === k)) || options.find(o => o.done)?.key;
        main = { status: key, label: labels[key] || options.find(o => o.key === key).label };
    }
    const idle = options[0].tone === 'neutral' ? options[0].key : null;     // «Не почато» пропонуємо лише щоб повернути крок назад
    const also = options.filter(o => o.key !== now && o.key !== main?.status && (o.key !== idle || isTaskDone(taskKey, now)))
        .map(o => ({ status: o.key, label: o.label }));
    return { main, also };
};

/** Обов'язкові кроки етапу */
export const requiredTasksOf = (groupKey) => tasksOfGroup(groupKey).filter(t => !t.optional);

/** Скільки обов'язкових кроків етапу закрито. statusOf(taskKey) → статус */
export const groupProgress = (groupKey, statusOf) => {
    const list = requiredTasksOf(groupKey);
    const left = list.filter(t => !isTaskClosed(t.key, statusOf(t.key)));
    return { total: list.length, done: list.length - left.length, left };
};

/**
 * Куди об'єкт перейде сам, коли крок taskKey стане status: наступний етап,
 * якщо це останній незакритий крок поточного етапу. Інакше null.
 */
export const stageAfter = (currentStage, taskKey, status, statusOf) => {
    const group = normalizeGroupKey(currentStage);
    if (TASK_BY_KEY[taskKey]?.group !== group || !isTaskClosed(taskKey, status)) return null;
    if (TASK_BY_KEY[taskKey].optional) return null;
    if (groupProgress(group, k => (k === taskKey ? status : statusOf(k))).left.length) return null;
    return STAGE_GROUPS[STAGE_GROUPS.findIndex(g => g.key === group) + 1]?.key || null;
};

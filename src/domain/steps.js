// Кроки між сторінками: чисті правила для «Назад» (utils/navHistory, тести — steps.test.js)

/** Записати крок; усе, що було «попереду», забуваємо, коли пішли новою дорогою */
export function recordStep(steps, idx, path, type) {
    const out = {};
    Object.keys(steps).forEach(k => { if (Number(k) < idx || (type === 'POP' && Number(k) > idx)) out[k] = steps[k]; });
    out[idx] = path;
    return out;
}

const NAMES = [
    [/^\/project\//, "Картка об'єкта"], [/^\/clients\//, 'Картка клієнта'], [/^\/offers\//, 'КП'],
    [/^\/today/, 'Сьогодні'], [/^\/tasks/, 'Задачі'], [/^\/installations/, "Об'єкти"], [/^\/planning\?.*tab=schedule/, 'Графік'],
    [/^\/planning/, 'Планування'], [/^\/employees/, 'Працівники'], [/^\/leads\/\d/, 'Клієнт із «Лідів»'], [/^\/leads/, 'Ліди'], [/^\/clients/, 'Клієнти'],
    [/^\/offers/, 'Комерційні пропозиції'], [/^\/provisioning\?.*obj=/, "Матеріали об'єкта"], [/^\/provisioning/, 'Забезпечення'], [/^\/inventory/, 'Склад'],
    [/^\/payments/, 'Фінанси'], [/^\/documents/, 'Документи'], [/^\/partner/, 'Партнерство'],
    [/^\/analytics/, 'Аналітика'], [/^\/admin/, 'Доступи'],
];
export const placeName = (path) => (path && (NAMES.find(([re]) => re.test(path)) || [])[1]) || null;

/** Де була людина крок тому: { path, name } або null */
export function previousStep(steps, idx) {
    const path = idx > 0 ? steps[idx - 1] : null;
    const name = placeName(path);
    return name ? { path, name } : null;
}

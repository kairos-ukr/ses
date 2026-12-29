// =====================================================================
//  K-CORE · Оновлення програми у фоні
//
//  Після публікації в головній сторінці сайту інша назва основного файлу
//  (main.<код>.js). Раз на хвилину, а також коли людина повернулась у
//  вкладку чи з'явився інтернет, порівнюємо її з тією, що працює зараз.
//  Вийшла нова — перезавантажуємо сторінку самі, на тому ж місці, але
//  лише коли це нічого не зіпсує:
//   • ніщо не зберігається й не вантажиться (фото, звіт, платіж), і від
//     останнього збереження минуло 5 секунд: графік чи видача пишуться
//     кількома кроками, між якими є пауза;
//   • не відкрите вікно й курсор не стоїть у полі;
//   • на екрані немає поля, куди людина щось вписала (після збереження чи
//     переходу далі такого поля вже немає), не вибирають фото і не
//     заповнюють звіт (позначка data-hold-update);
//   • 20 секунд ніхто не торкався екрана, або вкладка у фоні, або людина
//     щойно перейшла на іншу сторінку.
//  Поки не можна — ui/AppUpdate показує плашку з кнопкою «Оновити».
//
//  Без окремого файлу версії й кроку під час публікації: працює з тим
//  самим `npx gh-pages -d build`.
// =====================================================================

const MAIN_RE = /static\/js\/main\.([0-9a-f]+)\.js/;
const TRIED_KEY = 'kcore.updateTried';
export const DONE_KEY = 'kcore.updated';
const RETRY_MS = 10 * 60 * 1000;     // сайт ще віддає стару сторінку — не крутимось по колу

const IDLE_MS = 20 * 1000;            // стільки ніхто не торкався екрана — людина не посеред справи

export const versionOf = (html) => (MAIN_RE.exec(html || '') || [])[1] || null;

/** Код версії, що працює зараз. У режимі розробки його немає — перевірка вимкнена */
export const runningVersion = () => {
    if (typeof document === 'undefined') return null;
    const el = [...document.querySelectorAll('script[src]')].find(s => MAIN_RE.test(s.src));
    return el ? versionOf(el.src) : null;
};

/** Чи можна перезавантажити просто зараз. Повертає 'go' або причину, чому чекаємо */
export function canReload({ saving = 0, savedMs = Infinity, typing = false, dialog = false, touched = false, idleMs = 0, hidden = false }) {
    if (saving > 0 || savedMs < 5000) return 'saving';
    if (touched) return 'touched';
    if (dialog) return 'dialog';
    if (typing && !hidden) return 'typing';
    if (!hidden && idleMs < IDLE_MS) return 'busy';
    return 'go';
}

/** Щойно вже пробували перейти на цю версію, а сайт віддав стару — зачекати */
export const triedRecently = (saved, version, now) => {
    try { const t = JSON.parse(saved || 'null'); return !!t && t.v === version && now - t.at < RETRY_MS; } catch { return false; }
};

/* ---------------- Що зараз робить людина ---------------- */

const state = { saving: 0, savedAt: 0, lastAction: 0, started: false };
const saved = () => { state.saving = Math.max(0, state.saving - 1); state.savedAt = Date.now(); };
const edited = new Set();            // поля, куди щось вписали
const pickers = new Set();           // «вибрати фото / файл»: поки камера відкрита, сторінка у фоні

const isField = (el) => !!el && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName))
    && !['checkbox', 'radio', 'button', 'submit'].includes(el.type);
const isSearch = (el) => el?.type === 'search' || /пошук|знайти/i.test(el?.placeholder || '');
const isText = (el) => isField(el) && el.tagName !== 'SELECT' && !isSearch(el);
const textOf = (el) => (el.type === 'checkbox' ? (el.checked ? '1' : '') : el.isContentEditable ? el.textContent : el.value) || '';
/** Чи лишилось на екрані вписане й не прибране */
const hasEdited = () => {
    [edited, pickers].forEach(set => [...set].forEach(el => { if (!el.isConnected) set.delete(el); }));
    return pickers.size > 0 || !!document.querySelector('[data-hold-update]') || [...edited].some(el => textOf(el).trim() !== '');
};

/** Рахує збереження й завантаження файлів, що ще йдуть */
function watchRequests() {
    const wrap = (p) => { state.saving += 1; p.then(saved, saved); return p; };
    const orig = window.fetch.bind(window);
    window.fetch = (input, init) => {
        const method = String(init?.method || (typeof input === 'object' && input?.method) || 'GET').toUpperCase();
        const p = orig(input, init);
        return method === 'GET' || method === 'HEAD' ? p : wrap(p);
    };
    const send = XMLHttpRequest.prototype.send;
    XMLHttpRequest.prototype.send = function patched(body) {
        if (body != null) {
            state.saving += 1;
            this.addEventListener('loadend', saved, { once: true });
        }
        return send.call(this, body);
    };
}

/** Викликати один раз до запуску програми (index.js) */
export function watchActivity() {
    if (state.started || typeof window === 'undefined') return;
    state.started = true;
    state.lastAction = Date.now();
    watchRequests();
    const act = () => { state.lastAction = Date.now(); };
    ['pointerdown', 'keydown', 'wheel', 'touchmove'].forEach(e => window.addEventListener(e, act, { passive: true, capture: true }));
    document.addEventListener('click', (ev) => { if (ev.target?.type === 'file') pickers.add(ev.target); }, true);
    ['input', 'change'].forEach(e => document.addEventListener(e, (ev) => { act(); if (isText(ev.target) || ev.target?.type === 'checkbox') edited.add(ev.target); }, true));
}

/** Що зараз на екрані — для canReload */
export const snapshot = () => ({
    saving: state.saving,
    savedMs: Date.now() - state.savedAt,
    touched: hasEdited(),
    typing: isField(document.activeElement),
    dialog: !!document.querySelector('[role="dialog"], .fixed.inset-0'),
    idleMs: Date.now() - state.lastAction,
    hidden: document.visibilityState === 'hidden',
});

/** Код найновішої опублікованої версії або null, якщо дізнатись не вдалось */
export async function latestVersion() {
    if (navigator.onLine === false) return null;
    try {
        const res = await fetch(`${window.location.pathname}?v=${Date.now()}`, { cache: 'no-store' });
        return res.ok ? versionOf(await res.text()) : null;
    } catch { return null; }
}

export const wasTried = (version) => { try { return triedRecently(sessionStorage.getItem(TRIED_KEY), version, Date.now()); } catch { return false; } };

/** Перезавантажити на тій самій сторінці (адреса після # лишається) */
export function applyUpdate(version) {
    try {
        sessionStorage.setItem(TRIED_KEY, JSON.stringify({ v: version, at: Date.now() }));
        sessionStorage.setItem(DONE_KEY, version);
    } catch { /* немає сховища */ }
    window.location.reload();
}

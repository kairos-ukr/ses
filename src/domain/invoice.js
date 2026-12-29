// =====================================================================
//  K-CORE · Рахунок постачальника з Excel: що в ньому написано
//
//  На вході — рядки аркуша (масив масивів), на виході — постачальник,
//  номер, дата, позиції й сума. Форма — звичайний рахунок із 1С/BAS:
//  «Рахунок на оплату … № 542 від 12 листопада 2026 р.», таблиця
//  «№ | Товар | Кількість | (од.) | Ціна | Сума», рядок «Разом».
//  Колонки шукаємо за назвами, а не за номерами: вони в кожного інші.
//  Лише обчислення, тести — invoice.test.js (дані вигадані).
// =====================================================================

import { nameFingerprint, normalizeName, tokenizeName } from '../utils/nameMatching';

const MONTHS = ['січ', 'лют', 'берез', 'квіт', 'трав', 'черв', 'лип', 'серп', 'верес', 'жовт', 'листоп', 'груд'];

const text = (v) => (v == null ? '' : String(v).replace(/\s+/g, ' ').trim());

/** «1 707,50», «1707.5», 1707.5 → число; не число → null */
export const parseNumber = (v) => {
    if (typeof v === 'number') return Number.isFinite(v) ? v : null;
    let s = text(v).replace(/[\s'’]/g, '').replace(/(грн\.?|uah|₴)$/i, '');
    if (!s) return null;
    // «1.707,50» чи «1,707.50»: останній знак — дробовий, решта — тисячі
    if (s.includes(',') && s.includes('.')) s = s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
    else s = s.replace(',', '.');
    return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : null;
};

const pad = (n) => String(n).padStart(2, '0');
const isoOf = (d, m, y) => {
    const day = Number(d), month = Number(m), year = Number(y) < 100 ? 2000 + Number(y) : Number(y);
    const dt = new Date(year, month - 1, day, 12);
    return month >= 1 && month <= 12 && dt.getDate() === day ? `${year}-${pad(month)}-${pad(day)}` : null;
};

/** «12 листопада 2026 р.» або «12.11.2026» → «2026-11-12» */
export const parseUaDate = (s) => {
    const t = text(s).toLowerCase();
    const num = t.match(/(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})/);
    if (num) return isoOf(num[1], num[2], num[3]);
    const word = t.match(/(\d{1,2})\s+([а-яіїєґ]+)\s+(\d{4})/);
    const m = word ? MONTHS.findIndex(x => word[2].startsWith(x)) : -1;
    return m >= 0 ? isoOf(word[1], m + 1, word[3]) : null;
};

const HEAD = {
    name: /^(товари?|найменування|назва|номенклатура)/i,
    qty: /^(кількість|кільк|кіл-?ть|к-?сть|к-?ть)/i,
    unit: /^(од(\.|иниц|$)|один)/i,
    price: /^ціна/i,
    sum: /^сума/i,
};

/** Одиниця одним словом: «м.п.», «Метри» → «м»; «Штука» → «шт». Чого не знаємо — як є */
export const unitKey = (u) => {
    const s = text(u).toLowerCase().replace(/\./g, '');
    if (!s) return '';
    if (/^(м|мп|метр|метри|метрів|пог ?м)$/.test(s)) return 'м';
    if (/^(шт|штука|штук|штуки|од|одиниця)$/.test(s)) return 'шт';
    if (/^(кг|кілограм)/.test(s)) return 'кг';
    if (/^(уп|упак|пач)/.test(s)) return 'уп';
    if (/^(компл|к-?т$|набір)/.test(s)) return 'компл';
    if (/^пар/.test(s)) return 'пара';
    return s;
};

/** Рядки одного аркуша → рахунок або null, якщо таблиці з товарами тут немає */
export function parseInvoiceRows(rows) {
    const cells = rows.map(r => (r || []).map(text));

    let head = -1;
    const col = {};
    for (let i = 0; i < cells.length && head < 0; i++) {
        const at = (re) => cells[i].findIndex(c => re.test(c));
        if (at(HEAD.name) >= 0 && at(HEAD.qty) >= 0) {
            head = i;
            Object.keys(HEAD).forEach(k => { col[k] = at(HEAD[k]); });
        }
    }
    if (head < 0 || (col.price < 0 && col.sum < 0)) return null;

    const items = [];
    let total = null;
    for (let i = head + 1; i < cells.length; i++) {
        const row = rows[i] || [];
        if (cells[i].some(c => /^(разом|всього|усього|итого)/i.test(c))) {
            const nums = row.map(parseNumber).filter(n => n != null);
            if (nums.length) total = nums[nums.length - 1];
            break;
        }
        const name = cells[i][col.name];
        const quantity = parseNumber(row[col.qty]);
        if (!name || !quantity || quantity <= 0) continue;
        const sum = col.sum >= 0 ? parseNumber(row[col.sum]) : null;
        const price = (col.price >= 0 ? parseNumber(row[col.price]) : null) ?? (sum != null ? Math.round((sum / quantity) * 100) / 100 : null);
        if (price == null || price < 0) continue;
        // Одиниця — своя колонка або перша комірка з літерами між кількістю та ціною
        let unit = col.unit >= 0 ? cells[i][col.unit] : '';
        if (!unit) unit = cells[i].slice(col.qty + 1, col.price > col.qty ? col.price : col.qty + 4).find(c => c && parseNumber(c) == null) || '';
        items.push({ name, quantity, unit, price, sum: sum ?? Math.round(quantity * price * 100) / 100 });
    }
    if (!items.length) return null;

    const flat = cells.flat().filter(Boolean);
    const title = flat.find(c => /(рахунок|замовлення|накладна|фактура)/i.test(c) && /№\s*\S+/.test(c)) || '';
    const number = title.match(/№\s*(\S+)/)?.[1] || '';

    let supplier = '';
    cells.some(r => {
        const i = r.findIndex(c => /^постачальник/i.test(c));
        if (i < 0) return false;
        supplier = r[i].replace(/^постачальник\s*:?\s*/i, '') || r.slice(i + 1).find(Boolean) || '';
        return !!supplier;
    });

    const itemsSum = Math.round(items.reduce((s, x) => s + x.sum, 0) * 100) / 100;
    return {
        supplier: supplier.split(/[,;]|\s+(?:ЄДРПОУ|ІПН|тел\.?)\s/i)[0].trim(),
        number, date: parseUaDate(title.split(/від/i).slice(1).join('від')),
        items, itemsSum, total: total ?? itemsSum,
        // Сума позицій не сходиться з «Разом» — щось не прочитали або в рахунку знижка
        sumOk: total == null || Math.abs(total - itemsSum) < 1,
    };
}

/** Кілька аркушів: перший, де є товари */
export const parseInvoiceSheets = (sheets) => {
    for (const rows of sheets) {
        const r = parseInvoiceRows(rows);
        if (r) return r;
    }
    return null;
};

/**
 * Об'єкт за назвою файлу: «Петренко Острог 10К_1.xls» → «Острог, Петренко».
 * Мають збігтися всі слова й лише в одного об'єкта — інакше хай покаже людина.
 */
export const guessObject = (fileName, objects) => {
    const words = tokenizeName(String(fileName || '').replace(/\.\w+$/, '').replace(/_/g, ' '))
        .filter(w => w.length >= 4 && !/\d/.test(w) && !/^(рахун|наклад|замовл|специф|фактур)/.test(w));
    if (!words.length) return null;
    const fits = (objects || []).filter(o => {
        const have = tokenizeName(`${o.name || ''} ${o.client || ''}`.replace(/_/g, ' '));
        return words.every(w => have.some(h => h === w));
    });
    return fits.length === 1 ? fits[0].custom_id : null;
};

/** Постачальник зі списку: назва та сама, хоч і з іншими лапками чи регістром */
export const findSupplier = (name, suppliers) => {
    const key = normalizeName(name);
    return key ? (suppliers || []).find(s => normalizeName(s.name) === key)?.id ?? null : null;
};

/** Уже внесений рахунок: той самий номер і та сама дата (або той самий постачальник, якщо дати немає) */
export const findDuplicate = (inv, supplierId, orders) => {
    const n = normalizeName(inv.number);
    if (!n) return null;
    return (orders || []).find(o => o.status !== 'cancelled' && normalizeName(o.invoice_number) === n
        && (inv.date && o.invoice_date ? o.invoice_date === inv.date : supplierId != null && o.supplier_id === supplierId)) || null;
};

/** Рядки, що вказують на ту саму позицію складу, — одним: кількість додаємо, ціна середня за кількістю */
export const mergeLines = (lines) => {
    const m = new Map();
    lines.forEach(l => {
        const x = m.get(l.nomenclature_id);
        if (!x) { m.set(l.nomenclature_id, { ...l }); return; }
        const quantity = x.quantity + l.quantity;
        x.unit_price = Math.round(((x.quantity * x.unit_price + l.quantity * l.unit_price) / quantity) * 100) / 100;
        x.quantity = Math.round(quantity * 1000) / 1000;
    });
    return [...m.values()];
};

/* ---------------------------------------------------------------------
 *  ЩО ЦЕ НА СКЛАДІ
 *  Постачальник пише маркою («HL-C50/2», «spd.1C.275, 1P»), а склад —
 *  словами («2-полюсний (50А)», «ОПН 275В 1-полюсний»). Перекладаємо
 *  марку на слова складу, тоді порівнюємо.
 * ------------------------------------------------------------------- */

const LETTER = '[a-zа-яіїєґ]';

export const stockWords = (raw) => {
    const s = text(raw).toLowerCase();
    const add = [];
    const breaker = s.match(/hl-?[cс](\d+)\/(\d)/);
    if (breaker) add.push(`${breaker[2]}-полюсний ${breaker[1]}а`);
    const poles = s.match(new RegExp(`(?:^|[\\s,(])(\\d)\\s*[pр](?!${LETTER})`));
    if (poles) add.push(`${poles[1]}-полюсний`);
    if (/перенапруг|spd/.test(s)) {
        const volts = s.match(/spd[^,\s]*\.(\d{3,4})/);
        add.push(`опн обмежувач перенапруги ${volts ? `${volts[1]}в` : ''}`);
    }
    if (/i-0-ii|і-0-іі|три положення/.test(s)) add.push('3-позиційний перемикач');
    const modules = /щит/.test(s) && s.match(/(\d+)\s*мод/);
    if (modules) add.push(`пластиковий щит есн на ${modules[1]} модулі модулів`);
    const pipe = /гофр/.test(s) && s.match(/ф\s*(\d+)/);
    if (pipe) add.push(`труба гофрована ${/уф/.test(s) ? 'уф ' : ''}${pipe[1]} мм`);
    return [s, ...add].join(' ');
};

/** Сила струму з назви: «HL-C50/2», «(50А)» → 50; немає — null */
export const ampsOf = (raw) => {
    const m = stockWords(raw).match(new RegExp(`(\\d+)\\s*[аa](?!${LETTER})`));
    return m ? Number(m[1]) : null;
};

/** До трьох найближчих позицій складу. Чужі числа в назві (інші ампери, переріз) сильно знижують місце */
export const suggestItems = (raw, noms, limit = 3) => {
    const have = nameFingerprint(stockWords(raw)).tokens;
    const long = [...have].filter(t => t.length >= 4 && !/\d/.test(t));
    const hit = (t) => have.has(t) || (t.length >= 4 && !/\d/.test(t) && long.some(h => h.startsWith(t) || t.startsWith(h)));
    const found = (noms || []).map(nom => {
        const tokens = [...nameFingerprint(`${nom.name || ''} ${nom.technical_characteristics || ''}`).tokens];
        const got = tokens.filter(hit);
        const cover = tokens.length ? got.length / tokens.length : 0;
        const wrongNumbers = tokens.filter(t => /\d/.test(t) && !have.has(t)).length;
        const words = got.filter(t => t.length >= 3 && !/\d/.test(t)).length;
        return { nom, cover, words, wrongNumbers, score: got.length * cover * cover * 0.4 ** wrongNumbers };
    }).filter(x => x.words && x.cover >= 0.6 && x.score >= 1).sort((a, b) => b.score - a.score);
    // Є позиція з тими самими числами — інші ампери чи переріз лише заважали б
    const right = found.filter(x => !x.wrongNumbers);
    return (right.length ? right : found).slice(0, limit).map(x => x.nom);
};

// =====================================================================
//  K-CORE · Пошук об'єкта «за чим завгодно»
//
//  Номер (5565, СЕС-5565), назва, клієнт, місто, телефон у будь-якому
//  записі, компанія, банк, менеджер, бригадир, примітка. Кілька слів —
//  мають збігтися всі, порядок неважливий.
// =====================================================================

const norm = (v) => String(v ?? '')
    .toLowerCase()
    .replace(/[ʼ’‘'`´"«»“”]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

/** Лише цифри, без коду країни: +38 097… і 097… — той самий номер */
const phoneDigits = (v) => String(v ?? '').replace(/\D/g, '').replace(/^38(?=0)/, '');

/** Розібраний запит або null, якщо шукати нічого */
export const parseQuery = (text) => {
    // «СЕС-5565», «сес5565» і латиницею «cec 5565» — це просто номер
    const q = norm(text).replace(/^(сес|cec)[\s-]*(?=\d)/, '');
    if (!q) return null;
    const digits = phoneDigits(q);
    return {
        q,
        words: q.split(' '),
        phone: /^[\d\s()+-]+$/.test(q) && digits.length >= 5 ? digits : null,
    };
};

/** people — імена менеджера й бригадира: у самому об'єкті лише їхні номери */
export const matchObject = (o, query, people = []) => {
    if (!query) return true;
    if (query.phone && phoneDigits(o.client?.phone).includes(query.phone)) return true;
    const text = norm([
        `сес-${o.custom_id}`, o.name, o.client?.name, o.client?.company_name, o.client?.populated_place,
        o.client?.phone, o.working_company, o.bank_name, o.notes, ...people,
    ].filter(Boolean).join(' '));
    return query.words.every(w => text.includes(w));
};

/** Що показати першим: точний номер, далі назва й клієнт, далі решта */
export const rankObject = (o, query) => {
    const id = String(o.custom_id ?? '');
    if (id === query.q) return 5;
    if (id.startsWith(query.q)) return 4;
    if (query.phone && phoneDigits(o.client?.phone).includes(query.phone)) return 4;
    const names = [o.name, o.client?.name, o.client?.company_name].map(norm);
    if (names.some(n => n.startsWith(query.q))) return 3;
    const title = names.join(' ');
    if (query.words.every(w => title.includes(w))) return 2;
    if (query.words.every(w => norm(o.client?.populated_place).includes(w))) return 1;
    return 0;
};

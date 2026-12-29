// =====================================================================
//  K-CORE · КП → готовий файл PDF, без вікна друку
//
//  Кожна сторінка документа (public/kp) складається з двох шарів:
//   • знизу — картинка сторінки без тексту: фото, картки, значки;
//   • зверху — увесь текст справжніми шрифтами, рядок у рядок із тим,
//     що видно на екрані. Тому в PDF текст виділяється й копіюється,
//     і лишається чітким за будь-якого збільшення.
//  Сторінку малює сам браузер у прихованому вікні, окремого макета для
//  PDF немає: змінилась КП на екрані — так само зміниться і файл.
//  Підключати лише через import(): jsPDF важка, а потрібна по кнопці.
// =====================================================================

import { jsPDF } from 'jspdf';

const BASE = `${process.env.PUBLIC_URL || ''}/kp/`;
const A4 = { w: 210, h: 297 };
const SCALE = 2.5;                    // ≈ 240 точок на дюйм
const FONTS = ['Inter-400', 'Inter-500', 'Inter-500i', 'Inter-600', 'Inter-700', 'Montserrat-600', 'Montserrat-700', 'Montserrat-800'];
// Частка висоти рядка над базовою лінією (hhea шрифтів)
const ASCENT = { Inter: 0.96875 / (0.96875 + 0.2412), Montserrat: 0.968 / (0.968 + 0.251) };

const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
const withTimeout = (p, ms, what) => Promise.race([p, wait(ms).then(() => { throw new Error(what); })]);

const cache = new Map();
/** Файл → data URI; повторно з мережі не тягнемо */
const dataUri = (url) => {
    if (!cache.has(url)) {
        cache.set(url, (async () => {
            const res = await fetch(url);
            if (!res.ok) throw new Error(`Не завантажився файл ${url}`);
            const blob = await res.blob();
            return new Promise((resolve, reject) => {
                const r = new FileReader();
                r.onload = () => resolve(r.result);
                r.onerror = () => reject(r.error);
                r.readAsDataURL(blob);
            });
        })().catch((e) => { cache.delete(url); throw e; }));
    }
    return cache.get(url);
};

/** Приховане вікно з документом. Свій екземпляр: на телефоні видимий буває згорнутий */
async function openDoc(input) {
    const frame = document.createElement('iframe');
    frame.setAttribute('aria-hidden', 'true');
    frame.tabIndex = -1;
    frame.style.cssText = 'position:fixed;left:-10000px;top:0;width:900px;height:1200px;border:0;';
    try {
        const loaded = new Promise((resolve, reject) => { frame.onload = resolve; frame.onerror = reject; });
        frame.src = `${BASE}preview.html`;
        document.body.appendChild(frame);
        await withTimeout(loaded, 20000, 'Документ не відкрився');
        const w = frame.contentWindow;
        if (!w.KPV) throw new Error('Документ не відкрився');
        await w.KPV.prepare(input);
        return { frame, w };
    } catch (e) { frame.remove(); throw e; }
}

/* ---------- текст ---------- */

const fontOf = (cs) => {
    if (/^["']?Montserrat/i.test(cs.fontFamily)) return { family: 'Montserrat', id: `Montserrat-${Math.min(800, Math.max(600, Number(cs.fontWeight) || 700))}` };
    if (cs.fontStyle === 'italic') return { family: 'Inter', id: 'Inter-500i' };
    return { family: 'Inter', id: `Inter-${Math.min(700, Math.max(400, Number(cs.fontWeight) || 400))}` };
};

/** Видимі рядки тексту сторінки: що, де, яким шрифтом. Координати — від кута сторінки, у px */
function readLines(page, w) {
    const doc = page.ownerDocument;
    const origin = page.getBoundingClientRect();
    const zoom = origin.width / page.offsetWidth;
    const range = doc.createRange();
    const walker = doc.createTreeWalker(page, w.NodeFilter.SHOW_TEXT);
    const out = [];
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const el = node.parentElement;
        if (!node.data.trim() || el.closest('style,script,title')) continue;
        const cs = w.getComputedStyle(el);
        if (cs.visibility === 'hidden' || cs.display === 'none') continue;
        const svg = el.ownerSVGElement;
        const k = svg ? el.getScreenCTM().a : zoom;
        const upper = cs.textTransform === 'uppercase';
        let line = null;
        for (let i = 0; i < node.length; i += 1) {
            range.setStart(node, i);
            range.setEnd(node, i + 1);
            const r = range.getBoundingClientRect();
            if (!r.height || (!r.width && !line)) continue;        // згорнутий пробіл
            if (!line || Math.abs(r.top - line.top) > r.height / 2) {
                line = { node, el, svg: !!svg, text: '', left: r.left, right: r.right, top: r.top, height: r.height, cs, k };
                out.push(line);
            }
            const ch = /\s/.test(node.data[i]) ? ' ' : node.data[i];
            line.text += upper ? ch.toLocaleUpperCase('uk') : ch;
            if (ch !== ' ') line.right = r.right;
        }
    }
    const marked = new Set();
    const lines = out.map((l) => ({
        ...l,
        text: l.text.trimEnd(),
        x: (l.left - origin.left) / zoom,
        y: (l.top - origin.top) / zoom,
        width: (l.right - l.left) / zoom,
        height: l.height / zoom,
        size: (parseFloat(l.cs.fontSize) * l.k) / zoom,
        spacing: ((parseFloat(l.cs.letterSpacing) || 0) * l.k) / zoom,
        color: l.svg ? l.cs.fill : l.cs.color,
        font: fontOf(l.cs),
    })).filter((l) => l.text.trim());
    // Крапку списку малює сам браузер, тексту в ній немає — ставимо свою перед першим рядком пункту
    return lines.flatMap((l) => {
        const li = l.el.closest('ul > li');
        if (!li || marked.has(li)) return [l];
        marked.add(li);
        return [{ ...l, text: '•', x: l.x - l.size * 1.1, width: 0, spacing: 0, color: w.getComputedStyle(li).color }, l];
    });
}

const pixel = document.createElement('canvas');
pixel.width = 1; pixel.height = 1;
const colors = new Map();
/** Будь-який запис кольору (rgba, color-mix…) → [r, g, b, прозорість] */
const rgba = (css) => {
    if (!colors.has(css)) {
        const c = pixel.getContext('2d', { willReadFrequently: true });
        c.clearRect(0, 0, 1, 1);
        c.fillStyle = css;
        c.fillRect(0, 0, 1, 1);
        const [r, g, b, a] = c.getImageData(0, 0, 1, 1).data;
        colors.set(css, [r, g, b, a / 255]);
    }
    return colors.get(css);
};

function drawLines(pdf, lines, mm) {
    lines.forEach((l) => {
        const [r, g, b, a] = rgba(l.color);
        const size = l.size * mm * (72 / 25.4);                    // px → пункти
        pdf.setFont(l.font.id, 'normal');
        pdf.setFontSize(size);
        pdf.setTextColor(r, g, b);
        pdf.setGState(pdf.GState({ opacity: Math.round(a * 100) / 100 }));
        // Браузер зближує пари літер, PDF — ні: різницю розкладаємо порівну між літерами
        const natural = pdf.getStringUnitWidth(l.text, { charSpace: 0 }) * l.size;
        const n = l.text.length;
        const charSpace = n > 1 ? ((l.width - l.spacing - natural) / (n - 1)) * mm : 0;
        pdf.text(l.text, l.x * mm, (l.y + l.height * ASCENT[l.font.family]) * mm, { charSpace });
    });
    pdf.setGState(pdf.GState({ opacity: 1 }));
}

/* ---------- фон сторінки ---------- */

async function drawBackground(page, css, keep) {
    const W = page.offsetWidth;
    const H = page.offsetHeight;
    keep.forEach((el) => el.setAttribute('data-keep', ''));       // символів немає у шрифті — лишаються на картинці
    const copy = page.cloneNode(true);
    keep.forEach((el) => el.removeAttribute('data-keep'));
    await Promise.all([...copy.querySelectorAll('img')].map(async (img, i) => {
        img.setAttribute('src', await dataUri(page.querySelectorAll('img')[i].src));
    }));
    const xhtml = new XMLSerializer().serializeToString(copy);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><foreignObject width="100%" height="100%"><div xmlns="http://www.w3.org/1999/xhtml" class="doc-root"><style>${css.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</style>${xhtml}</div></foreignObject></svg>`;
    const img = new Image();
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(W * SCALE);
    canvas.height = Math.round(H * SCALE);
    const c = canvas.getContext('2d');
    c.fillStyle = '#fff';
    c.fillRect(0, 0, canvas.width, canvas.height);
    c.drawImage(img, 0, 0, canvas.width, canvas.height);
    const jpeg = canvas.toDataURL('image/jpeg', 0.92);
    canvas.width = 0;                                               // iPhone тримає мало пам'яті під полотна
    return jpeg;
}

/* ---------- файл ---------- */

/** Дані документа (toDocInput) → jsPDF */
export async function buildKpPdf(input, title) {
    const { frame, w } = await openDoc(input);
    try {
        const pdf = new jsPDF({ unit: 'mm', format: 'a4', compress: true, putOnlyUsedFonts: true });
        pdf.setProperties({ title });
        const fonts = await Promise.all(FONTS.map((f) => dataUri(`${BASE}fonts/${f}.ttf`)));
        FONTS.forEach((f, i) => {
            pdf.addFileToVFS(`${f}.ttf`, fonts[i].split(',')[1]);
            pdf.addFont(`${f}.ttf`, f, 'normal');
        });
        const sheet = await (await fetch(`${BASE}css/doc.css`)).text();
        const embedded = FONTS.reduce((s, f, i) => s.split(`../fonts/${f}.ttf`).join(fonts[i]), sheet);
        const css = `${embedded}
            .page{margin:0!important;box-shadow:none!important}
            .page *{-webkit-text-fill-color:transparent!important}
            .page svg text{fill:transparent!important}
            .page [data-keep]{-webkit-text-fill-color:currentColor!important}
            .page svg text[data-keep]{fill:currentColor!important}`;
        const pages = [...w.document.querySelectorAll('.page')];
        if (!pages.length) throw new Error('У документі немає сторінок');
        for (let i = 0; i < pages.length; i += 1) {
            const mm = A4.w / pages[i].offsetWidth;
            const lines = readLines(pages[i], w);
            const known = (l) => {
                pdf.setFont(l.font.id, 'normal');
                const m = pdf.getFont().metadata;
                return [...l.text].every((ch) => m.characterToGlyph(ch.codePointAt(0)) > 0);
            };
            const odd = new Set(lines.filter((l) => !known(l)).map((l) => l.el));
            // eslint-disable-next-line no-await-in-loop
            const bg = await drawBackground(pages[i], css, odd);
            if (i) pdf.addPage();
            pdf.addImage(bg, 'JPEG', 0, 0, A4.w, A4.h, undefined, 'NONE');
            drawLines(pdf, lines.filter((l) => !odd.has(l.el)), mm);
        }
        return pdf;
    } finally { frame.remove(); }
}

export async function downloadKpPdf(input, name) {
    const pdf = await buildKpPdf(input, name);
    pdf.save(`${name.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim()}.pdf`);
}

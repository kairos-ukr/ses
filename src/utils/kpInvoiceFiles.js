// =====================================================================
//  K-CORE · Файли для бухгалтера з КП: Word (.docx) і Excel (.xlsx)
//
//  Word — готова таблиця, яку можна переслати або скопіювати в рахунок.
//  Excel — ті самі рядки, суми живі: змінили ціну — перерахувалось.
//  .docx — це zip із кількох XML; окрема бібліотека не потрібна, zip
//  уміє та сама xlsx, якою програма вже робить Excel.
//  Підключати лише через import(): xlsx важка, а потрібна по кнопці.
// =====================================================================

import * as XLSX from 'xlsx';
import { invoiceHead, invoiceNote, invoiceTitle } from '../domain/kpInvoice';

const money = (v) => new Intl.NumberFormat('uk-UA', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v);
const qty = (v) => String(v).replace('.', ',');
// eslint-disable-next-line no-control-regex
const esc = (v) => String(v ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/* ---------- Word ---------- */

const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const COLS = [520, 4938, 850, 1130, 1350, 1418];     // ширини колонок, разом 10206 (A4 без полів)

const run = (text, { bold, size } = {}) => `<w:r><w:rPr>${bold ? '<w:b/>' : ''}${size ? `<w:sz w:val="${size}"/>` : ''}</w:rPr><w:t xml:space="preserve">${esc(text)}</w:t></w:r>`;
const para = (runs, { align, after = 0, keep } = {}) => `<w:p><w:pPr>${keep ? '<w:keepNext/>' : ''}<w:spacing w:before="0" w:after="${after}"/>${align ? `<w:jc w:val="${align}"/>` : ''}</w:pPr>${runs}</w:p>`;
const cell = (text, width, { align, bold, fill, span } = {}) => `<w:tc><w:tcPr><w:tcW w:w="${width}" w:type="dxa"/>${span ? `<w:gridSpan w:val="${span}"/>` : ''}${fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${fill}"/>` : ''}<w:vAlign w:val="center"/></w:tcPr>${para(run(text, { bold }), { align })}</w:tc>`;
const row = (cells, header) => `<w:tr><w:trPr><w:cantSplit/>${header ? '<w:tblHeader/>' : ''}</w:trPr>${cells.join('')}</w:tr>`;

const documentXml = (inv) => {
    const top = ['№', 'Найменування', 'К-сть', 'Од.', 'Ціна, грн', 'Сума, грн'];
    const side = ['center', 'left', 'right', 'center', 'right', 'right'];
    const wide = COLS.slice(0, 5).reduce((s, x) => s + x, 0);
    const sum = (label, value, bold) => row([cell(label, wide, { align: 'right', bold, span: 5 }), cell(value, COLS[5], { align: 'right', bold })]);
    const table = [
        row(top.map((t, i) => cell(t, COLS[i], { align: 'center', bold: true, fill: 'E8EDF3' })), true),
        ...inv.rows.map((r) => row([r.no, r.name, qty(r.qty), r.unit, money(r.price), money(r.amount)].map((t, i) => cell(t, COLS[i], { align: side[i] })))),
        ...(inv.discount > 0 ? [sum('Разом без знижки', money(inv.subtotal)), sum(`Знижка ${qty(inv.percent)}%`, `−${money(inv.discount)}`)] : []),
        sum('До сплати, грн', money(inv.total), true),
    ].join('');
    const line = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map((s) => `<w:${s} w:val="single" w:sz="4" w:space="0" w:color="8A94A3"/>`).join('');
    const note = invoiceNote(inv);
    return `${HEAD}<w:document ${W}><w:body>${para(run(invoiceTitle(inv), { bold: true, size: 28 }), { after: 160, keep: true })}`
        + invoiceHead(inv).map(([k, v]) => para(run(`${k}: `, { bold: true }) + run(v), { after: 40 })).join('')
        + para('', { after: 80 })
        + `<w:tbl><w:tblPr><w:tblW w:w="10206" w:type="dxa"/><w:tblBorders>${line}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="50" w:type="dxa"/><w:left w:w="90" w:type="dxa"/><w:bottom w:w="50" w:type="dxa"/><w:right w:w="90" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${COLS.map((c) => `<w:gridCol w:w="${c}"/>`).join('')}</w:tblGrid>${table}</w:tbl>`
        + para('') + para(note ? run(note) : '')
        + '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="850" w:right="850" w:bottom="850" w:left="850" w:header="400" w:footer="400" w:gutter="0"/></w:sectPr></w:body></w:document>';
};

export const buildDocx = (inv) => {
    const files = {
        '[Content_Types].xml': `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`,
        '_rels/.rels': `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`,
        'word/_rels/document.xml.rels': `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
        'word/styles.xml': `${HEAD}<w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri" w:eastAsia="Calibri"/><w:sz w:val="20"/><w:lang w:val="uk-UA"/></w:rPr></w:rPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style></w:styles>`,
        'word/document.xml': documentXml(inv),
    };
    const zip = XLSX.CFB.utils.cfb_new({ root: 'R' });
    const utf8 = new TextEncoder();
    Object.entries(files).forEach(([name, xml]) => XLSX.CFB.utils.cfb_add(zip, `/${name}`, utf8.encode(xml)));
    return XLSX.CFB.write(zip, { fileType: 'zip', type: 'array', compression: true });
};

/* ---------- Excel ---------- */

export const buildXlsx = (inv) => {
    const head = invoiceHead(inv);
    const rows = [[invoiceTitle(inv)], ...head.map(([k, v]) => [`${k}: ${v}`]), []];
    const start = rows.length + 2;                      // перший рядок товарів (нумерація Excel)
    rows.push(['№', 'Найменування', 'К-сть', 'Од.', 'Ціна, грн', 'Сума, грн']);
    inv.rows.forEach((r) => rows.push([r.no, r.name, r.qty, r.unit, r.price, r.amount]));
    const end = start + inv.rows.length - 1;
    const formulas = inv.rows.map((r, i) => [`F${start + i}`, `ROUND(C${start + i}*E${start + i},2)`]);
    const sum = (label, value, f) => { rows.push(['', label, '', '', '', value]); formulas.push([`F${rows.length}`, f]); };
    if (inv.discount > 0) {
        sum('Разом без знижки', inv.subtotal, `SUM(F${start}:F${end})`);
        sum(`Знижка ${qty(inv.percent)}%`, -inv.discount, `-ROUND(F${rows.length}*${inv.percent}/100,2)`);
        sum('До сплати, грн', inv.total, `F${rows.length - 1}+F${rows.length}`);
    } else sum('До сплати, грн', inv.total, `SUM(F${start}:F${end})`);
    const note = invoiceNote(inv);
    if (note) rows.push([], [note]);

    const ws = XLSX.utils.aoa_to_sheet(rows);
    formulas.forEach(([ref, f]) => { ws[ref].f = f; });
    for (let r = start; r <= rows.length; r += 1) ['E', 'F'].forEach((c) => { if (ws[`${c}${r}`]?.t === 'n') ws[`${c}${r}`].z = '#,##0.00'; });
    ws['!cols'] = [{ wch: 5 }, { wch: 68 }, { wch: 8 }, { wch: 9 }, { wch: 13 }, { wch: 15 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Для рахунку');
    return XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
};

const TYPES = {
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};

export function downloadInvoice(inv, kind, fileName) {
    const data = kind === 'docx' ? buildDocx(inv) : buildXlsx(inv);
    const url = URL.createObjectURL(new Blob([data], { type: TYPES[kind] }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `${fileName.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim()}.${kind}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
}

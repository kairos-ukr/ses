/* eslint-disable no-restricted-globals */
// Читає файл Excel осторонь сторінки: чужий файл не може ані підвісити програму, ані зачепити її дані
import { read, utils } from 'xlsx';

self.onmessage = (e) => {
    try {
        const wb = read(new Uint8Array(e.data), { type: 'array', cellFormula: false, cellHTML: false, sheetRows: 2000 });
        self.postMessage({ sheets: wb.SheetNames.map(n => utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true, defval: null })) });
    } catch {
        self.postMessage({ error: true });
    }
};

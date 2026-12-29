// =====================================================================
//  K-CORE · Рахунок постачальника: прочитати файл, зберегти його на Диску
//  Що в рахунку написано — domain/invoice.js
// =====================================================================

import { parseInvoiceSheets } from '../domain/invoice';
import { WORKFLOW_UPLOADER_URL } from './workflowUpload';

const MAX_MB = 10;

/** Файл Excel → рахунок (domain/invoice) або помилка зрозумілими словами */
export async function readInvoiceFile(file) {
    if (file.size > MAX_MB * 1024 * 1024) throw new Error(`Файл завеликий, понад ${MAX_MB} МБ`);
    const buffer = await file.arrayBuffer();
    const worker = new Worker(new URL('./invoice.worker.js', import.meta.url));
    try {
        const { sheets, error } = await new Promise((resolve, reject) => {
            const timer = setTimeout(() => reject(new Error('Файл не вдалося прочитати за 20 секунд')), 20000);
            worker.onmessage = (e) => { clearTimeout(timer); resolve(e.data); };
            worker.onerror = () => { clearTimeout(timer); reject(new Error('Файл не вдалося прочитати')); };
            worker.postMessage(buffer, [buffer]);
        });
        const invoice = error ? null : parseInvoiceSheets(sheets);
        if (!invoice) throw new Error(error ? 'Це не файл Excel або він пошкоджений' : 'Не знайшли таблиці з товарами: потрібні колонки «Товар», «Кількість» і «Ціна»');
        return invoice;
    } finally {
        worker.terminate();
    }
}

/** Сам файл — у папку об'єкта або складу на Диску. Повертає його номер там */
export async function uploadInvoiceFile(file, { objectId, number, date, uploadedBy }) {
    const fd = new FormData();
    fd.append('files', file);
    fd.append('doc_type', 'Рахунок постачальника');
    if (uploadedBy) fd.append('uploaded_by', uploadedBy);
    fd.append('object_number', objectId ? String(objectId) : `Склад_Рахунок_${number || 'БН'}_від_${date || new Date().toISOString().slice(0, 10)}`);
    const res = await fetch(`${WORKFLOW_UPLOADER_URL}/workflow/upload`, { method: 'POST', body: fd });
    const data = await res.json().catch(() => null);
    if (!res.ok || data?.status !== 'success') throw new Error(data?.message || data?.detail || `Помилка завантаження файлу (${res.status})`);
    return data.files?.[0]?.fileId || null;
}

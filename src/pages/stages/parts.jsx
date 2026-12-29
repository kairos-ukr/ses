// =====================================================================
//  K-CORE · Етапи об'єкта: складові екрана ObjectStages
//
//  Специфікація з PDF, вибір варіанту 3D, перегляд файлів, історія кроку.
// =====================================================================

import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import {
  FaCheck, FaTimes, FaChevronDown, FaBoxOpen, FaImage, FaExclamationTriangle,
  FaTrash, FaPlus, FaSpinner, FaCheckCircle, FaUserTie, FaArrowRight, FaFileAlt, FaDownload, FaMagic
} from "../../ui/icons";
import { motion, AnimatePresence } from 'framer-motion';

import { supabase } from "../../supabaseClient";
import { NomenclatureModal } from "../NomenclatureModal";
import { findBestNomenclatureMatch, normalizeName } from "../../utils/nameMatching";
import { WORKFLOW_UPLOADER_URL } from "../../utils/workflowUpload";
import { Btn, IconBtn, Chip, Linkify, useToast, humanError } from "../../ui";
import { taskStatusMeta } from "../../domain/stages";
import { Dots } from '../../ui';

const OCR_API_URL = `${WORKFLOW_UPLOADER_URL}/parse-pdf`;

export const driveThumbUrl = (fileId, size = 400) => `https://drive.google.com/thumbnail?id=${encodeURIComponent(fileId)}&sz=w${size}-h${size}`;
export const driveViewUrl = (fileId) => `https://drive.google.com/thumbnail?id=${encodeURIComponent(fileId)}&sz=w1600`;

export const formatUkShort = (iso) => (iso
  ? new Date(iso).toLocaleString("uk-UA", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "");

const NomenclatureSelect = ({ options, value, onChange, placeholder, hasError, onCreateNew }) => {
    const [isOpen, setIsOpen] = useState(false);
    const [search, setSearch] = useState('');
    const wrapperRef = useRef(null);

    useEffect(() => {
        const handleClickOutside = (e) => { if (wrapperRef.current && !wrapperRef.current.contains(e.target)) setIsOpen(false); };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const selectedOption = options.find(o => o.id === value);
    const filtered = options.filter(o => {
        const q = search.toLowerCase();
        return o.fullName.toLowerCase().includes(q) ||
               (o.sku && o.sku.toLowerCase().includes(q)) ||
               (o.brand && o.brand.toLowerCase().includes(q)) ||
               (o.model && o.model.toLowerCase().includes(q));
    });

    return (
        <div className="relative w-full" ref={wrapperRef}>
            <div 
                className={`w-full px-3 py-2 bg-white border rounded-lg flex justify-between items-center cursor-pointer text-sm transition-colors ${hasError ? 'border-red-400 bg-red-50/30' : 'border-slate-300 hover:border-indigo-400'}`}
                onClick={() => setIsOpen(!isOpen)}
            >
                <div className="truncate pr-2 flex-1 min-w-0">
                    {selectedOption ? (
                        <div className="flex flex-col leading-tight">
                            {selectedOption.categoryPath && (
                                <span className="text-[12px] font-bold text-slate-400 r truncate">{selectedOption.categoryPath}</span>
                            )}
                            <span className="font-bold text-slate-800">{selectedOption.name}</span>
                        </div>
                    ) : (
                        <span className={hasError ? "text-red-400 font-medium" : "text-slate-400"}>{placeholder}</span>
                    )}
                </div>
                <FaChevronDown className="text-slate-400 text-[12px] flex-shrink-0" />
            </div>
            <AnimatePresence>
                {isOpen && (
                    <motion.div initial={{ opacity: 0, y: -5 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -5 }} className="absolute z-[100] w-[420px] right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-2xl max-h-64 flex flex-col overflow-hidden">
                        <div className="p-2 border-b border-slate-200/80 bg-slate-50"><input autoFocus type="text" className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm outline-none focus:border-indigo-400" placeholder="Пошук по назві, бренду, SKU..." value={search} onChange={e => setSearch(e.target.value)} /></div>
                        <div className="overflow-y-auto custom-scrollbar flex-1 p-1">
                            {filtered.length > 0 ? filtered.map(o => (
                                <div key={o.id} className={`px-3 py-2.5 cursor-pointer text-sm rounded-lg mb-0.5 transition-colors ${o.id === value ? 'bg-indigo-50 border border-indigo-100' : 'hover:bg-slate-50 border border-transparent'}`} onClick={() => { onChange(o.id); setIsOpen(false); setSearch(''); }}>
                                    {o.categoryPath && (
                                        <div className="text-[12px] font-bold text-slate-400 r mb-0.5 truncate">{o.categoryPath}</div>
                                    )}
                                    <div className="font-bold text-slate-800 leading-tight">{o.name}</div>
                                    <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                                        {o.brand && <span className="text-[12px] text-slate-500">{o.brand}</span>}
                                        {o.sku && <span className="text-[12px] tabular-nums text-slate-500 bg-slate-100 px-1.5 rounded inline-block">SKU: {o.sku}</span>}
                                    </div>
                                </div>
                            )) : <div className="px-4 py-4 text-sm text-slate-400 text-center">Нічого не знайдено</div>}
                        </div>
                        {onCreateNew && (
                            <div className="p-1.5 border-t border-slate-200/80 bg-slate-50 flex-shrink-0">
                                <button
                                    type="button"
                                    onClick={() => { onCreateNew(search.trim()); setIsOpen(false); setSearch(''); }}
                                    className="w-full py-2 bg-emerald-100 text-emerald-700 hover:bg-emerald-600 hover:text-white rounded-lg text-xs font-bold transition-colors flex items-center justify-center gap-1.5"
                                >
                                    <FaPlus size={10} /> {search.trim() ? `Створити «${search.trim()}»` : 'Створити нову позицію'}
                                </button>
                            </div>
                        )}
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
};

export function SpecOcrMappingModal({ file, installationId, taskId, onClose, onSuccess, nomenclatures, categories = [], employee }) {
    const toast = useToast();
    const [isParsing, setIsParsing] = useState(true);
    const [mappedItems, setMappedItems] = useState([]);
    const [error, setError] = useState(null);

    // Пам'ять співставлень (supplier_mappings): "назва з документа" -> номенклатура
    const [memory, setMemory] = useState([]);
    // Свіжий список номенклатури — тягнеться з бази при відкритті модалки,
    // щоб щойно додані позиції (з іншого екрана) одразу брали участь у співставленні
    const [baseNoms, setBaseNoms] = useState(nomenclatures);
    // Позиції, створені "на льоту" в цій модалці
    const [extraNoms, setExtraNoms] = useState([]);
    const [quickAdd, setQuickAdd] = useState({ open: false, name: '', rowIndex: null });

    const allNoms = [...baseNoms.filter(n => !extraNoms.some(e => e.id === n.id)), ...extraNoms];

    const notify = (m, t) => toast(m, t || 'success');

    const handleQuickAddSuccess = (savedItem) => {
        if (!savedItem) return;
        let path = [];
        let currentId = savedItem.category_id;
        while (currentId) {
            const cid = currentId;
            const cat = categories.find(c => c.id === cid);
            if (cat) { path.unshift(cat.name); currentId = cat.parent_id; } else break;
        }
        const categoryPath = path.join(' › ');
        const processed = { ...savedItem, categoryPath, fullName: categoryPath ? `${categoryPath} › ${savedItem.name}` : savedItem.name };
        setExtraNoms(prev => [...prev.filter(n => n.id !== processed.id), processed]);
        setMappedItems(prev => {
            const idx = quickAdd.rowIndex;
            if (idx === null || !prev[idx]) return prev;
            const newArr = [...prev];
            newArr[idx] = { ...newArr[idx], nomenclature_id: processed.id, auto: null };
            return newArr;
        });
        setQuickAdd({ open: false, name: '', rowIndex: null });
    };

    useEffect(() => {
        const parseFile = async () => {
            // Свіжі дані для співставлення: словник пам'яті + актуальна номенклатура з бази
            // (пропси можуть бути застарілими, якщо позицію щойно додали з іншого екрана)
            let memRows = [];
            let freshNoms = nomenclatures;
            try {
                const [memRes, nomRes, catRes] = await Promise.all([
                    supabase.from('supplier_mappings').select('*'),
                    supabase.from('nomenclature').select('id, name, sku, brand, model, technical_characteristics, category_id, unit:units(name)').eq('is_active', true),
                    supabase.from('categories').select('id, name, parent_id')
                ]);
                memRows = memRes.data || [];
                if (nomRes.data) {
                    const cats = catRes.data || [];
                    freshNoms = nomRes.data.map(item => {
                        let path = [];
                        let currentId = item.category_id;
                        while (currentId) {
                            const cid = currentId;
                            const cat = cats.find(c => c.id === cid);
                            if (cat) { path.unshift(cat.name); currentId = cat.parent_id; } else break;
                        }
                        const categoryPath = path.join(' › ');
                        return { ...item, categoryPath, fullName: categoryPath ? `${categoryPath} › ${item.name}` : item.name };
                    });
                    setBaseNoms(freshNoms);
                }
            } catch { /* якщо не вийшло — працюємо на пропсах */ }
            setMemory(memRows);

            const formData = new FormData();
            formData.append('file', file);
            try {
                const response = await fetch(OCR_API_URL, { method: 'POST', body: formData });
                if (!response.ok) {
                    const errData = await response.json();
                    throw new Error(errData.detail || errData.error || 'Помилка OCR сервісу');
                }
                const data = await response.json();
                if (data.items && data.items.length > 0) {
                    const initialMapping = data.items.map(item => {
                        const rawName = item.original_name + (item.technical_chars ? ` ${item.technical_chars}` : '');
                        const displayName = item.original_name + (item.technical_chars ? ` (${item.technical_chars})` : '');
                        // Нормалізоване співставлення: пам'ять -> точна назва -> SKU -> схожість
                        const match = findBestNomenclatureMatch(rawName, freshNoms, memRows);
                        return {
                            id: Math.random().toString(36).substr(2, 9),
                            original_name: displayName,
                            quantity: parseFloat(item.quantity) || 1,
                            unit: item.unit || 'шт',
                            nomenclature_id: match.id || '',
                            // auto: 'memory' (словник) | 'exact' (точна назва/SKU) | 'fuzzy' (схожість)
                            auto: match.id ? match.source : null
                        };
                    });
                    setMappedItems(initialMapping);
                } else {
                    setError('Не вдалося знайти таблицю специфікації у PDF файлі.');
                }
            } catch (err) {
                setError(err.message);
            } finally {
                setIsParsing(false);
            }
        };
        parseFile();
    }, [file]); // eslint-disable-line react-hooks/exhaustive-deps

    const handleConfirm = async () => {
        const unmapped = mappedItems.filter(item => !item.nomenclature_id);
        if (unmapped.length > 0) return toast(`Залишилось ${unmapped.length} неідентифікованих позицій! Оберіть товар або видаліть рядок.`, 'warning');
        if (mappedItems.length === 0) return toast('Специфікація порожня!', 'warning');

        setIsParsing(true);
        try {
            // Версія наскрізна по ВСІХ специфікаціях об'єкта (у БД унікальний ключ installation+version,
            // без типу) — інакше "матеріали" і "ел. захист" конфліктують за version=1
            const { data: existingAll } = await supabase.from('specifications')
                .select('version')
                .eq('installation_custom_id', installationId);
            const nextVersion = existingAll && existingAll.length > 0 ? Math.max(...existingAll.map(s => s.version)) + 1 : 1;

            // Архівуємо лише специфікації ЦЬОГО типу (notes = taskId)
            await supabase.from('specifications').update({ status: 'archived' })
                .eq('installation_custom_id', installationId)
                .eq('notes', taskId);

            const { data: newSpec, error: hErr } = await supabase.from('specifications').insert([{
                installation_custom_id: installationId, version: nextVersion, status: 'confirmed',
                name: `Специфікація V.${nextVersion} (${file.name})`,
                notes: taskId,
                confirmed_at: new Date().toISOString(), created_by: employee?.id
            }]).select().single();
            if (hErr) throw hErr;

            const itemsPayload = mappedItems.map(item => ({
                specification_id: newSpec.id, nomenclature_id: item.nomenclature_id,
                quantity: item.quantity, original_name: item.original_name, created_by: employee?.id
            }));
            const { error: iErr } = await supabase.from('specification_items').insert(itemsPayload);
            if (iErr) throw iErr;

            // Запам'ятовуємо співставлення "назва з документа -> наш товар":
            // нові назви додаються, виправлені прив'язки — перезаписуються
            const changedMappings = [];
            const seenNames = new Set();
            for (const item of mappedItems) {
                if (!item.original_name || !item.nomenclature_id) continue;
                const cleanName = normalizeName(item.original_name);
                if (!cleanName || seenNames.has(cleanName)) continue;
                seenNames.add(cleanName);
                const existing = memory.find(m => normalizeName(m.supplier_item_name) === cleanName);
                if (!existing || existing.nomenclature_id !== item.nomenclature_id) {
                    changedMappings.push({ supplier_item_name: item.original_name.trim(), nomenclature_id: item.nomenclature_id });
                }
            }
            if (changedMappings.length > 0) {
                await supabase.from('supplier_mappings').upsert(changedMappings, { onConflict: 'supplier_item_name' });
            }

            onSuccess();
        } catch (err) {
            toast(err.message, 'error');
            setIsParsing(false);
        }
    };

    return (
        <AnimatePresence>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 bg-[#16244266] backdrop-blur-[3px] flex items-center justify-center p-4 z-[90]">
                <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.95, opacity: 0 }} className="bg-white rounded-2xl w-full max-w-5xl shadow-2xl flex flex-col max-h-[95vh]" onClick={e => e.stopPropagation()}>
                    <div className="p-5 border-b border-slate-200/80 flex justify-between items-center bg-indigo-50 rounded-t-2xl flex-shrink-0">
                        <h2 className="text-xl font-bold text-indigo-900 flex items-center gap-2"><FaMagic className="text-indigo-500"/> Оцифрування специфікації</h2>
                        <button onClick={onClose} disabled={isParsing} className="p-2 bg-white hover:bg-slate-100 text-slate-400 rounded-full transition-colors shadow-sm disabled:opacity-50"><FaTimes/></button>
                    </div>

                    {isParsing ? (
                        <div className="p-20 flex flex-col items-center justify-center text-indigo-600">
                            <FaSpinner className="animate-spin text-5xl mb-4" />
                            <p className="font-bold">Аналізуємо PDF файл та підбираємо товари...</p>
                        </div>
                    ) : error ? (
                        <div className="p-10 text-center flex flex-col items-center">
                            <FaExclamationTriangle className="text-red-500 text-4xl mb-3" />
                            <p className="text-slate-700 font-bold mb-4">{error}</p>
                            <button onClick={onClose} className="px-6 py-2 bg-slate-200 hover:bg-slate-300 rounded-xl font-bold text-sm">Повернутися</button>
                        </div>
                    ) : (
                        <>
                            <div className="bg-white px-5 py-3 flex items-center justify-between border-b border-slate-200/80 flex-shrink-0">
                                <span className="text-[11px] font-semibold text-slate-400">Позиції специфікації</span>
                                <div className="text-center px-4 py-1.5 bg-slate-50 rounded-xl border border-slate-200">
                                    <span className="text-xs font-bold text-slate-400 mr-2">Всього:</span>
                                    <span className="text-lg font-black text-slate-800">{mappedItems.length}</span>
                                </div>
                            </div>
                            <div className="overflow-y-auto custom-scrollbar flex-1 bg-slate-50/50">
                                <table className="w-full text-left border-collapse">
                                    <thead className="sticky top-0 bg-slate-100 shadow-sm z-10">
                                        <tr className="text-[12px] r text-slate-500">
                                            <th className="px-4 py-3 font-bold border-b border-slate-200 w-1/3">Прочитано з PDF (Оригінал)</th>
                                            <th className="px-4 py-3 font-bold border-b border-slate-200 text-center w-24">К-сть</th>
                                            <th className="px-4 py-3 font-bold border-b border-slate-200 border-l border-slate-200 bg-indigo-50/50"><span className="inline-flex items-center gap-1.5"><FaBoxOpen size={12} className="text-indigo-500 flex-shrink-0" /> Товар у базі (склад)</span></th>
                                            <th className="px-4 py-3 font-bold border-b border-slate-200 text-center w-12">Дія</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-200">
                                        {mappedItems.map((item, index) => {
                                            const hasError = !item.nomenclature_id;
                                            return (
                                                <tr key={item.id} className={`transition-colors ${hasError ? 'bg-red-50/30' : 'bg-white hover:bg-slate-50'}`}>
                                                    <td className="px-4 py-3 align-middle border-r border-dashed border-slate-200">
                                                        <input
                                                            type="text"
                                                            value={item.original_name}
                                                            onChange={e => { const newArr = [...mappedItems]; newArr[index].original_name = e.target.value; setMappedItems(newArr); }}
                                                            className="w-full text-sm font-medium text-slate-700 bg-transparent border-0 border-b border-dashed border-slate-200 focus:border-indigo-400 outline-none py-1 leading-tight"
                                                        />
                                                        {item.auto === 'memory' && item.nomenclature_id && <span className="inline-block mt-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded">з пам'яті</span>}
                                                        {item.auto === 'exact' && item.nomenclature_id && <span className="inline-block mt-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded">= Точна назва</span>}
                                                        {item.auto === 'fuzzy' && item.nomenclature_id && <span className="inline-block mt-1 text-[11px] font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded">≈ Схоже — перевірте</span>}
                                                    </td>
                                                    <td className="px-2 py-4 align-middle border-r border-slate-200 text-center">
                                                        <div className="inline-flex items-center gap-1 bg-slate-100 px-2 py-1 rounded border border-slate-200">
                                                            <input type="number" min="0" step="0.01" value={item.quantity} onChange={e => { const newArr = [...mappedItems]; newArr[index].quantity = e.target.value; setMappedItems(newArr); }} className="w-12 text-center text-sm font-black text-indigo-700 bg-transparent outline-none"/>
                                                            <span className="text-[12.5px] text-slate-600 font-medium">{item.unit}</span>
                                                        </div>
                                                    </td>
                                                    <td className="px-4 py-4 align-middle border-l-2 border-indigo-100">
                                                        <NomenclatureSelect options={allNoms} value={item.nomenclature_id} hasError={hasError} placeholder="Натисніть та оберіть товар" onChange={val => { const newArr = [...mappedItems]; newArr[index].nomenclature_id = val; newArr[index].auto = null; setMappedItems(newArr); }} onCreateNew={(name) => setQuickAdd({ open: true, name: name || item.original_name, rowIndex: index })}/>
                                                    </td>
                                                    <td className="px-4 py-4 align-middle text-center">
                                                        <button onClick={() => { const newArr = mappedItems.filter((_, i) => i !== index); setMappedItems(newArr); }} className="p-2 text-slate-300 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"><FaTrash size={16}/></button>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                            <div className="p-5 border-t border-slate-200/80 flex justify-between items-center bg-white rounded-b-2xl flex-shrink-0">
                                <button type="button" onClick={() => setMappedItems([...mappedItems, { id: Math.random().toString(), original_name: 'Додано вручну', quantity: 1, unit: 'шт', nomenclature_id: '' }])} className="text-indigo-600 font-bold text-sm hover:underline">+ Додати пропущений рядок</button>
                                <div className="flex gap-3">
                                    <button onClick={onClose} className="px-6 py-3 bg-slate-100 border border-slate-200 text-slate-700 rounded-xl font-bold hover:bg-slate-200 transition-colors text-sm">Скасувати</button>
                                    <button onClick={handleConfirm} disabled={mappedItems.length === 0} className="px-8 py-3 bg-emerald-600 text-white rounded-xl font-bold hover:bg-emerald-700 shadow-lg transition-all text-sm flex items-center gap-2 disabled:opacity-50">Затвердити специфікацію</button>
                                </div>
                            </div>
                        </>
                    )}
                </motion.div>
            </motion.div>

            {/* Швидке створення позиції номенклатури, якої немає в базі */}
            <NomenclatureModal
                isOpen={quickAdd.open}
                onClose={() => setQuickAdd({ open: false, name: '', rowIndex: null })}
                onSuccess={handleQuickAddSuccess}
                onPickExisting={handleQuickAddSuccess}
                showToast={notify}
                initialName={quickAdd.name}
            />
        </AnimatePresence>
    );
}

/* ---------------------------------------------------------------------
 *  ВИБІР ТА ЗАТВЕРДЖЕННЯ ВАРІАНТУ 3D
 *  Варіанти — це всі файли, завантажені в «Розробку 3D візуалізації».
 *  Раніше їх записував у project_design_variants сервер завантаження,
 *  але з червня 2026 він перестав, і вибір показував «Варіантів ще немає».
 *  Тепер варіанти беремо прямо з історії «Розробки 3D», а в таблицю
 *  пишемо лише той, що затвердили (бот надсилає його в гілку Telegram).
 * ------------------------------------------------------------------- */

const variantThumb = (fileId) => `${WORKFLOW_UPLOADER_URL}/thumb/${encodeURIComponent(fileId)}?size=640`;
const driveOpenUrl = (fileId) => `https://drive.google.com/file/d/${encodeURIComponent(fileId)}/view`;

export function DesignVariantInline({ installationId, onApproved }) {
  const toast = useToast();
  const [rows, setRows] = useState([]);       // уже записані варіанти (і затверджений)
  const [events, setEvents] = useState([]);   // завантаження в «Розробку 3D»
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(null);
  const [failed, setFailed] = useState({});

  const load = useCallback(async () => {
    const [v, ev] = await Promise.all([
      supabase.from('project_design_variants').select('*').eq('installation_custom_id', installationId).order('created_at'),
      supabase.from('workflow_events').select('id, created_at, actor, photos, photo_file_ids')
        .eq('installation_custom_id', installationId).eq('stage_key', 'project_design').order('created_at'),
    ]);
    setRows(v.data || []);
    setEvents(ev.data || []);
    setLoading(false);
  }, [installationId]);

  useEffect(() => { if (installationId) load(); }, [installationId, load]);

  const variants = useMemo(() => {
    const seen = new Set();
    const list = [];
    rows.forEach(r => {
      if (!r.google_file_id || seen.has(r.google_file_id)) return;
      seen.add(r.google_file_id);
      list.push({ key: `v${r.id}`, fileId: r.google_file_id, name: r.file_name, at: r.created_at, row: r, link: r.public_url });
    });
    events.forEach(ev => (ev.photo_file_ids || []).forEach((fid, i) => {
      if (!fid || seen.has(fid)) return;
      seen.add(fid);
      list.push({ key: `e${ev.id}-${i}`, fileId: fid, name: null, at: ev.created_at, by: ev.actor, row: null, link: (ev.photos || [])[i] || null });
    }));
    list.sort((a, b) => new Date(a.at) - new Date(b.at));
    return list.map((v, i) => ({ ...v, label: `Варіант ${i + 1}` }));
  }, [rows, events]);

  const approve = async (v) => {
    if (v.row?.is_selected || busy) return;
    setBusy(v.key);
    try {
      // Затверджений — лише один
      const { error: e1 } = await supabase.from('project_design_variants')
        .update({ is_selected: false }).eq('installation_custom_id', installationId).eq('is_selected', true);
      if (e1) throw e1;
      // telegram_sent = false — бот надішле затверджений варіант у гілку об'єкта
      const patch = { is_selected: true, telegram_sent: false };
      const { error: e2 } = v.row
        ? await supabase.from('project_design_variants').update(patch).eq('id', v.row.id)
        : await supabase.from('project_design_variants').insert({
            installation_custom_id: installationId, google_file_id: v.fileId,
            file_name: v.name || v.label, public_url: v.link || driveOpenUrl(v.fileId), ...patch,
          });
      if (e2) throw e2;
      await load();
      onApproved?.(v.label);
    } catch (e) {
      toast(humanError(e), 'error');
    } finally {
      setBusy(null);
    }
  };

  if (loading) return <div className="py-8 text-center text-slate-400"><FaSpinner className="animate-spin inline text-xl" /></div>;
  if (variants.length === 0) return (
    <div className="text-center py-8 px-4 border border-dashed border-slate-200 rounded-xl bg-white">
      <FaImage className="mx-auto text-2xl text-slate-300 mb-2" />
      <p className="text-slate-600 font-semibold text-[13.5px]">Варіантів ще немає</p>
      <p className="text-[12.5px] text-slate-400 mt-0.5">Вони з'являться тут, щойно в «Розробку 3D візуалізації» завантажать файли.</p>
    </div>
  );

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
      {variants.map((v) => {
        const on = !!v.row?.is_selected;
        return (
          <div key={v.key} className={`rounded-xl overflow-hidden border-2 bg-white transition-colors ${on ? 'border-emerald-500 ring-2 ring-emerald-100' : 'border-slate-200 hover:border-indigo-300'}`}>
            <button type="button" onClick={() => approve(v)} className="block w-full aspect-video bg-slate-100 relative">
              {!failed[v.key] ? (
                <img src={variantThumb(v.fileId)} alt={v.label} loading="lazy" decoding="async" className="w-full h-full object-cover"
                  onError={() => setFailed(f => ({ ...f, [v.key]: true }))} />
              ) : (
                <span className="absolute inset-0 flex items-center justify-center text-slate-300"><FaImage size={28} /></span>
              )}
              {on && (
                <span className="absolute top-2 left-2 bg-emerald-600 text-white px-2.5 py-1 rounded-full font-bold flex items-center gap-1.5 text-[11.5px] shadow">
                  <FaCheckCircle size={11} /> Затверджено
                </span>
              )}
              {busy === v.key && <span className="absolute inset-0 bg-white/60 flex items-center justify-center"><FaSpinner className="animate-spin text-indigo-500 text-xl" /></span>}
            </button>
            <div className="px-3 py-2.5 flex items-center gap-2">
              <div className="min-w-0 flex-1">
                <div className={`text-[13.5px] font-bold ${on ? 'text-emerald-700' : 'text-slate-800'}`}>{v.label}</div>
                <div className="text-[12px] text-slate-500"><Dots items={[formatUkShort(v.at), v.by]} /></div>
              </div>
              <a href={v.link || driveOpenUrl(v.fileId)} target="_blank" rel="noreferrer" aria-label="Відкрити повністю" title="Відкрити повністю"
                className="w-8 h-8 rounded-lg border border-slate-200 flex items-center justify-center text-slate-500 hover:text-indigo-600 hover:bg-slate-50">
                <FaDownload size={11} />
              </a>
              {!on && (
                <Btn size="sm" variant="softOk" icon={FaCheck} onClick={() => approve(v)} disabled={!!busy}>Затвердити</Btn>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function PhotoViewerModal({ isOpen, onClose, fileIds, startIndex = 0 }) {
    const [idx, setIdx] = useState(startIndex);
    useEffect(() => { if (isOpen) setIdx(startIndex); }, [isOpen, startIndex]);
    if (!isOpen) return null;
  
    const currentId = fileIds[idx];
    return (
      <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/90 backdrop-blur-sm p-2 sm:p-4 animate-in fade-in">
        <div className="bg-white rounded-2xl shadow-2xl w-full max-w-6xl overflow-hidden flex flex-col h-full max-h-[95vh]">
          <div className="p-4 border-b border-slate-200/80 flex items-center justify-between bg-white shrink-0">
            <div className="text-sm font-bold text-slate-500">Файл {idx + 1} з {fileIds.length}</div>
            <div className="flex items-center gap-2">
              <Btn size="sm" variant="soft" onClick={() => setIdx(Math.max(0, idx - 1))} disabled={idx === 0}>Назад</Btn>
              <Btn size="sm" variant="soft" onClick={() => setIdx(Math.min(fileIds.length - 1, idx + 1))} disabled={idx === fileIds.length - 1}>Далі</Btn>
              <div className="w-px h-6 bg-slate-200 mx-2"></div>
              <IconBtn variant="softDanger" icon={FaTimes} label="Закрити" onClick={onClose} />
            </div>
          </div>
          <div className="flex-1 bg-slate-100/50 relative flex items-center justify-center overflow-hidden p-4">
            <img src={driveViewUrl(currentId)} alt="Preview" className="max-h-full max-w-full object-contain drop-shadow-lg rounded-lg" onError={(e) => { e.currentTarget.style.display = "none"; }} />
            <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-500 -z-10">
               <FaFileAlt size={64} className="mb-4 text-slate-300 drop-shadow-sm"/>
               <span className="text-base font-bold text-slate-600">Попередній перегляд недоступний</span>
               <a href={driveViewUrl(currentId)} target="_blank" rel="noreferrer" className="mt-5 px-6 py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg shadow-md font-bold text-sm transition">Відкрити в Google Drive</a>
            </div>
          </div>
        </div>
      </div>
    );
}

export function HistoryTimeline({ logs, task, getEmployeeName }) {
  const [viewerOpen, setViewerOpen] = useState(false);
  const [viewerIds, setViewerIds] = useState([]);
  const [viewerStart, setViewerStart] = useState(0);

  const openViewer = (ids, index) => { setViewerIds(ids); setViewerStart(index); setViewerOpen(true); };
  if (!logs || logs.length === 0) return <div className="text-center text-slate-400 py-8 text-[12.5px] border border-dashed border-slate-200 rounded-xl bg-white">Ще нічого не вносили</div>;

  return (
    <>
      <ul className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-200/70">
        {logs.map((log) => {
          const hasStatusChange = log.old_status && log.new_status && log.old_status !== log.new_status;
          const oldMeta = hasStatusChange ? taskStatusMeta(task.id, log.old_status) : null;
          const newMeta = hasStatusChange ? taskStatusMeta(task.id, log.new_status) : null;
          const oldResp = log.old_responsible; const newResp = log.new_responsible;
          const respChanged = (oldResp != null || newResp != null) && String(oldResp ?? "") !== String(newResp ?? "");
          const fileIds = Array.isArray(log.photo_file_ids) ? log.photo_file_ids.filter(Boolean) : [];
          const links = Array.isArray(log.photos) ? log.photos.filter(Boolean) : [];
          const attachments = [
            ...fileIds.map((id, i) => ({ fileId: id, link: links[i] || driveViewUrl(id), idx: i })),
            ...links.slice(fileIds.length).map((link, i) => ({ fileId: null, link, idx: fileIds.length + i }))
          ];
          const who = log.actor || log.user || "Невідомий";

          return (
            <li key={log.id} className="px-3 py-2.5 flex gap-2.5">
              <span className="w-7 h-7 rounded-full bg-slate-100 border border-slate-200 text-slate-500 flex items-center justify-center text-[12px] font-bold flex-shrink-0">
                <FaUserTie size={11} />
              </span>
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-[13px] font-bold text-slate-800 break-words">{who}</span>
                  <span className="text-[11.5px] text-slate-400 tabular-nums whitespace-nowrap">{log.date || formatUkShort(log.created_at)}</span>
                </div>
                {hasStatusChange && (
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="opacity-60"><Chip tone={oldMeta.tone}>{oldMeta.label}</Chip></span>
                    <FaArrowRight className="text-slate-300" size={9} />
                    <Chip tone={newMeta.tone}>{newMeta.label}</Chip>
                  </div>
                )}
                {respChanged && (
                  <div className="text-[12.5px] text-slate-600 flex flex-wrap items-center gap-1.5">
                    <FaUserTie size={10} className="text-slate-400" />
                    {oldResp != null && <><span className="line-through opacity-60">{getEmployeeName(oldResp)}</span><FaArrowRight size={9} className="text-slate-300" /></>}
                    <span className="font-semibold text-slate-800">{newResp != null ? getEmployeeName(newResp) : 'не призначено'}</span>
                  </div>
                )}
                {log.comment && <p className="text-[13px] text-slate-700 leading-relaxed whitespace-pre-line break-words">{log.comment === 'Changed active stage' ? 'Зробив цей етап поточним' : <Linkify>{String(log.comment).replace(/^✅ ?/, '')}</Linkify>}</p>}
                {!hasStatusChange && !respChanged && !log.comment && !attachments.length && <p className="text-[12.5px] text-slate-500">Збережено без змін</p>}
                {attachments.length > 0 && (
                  <div className="flex gap-1.5 flex-wrap">
                    {attachments.map((att) => (att.fileId ? (
                      <button key={`att-${log.id}-${att.idx}`} type="button" onClick={() => openViewer(fileIds, att.idx)}
                        className="w-14 h-14 bg-slate-50 rounded-lg border border-slate-200 overflow-hidden hover:border-indigo-400 transition-colors relative">
                        <img src={driveThumbUrl(att.fileId, 160)} alt="" loading="lazy" decoding="async" className="w-full h-full object-cover"
                          onError={(e) => { e.currentTarget.style.display = "none"; e.currentTarget.parentElement.querySelector('.fallback-icon').style.display = 'flex'; }} />
                        <span className="fallback-icon w-full h-full absolute inset-0 hidden items-center justify-center text-slate-400 bg-white"><FaFileAlt size={18} /></span>
                      </button>
                    ) : (
                      <a key={`link-${log.id}-${att.idx}`} href={att.link} target="_blank" rel="noreferrer"
                        className="inline-flex items-center justify-center w-14 h-14 rounded-lg border border-slate-200 bg-slate-50 text-slate-400 hover:text-indigo-600 hover:border-indigo-300 transition">
                        <FaDownload size={14} />
                      </a>
                    )))}
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      <PhotoViewerModal isOpen={viewerOpen} onClose={() => setViewerOpen(false)} fileIds={viewerIds} startIndex={viewerStart} />
    </>
  );
}

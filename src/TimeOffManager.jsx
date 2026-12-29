import React, { useState, useEffect, useMemo } from "react";
import { T, pill, useToast } from "./ui";
import { Portrait } from "./ui/frame";
import { motion, AnimatePresence } from "framer-motion";
import {
  FaSearch, FaPlus, FaTrash, FaPlane, FaBed, FaNotesMedical, 
  FaUser, FaCheck, FaChevronDown, FaChevronUp,
  FaTimes, FaExclamationTriangle, FaListUl, FaArrowsAltH, FaKeyboard, FaLock
} from "./ui/icons";
import { supabase } from "./supabaseClient";
import { useAuth } from "./AuthProvider"; // Підключення контексту

// --- HELPER FUNCTIONS ---

const formatDateToYYYYMMDD = (date) => {
    const d = new Date(date);
    const offset = d.getTimezoneOffset();
    const adjustedDate = new Date(d.getTime() - offset * 60 * 1000);
    return adjustedDate.toISOString().split("T")[0];
};

const getRelativeDateLabel = (dateStr) => {
    const today = new Date();
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    
    const target = new Date(dateStr);
    
    const todayStr = formatDateToYYYYMMDD(today);
    const tomorrowStr = formatDateToYYYYMMDD(tomorrow);

    if (dateStr === todayStr) return "Сьогодні";
    if (dateStr === tomorrowStr) return "Завтра";
    
    return target.toLocaleDateString('uk-UA', { weekday: 'long', day: 'numeric', month: 'long' });
};

const useIsDesktop = () => {
    const [isDesktop, setIsDesktop] = useState(window.innerWidth >= 768);
    useEffect(() => {
        const handleResize = () => setIsDesktop(window.innerWidth >= 768);
        window.addEventListener('resize', handleResize);
        return () => window.removeEventListener('resize', handleResize);
    }, []);
    return isDesktop;
};

// --- КОМПОНЕНТИ ---

const SearchableSelect = ({ options, value, onChange, placeholder, icon: Icon }) => {
    const [isOpen, setIsOpen] = useState(false);
    const [search, setSearch] = useState("");

    const filteredOptions = useMemo(() => {
        if (search.trim() === "") return []; 
        
        const s = search.toLowerCase();
        return options.filter(opt => 
            opt.label.toLowerCase().includes(s) || 
            String(opt.value).includes(s)
        );
    }, [options, search]);

    const selectedOption = options.find(o => o.value === value);

    return (
        <div className="relative">
            <button 
                onClick={() => setIsOpen(!isOpen)}
                type="button"
                className="w-full min-h-[44px] flex items-center justify-between bg-white border border-slate-300 rounded-lg px-3 text-[14px] font-medium text-slate-700 hover:border-slate-400/70 transition-colors"
            >
                <span className="flex items-center gap-2 truncate">
                    {Icon && <Icon className="text-indigo-500"/>}
                    <span className="truncate flex items-center gap-2">
                        {selectedOption ? (
                            <>
                                <span className="bg-gray-100 text-gray-500 px-1.5 py-0.5 rounded text-xs tabular-nums">{selectedOption.value}</span>
                                {selectedOption.label}
                            </>
                        ) : (
                            <span className="text-gray-400">{placeholder}</span>
                        )}
                    </span>
                </span>
            </button>

            <AnimatePresence>
                {isOpen && (
                    <>
                        <div className="fixed inset-0 z-40" onClick={() => setIsOpen(false)}/>
                        <motion.div 
                            initial={{ opacity: 0, y: 5 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: 5 }}
                            className="absolute z-50 w-full mt-2 bg-white border border-gray-200 rounded-xl shadow-xl overflow-hidden max-h-60 overflow-y-auto"
                        >
                            <div className="p-2 border-b border-gray-100 sticky top-0 bg-white z-10">
                                <div className="relative">
                                    <FaSearch className="absolute left-3 top-2.5 text-gray-400 text-xs"/>
                                    <input 
                                        autoFocus
                                        type="text" 
                                        className="w-full pl-8 pr-3 py-2 bg-gray-50 rounded-lg text-sm outline-none focus:ring-2 focus:ring-indigo-100 transition-all"
                                        placeholder="Введіть ім'я або ID..."
                                        value={search}
                                        onChange={e => setSearch(e.target.value)}
                                    />
                                </div>
                            </div>
                            <div>
                                {search === "" ? (
                                    <div className="p-8 text-center text-gray-400 text-sm">
                                        <FaKeyboard className="mx-auto mb-2 text-2xl opacity-20"/>
                                        Почніть вводити ім'я або ID...
                                    </div>
                                ) : filteredOptions.length > 0 ? (
                                    filteredOptions.map(opt => (
                                        <button
                                            key={opt.value}
                                            onClick={() => { onChange(opt.value); setIsOpen(false); setSearch(""); }}
                                            className="w-full text-left px-4 py-3 text-sm hover:bg-indigo-50 transition-colors border-b border-gray-50 last:border-0"
                                        >
                                            <div className="font-medium text-gray-800 flex items-center gap-3">
                                                <span className="bg-gray-100 text-gray-500 px-1.5 py-0.5 rounded text-xs tabular-nums w-8 text-center">
                                                    {opt.value}
                                                </span>
                                                {opt.label}
                                            </div>
                                        </button>
                                    ))
                                ) : (
                                    <div className="p-4 text-center text-xs text-gray-400">Нічого не знайдено</div>
                                )}
                            </div>
                        </motion.div>
                    </>
                )}
            </AnimatePresence>
        </div>
    );
};

// --- MODAL DELETE COMPONENT ---
const DeleteConfirmModal = ({ isOpen, onClose, onConfirm }) => {
    if (!isOpen) return null;
    return (
        <AnimatePresence>
            <motion.div 
                initial={{ opacity: 0 }} 
                animate={{ opacity: 1 }} 
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-[60] flex items-center justify-center bg-[#16244266] backdrop-blur-[3px] p-4"
                onClick={onClose}
            >
                <motion.div 
                    initial={{ scale: 0.9, opacity: 0 }} 
                    animate={{ scale: 1, opacity: 1 }} 
                    exit={{ scale: 0.9, opacity: 0 }}
                    onClick={(e) => e.stopPropagation()}
                    className="bg-white w-full max-w-sm rounded-2xl shadow-2xl overflow-hidden"
                >
                    <div className="p-6 text-center">
                        <div className="w-16 h-16 bg-red-100 text-red-500 rounded-full flex items-center justify-center mx-auto mb-4 text-2xl">
                            <FaExclamationTriangle />
                        </div>
                        <h3 className="text-lg font-bold text-gray-800 mb-2">Видалити запис?</h3>
                        <p className="text-gray-500 text-sm">Цю дію неможливо скасувати. Ви впевнені, що хочете продовжити?</p>
                    </div>
                    <div className="flex border-t border-gray-100">
                        <button 
                            onClick={onClose}
                            className="flex-1 py-4 text-sm font-medium text-gray-600 hover:bg-gray-50 transition-colors"
                        >
                            Скасувати
                        </button>
                        <div className="w-px bg-gray-100"></div>
                        <button 
                            onClick={onConfirm}
                            className="flex-1 py-4 text-sm font-bold text-red-600 hover:bg-red-50 transition-colors"
                        >
                            Так, видалити
                        </button>
                    </div>
                </motion.div>
            </motion.div>
        </AnimatePresence>
    );
};

// --- ГОЛОВНИЙ КОМПОНЕНТ ---
export default function TimeOffManager() {
    const toast = useToast();
    // 1. ОТРИМУЄМО ДАНІ ПРО КОРИСТУВАЧА
    const { role, can, employee } = useAuth();

    // Права — Доступи → «Вихідні й відпустки»; свої вихідні кожен ставить сам
    const isInstaller = role === 'installer' || !can('timeoff', 'edit');
    const myCustomId = employee?.custom_id;

    const isDesktop = useIsDesktop();
    const [isFormOpen, setIsFormOpen] = useState(false);

    useEffect(() => {
        if (isDesktop) setIsFormOpen(true);
        else setIsFormOpen(false);
    }, [isDesktop]);

    const [employees, setEmployees] = useState([]);
    const [upcomingRecords, setUpcomingRecords] = useState([]); 
    const [loading, setLoading] = useState(true);
    const [isSaving, setIsSaving] = useState(false);
    const [deleteModal, setDeleteModal] = useState({ show: false, id: null });

    // Стан форми
    const [mode, setMode] = useState('RANGE'); 
    const [manualDates, setManualDates] = useState([]);
    const [singleDateInput, setSingleDateInput] = useState(formatDateToYYYYMMDD(new Date())); 

    const [formData, setFormData] = useState({
        employeeId: null,
        type: 'OFF',
        startDate: formatDateToYYYYMMDD(new Date()),
        endDate: formatDateToYYYYMMDD(new Date()),
        notes: ''
    });

    const loadData = async () => {
        setLoading(true);
        const today = new Date();
        const limitDate = new Date();
        limitDate.setDate(today.getDate() + 10); // 10 днів

        const todayStr = formatDateToYYYYMMDD(today);
        const endStr = formatDateToYYYYMMDD(limitDate);

        try {
            const { data: empData } = await supabase.from('employees').select('custom_id, name, hidden_from_list').order('name');
            setEmployees(empData || []);

            const { data: attData } = await supabase
                .from('attendance')
                .select('*')
                .gte('work_date', todayStr) 
                .lte('work_date', endStr)   
                .order('work_date', { ascending: true });

            setUpcomingRecords(attData || []);
        } catch (error) {
            console.error(error);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadData();
    }, []);

    // 2. АВТОМАТИЧНИЙ ВИБІР ДЛЯ МОНТАЖНИКА
    useEffect(() => {
        if (isInstaller && myCustomId) {
            setFormData(prev => ({ ...prev, employeeId: myCustomId }));
        }
    }, [isInstaller, myCustomId]);

    const groupedRecords = useMemo(() => {
        const groups = {};
        upcomingRecords.forEach(rec => {
            if (!groups[rec.work_date]) groups[rec.work_date] = [];
            groups[rec.work_date].push(rec);
        });
        return groups;
    }, [upcomingRecords]);

    const addManualDate = () => {
        if (!singleDateInput) return;
        if (!manualDates.includes(singleDateInput)) {
            setManualDates([...manualDates, singleDateInput].sort());
        }
    };

    const removeManualDate = (dateToRemove) => {
        setManualDates(manualDates.filter(d => d !== dateToRemove));
    };

    const handleAddRecord = async () => {
        if (!formData.employeeId) {
            toast("Оберіть працівника", 'warning');
            return;
        }
        
        let finalDates = [];

        if (mode === 'RANGE') {
            const start = new Date(formData.startDate);
            const end = new Date(formData.endDate);
            if (end < start) {
                toast("Дата завершення не може бути раніше дати початку", 'warning');
                return;
            }
            for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
                finalDates.push(formatDateToYYYYMMDD(d));
            }
        } else {
            if (manualDates.length === 0) {
                toast("Додайте хоча б одну дату", 'warning');
                return;
            }
            finalDates = [...manualDates];
        }

        setIsSaving(true);
        // Офіс вносить комусь (людина написала, попросила) — бот окремо не пише, вихідний буде в графіку дня.
        // Людина ставить собі сама — бот повідомить у гілку графіка
        const self = String(formData.employeeId) === String(myCustomId);
        const records = finalDates.map(dateStr => ({
            work_date: dateStr,
            employee_custom_id: formData.employeeId,
            status: formData.type,
            notes: formData.notes,
            source: self ? null : 'office',
        }));

        try {
            const { error } = await supabase.from('attendance').upsert(records, { onConflict: 'employee_custom_id, work_date' });
            if (error) throw error;
            
            await loadData();
            // Якщо монтажник - не скидаємо ID, інакше скидаємо
            setFormData(prev => ({ ...prev, employeeId: isInstaller ? myCustomId : null, notes: '' }));
            setManualDates([]); 
            
            if (!isDesktop) setIsFormOpen(false);
            
        } catch (e) {
            toast("Помилка: " + e.message, 'error');
        } finally {
            setIsSaving(false);
        }
    };

    const confirmDelete = async () => {
        if (!deleteModal.id) return;
        try {
            await supabase.from('attendance').delete().eq('id', deleteModal.id);
            await loadData();
        } catch (e) {
            toast("Помилка видалення", 'error');
        } finally {
            setDeleteModal({ show: false, id: null });
        }
    };

    const requestDelete = (id) => {
        setDeleteModal({ show: true, id });
    };

    const handleListInteraction = () => {
        if (!isDesktop && isFormOpen) {
            setIsFormOpen(false);
        }
    };

    // На мобільному сторінку скролить не ця панель, а батьківський контейнер
    // (MainEmployeesPage). Ловимо скрол у фазі capture, щоб акордеон форми
    // так само згортався, коли гортають список іззовні.
    useEffect(() => {
        if (isDesktop || !isFormOpen) return;
        const onScroll = () => setIsFormOpen(false);
        window.addEventListener('scroll', onScroll, { passive: true, capture: true });
        return () => window.removeEventListener('scroll', onScroll, true);
    }, [isDesktop, isFormOpen]);

    const employeeOptions = useMemo(() =>
        employees.filter(e => !e.hidden_from_list).map(e => ({ value: e.custom_id, label: e.name })),
        [employees]
    );

    return (
        <div className="max-w-[1300px] p-3 sm:px-7 sm:pt-1 sm:pb-6 grid grid-cols-1 md:grid-cols-[minmax(0,380px)_minmax(0,1fr)] gap-4 items-start text-slate-800">
            
            <DeleteConfirmModal 
                isOpen={deleteModal.show} 
                onClose={() => setDeleteModal({ show: false, id: null })} 
                onConfirm={confirmDelete}
            />

            {/* --- ЛІВА ПАНЕЛЬ (ГАРМОШКА) --- */}
            <section className={`${T.card} relative z-20`}>
                <div 
                    onClick={() => !isDesktop && setIsFormOpen(!isFormOpen)}
                    className="px-5 min-h-[58px] flex justify-between items-center gap-3 cursor-pointer md:cursor-default"
                >
                    <h2 className={T.h2}>
                        Новий запис
                    </h2>
                    {!isDesktop && (
                        <div className="text-gray-400">
                            {isFormOpen ? <FaChevronUp/> : <FaChevronDown/>}
                        </div>
                    )}
                </div>

                <AnimatePresence>
                    {isFormOpen && (
                        <motion.div
                            initial={isDesktop ? { opacity: 1, height: 'auto' } : { opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: 'auto' }}
                            exit={{ opacity: 0, height: 0 }}
                            className="overflow-hidden"
                        >
                            <div className="px-5 pb-5 space-y-4">
                                
                                {/* 3. ВИБІР ПРАЦІВНИКА (РІЗНИЙ ДЛЯ РОЛЕЙ) */}
                                <div>
                                    <label className="text-[12.5px] font-medium text-slate-600 mb-1 block">Працівник</label>
                                    
                                    {isInstaller ? (
                                        // Блокований вигляд для монтажника (автовибір)
                                        <div className="w-full flex items-center justify-between bg-slate-100 border border-slate-300 rounded-lg px-3 min-h-[44px] text-[14px] font-medium text-slate-600 cursor-not-allowed">
                                            <span className="flex items-center gap-2 truncate">
                                                <FaUser className="text-gray-400"/>
                                                <span className="truncate flex items-center gap-2">
                                                    {myCustomId ? (
                                                        <>
                                                            <span className="bg-gray-200 text-gray-600 px-1.5 py-0.5 rounded text-xs tabular-nums">{myCustomId}</span>
                                                            {employees.find(e => e.custom_id === myCustomId)?.name || 'Я'}
                                                        </>
                                                    ) : 'Завантаження...'}
                                                </span>
                                            </span>
                                            <FaLock className="text-gray-400 text-xs"/>
                                        </div>
                                    ) : (
                                        // Пошуковий селект для Адміна/Офісу
                                        <SearchableSelect 
                                            options={employeeOptions}
                                            value={formData.employeeId}
                                            onChange={(val) => setFormData({...formData, employeeId: val})}
                                            placeholder="Оберіть зі списку..."
                                            icon={FaUser}
                                        />
                                    )}
                                </div>

                                {/* Тип */}
                                <div>
                                    <label className="text-[12.5px] font-medium text-slate-600 mb-1 block">Причина</label>
                                    <div className="grid grid-cols-3 gap-2">
                                        {[
                                            { id: 'OFF', label: 'Вихідний', icon: FaBed },
                                            { id: 'VACATION', label: 'Відпустка', icon: FaPlane },
                                            { id: 'SICK_LEAVE', label: 'Лікарняний', icon: FaNotesMedical }
                                        ].map(type => (
                                            <button
                                                key={type.id}
                                                onClick={() => setFormData({...formData, type: type.id})}
                                                type="button" aria-pressed={formData.type === type.id}
                                                className={`${pill(formData.type === type.id, 'min-h-[64px] px-2 py-2 text-[12.5px]')} flex flex-col items-center justify-center`}
                                            >
                                                <type.icon size={18} className="mb-1"/>
                                                <span>{type.label}</span>
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                {/* Режим дат */}
                                <div>
                                    <label className="text-[12.5px] font-medium text-slate-600 mb-1 block">Режим вибору дат</label>
                                    <div className="bg-[#e7eaf1] p-[3px] rounded-[10px] flex text-[13px] font-medium">
                                        <button 
                                            onClick={() => setMode('RANGE')}
                                            className={`flex-1 py-2 rounded-lg flex items-center justify-center gap-2 transition-all ${mode === 'RANGE' ? 'bg-white text-indigo-700 font-semibold shadow' : 'text-slate-600'}`}
                                        >
                                            <FaArrowsAltH/> Період
                                        </button>
                                        <button 
                                            onClick={() => setMode('DATES')}
                                            className={`flex-1 py-2 rounded-lg flex items-center justify-center gap-2 transition-all ${mode === 'DATES' ? 'bg-white text-indigo-700 font-semibold shadow' : 'text-slate-600'}`}
                                        >
                                            <FaListUl/> Окремі дати
                                        </button>
                                    </div>
                                </div>

                                {/* Дати */}
                                {mode === 'RANGE' ? (
                                    <div className="grid grid-cols-2 gap-3 animate-fadeIn">
                                        <div>
                                            <label className="text-[12.5px] font-medium text-slate-600 mb-1 block">З дати</label>
                                            <input 
                                                type="date" 
                                                value={formData.startDate}
                                                onChange={(e) => setFormData({...formData, startDate: e.target.value, endDate: e.target.value > formData.endDate ? e.target.value : formData.endDate})}
                                                className="w-full h-11 px-3 rounded-lg border border-slate-300 bg-white text-[14px] text-slate-800 outline-none hover:border-slate-400/70 focus:border-indigo-500 focus:ring-[3px] focus:ring-indigo-100 transition-colors"
                                            />
                                        </div>
                                        <div>
                                            <label className="text-[12.5px] font-medium text-slate-600 mb-1 block">По дату</label>
                                            <input 
                                                type="date" 
                                                value={formData.endDate}
                                                min={formData.startDate}
                                                onChange={(e) => setFormData({...formData, endDate: e.target.value})}
                                                className="w-full h-11 px-3 rounded-lg border border-slate-300 bg-white text-[14px] text-slate-800 outline-none hover:border-slate-400/70 focus:border-indigo-500 focus:ring-[3px] focus:ring-indigo-100 transition-colors"
                                            />
                                        </div>
                                    </div>
                                ) : (
                                    <div className="space-y-3 animate-fadeIn">
                                        <div>
                                            <label className="text-[12.5px] font-medium text-slate-600 mb-1 block">Додати дату до списку</label>
                                            <div className="flex gap-2">
                                                <input 
                                                    type="date" 
                                                    value={singleDateInput}
                                                    onChange={(e) => setSingleDateInput(e.target.value)}
                                                    className="flex-1 h-11 px-3 rounded-lg border border-slate-300 bg-white text-[14px] text-slate-800 outline-none hover:border-slate-400/70 focus:border-indigo-500 focus:ring-[3px] focus:ring-indigo-100 transition-colors"
                                                />
                                                <button 
                                                    onClick={addManualDate}
                                                    className="w-12 bg-indigo-600 text-white rounded-lg flex items-center justify-center hover:bg-indigo-700 transition-colors"
                                                >
                                                    <FaPlus/>
                                                </button>
                                            </div>
                                        </div>
                                        {manualDates.length > 0 && (
                                            <div className="bg-gray-50 p-3 rounded-xl border border-gray-200">
                                                <div className="text-[12.5px] font-medium text-slate-600 mb-2 flex justify-between">
                                                    <span>Вибрані дати ({manualDates.length})</span>
                                                    <button onClick={() => setManualDates([])} className="text-red-400 hover:text-red-600">Очистити</button>
                                                </div>
                                                <div className="flex flex-wrap gap-2">
                                                    {manualDates.map(d => (
                                                        <div key={d} className="bg-white border border-gray-300 px-3 py-1.5 rounded-lg text-sm tabular-nums flex items-center gap-2 shadow-sm">
                                                            {d}
                                                            <button onClick={() => removeManualDate(d)} className="text-red-400 hover:text-red-600"><FaTimes size={10}/></button>
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                )}

                                {/* Нотатки */}
                                <div>
                                    <label className="text-[12.5px] font-medium text-slate-600 mb-1 block">Коментар</label>
                                    <input 
                                        type="text" 
                                        value={formData.notes}
                                        onChange={(e) => setFormData({...formData, notes: e.target.value})}
                                        placeholder="Наприклад: Сімейні обставини"
                                        className="w-full h-11 px-3 rounded-lg border border-slate-300 bg-white text-[14px] text-slate-800 outline-none hover:border-slate-400/70 focus:border-indigo-500 focus:ring-[3px] focus:ring-indigo-100 transition-colors"
                                    />
                                </div>

                                <button 
                                    onClick={handleAddRecord}
                                    disabled={isSaving}
                                    className="w-full h-11 bg-indigo-600 text-white rounded-lg text-[14px] font-semibold hover:bg-indigo-700 disabled:opacity-50 transition-colors flex items-center justify-center gap-2"
                                >
                                    {isSaving ? "Обробка..." : <><FaCheck/> Зберегти</>}
                                </button>
                            </div>
                        </motion.div>
                    )}
                </AnimatePresence>
            </section>

            {/* --- ПРАВА ПАНЕЛЬ: СПИСОК (Timeline) --- */}
            <section 
                className={`${T.card} min-w-0`}
                onScroll={handleListInteraction}
                onClick={handleListInteraction}
            >
                <div className="px-5 pb-4">
                    <h2 className={`${T.h2} min-h-[58px] flex flex-wrap items-center gap-x-3`}>
                        Графік відсутності
                        <span className="text-[13px] font-normal text-slate-500">найближчі 10 днів</span>
                    </h2>

                    {loading ? (
                        <div className="space-y-4">
                            {[1,2,3].map(i => <div key={i} className="h-14 bg-slate-100 rounded-lg animate-pulse"/>)}
                        </div>
                    ) : upcomingRecords.length === 0 ? (
                        <p className="pb-3 text-[13.5px] text-slate-500">Усі в строю, відсутностей не заплановано</p>
                    ) : (
                        <div className="space-y-4">
                            {Object.keys(groupedRecords).map(dateStr => {
                                const records = groupedRecords[dateStr];
                                const label = getRelativeDateLabel(dateStr);
                                const isToday = label === "Сьогодні";

                                return (
                                    <div key={dateStr} className="relative">
                                        <div className="flex items-baseline gap-2.5 text-[13.5px]">
                                            <b className={`font-semibold ${isToday ? 'text-indigo-700' : 'text-slate-800'}`}>{label}</b>
                                            <span className="text-[12.5px] text-slate-500 tabular-nums">{dateStr.split('-').reverse().join('.')}</span>
                                        </div>

                                        <div className="mt-1 divide-y divide-slate-200/70">
                                            {records.map(rec => {
                                                const emp = employees.find(e => e.custom_id === rec.employee_custom_id);
                                                
                                                let config = { text: 'Вихідний', chip: 'bg-slate-100 text-slate-600' };
                                                if (rec.status === 'VACATION') config = { text: 'Відпустка', chip: 'bg-amber-50 text-amber-700' };
                                                if (rec.status === 'SICK_LEAVE') config = { text: 'Лікарняний', chip: 'bg-rose-50 text-rose-700' };

                                                // 4. ПРАВА НА ВИДАЛЕННЯ
                                                // Admin/Office - всі. Installer - тільки своє.
                                                const canDelete = can('timeoff', 'delete') || (isInstaller && rec.employee_custom_id === myCustomId);

                                                return (
                                                    <motion.div 
                                                        key={rec.id}
                                                        layout
                                                        initial={{ opacity: 0, x: -10 }}
                                                        animate={{ opacity: 1, x: 0 }}
                                                        className="py-3 flex justify-between items-center gap-3"
                                                    >
                                                        <div className="flex items-center gap-3 min-w-0">
                                                            <Portrait name={emp?.name} className="w-9 h-9 text-[12.5px]" />
                                                            <div className="min-w-0">
                                                                <h4 className="text-[14px] font-semibold text-slate-900 break-words">{emp?.name || 'Невідомий'}</h4>
                                                                <div className="flex flex-wrap items-center gap-2 mt-0.5">
                                                                    <span className={`text-[12px] font-medium px-1.5 py-0.5 rounded-md ${config.chip}`}>{config.text}</span>
                                                                    {rec.notes && <span className="text-[12.5px] text-slate-500 break-words">{rec.notes}</span>}
                                                                </div>
                                                            </div>
                                                        </div>
                                                        
                                                        {canDelete && (
                                                            <button 
                                                                onClick={(e) => { e.stopPropagation(); requestDelete(rec.id); }}
                                                                // 5. ВИДАЛЕННЯ: Іконка постійно видима (без opacity-0)
                                                                className="w-9 h-9 flex-shrink-0 inline-flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                                                                title="Видалити запис"
                                                            >
                                                                <FaTrash/>
                                                            </button>
                                                        )}
                                                    </motion.div>
                                                );
                                            })}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            </section>
        </div>
    );
}
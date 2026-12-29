// =====================================================================
//  K-CORE · Робочий простір (Забезпечення, Склад, Працівники)
//
//  Той самий каркас, що й в усієї CRM (ui/frame.jsx), плюс розділи:
//  на комп'ютері — вкладками під верхньою смугою, на телефоні — знизу
//  екрана, під великим пальцем.
// =====================================================================

import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { FaArrowLeft, FaBars, FaSearch, FaEllipsisH, FaTimes } from './icons';

import { useAuth } from '../AuthProvider';
import { openSearch } from '../CommandPalette';
import { homePath } from '../navigation';
import NotificationBell from '../NotificationBell';
import { useBack, useScrollMemory } from '../utils/navHistory';
import AppFrame, { HeaderIconBtn, SideNavItem } from './frame';

export { HeaderIconBtn, SideNavItem };

/* =====================================================================
 *  sections   — розділи з navigation.js (уже відфільтровані за роллю)
 *  active     — id відкритого розділу, onSelect(id) — перемкнути
 *  actions    — кнопки праворуч у шапці (пошук у розділі, «Додати…»)
 *  below      — додатковий рядок шапки (напр. пошук на телефоні)
 *  mainClass  — як прокручується вміст (за замовчуванням уся сторінка),
 *  bodyClass  — обгортка розділу (склад гортає таблиці всередині себе)
 * ===================================================================== */

const MAX_BOTTOM = 5;

export function WorkspaceShell({ title, sections, active, onSelect, actions, below, mainClass, bodyClass, scrollKey, children }) {
    const auth = useAuth();
    const [moreOpen, setMoreOpen] = useState(false);

    const current = sections.find(s => s.id === active) || sections[0];
    const { prev, back } = useBack(homePath(auth));        // на один крок — туди, звідки прийшли

    // На телефоні внизу вміщається 5 кнопок; якщо розділів більше — 4 + «Ще»
    const overflow = sections.length > MAX_BOTTOM;
    const bottom = overflow ? sections.slice(0, MAX_BOTTOM - 1) : sections;
    const rest = overflow ? sections.slice(MAX_BOTTOM - 1) : [];
    const restActive = rest.some(s => s.id === active);

    // Інший розділ, вигляд чи відкритий запис — читаємо згори, а не з місця, де зупинились раніше
    const mainRef = useRef(null);
    const place = `${active}|${scrollKey || ''}`;
    useEffect(() => { if (mainRef.current) mainRef.current.scrollTop = 0; }, [place]);
    // …а після «Назад» — саме з того місця
    useScrollMemory(mainRef);

    const select = (id) => { setMoreOpen(false); if (id !== active) onSelect(id); };

    const tabs = sections.length > 1 && (
        <nav aria-label={title} className="hidden lg:flex flex-wrap items-center gap-1 px-6 py-2 bg-white border-b border-slate-200 flex-none z-20">
            {sections.map((s, i) => (
                <React.Fragment key={s.id}>
                    {s.group && i > 0 && s.group !== sections[i - 1].group && <span aria-hidden="true" className="w-px h-5 bg-slate-200 mx-1.5" />}
                    <button type="button" onClick={() => select(s.id)} aria-current={s.id === current.id ? 'page' : undefined}
                        className={`h-[34px] px-3 rounded-lg text-[13px] inline-flex items-center gap-2 whitespace-nowrap transition-colors
                            focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-500
                            ${s.id === current.id ? 'bg-indigo-50 text-indigo-700 font-semibold' : 'text-slate-600 font-medium hover:bg-slate-50 hover:text-indigo-700'}`}>
                        <s.icon size={12.5} /> {s.label}
                    </button>
                </React.Fragment>
            ))}
        </nav>
    );

    const mobileHeader = (openMenu) => (
        <header className="lg:hidden bg-white border-b border-slate-200 flex-none z-30 pt-safe">
            <div className="px-2 min-h-[60px] py-2 short:min-h-[48px] short:py-1 flex items-center gap-1.5">
                <HeaderIconBtn icon={FaArrowLeft} label={prev ? `Назад: ${prev.name}` : 'До CRM'} onClick={back} />
                <div className="min-w-0 flex-1">
                    <div className="text-[12px] font-medium text-slate-500 leading-none mb-1">{title}</div>
                    <h1 className="text-[18px] font-bold text-slate-900 tracking-[-0.02em] leading-tight break-words">{current.title}</h1>
                </div>
                {actions}
                <span className="flex items-center">
                    <NotificationBell variant="header" />
                    <HeaderIconBtn icon={FaSearch} label="Пошук" onClick={openSearch} />
                    <HeaderIconBtn icon={FaBars} label="Меню" onClick={openMenu} />
                </span>
            </div>
        </header>
    );

    const mobileFooter = (
        <>
            {/* --- НИЖНЄ МЕНЮ (ТЕЛЕФОН / ПЛАНШЕТ) --- */}
            <nav aria-label={title} className="lg:hidden fixed bottom-0 inset-x-0 bg-white border-t border-slate-200 flex z-40 pb-safe shadow-[0_-4px_16px_rgba(20,33,67,0.05)]">
                {bottom.map(s => {
                    const on = s.id === current.id;
                    return (
                        <button key={s.id} type="button" onClick={() => select(s.id)} aria-label={s.label} aria-current={on ? 'page' : undefined}
                            className={`flex-1 min-w-0 flex flex-col items-center gap-1 pt-2.5 pb-2 short:py-2 ${on ? 'text-indigo-700' : 'text-slate-500'}`}>
                            <s.icon size={16.5} strokeWidth={on ? 2.3 : 1.9} />
                            <span className={`text-[11.5px] leading-tight text-center px-0.5 short:hidden ${on ? 'font-semibold' : 'font-medium'}`}>{s.label}</span>
                        </button>
                    );
                })}
                {overflow && (
                    <button type="button" onClick={() => setMoreOpen(true)} aria-label="Ще"
                        className={`flex-1 min-w-0 flex flex-col items-center gap-1 pt-2.5 pb-2 short:py-2 ${restActive ? 'text-indigo-700' : 'text-slate-500'}`}>
                        <FaEllipsisH size={16.5} />
                        <span className={`text-[11.5px] leading-tight short:hidden ${restActive ? 'font-semibold' : 'font-medium'}`}>Ще</span>
                    </button>
                )}
            </nav>

            {/* «Ще» — решта розділів знизу екрана */}
            <AnimatePresence>
                {moreOpen && (
                    <>
                        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                            onClick={() => setMoreOpen(false)} className="fixed inset-0 bg-[#16244266] z-50 lg:hidden" />
                        <motion.div
                            initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
                            transition={{ type: 'tween', ease: 'easeOut', duration: 0.22 }}
                            className="fixed inset-x-0 bottom-0 z-50 bg-white rounded-t-2xl shadow-2xl lg:hidden pb-safe"
                        >
                            <div className="flex items-center justify-between px-4 pt-3 pb-1">
                                <span className="text-[14px] font-semibold text-slate-600">{title}</span>
                                <HeaderIconBtn icon={FaTimes} label="Закрити" onClick={() => setMoreOpen(false)} />
                            </div>
                            <div className="px-3 pb-4 space-y-1">
                                {rest.map(s => (
                                    <SideNavItem key={s.id} icon={s.icon} label={s.label} active={s.id === current.id} onClick={() => select(s.id)} />
                                ))}
                            </div>
                        </motion.div>
                    </>
                )}
            </AnimatePresence>
        </>
    );

    return (
        <AppFrame crumb={current.label} tabs={tabs || null} mobileHeader={mobileHeader} mobileFooter={mobileFooter}>
            {/* Назва розділу й дії (комп'ютер) */}
            <div className="hidden lg:flex flex-wrap items-center gap-3 px-7 pt-5 pb-3 snug:pt-3.5 snug:pb-2.5 flex-none">
                {prev && (
                    <button type="button" onClick={back} title={`Назад: ${prev.name}`}
                        className="inline-flex items-center gap-2 h-9 px-3 rounded-lg border border-slate-300 bg-white text-[13px] font-medium text-slate-600 hover:border-indigo-300 hover:text-indigo-700 flex-shrink-0">
                        <FaArrowLeft size={11.5} /> {prev.name}
                    </button>
                )}
                <h1 className="min-w-0 mr-auto text-[27px] leading-tight font-bold text-slate-900 tracking-[-0.03em]">{current.title}</h1>
                {actions}
            </div>

            <main ref={mainRef} className={mainClass || 'flex-1 min-h-0 overflow-y-auto custom-scrollbar pb-24 lg:pb-6'}>
                {/* Панель телефона (пошук розділу) гортається разом зі сторінкою, щоб не з'їдати висоту */}
                {below}
                <AnimatePresence mode="wait">
                    <motion.div
                        key={current.id}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.14 }}
                        className={bodyClass || 'min-h-full'}
                    >
                        {children}
                    </motion.div>
                </AnimatePresence>
            </main>
        </AppFrame>
    );
}

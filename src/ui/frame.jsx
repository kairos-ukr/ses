// =====================================================================
//  K-CORE · Каркас CRM: бічне меню + верхня смуга
//
//  Один каркас для всіх сторінок. Звичайні сторінки беруть його через
//  Layout, а «Забезпечення», «Склад» і «Працівники» — через
//  WorkspaceShell (ui/shell.jsx), який додає вкладки розділів.
//
//  Комп'ютер: ліворуч меню чотирма частинами, вгорі — де я зараз,
//  пошук, сповіщення й «Створити». Телефон: шапка й висувне меню.
// =====================================================================

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { FaArrowRight, FaBars, FaChevronRight, FaExternalLinkAlt, FaMobileAlt, FaPlus, FaSearch, FaSignOutAlt, FaTimes } from './icons';

import { useAuth } from '../AuthProvider';
import { supabase } from '../supabaseClient';
import { openSearch } from '../CommandPalette';
import NotificationBell from '../NotificationBell';
import { createItems, navGroups, ROLE_LABELS } from '../navigation';
import { hasLeads } from '../utils/features';
import { pendingRegistrationsCount, REGISTRATIONS_CHANGED } from '../utils/registrations';
import { useRefresh } from './refresh';
import mark from '../logo.webp';

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || '');
const LEADS_POLL_MS = 120000;

/* ---------------------------------------------------------------------
 *  ДЕТАЛІ
 * ------------------------------------------------------------------- */

/** Пункт меню */
export const SideNavItem = ({ icon: Icon, label, active, badge = 0, onClick }) => (
    <button
        type="button"
        onClick={onClick}
        aria-current={active ? 'page' : undefined}
        className={`w-full flex items-center gap-2.5 px-2.5 min-h-[44px] lg:min-h-[35px] snug:lg:min-h-[31px] rounded-lg text-[14.5px] lg:text-[13.5px] text-left transition-colors
            focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-500
            ${active
                ? 'bg-indigo-50 text-indigo-700 font-semibold'
                : 'text-slate-600 font-medium hover:bg-slate-50 hover:text-indigo-700'}`}
    >
        <Icon size={13.5} strokeWidth={active ? 2.25 : 1.9} />
        <span className="flex-1 min-w-0 break-words">{label}</span>
        {badge > 0 && (
            <span className="min-w-[21px] px-1.5 py-0.5 rounded-md bg-indigo-100 text-indigo-700 text-[11.5px] leading-[1.35] font-semibold text-center tabular-nums">{badge}</span>
        )}
    </button>
);

/** Квадратна кнопка-іконка для шапки */
export const HeaderIconBtn = ({ icon: Icon, label, onClick }) => (
    <button
        type="button"
        onClick={onClick}
        aria-label={label}
        title={label}
        className="w-10 h-10 flex items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-indigo-700 flex-shrink-0"
    >
        <Icon size={16} />
    </button>
);

/** Перші літери імені для кружечка поруч із повним ім'ям */
export const initialsOf = (name) => String(name || '').trim().split(/\s+/).slice(0, 2).map(w => w[0] || '').join('').toUpperCase();

/** Кружечок з ініціалами — лише поруч із повним іменем */
export const Portrait = ({ name, className = 'w-8 h-8 text-[11.5px]' }) => (
    <span aria-hidden="true" className={`${className} rounded-full border border-slate-200 bg-white text-indigo-800/80 font-semibold inline-flex items-center justify-center flex-shrink-0`}>
        {initialsOf(name) || '—'}
    </span>
);

const Brand = ({ onClick, className = '' }) => (
    <button type="button" onClick={onClick} title="Оновити сторінку" aria-label="K-Core: оновити сторінку"
        className={`inline-flex items-center gap-2.5 rounded-lg hover:opacity-80 transition-opacity ${className}`}>
        <img src={mark} alt="" className="w-[30px] h-[30px] object-contain" />
        <span className="text-[21px] font-bold tracking-[-0.03em] text-slate-900">K-Core</span>
    </button>
);

/** «Створити» — що саме, вирішують доступи людини */
function CreateMenu({ auth }) {
    const navigate = useNavigate();
    const { pathname, search } = useLocation();
    const [open, setOpen] = useState(false);
    const box = useRef(null);
    const items = createItems(auth);

    useEffect(() => { setOpen(false); }, [pathname, search]);
    useEffect(() => {
        if (!open) return undefined;
        const out = (e) => { if (!box.current?.contains(e.target)) setOpen(false); };
        const esc = (e) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); box.current?.querySelector('button')?.focus(); } };
        document.addEventListener('pointerdown', out);
        document.addEventListener('keydown', esc);
        return () => { document.removeEventListener('pointerdown', out); document.removeEventListener('keydown', esc); };
    }, [open]);

    if (!items.length) return null;
    return (
        <div ref={box} className="relative">
            <button type="button" onClick={() => setOpen(v => !v)} aria-expanded={open} aria-haspopup="menu"
                className="h-9 px-3.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[13px] font-semibold inline-flex items-center gap-2 transition-colors">
                <FaPlus size={12} /> Створити
            </button>
            {open && (
                <div role="menu" className="absolute right-0 top-[calc(100%+8px)] w-[205px] p-1.5 bg-white border border-slate-200 rounded-xl shadow-xl z-50">
                    {items.map(i => (
                        <button key={i.key} type="button" role="menuitem" onClick={() => { setOpen(false); navigate(i.to); }}
                            className="w-full flex items-center gap-2.5 px-2.5 h-9 rounded-lg text-[13.5px] font-medium text-slate-600 hover:bg-slate-50 hover:text-indigo-700 text-left">
                            <i.icon size={13.5} /> {i.label}
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}

/* Дочірні сторінки: як назвати їх у рядку «де я зараз» */
const CHILD_PAGES = [
    [/^\/project\//, "Картка об'єкта"], [/^\/clients\//, 'Картка клієнта'], [/^\/offers\/new/, 'Нова пропозиція'], [/^\/offers\//, 'Пропозиція'],
    [/^\/leads\//, 'Розмова з клієнтом'], [/^\/partner-project\//, "Партнерський об'єкт"], [/^\/reports/, 'Витяг по об\'єкту'],
    [/^\/equipment/, "Обладнання на об'єкті"], [/^\/products/, 'Номенклатура'], [/^\/admin\/changes/, 'Журнал змін'],
];

/* ---------------------------------------------------------------------
 *  КАРКАС
 *  crumb        — назва відкритого розділу (вкладки) у рядку «де я зараз»
 *  tabs         — смуга вкладок під верхньою (комп'ютер)
 *  mobileHeader — своя шапка для телефона: (відкрити меню) => шапка
 *  mobileFooter — нижнє меню телефона
 * ------------------------------------------------------------------- */

export default function AppFrame({ crumb, tabs, mobileHeader, mobileFooter, children }) {
    const navigate = useNavigate();
    const { pathname } = useLocation();
    const auth = useAuth();
    const { signOut, isAdmin, employee, role } = auth;
    const [menuOpen, setMenuOpen] = useState(false);
    const refresh = useRefresh();

    // Скільки нових акаунтів чекають на підтвердження — лише для адміністраторів
    const [pending, setPending] = useState(0);
    useEffect(() => {
        if (!isAdmin) return undefined;
        let alive = true;
        const read = () => pendingRegistrationsCount().then(n => { if (alive) setPending(n); });
        read();
        window.addEventListener(REGISTRATIONS_CHANGED, read);
        return () => { alive = false; window.removeEventListener(REGISTRATIONS_CHANGED, read); };
    }, [isAdmin, pathname]);

    // Скільки заявок ще ніхто не взяв — видно з будь-якої сторінки
    const [freeLeads, setFreeLeads] = useState(0);
    const seesLeads = !!auth.can?.('leads');
    useEffect(() => {
        if (!seesLeads) return undefined;
        let alive = true;
        const read = async () => {
            if (document.hidden || !(await hasLeads())) return;
            const { count } = await supabase.from('leads').select('id', { count: 'exact', head: true })
                .in('status', ['new', 'contacted', 'measure']).is('responsible_emp_id', null);
            if (alive) setFreeLeads(count || 0);
        };
        read();
        const t = setInterval(read, LEADS_POLL_MS);
        return () => { alive = false; clearInterval(t); };
    }, [seesLeads, pathname]);

    const groups = navGroups(auth);
    const current = groups.flatMap(g => g.items).find(i => i.match(pathname)) || null;
    const child = crumb || (CHILD_PAGES.find(([re]) => re.test(pathname)) || [])[1] || null;
    const badges = { access: pending, leads: freeLeads };

    const go = useCallback((to) => { navigate(to); setMenuOpen(false); }, [navigate]);
    const logout = async () => { await signOut(); navigate('/', { replace: true }); };

    const menu = (
        <nav aria-label="Головне меню" className="flex-1 min-h-0 overflow-y-auto custom-scrollbar px-3 py-2 lg:pt-1 space-y-3 snug:lg:space-y-1.5">
            {groups.map(g => (
                <div key={g.key} className="space-y-0.5">
                    <div className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-[.08em] text-slate-500">{g.label}</div>
                    {g.items.map(i => (
                        <SideNavItem key={i.key} icon={i.icon} label={i.label} active={i === current} badge={badges[i.key]} onClick={() => go(i.to)} />
                    ))}
                </div>
            ))}
        </nav>
    );

    // Офіс і адміністратор можуть будь-коли відкрити «Монтаж» — як його бачать бригади
    const account = (
        <div className="border-t border-slate-200 px-3 pt-2 pb-2.5 space-y-1 flex-none">
            {auth.isOffice && (
                <button type="button" onClick={() => go('/m')} title="Відкрити «Монтаж», як його бачать бригади"
                    className="w-full flex items-center gap-2.5 px-2.5 min-h-[44px] lg:min-h-[35px] rounded-lg text-[14.5px] lg:text-[13.5px] font-medium text-slate-600 hover:bg-slate-50 hover:text-indigo-700 text-left">
                    <FaMobileAlt size={13.5} /> <span className="flex-1">Монтаж</span> <FaExternalLinkAlt size={11} className="text-slate-400" />
                </button>
            )}
            <div className="flex items-center gap-2 lg:gap-1.5 pl-1.5 lg:pl-1">
                <Portrait name={employee?.name} className="w-8 h-8 lg:w-7 lg:h-7 text-[11.5px] lg:text-[10.5px]" />
                <span className="min-w-0 flex-1 leading-tight">
                    <span className="block text-[13px] lg:text-[12px] lg:tracking-[-0.01em] font-semibold text-slate-800 break-words">{employee?.name || '—'}</span>
                    <span className="block text-[12px] lg:text-[11.5px] text-slate-500">{ROLE_LABELS[role] || ''}</span>
                </span>
                <button type="button" onClick={logout} title="Вийти" aria-label="Вийти"
                    className="w-9 h-9 lg:w-7 lg:h-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors flex-shrink-0">
                    <FaSignOutAlt size={13} />
                </button>
            </div>
        </div>
    );

    return (
        <div className="flex h-[100dvh] w-full app-bg overflow-hidden text-slate-800">

            {/* --- МЕНЮ (КОМП'ЮТЕР) --- */}
            <aside className="hidden lg:flex flex-col w-[208px] bg-white border-r border-slate-200 h-full flex-shrink-0 z-20">
                <div className="px-[22px] flex items-center min-h-[61px] snug:min-h-[52px] flex-none"><Brand onClick={refresh} /></div>
                {menu}
                {account}
            </aside>

            {/* --- МЕНЮ (ТЕЛЕФОН) --- */}
            <AnimatePresence>
                {menuOpen && (
                    <>
                        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                            onClick={() => setMenuOpen(false)} className="fixed inset-0 bg-[#16244266] z-40 lg:hidden" />
                        <motion.div
                            initial={{ x: '-100%' }} animate={{ x: 0 }} exit={{ x: '-100%' }}
                            transition={{ type: 'tween', ease: 'easeOut', duration: 0.22 }}
                            className="fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] bg-white shadow-2xl flex flex-col lg:hidden will-change-transform pt-safe"
                        >
                            <div className="pl-5 pr-2 flex justify-between items-center border-b border-slate-200 min-h-[58px] flex-none">
                                <Brand onClick={refresh} />
                                <HeaderIconBtn icon={FaTimes} label="Закрити меню" onClick={() => setMenuOpen(false)} />
                            </div>
                            {menu}
                            <div className="pb-safe">{account}</div>
                        </motion.div>
                    </>
                )}
            </AnimatePresence>

            {/* --- ОСНОВНА ЧАСТИНА --- */}
            <div className="flex-1 flex flex-col min-w-0 h-full relative">

                {/* Верхня смуга (комп'ютер) */}
                <header className="hidden lg:flex items-center gap-4 min-h-[61px] snug:min-h-[52px] px-7 bg-white border-b border-slate-200 flex-none z-30">
                    <nav aria-label="Де я зараз" className="flex items-center gap-1.5 text-[13px] min-w-0 mr-auto">
                        {current && (child
                            ? <Link to={current.to} className="text-slate-500 hover:text-indigo-700 whitespace-nowrap">{current.label}</Link>
                            : <span className="text-slate-500 whitespace-nowrap">{current.label}</span>)}
                        {child && <><FaChevronRight size={11} className="text-slate-400" /><span className="font-medium text-slate-900 whitespace-nowrap">{child}</span></>}
                    </nav>
                    <button type="button" onClick={openSearch}
                        className="w-[215px] h-9 px-3 rounded-[10px] bg-canvas border border-slate-100 hover:border-slate-300 text-[13px] text-slate-500 inline-flex items-center gap-2.5 transition-colors">
                        <FaSearch size={12.5} /> <span className="flex-1 text-left">Пошук</span>
                        <kbd className="text-[11px] font-sans text-slate-500">{isMac ? '⌘ K' : 'Ctrl K'}</kbd>
                    </button>
                    <NotificationBell variant="top" />
                    <CreateMenu auth={auth} />
                </header>

                {/* Шапка (телефон) */}
                {mobileHeader ? mobileHeader(() => setMenuOpen(true)) : (
                    <header className="lg:hidden flex items-center gap-1 px-2 bg-white border-b border-slate-200 flex-none z-30 min-h-[56px] pt-safe">
                        <HeaderIconBtn icon={FaBars} label="Меню" onClick={() => setMenuOpen(true)} />
                        <Brand onClick={refresh} className="h-10" />
                        <span className="ml-auto flex items-center">
                            {auth.isOffice && <HeaderIconBtn icon={FaMobileAlt} label="Перейти в «Монтаж»" onClick={() => navigate('/m')} />}
                            <NotificationBell variant="header" />
                            <HeaderIconBtn icon={FaSearch} label="Пошук" onClick={openSearch} />
                        </span>
                    </header>
                )}

                {tabs}
                {children}
            </div>

            {mobileFooter}
        </div>
    );
}

/** Рядок «перейти далі» внизу картки */
export const CardLink = ({ to, children, icon: Icon = FaArrowRight, className = '' }) => (
    <Link to={to} className={`inline-flex items-center gap-1.5 text-[13px] font-medium text-indigo-600 hover:text-indigo-700 hover:underline underline-offset-[3px] ${className}`}>
        {children} <Icon size={11.5} />
    </Link>
);

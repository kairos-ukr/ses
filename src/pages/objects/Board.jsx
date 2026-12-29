// =====================================================================
//  K-CORE · Об'єкти → воронка
//
//  Етапи — в один ряд, стрічка посувається вбік: колонки мають сталу
//  ширину, тож усі етапи не мусять уміщатись на екрані. На телефоні й
//  планшеті над стрічкою є ряд етапів — дотик одразу показує потрібний.
//  Пошук: стрічка сама під'їжджає до знайденого об'єкта й обводить його.
//  На картці одне речення про час: скільки стоїть на етапі, а якщо
//  давно ніхто нічого не робив — скільки без руху.
//  Довго без руху й призупинені — внизу, згорнуті.
// =====================================================================

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { FaChevronDown, FaChevronLeft, FaChevronRight, FaClock, FaHardHat, FaUniversity, FaUserTie } from '../../ui/icons';

import { Dots, Bar, Chip, Tip } from '../../ui';
import { stageColor } from '../../ui/StagePath';
import { FIRST_AGREED_STAGE, getStageGroup, normalizeGroupKey } from '../../domain/stages';
import { DEFAULT_CURRENCY, formatMoney, getCompany, getObjectStatus } from '../../domain/objects';
import { STALE_DAYS, ageTone, costOf, debtOf, isReceivable, kw, paidOf, stageIndex, stationShort } from '../../domain/pipeline';

const LIMIT = 20;
/** КП без рішення довше за це — питаємо, чи угода ще жива */
const LOST_HINT_DAYS = 60;
const PRESALE = ['tech_review', 'project', 'proposal'];

export const objectTitle = (o) => o.name || o.client?.company_name || o.client?.name || `Об'єкт ${o.custom_id}`;
const day = (ts) => (ts ? new Date(ts).toLocaleDateString('uk-UA') : '—');

export const ageText = (o, act) => (act
    ? `На етапі «${getStageGroup(o.workflow_stage)?.label || '—'}» з ${day(act.stageEnteredAt)}. Остання дія — ${day(act.lastActivityAt)}.` : null);

function Card({ o, act, ready, owner, brigadier, onOpen, onLost, found, showStatus }) {
    const stage = normalizeGroupKey(o.workflow_stage);
    const cur = o.currency || DEFAULT_CURRENCY;
    const cost = costOf(o), paid = paidOf(o);
    const debt = isReceivable(o) ? debtOf(o) : 0;
    const paused = o.status === 'on_hold';
    const idle = act?.idleDays ?? null, days = act?.stageDays ?? null;
    const stale = !paused && idle != null && idle > STALE_DAYS;
    const tone = stale ? ageTone(idle) : 'neutral';
    const noCost = !cost && !o.no_cost && !o._moneyHidden && stageIndex(stage) >= stageIndex(FIRST_AGREED_STAGE);
    const askLost = onLost && PRESALE.includes(stage) && !paused && days != null && days > LOST_HINT_DAYS;
    const place = [o.client?.populated_place, kw(o.capacity_kw), stationShort(o.station_type)].filter(Boolean).join(' · ');

    return (
        <article role="link" tabIndex={0} data-obj={o.custom_id} onClick={e => onOpen(o, e)} onAuxClick={e => { if (e.button === 1) onOpen(o, { ctrlKey: true }); }}
            onKeyDown={e => { if (e.key === 'Enter' && e.target === e.currentTarget) onOpen(o, e); }}
            className={`group block bg-white rounded-[11px] border cursor-pointer transition-[box-shadow,border-color] focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-500 ${found
                ? 'border-indigo-500 ring-[3px] ring-indigo-200 shadow-md'
                : 'border-slate-200 shadow-[0_1px_2px_rgba(35,48,79,.05)] hover:shadow-md hover:border-indigo-200'}`}>
            <div className="px-3 pt-3 pb-2.5 space-y-2.5">
                <div>
                    <div className="flex flex-wrap items-baseline justify-between gap-x-2 text-[12px] text-slate-500"><span className="font-medium text-slate-600 tabular-nums">СЕС-{o.custom_id}</span>{getCompany(o.working_company)?.short}</div>
                    <h3 className="mt-1 text-[14.5px] font-bold tracking-[-0.01em] text-slate-900 leading-snug break-words group-hover:text-indigo-700">{objectTitle(o)}</h3>
                    {place && <div className="mt-0.5 text-[12.5px] text-slate-500 leading-snug break-words"><Dots text={place} /></div>}
                </div>

                {(paused || debt > 0 || stale || showStatus) && (
                    <div className="flex flex-wrap gap-1.5">
                        {showStatus && !paused && <Chip tone={getObjectStatus(o.status).tone}>{getObjectStatus(o.status).label.toLowerCase()}</Chip>}
                        {stale && <Tip text={ageText(o, act)}><Chip tone={tone} icon={FaClock}>без руху {idle} дн</Chip></Tip>}
                        {paused && <Chip tone="warn">на паузі</Chip>}
                        {debt > 0 && <Chip tone="danger">борг {formatMoney(debt, cur)}</Chip>}
                    </div>
                )}

                {(cost > 0 || noCost || o.bank === 'Так') && (
                    <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 text-[12.5px]">
                        {cost > 0 ? (
                            <span className="tabular-nums text-slate-600"><b className="text-[15px] font-bold tracking-[-0.02em] text-slate-900">{formatMoney(cost, cur)}</b>{paid > 0 && ` сплачено ${Math.min(100, Math.round((paid / cost) * 100))}%`}</span>
                        ) : noCost ? <span className="font-medium text-amber-700">вартість не вказана</span> : <span />}
                        {o.bank === 'Так' && <span className="inline-flex items-center gap-1 text-slate-600"><FaUniversity size={10} className="text-slate-400" />{o.bank_name || 'банк'}</span>}
                    </div>
                )}

                {ready != null && (
                    <div className="flex items-center gap-2 text-[12.5px] text-slate-600">
                        <span>Матеріали</span>
                        <Bar className="flex-1" segments={[{ pct: ready, tone: ready >= 100 ? 'ok' : ready >= 50 ? 'info' : 'warn' }]} />
                        <b className="font-semibold tabular-nums text-slate-800">{ready}%</b>
                    </div>
                )}


                <div className="pt-2 border-t border-slate-200/70 flex items-end justify-between gap-2 text-[12.5px] leading-snug">
                    <span className="min-w-0 space-y-0.5 text-slate-600">
                        <span className={`flex items-start gap-1.5 break-words ${owner ? '' : 'text-amber-700 font-medium'}`}><FaUserTie size={10} className="mt-[3px] text-slate-400 flex-shrink-0" />{owner?.name || 'без менеджера'}</span>
                        {brigadier && <span className="flex items-start gap-1.5 break-words"><FaHardHat size={10} className="mt-[3px] text-slate-400 flex-shrink-0" />{brigadier.name}</span>}
                    </span>
                    <Tip text={ageText(o, act)}>
                        <span className="whitespace-nowrap tabular-nums text-slate-500">{days == null ? 'новий' : `${days} дн`}</span>
                    </Tip>
                </div>
            </div>
            {askLost && (
                <div className="px-3 py-1.5 border-t border-slate-200/80 flex items-center justify-between gap-2 text-[12.5px] text-slate-600">
                    <span>Рішення немає {days} дн</span>
                    <button type="button" onClick={e => { e.stopPropagation(); onLost(o); }} className="min-h-[32px] px-2 -mr-2 rounded-lg font-semibold text-rose-700 hover:bg-rose-50 whitespace-nowrap">Втрачено?</button>
                </div>
            )}
        </article>
    );
}

/** Об'єкти одного етапу: живі, «показати ще», сплячі згорнуті. Під час пошуку знайдене не ховаємо */
function Items({ col, card, searching, foundId }) {
    const [limit, setLimit] = useState(LIMIT);
    const [sleeping, setSleeping] = useState(false);
    const upTo = Math.max(limit, col.live.findIndex(o => o.custom_id === foundId) + 1);
    const open = sleeping || searching;
    const more = 'w-full min-h-[40px] px-3 rounded-[9px] text-[13px] font-medium text-slate-600 hover:bg-white transition-colors flex items-center justify-between gap-2';
    return (
        <div className="space-y-2">
            {col.live.length > 0 && <div className="space-y-2">{col.live.slice(0, upTo).map(card)}</div>}
            {col.live.length > upTo && <button type="button" onClick={() => setLimit(upTo + LIMIT)} className={more}>Показати ще {col.live.length - upTo}</button>}
            {col.sleeping.length > 0 && (
                <>
                    <button type="button" onClick={() => setSleeping(v => !v)} aria-expanded={open} disabled={searching} className={more}>
                        <span>Давно без руху й на паузі <span className="text-slate-500 tabular-nums">{col.sleeping.length}</span></span>
                        <FaChevronDown size={10} className={`text-slate-500 transition-transform ${open ? 'rotate-180' : ''}`} />
                    </button>
                    {open && <div className="space-y-2">{col.sleeping.map(card)}</div>}
                </>
            )}
            {col.items.length === 0 && <div className="py-5 text-center text-[13px] text-slate-500">порожньо</div>}
        </div>
    );
}

const sameList = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
const smooth = () => (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth');

/**
 * stage / onStage — етап, на якому зупинились (в адресі: «Назад» повертає на нього).
 * find — { id, tick, pin } знайдений об'єкт; pin — ще й підняти воронку на весь екран.
 */
export default function Board({ columns, activity, readiness, ownerOf, brigadierOf, onOpen, onLost, stage, onStage, searching = false, showStatus = false, find }) {
    const root = useRef(null), rail = useRef(null), strip = useRef(null);
    const [seen, setSeen] = useState([]);                       // етапи, які зараз на екрані
    const [edge, setEdge] = useState({ left: false, right: false });
    const [pinned, setPinned] = useState(false);                // шапку сторінки прокручено — гортаються самі колонки
    const [height, setHeight] = useState(null);

    const live = useRef({});
    live.current = { stage, onStage, searching };
    const idle = useRef(0);

    const lane = (key) => [...(rail.current?.children || [])].find(el => el.dataset.lane === key);

    const measure = useCallback(() => {
        const box = rail.current;
        if (!box) return [];
        const b = box.getBoundingClientRect();
        const keys = [...box.children].filter(el => {
            const r = el.getBoundingClientRect();
            return Math.min(r.right, b.right) - Math.max(r.left, b.left) >= r.width * 0.6;
        }).map(el => el.dataset.lane);
        setSeen(p => (sameList(p, keys) ? p : keys));
        const left = box.scrollLeft > 4, right = box.scrollLeft < box.scrollWidth - box.clientWidth - 4;
        setEdge(p => (p.left === left && p.right === right ? p : { left, right }));
        return keys;
    }, []);

    /** Підвести етап: на телефоні — посередині, на ширшому екрані — до лівого краю */
    const goTo = useCallback((key, { center = false, behavior = smooth() } = {}) => {
        const box = rail.current, el = lane(key);
        if (!box || !el) return;
        const mid = center || el.offsetWidth > box.clientWidth * 0.6;
        box.scrollTo({ left: mid ? el.offsetLeft - (box.clientWidth - el.offsetWidth) / 2 : el.offsetLeft, behavior });
    }, []);

    // Зупинились — запам'ятовуємо етап. Пошук возить стрічку сам, його не запам'ятовуємо
    const onScroll = () => {
        const keys = measure();
        clearTimeout(idle.current);
        idle.current = setTimeout(() => {
            const { stage: was, onStage: save, searching: busy } = live.current;
            const now = rail.current?.scrollLeft > 4 ? keys[0] : null;
            if (!busy && (now || null) !== (was || null)) save(now || null);
        }, 200);
    };
    useEffect(() => () => clearTimeout(idle.current), []);

    // Відкрили сторінку або стерли пошук — туди, де були
    useLayoutEffect(() => {
        if (searching) return;
        if (live.current.stage) goTo(live.current.stage, { behavior: 'auto' });
        else if (rail.current) rail.current.scrollLeft = 0;
    }, [searching, goTo]);

    useLayoutEffect(() => { measure(); }, [columns, measure]);

    // До 1024px воронка заввишки з екран: спершу прокручується шапка сторінки, далі — колонка
    useEffect(() => {
        const main = root.current?.closest('main');
        if (!main) return undefined;
        const check = () => {
            if (!root.current) return;
            setHeight(main.clientHeight);
            setPinned(root.current.getBoundingClientRect().top <= main.getBoundingClientRect().top + 2);
            measure();
        };
        check();
        main.addEventListener('scroll', check, { passive: true });
        const size = new ResizeObserver(check);
        size.observe(main);
        return () => { main.removeEventListener('scroll', check); size.disconnect(); };
    }, [measure]);

    // Ряд етапів сам показує той, на якому стоїмо
    useEffect(() => {
        const box = strip.current;
        const el = box && [...box.children].find(x => x.dataset.key === seen[0]);
        if (!el) return;
        if (el.offsetLeft < box.scrollLeft || el.offsetLeft + el.offsetWidth > box.scrollLeft + box.clientWidth) {
            box.scrollTo({ left: el.offsetLeft - (box.clientWidth - el.offsetWidth) / 2, behavior: smooth() });
        }
    }, [seen]);

    // Знайдений об'єкт — одразу перед очима
    const { id: foundId = null, tick = 0, pin = false } = find || {};
    useEffect(() => {
        if (foundId == null) return undefined;
        const raf = requestAnimationFrame(() => {
            const el = rail.current?.querySelector(`[data-obj="${foundId}"]`);
            if (!el) return;
            const list = el.closest('[data-list]');
            goTo(el.closest('[data-lane]').dataset.lane, { center: true });
            list.scrollTo({ top: list.scrollTop + el.getBoundingClientRect().top - list.getBoundingClientRect().top - 8, behavior: smooth() });
            const main = pin && root.current.closest('main');
            if (main) main.scrollTo({ top: main.scrollTop + root.current.getBoundingClientRect().top - main.getBoundingClientRect().top, behavior: smooth() });
        });
        return () => cancelAnimationFrame(raf);
    }, [foundId, tick, pin, columns, goTo]);

    const card = (o) => <Card key={o.custom_id} o={o} act={activity[o.custom_id]} ready={readiness[o.custom_id]} owner={ownerOf(o)} brigadier={brigadierOf(o)} onOpen={onOpen} onLost={onLost} found={o.custom_id === foundId} showStatus={showStatus} />;
    const slide = (dir) => rail.current?.scrollBy({ left: dir * rail.current.clientWidth * 0.8, behavior: smooth() });
    const arrow = 'hidden sm:grid absolute top-1/2 z-10 w-10 h-10 place-items-center rounded-full bg-white border border-slate-200 shadow-md text-slate-700 hover:text-indigo-700 hover:border-indigo-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-500';

    return (
        <div ref={root} style={{ '--board': height ? `${height}px` : '80vh' }} className="relative h-[var(--board)] lg:h-full flex flex-col gap-2.5 pt-2.5 pb-3 lg:p-0">
            {/* Телефон і планшет: усі етапи в один ряд */}
            <div ref={strip} role="group" aria-label="Етапи" className="lg:hidden relative flex-none flex gap-1.5 overflow-x-auto no-scrollbar -mx-3 px-3 sm:mx-0 sm:px-0">
                {columns.map(c => {
                    const on = seen.includes(c.group.key);
                    return (
                        <button key={c.group.key} type="button" data-key={c.group.key} aria-pressed={on} onClick={() => goTo(c.group.key)}
                            className={`flex-none h-10 px-3 inline-flex items-center gap-2 rounded-[9px] border text-[13.5px] whitespace-nowrap transition-colors ${on ? 'bg-white border-slate-300 text-slate-900 font-semibold' : 'border-transparent text-slate-600 font-medium'}`}>
                            <span aria-hidden="true" className="w-2 h-2 rounded-full" style={{ backgroundColor: stageColor(c.group.key) }} />
                            {c.group.label}<span className="tabular-nums text-slate-500">{c.items.length}</span>
                        </button>
                    );
                })}
            </div>

            <div ref={rail} onScroll={onScroll} className="relative flex-1 min-h-0 flex gap-2.5 overflow-x-auto overscroll-x-contain custom-scrollbar pb-1 snap-x snap-mandatory sm:snap-none -mx-3 px-3 sm:mx-0 sm:px-0">
                {columns.map(c => (
                    <section key={c.group.key} data-lane={c.group.key} aria-label={c.group.label}
                        className={`${c.items.length ? 'w-[82vw] max-w-[320px] sm:w-[284px] 2xl:w-auto 2xl:basis-[284px] 2xl:grow 2xl:max-w-[340px]' : 'w-[164px]'} flex-shrink-0 snap-center flex flex-col min-h-0 bg-canvas-lane rounded-[13px] overflow-hidden`}>
                        <span aria-hidden="true" className="h-[3px] flex-none" style={{ backgroundColor: stageColor(c.group.key) }} />
                        <header className="px-3 pt-2.5 pb-2 flex-none">
                            <h2 className="flex items-center justify-between gap-2 text-[14.5px] font-bold tracking-[-0.01em] text-slate-900">
                                <span className="break-words">{c.group.label}</span><span className="min-w-[24px] h-6 px-1.5 rounded-[7px] bg-white grid place-items-center text-[12.5px] font-semibold tabular-nums" style={{ color: stageColor(c.group.key) }}>{c.items.length}</span>
                            </h2>
                            {c.items.length > 0 && (
                                <Tip text={c.med != null ? `Половина об'єктів стоїть на цьому етапі довше ніж ${c.med} дн.` : null}>
                                    <span className="text-[12.5px] text-slate-600 tabular-nums">{Math.round(c.kw).toLocaleString('uk-UA')} кВт</span>
                                </Tip>
                            )}
                        </header>
                        <div data-list className={`flex-1 min-h-0 custom-scrollbar px-2 pt-1 pb-2 ${pinned ? 'overflow-y-auto' : 'overflow-y-hidden lg:overflow-y-auto'}`}>
                            <Items col={c} card={card} searching={searching} foundId={foundId} />
                        </div>
                    </section>
                ))}
            </div>

            {edge.left && <button type="button" onClick={() => slide(-1)} aria-label="Попередні етапи" className={`${arrow} -left-5`}><FaChevronLeft size={14} /></button>}
            {edge.right && <button type="button" onClick={() => slide(1)} aria-label="Наступні етапи" className={`${arrow} -right-5`}><FaChevronRight size={14} /></button>}
        </div>
    );
}

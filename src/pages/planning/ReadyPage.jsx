// =====================================================================
//  K-CORE · Планування → «Готовність»
//
//  Список менеджера: кожен об'єкт між погодженням і завершенням треба
//  довести до ясності — чи все є і коли можна їхати. Зверху те, де виїзд
//  уже сьогодні-завтра, а ясності немає. Далі групи: з'ясувати →
//  підтвердити → можна їхати → чекаємо клієнта (domain/ready).
//  Типово — мої об'єкти; якщо своїх немає — усі.
// =====================================================================

import React, { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { FaChevronDown, FaClipboardCheck, FaExclamationTriangle, FaCalendarPlus, FaBoxes, FaHardHat, FaCheck, FaTruck, FaUserTie } from '../../ui/icons';

import { useAuth } from '../../AuthProvider';
import { Dots, T, pill, Btn, Chip, EmptyState, SearchInput, Skeleton, useToast, humanError } from '../../ui';
import { READY_GROUPS, compareReady } from '../../domain/ready';
import { tripLabel } from '../../domain/supply';
import { getStageGroupLabel } from '../../domain/stages';
import CallLink from '../../ui/CallLink';
import { LoadError, objWord } from '../supply/parts';
import ReadyAnswer, { ReadyChip } from './ReadyAnswer';

const Mark = ({ ok, children }) => (
    <span className={`inline-flex items-center gap-1.5 text-[13px] ${ok ? 'text-emerald-700' : 'text-rose-700'}`}>
        {ok ? <FaCheck size={10} className="flex-shrink-0" /> : <FaExclamationTriangle size={11} className="flex-shrink-0" />}{children}
    </span>
);

export default function ReadyPage({ rows, supply, loading, error, reload, enabled, save }) {
    const auth = useAuth();
    const { can, employee, isAdmin } = auth;
    const toast = useToast();
    const navigate = useNavigate();
    const myId = Number(employee?.custom_id) || null;
    // Чиї об'єкти й пошук — в адресі: після «Назад» список той самий
    const [params, setParams] = useSearchParams();
    const m = params.get('m');
    const who = m === 'all' || m === 'none' ? m : Number(m) || null;     // null — вибрати самому
    const q = params.get('q') || '';
    const patch = (changes) => setParams(prev => {
        const p = new URLSearchParams(prev);
        Object.entries(changes).forEach(([k, v]) => { if (v) p.set(k, String(v)); else p.delete(k); });
        return p;
    }, { replace: true });
    const setQ = (v) => patch({ q: v });
    const [open, setOpen] = useState(null);
    const [busy, setBusy] = useState(null);
    const canAnswer = enabled && can('objects', 'edit');

    const managers = useMemo(() => {
        const m = new Map();
        rows.forEach(({ o }) => { const k = o.managerId || 'none'; if (!m.has(k)) m.set(k, { id: k, name: o.manager || 'Без менеджера', n: 0 }); m.get(k).n += 1; });
        return [...m.values()].sort((a, b) => Number(b.id === myId) - Number(a.id === myId) || Number(a.id === 'none') - Number(b.id === 'none') || b.n - a.n);
    }, [rows, myId]);
    const picked = who ?? (managers.some(m => m.id === myId) ? myId : 'all');

    const list = useMemo(() => {
        const t = q.trim().toLowerCase().replace(/^сес-?\s*/, '');
        return rows.filter(({ o }) => (t
            ? [o.name, String(o.id), o.client, o.clientName, o.place].some(x => String(x || '').toLowerCase().includes(t))
            : picked === 'all' || (o.managerId || 'none') === picked)).sort(compareReady);
    }, [rows, picked, q]);

    if (error && !supply) return <LoadError error={error} onRetry={reload} />;
    if (loading) return <div className={T.card}><Skeleton rows={8} /></div>;

    const soon = list.filter(x => x.r.soon);
    const groups = [
        { key: 'soon', label: 'Скоро їдуть, а ясності немає', tone: 'danger', rows: soon },
        ...READY_GROUPS.map(g => ({ ...g, rows: list.filter(x => x.r.key === g.key && !x.r.soon) })),
    ].filter(g => g.rows.length);

    const confirm = async (o) => {
        setBusy(o.id);
        try { await save(o.id, { state: 'ready', from_date: null, note: '' }); toast(`${o.name}: можна їхати`, 'success'); }
        catch (e) { toast(humanError(e), 'error'); } finally { setBusy(null); }
    };

    const person = (id) => managers.find(m => m.id === Number(id))?.name || supply.people?.get(Number(id)) || null;

    return (
        <div className="space-y-3">
            <div className="flex flex-col gap-2.5 md:flex-row md:items-center">
                {/* Телефон: один вибір замість трьох рядків кнопок */}
                <select className={`${T.select} md:hidden`} aria-label="Чиї об'єкти" value={String(picked)}
                    onChange={e => { const v = e.target.value; patch({ m: v, q: null }); }}>
                    {[...managers, { id: 'all', name: 'Усі об\'єкти', n: rows.length }].map(m => <option key={m.id} value={m.id}>{m.id === myId ? 'Мої об\'єкти' : m.name} · {m.n}</option>)}
                </select>
                <div className="hidden md:flex flex-wrap gap-1.5 flex-1 min-w-0" role="group" aria-label="Чиї об'єкти">
                    {[...managers, { id: 'all', name: 'Усі', n: rows.length }].map(m => {
                        const on = picked === m.id && !q.trim();
                        return (
                            <button key={m.id} type="button" aria-pressed={on} onClick={() => { patch({ m: m.id, q: null }); }}
                                className={pill(on, 'h-10 px-3 text-[13px]')}>
                                {m.id === myId ? 'Мої' : m.name} <span className={`tabular-nums ${on ? '' : 'text-slate-500'}`}>{m.n}</span>
                            </button>
                        );
                    })}
                </div>
                <SearchInput value={q} onChange={setQ} placeholder="Пошук об'єкта…" className="md:w-64 flex-shrink-0" />
            </div>

            {enabled === false && isAdmin && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[13px] text-amber-900">
                    Відповіді менеджерів запрацюють після оновлення бази. Поки готовність видно лише за специфікацією й матеріалами.
                </div>
            )}

            {groups.length === 0 && <div className={T.card}><EmptyState icon={FaClipboardCheck} title={q ? 'Нічого не знайдено' : "Об'єктів до виїзду немає"} hint={q ? 'Спробуйте номер або місто.' : "Тут з'являються об'єкти після погодження і до завершення."} /></div>}

            {groups.map(g => (
                <section key={g.key} className={`${T.card} overflow-hidden ${g.key === 'soon' ? 'border-rose-200' : ''}`}>
                    <header className={`px-5 py-3 border-b flex flex-wrap items-baseline gap-x-2.5 ${g.key === 'soon' ? 'bg-rose-50 border-rose-200/70' : 'bg-[#f9faff] border-slate-200'}`}>
                        <h2 className={`text-[14.5px] font-semibold ${g.key === 'soon' ? 'text-rose-700' : 'text-slate-900'}`}>{g.label}</h2>
                        <span className="text-[13px] text-slate-500 tabular-nums">{g.rows.length} {objWord(g.rows.length)}</span>
                    </header>
                    <ul className="divide-y divide-slate-200/70">
                        {g.rows.map(({ o, r, mark }) => {
                            const isOpen = open === o.id;
                            const by = mark && person(mark.updated_by);
                            return (
                                <li key={o.id} className={isOpen ? 'bg-slate-50/60' : ''}>
                                    <div className="px-4 sm:px-5 py-3.5 grid gap-x-5 gap-y-2.5 md:grid-cols-2 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_470px] xl:items-center">
                                        <div className="min-w-0">
                                            <button type="button" onClick={() => navigate(`/project/${o.id}`)} className="text-left py-1 -my-1 min-h-[32px] text-[15px] font-semibold text-slate-900 hover:text-indigo-700 leading-snug break-words">{o.name}</button>
                                            <div className="text-[13px] text-slate-500 break-words">
                                                <Dots items={[`СЕС-${o.id}`, o.place, o.stage && getStageGroupLabel(o.stage), picked === 'all' || q ? (o.manager || 'без менеджера') : null]} />
                                            </div>
                                            {o.visit && <div className="mt-1.5"><Chip tone="accent" icon={FaTruck}>у графіку {tripLabel(o.visit.date, supply.today)}</Chip></div>}
                                        </div>
                                        <div className="min-w-0 space-y-1">
                                            {(mark || r.key === 'go') && <ReadyChip r={r} />}
                                            <div><Mark ok={r.materials.ok}>Матеріали: {r.materials.text}</Mark></div>
                                            {r.note && <div className="text-[13px] text-slate-700 break-words">«{r.note}»</div>}
                                            {by && <div className="text-[12.5px] text-slate-500 inline-flex items-center gap-1.5"><FaUserTie size={10} /> {by}, {new Date(mark.updated_at).toLocaleDateString('uk-UA', { day: 'numeric', month: 'short' })}</div>}
                                        </div>
                                        <div className="flex flex-wrap items-center gap-2 md:col-span-2 xl:col-span-1 xl:justify-end">
                                            {canAnswer && r.key === 'confirm' && <Btn variant="accent" icon={FaCheck} disabled={busy === o.id} onClick={() => confirm(o)}>Можна їхати</Btn>}
                                            {r.key === 'go' && !o.visit && can('schedule', 'edit') && <Btn variant="accent" icon={FaCalendarPlus} onClick={() => navigate(`/planning?tab=schedule${r.from && r.from > supply.today ? `&d=${r.from}` : ''}&add=${o.id}`)}>У графік</Btn>}
                                            {!r.materials.ok && can('provisioning') && <Btn icon={FaBoxes} onClick={() => navigate(`/provisioning?obj=${o.id}${r.materials.missing === 'spec' && can('provisioning', 'edit') ? '&do=spec' : ''}`)}>{r.materials.missing === 'spec' ? 'Комплектація' : 'Матеріали'}</Btn>}
                                            <CallLink phone={o.phone} who="Клієнт" name={o.clientName || o.client} />
                                            {canAnswer && (
                                                <Btn variant={isOpen ? 'soft' : 'outline'} aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : o.id)}>
                                                    {mark ? 'Змінити' : 'Відповісти'} <FaChevronDown size={9} className={`transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                                                </Btn>
                                            )}
                                        </div>
                                    </div>
                                    {isOpen && canAnswer && (
                                        <div className="px-4 pb-4"><div className={`${T.card} p-3.5`}>
                                            <ReadyAnswer mark={mark} today={supply.today} onSave={(p) => save(o.id, p)} onDone={() => setOpen(null)} />
                                        </div></div>
                                    )}
                                </li>
                            );
                        })}
                    </ul>
                </section>
            ))}
            {picked === 'none' && !q && <p className="text-[13px] text-slate-500 inline-flex items-center gap-1.5"><FaHardHat size={11} /> Менеджера призначають у картці об'єкта, кнопка «Редагувати».</p>}
        </div>
    );
}

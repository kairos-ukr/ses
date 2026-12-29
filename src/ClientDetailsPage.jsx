// =====================================================================
//  K-CORE · Картка клієнта
//
//  Угорі — хто це, як зв'язатись і що можна зробити (подзвонити,
//  створити КП, змінити дані). Нижче — його об'єкти, гроші, резерви й
//  продажі (ClientDeals). Якщо номер телефону записано ще на когось,
//  зверху видно на кого, і картки можна об'єднати (SameNumber).
// =====================================================================

import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { FaArrowLeft, FaChevronRight, FaEdit, FaFileInvoiceDollar, FaHandshake } from './ui/icons';

import { supabase } from './supabaseClient';
import Layout from './Layout';
import { Dots, T, Btn, Chip, Skeleton, Linkify, useToast, humanError } from './ui';
import CallLink from './ui/CallLink';
import StagePath from './ui/StagePath';
import { getObjectStatus, isObjectActive, PAYMENT_STATUSES, canSeeMoney } from './domain/objects';
import { getStageGroupLabel } from './domain/stages';
import { clientPlace, clientTitle } from './domain/clients';
import { kw } from './domain/pipeline';
import { useAuth } from './AuthProvider';
import ClientDeals from './pages/ClientDeals';
import ClientForm from './pages/clients/ClientForm';
import SameNumber from './pages/clients/SameNumber';

const day = (d) => (d ? new Date(`${String(d).slice(0, 10)}T12:00:00`).toLocaleDateString('uk-UA', { day: 'numeric', month: 'long', year: 'numeric' }) : '');

export default function ClientDetailsPage() {
  const auth = useAuth();
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();

  const [client, setClient] = useState(null);
  const [objects, setObjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);

  const load = useCallback(async () => {
    try {
      const { data: c, error } = await supabase.from('clients').select('*').eq('custom_id', id).maybeSingle();
      if (error) throw error;
      if (!c) { toast('Клієнта не знайдено', 'error'); navigate('/clients', { replace: true }); return; }
      const { data: objs, error: e2 } = await supabase.from('installations')
        .select('custom_id, name, status, workflow_stage, capacity_kw, payment_status, responsible_emp_id, currency, exchange_rate, created_at')
        .eq('client_id', c.custom_id).order('created_at', { ascending: false });
      if (e2) throw e2;
      setClient(c);
      setObjects(objs || []);
    } catch (e) {
      toast(humanError(e), 'error');
      navigate('/clients');
    } finally {
      setLoading(false);
    }
  }, [id, navigate, toast]);

  useEffect(() => { setLoading(true); load(); }, [load]);

  if (loading) return <Layout><div className="p-3 sm:p-6 max-w-[1200px] mx-auto"><div className={T.card}><Skeleton rows={8} /></div></div></Layout>;
  if (!client) return null;

  const facts = [
    ['Звідки', clientPlace(client)],
    ["Тип об'єкта", client.object_type],
    ['Наша компанія', client.working_company],
    ['Перший контакт', day(client.first_contact)],
  ].filter(([, v]) => v);

  return (
    <Layout>
      <div className="p-3 sm:px-7 sm:py-6 max-w-[1300px] mx-auto space-y-4 text-slate-800">
        <button type="button" onClick={() => navigate('/clients')}
          className={T.link}>
          <FaArrowLeft size={12} /> До клієнтів
        </button>

        <header className="flex flex-wrap items-start gap-x-6 gap-y-3">
          <div className="min-w-0 flex-1 basis-[260px]">
            <h1 className="text-[24px] sm:text-[27px] leading-tight font-bold text-slate-900 tracking-[-0.03em] break-words">{clientTitle(client)}</h1>
            <p className="mt-1 text-[13px] text-slate-600 break-words"><Dots items={[client.company_name ? client.name : null, `ID ${client.custom_id}`]} /></p>
            {client.is_subcontract && <div className="mt-2"><Chip tone="warn" icon={FaHandshake}>{client.contractor_company || 'Субпідряд'}</Chip></div>}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <CallLink phone={client.phone} who="Подзвонити" name={client.name} />
            {auth.can('offers', 'add') && <Btn variant="accent" icon={FaFileInvoiceDollar} onClick={() => navigate(`/offers/new?client=${client.custom_id}`)}>Створити КП</Btn>}
            {auth.can('clients', 'edit') && <Btn icon={FaEdit} onClick={() => setEditing(true)}>Змінити дані</Btn>}
          </div>
        </header>

        <SameNumber key={`${client.custom_id}-${client.phone}`} client={client} count={objects.length}
          onMerged={(keep) => { if (keep === client.custom_id) load(); else navigate(`/clients/${keep}`, { replace: true }); }} />

        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-4 items-start">
        <div className="min-w-0 space-y-4">
        <section className={`${T.card} overflow-hidden`}>
          <h2 className={`${T.h2} px-4 sm:px-5 pt-4 pb-2`}>Об'єкти {objects.length > 0 && <span className="ml-0.5 text-[13px] font-semibold text-slate-500 tabular-nums">{objects.length}</span>}</h2>
          {objects.length === 0 ? <p className="px-4 sm:px-5 pb-4 text-[13.5px] text-slate-600">Об'єктів ще немає</p> : (
            <ul className="divide-y divide-slate-200/70">
              {objects.map(o => {
                const active = isObjectActive(o.status) && o.status !== 'on_hold';
                // Стан оплати — лише по угодах, гроші яких людині відкриті
                const pay = canSeeMoney(auth, o) ? PAYMENT_STATUSES[o.payment_status] || null : null;
                return (
                  <li key={o.custom_id}>
                    <a href={`#/project/${o.custom_id}`} className="group px-4 sm:px-5 py-3 flex items-center gap-3 hover:bg-slate-50 transition-colors">
                      <span className="min-w-0 flex-1 grid sm:grid-cols-[minmax(0,1fr)_170px_140px] gap-x-4 gap-y-1.5 items-center">
                        <span className="min-w-0">
                          <span className="block text-[14.5px] font-semibold text-slate-900 break-words group-hover:text-indigo-700">{o.name || `Об'єкт ${o.custom_id}`}</span>
                          <span className="block text-[12.5px] text-slate-500"><Dots items={[`СЕС-${o.custom_id}`, kw(o.capacity_kw)]} /></span>
                        </span>
                        <span className="flex sm:flex-col flex-wrap items-center sm:items-start gap-x-2.5 gap-y-1">
                          <StagePath stage={o.workflow_stage} finished={o.status === 'completed'} off={!isObjectActive(o.status) && o.status !== 'completed'} />
                          <span className="text-[13px] text-slate-700">{active ? getStageGroupLabel(o.workflow_stage) : getObjectStatus(o.status).label}</span>
                        </span>
                        <span>{pay && <Chip tone={pay.tone}>{pay.label}</Chip>}</span>
                      </span>
                      <FaChevronRight className="text-slate-400 group-hover:text-indigo-600 flex-shrink-0" size={12} />
                    </a>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Гроші, резерв і продажі — напряму на клієнта, без об'єкта */}
        <ClientDeals client={client} objects={objects} />
        </div>

        <aside className="space-y-4 order-first lg:order-none">
          {(facts.length > 0 || !client.phone) && (
            <section className={`${T.card} px-5 pt-4 pb-2`}>
              <h2 className={`${T.h2} mb-1.5`}>Дані клієнта</h2>
              <dl className="divide-y divide-slate-200/70">
                {!client.phone && <div className="py-2.5 flex items-baseline justify-between gap-4"><dt className="text-[13px] text-slate-500">Телефон</dt><dd className="text-[13.5px] font-medium text-amber-700">не вказано</dd></div>}
                {facts.map(([l, v]) => <div key={l} className="py-2.5 flex items-baseline justify-between gap-4"><dt className="text-[13px] text-slate-500">{l}</dt><dd className="min-w-0 text-right text-[13.5px] font-medium text-slate-900 break-words">{v}</dd></div>)}
              </dl>
            </section>
          )}
          {client.notes && (
            <section className={`${T.card} px-5 py-4`}>
              <h2 className={T.h2}>Примітки</h2>
              <div className="mt-2 text-[13.5px] leading-relaxed text-slate-700 whitespace-pre-wrap break-words"><Linkify>{client.notes}</Linkify></div>
            </section>
          )}
        </aside>
        </div>
      </div>
      <ClientForm isOpen={editing} client={client} onClose={() => setEditing(false)} onSaved={(c) => { setEditing(false); setClient(c); }} />
    </Layout>
  );
}

// =====================================================================
//  K-CORE · «Планування» — від ясності до виїзду
//
//   • «Готовність» — менеджер доводить свої об'єкти до «можна їхати»;
//   • «Графік»     — хто куди їде (календар, що був у «Працівниках»).
//  Те, що менеджер підтвердив, календар радить першим; біля об'єкта в
//  графіку видно, чи все з'ясовано. Вкладка — в адресі (?tab=).
// =====================================================================

import React, { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';

import Layout from '../../Layout';
import { T, tab as tabCls } from '../../ui';
import { useAuth } from '../../AuthProvider';
import { useSupply } from '../../utils/supplyData';
import { useReadyMarks, useReadyRows } from '../../utils/readyData';
import WorkCalendar from '../../WorkCalendar';
import ReadyPage from './ReadyPage';

export default function PlanningPage() {
    const { can, employee } = useAuth();
    const [params, setParams] = useSearchParams();
    const tabs = [can('objects') && ['ready', 'Готовність'], can('schedule') && ['schedule', 'Графік']].filter(Boolean);
    const tab = tabs.some(([k]) => k === params.get('tab')) ? params.get('tab') : tabs[0]?.[0];

    const live = useSupply(can('objects'));
    const { enabled, marks, save } = useReadyMarks(can('objects'));
    const { rows, byId } = useReadyRows(live.supply, marks);
    // Позначка на вкладці — про мої об'єкти; хто своїх не веде, бачить усі
    const attention = useMemo(() => {
        const mine = rows.filter(x => x.o.managerId != null && Number(x.o.managerId) === Number(employee?.custom_id));
        return (mine.length ? mine : rows).filter(x => x.r.soon).length;
    }, [rows, employee?.custom_id]);

    return (
        <Layout>
            <div className="min-h-full">
                <div className="max-w-[1500px] mx-auto px-3 sm:px-7 pt-4 sm:pt-6">
                        <h1 className={T.h1}>Планування</h1>
                        <nav className={`${T.tabs} mt-2.5`} aria-label="Розділи планування">
                            {tabs.map(([k, label]) => (
                                <button key={k} type="button" aria-current={tab === k ? 'page' : undefined} onClick={() => setParams({ tab: k }, { replace: true })}
                                    className={tabCls(tab === k)}>
                                    {label}
                                    {k === 'ready' && attention > 0 && <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-rose-50 text-rose-700 text-[12px] font-semibold tabular-nums inline-flex items-center justify-center">{attention}</span>}
                                </button>
                            ))}
                        </nav>
                </div>
                {tab === 'ready' && (
                    <div className="max-w-[1500px] mx-auto p-3 sm:px-7 sm:py-5 pb-16">
                        <ReadyPage {...live} rows={rows} enabled={enabled} save={save} />
                    </div>
                )}
                {tab === 'schedule' && <WorkCalendar ready={byId} />}
            </div>
        </Layout>
    );
}

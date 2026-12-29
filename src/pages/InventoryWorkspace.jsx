import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { FaPlus, FaWarehouse, FaBoxes } from '../ui/icons';

import { useAuth } from '../AuthProvider';
import { WorkspaceShell } from '../ui/shell';
import { Btn, SearchInput, pill } from '../ui';
import { INVENTORY_SECTIONS, SUPPLY_SECTIONS, sectionsFor } from '../navigation';
import WarehousePage from './WarehousePage';
import ToolsPage from './ToolsPage';
import PurchasesPage from './PurchasesPage';
import StockMovementsPage from './StockMovementsPage';
import IssueOrdersPage from './warehouse/IssueOrdersPage';
import DispatchPage from './warehouse/DispatchPage';
import ObjectsPage from './supply/ObjectsPage';
import BuyPage from './supply/BuyPage';
import ReservesPage from './supply/ReservesPage';
import CategoriesAdminPage from './CategoriesAdminPage';
import EquipmentBase from '../EquipmentBase';
import CostPricesPanel from './CostPricesPanel';
import { hasIssueOrders } from '../utils/features';
import { useSupply } from '../utils/supplyData';

// Два робочі простори з одним кодом: «Забезпечення» (area="supply" — офіс:
// об'єкти, що докупити, замовлення) і «Склад» (area="stock" — комірник:
// видача, залишки, резерви, рух). Відкритий розділ — в адресі
// (?tab=…&view=…), тож на нього можна дати посилання, а пошук Ctrl+K
// відкриває товар через ?q=…
// Розрахунок матеріалів (useSupply) однаковий в обох: цифри не
// розходяться, а після дії чи переходу між розділами він оновлюється.

const AREAS = {
    supply: { title: 'Забезпечення', icon: FaBoxes, sections: SUPPLY_SECTIONS },
    stock: { title: 'Склад', icon: FaWarehouse, sections: INVENTORY_SECTIONS },
};
// Старі посилання на розділи, що переїхали
const MOVED = { issue: { tab: 'movements', view: 'docs' } };
const TO_SUPPLY = { objects: 'objects', purchases: 'need' };
const SUPPLY_TABS = ['dispatch', 'objects', 'need', 'reserves', 'stock'];

export default function InventoryWorkspace({ area = 'stock' }) {
    const { title, icon, sections: allSections } = AREAS[area];
    const auth = useAuth();
    const [params, setParams] = useSearchParams();
    const [search, setSearch] = useState(() => params.get('q') || '');

    // «Документи видачі» з'являються після міграції issue_orders
    const [issueReady, setIssueReady] = useState(false);
    useEffect(() => { hasIssueOrders().then(setIssueReady); }, []);

    const sections = useMemo(() => sectionsFor(allSections, auth), [allSections, auth]);

    // Відкритий розділ з адреси, інакше перший доступний людині
    const moved = MOVED[params.get('tab')];
    const wanted = moved?.tab || params.get('tab');
    const activeTab = sections.some(s => s.id === wanted) ? wanted : (sections[0]?.id || null);
    const current = sections.find(s => s.id === activeTab) || sections[0];
    const views = (current?.views || []).filter(v => auth.can(v.section) && (v.id !== 'docs' || issueReady));
    const view = views.find(v => v.id === (moved?.view || params.get('view'))) || views[0] || null;
    const page = view || current;      // звідки беремо пошук, головну кнопку й тип прокрутки
    const canAct = page?.action && auth.can(page.section, 'add');

    // Перехід з пошуку Ctrl+K на іншу позицію, коли склад уже відкритий
    const q = params.get('q');
    useEffect(() => { if (q !== null) setSearch(q); }, [q]);

    // Головна кнопка в шапці: число росте при кожному натисканні
    const [actionTrigger, setActionTrigger] = useState(0);
    const [orderItems, setOrderItems] = useState(null);   // «Що докупити» → нове замовлення

    const go = (next) => { setParams(next, { replace: false }); setSearch(''); };
    const switchTab = (id) => go({ tab: id });

    const needsSupply = SUPPLY_TABS.includes(activeTab);
    const live = useSupply(needsSupply);
    // Повернулись у розділ — цифри могли змінитись (видали, прийняли товар)
    const { reload } = live;
    const seen = useRef(null);
    const place = `${activeTab}:${view?.id || ''}`;
    useEffect(() => {
        if (needsSupply && seen.current && seen.current !== place) reload();
        seen.current = place;
    }, [place, needsSupply, reload]);

    // Об'єкт відкрито — шукати серед об'єктів нічого
    const searchable = page?.search && !(activeTab === 'objects' && params.get('obj'));
    const clearPrefill = useCallback(() => setOrderItems(null), []);
    const isTable = !!page?.table;
    const plain = !isTable && !['price', 'categories', 'costs'].includes(activeTab);

    if (area === 'stock' && TO_SUPPLY[params.get('tab')]) {
        const p = new URLSearchParams(params);
        p.set('tab', params.get('view') === 'orders' ? 'orders' : TO_SUPPLY[params.get('tab')]);
        p.delete('view');
        return <Navigate to={`/provisioning?${p}`} replace />;
    }
    if (!current) return null;

    return (
        <WorkspaceShell
            title={title}
            icon={icon}
            sections={sections}
            active={activeTab}
            onSelect={switchTab}
            scrollKey={`${view?.id || ''}|${params.get('obj') || ''}`}
            // На ПК таблиці гортаються всередині себе; на телефоні — уся сторінка, щоб у
            // альбомній орієнтації список не стискався до кількох рядків
            mainClass={isTable ? 'flex-1 min-h-0 overflow-y-auto lg:overflow-hidden p-2.5 sm:p-3 lg:px-7 lg:pt-1 pb-24 short:pb-14 lg:pb-4 flex flex-col'
                : plain ? 'flex-1 min-h-0 overflow-y-auto custom-scrollbar p-2.5 sm:p-4 lg:px-7 lg:pt-1 pb-24 short:pb-14 lg:pb-6' : undefined}
            bodyClass={isTable ? 'flex flex-col lg:flex-1 lg:min-h-0' : undefined}
            actions={(
                <>
                    {searchable && <SearchInput value={search} onChange={setSearch} placeholder={page.search} className="hidden md:block w-56 xl:w-80 flex-shrink-0" />}
                    {canAct && (
                        <Btn variant="accent" icon={FaPlus} onClick={() => setActionTrigger(prev => prev + 1)} title={page.action} aria-label={page.action} className="whitespace-nowrap flex-shrink-0">
                            <span className="hidden sm:inline">{page.action}</span>
                        </Btn>
                    )}
                </>
            )}
            below={(
                <>
                    {views.length > 1 && (
                        <div className={`flex flex-wrap gap-1.5 pb-3 flex-none ${plain ? 'max-w-[1300px]' : ''}`}>
                            {views.map(v => (
                                <button key={v.id} type="button" aria-pressed={v.id === view.id} onClick={() => go({ tab: activeTab, view: v.id })}
                                    className={`${pill(v.id === view.id, 'h-10 px-3.5 text-[13px]')} whitespace-nowrap flex-shrink-0`}>
                                    {v.label}
                                </button>
                            ))}
                        </div>
                    )}
                    {searchable && <div className="pb-2.5 md:hidden flex-none"><SearchInput value={search} onChange={setSearch} placeholder={page.search} /></div>}
                </>
            )}
        >
            {activeTab === 'dispatch' && <DispatchPage {...live} />}
            {activeTab === 'objects' && <ObjectsPage {...live} search={search} />}
            {activeTab === 'reserves' && <ReservesPage {...live} search={search} />}
            {activeTab === 'stock' && <WarehousePage externalSearch={search} externalActionTrigger={actionTrigger} initialStockMode={params.get('stock')} supply={live.supply} />}
            {activeTab === 'need' && (
                <BuyPage key={params.get('obj') || 'all'} {...live} search={search} onOrder={auth.can('purchases', 'add') ? (items) => { setOrderItems(items); go({ tab: 'orders' }); } : null} />
            )}
            {activeTab === 'orders' && <PurchasesPage externalSearch={search} externalActionTrigger={actionTrigger} prefill={orderItems} onPrefillUsed={clearPrefill} />}
            {activeTab === 'movements' && view?.id === 'log' && <StockMovementsPage externalSearch={search} externalActionTrigger={actionTrigger} />}
            {activeTab === 'movements' && view?.id === 'docs' && <IssueOrdersPage externalSearch={search} externalActionTrigger={actionTrigger} />}
            {activeTab === 'tools' && <ToolsPage externalSearch={search} externalActionTrigger={actionTrigger} />}
            {activeTab === 'price' && <EquipmentBase />}
            {activeTab === 'categories' && <CategoriesAdminPage />}
            {activeTab === 'costs' && <CostPricesPanel />}
        </WorkspaceShell>
    );
}

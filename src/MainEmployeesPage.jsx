import React, { useMemo } from "react";
import { Navigate, useSearchParams } from "react-router-dom";
import { FaUserTie } from "./ui/icons";

import { WorkspaceShell } from "./ui/shell";
import { STAFF_SECTIONS, sectionsFor } from "./navigation";
import EmployeeList from "./EmployeeList";
import TimeOffManager from "./TimeOffManager";
import EmployeeHistoryPage from "./EmployeeHistoryPage";
import FleetPage from "./pages/FleetPage";
import PayrollPage from "./pages/PayrollPage";
import RatesPage from "./pages/RatesPage";
import { useAuth } from "./AuthProvider";

// Старі розділи: «Транспорт» — це «Автопарк»; календар і виїзди — у «Плануванні»
const MOVED = { transport: 'fleet' };
const TO_PLANNING = ['planning', 'visits'];

// «Працівники» — окремий робочий простір зі своїм меню, як і склад.
// Відкритий розділ — в адресі (?tab=…).
export default function MainEmployeesPage() {
    const auth = useAuth();
    const [params, setParams] = useSearchParams();

    const sections = useMemo(() => sectionsFor(STAFF_SECTIONS, auth), [auth]);
    const asked = MOVED[params.get('tab')] || params.get('tab');
    const activeTab = sections.some(s => s.id === asked) ? asked : (sections[0]?.id || 'team');

    if (TO_PLANNING.includes(params.get('tab'))) {
        const p = new URLSearchParams(params);
        p.set('tab', 'schedule');
        return <Navigate to={`/planning?${p}`} replace />;
    }

    return (
        <WorkspaceShell
            title="Працівники"
            icon={FaUserTie}
            sections={sections}
            active={activeTab}
            onSelect={(id) => setParams({ tab: id }, { replace: true })}
        >
            {activeTab === "team" && <EmployeeList />}
            {activeTab === "fleet" && <FleetPage />}
            {activeTab === "timeoff" && <TimeOffManager />}
            {activeTab === "history" && <EmployeeHistoryPage />}
            {activeTab === "rates" && <RatesPage />}
            {activeTab === "payroll" && <PayrollPage />}
        </WorkspaceShell>
    );
}

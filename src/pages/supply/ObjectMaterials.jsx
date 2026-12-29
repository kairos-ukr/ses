// =====================================================================
//  K-CORE · Картка об'єкта → «Матеріали»
//
//  Те саме, що «Склад → Об'єкти», тільки без виходу з картки: маршрут,
//  позиції, резерв, видача, комплектація. Розрахунок спільний, тож
//  цифри збігаються зі складом.
// =====================================================================

import React from 'react';
import { T, Skeleton } from '../../ui';
import { useSupply } from '../../utils/supplyData';
import ObjectSupply from '../provisioning/ObjectSupply';
import { LoadError } from './parts';

export default function ObjectMaterials({ id, onChanged }) {
    const { supply, loading, error, reload } = useSupply();
    if (error && !supply) return <LoadError error={error} onRetry={reload} />;
    if (loading) return <div className={T.card}><Skeleton rows={7} /></div>;
    const o = supply.byId.get(Number(id));
    if (!o) return <div className={`${T.card} p-5 text-[13.5px] text-slate-600`}>Об'єкт скасовано або втрачено — матеріали для нього не рахуємо.</div>;
    return <ObjectSupply key={o.id} embedded o={o} supply={supply} onChanged={() => { reload(); onChanged?.(); }} />;
}

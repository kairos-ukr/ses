// =====================================================================
//  K-CORE · Обгортка звичайної сторінки CRM
//
//  Меню й верхня смуга живуть у ui/frame.jsx — вони спільні для всіх
//  сторінок. Тут лише місце, де гортається вміст. Пошук Ctrl+K — на рівні
//  всієї програми (SearchHost у App.js).
// =====================================================================

import React, { useRef } from 'react';

import AppFrame from './ui/frame';
import { useScrollMemory } from './utils/navHistory';

export default function Layout({ children }) {
  const mainRef = useRef(null);
  useScrollMemory(mainRef);        // після «Назад» — на те саме місце

  return (
    <AppFrame>
      <main ref={mainRef} className="flex-1 min-h-0 overflow-y-auto custom-scrollbar w-full relative">
        {children}
      </main>
    </AppFrame>
  );
}

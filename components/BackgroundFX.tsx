'use client';

import { createContext, useContext, useEffect, useMemo, useState } from 'react';

type SnowContextValue = { enabled: boolean; toggle: () => void };
const SnowContext = createContext<SnowContextValue | null>(null);
const STORAGE_KEY = 'beatflow:snow';

export function BackgroundFX({ children }: { children: React.ReactNode }) {
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    const saved = window.localStorage.getItem(STORAGE_KEY) === '1';
    setEnabled(saved);
    document.documentElement.dataset.snow = saved ? 'on' : 'off';
  }, []);

  const toggle = () => {
    setEnabled((current) => {
      const next = !current;
      window.localStorage.setItem(STORAGE_KEY, next ? '1' : '0');
      document.documentElement.dataset.snow = next ? 'on' : 'off';
      return next;
    });
  };

  const value = useMemo(() => ({ enabled, toggle }), [enabled]);

  return (
    <SnowContext.Provider value={value}>
      <div className="relative min-h-dvh">
        <div aria-hidden="true" className="snow-layer" />
        <div aria-hidden="true" className="snow-layer-2" />
        <div className="relative z-10">{children}</div>
      </div>
    </SnowContext.Provider>
  );
}

export function useSnow() {
  const value = useContext(SnowContext);
  if (!value) throw new Error('useSnow must be used inside BackgroundFX');
  return value;
}

import { useState } from 'react';

/** The settings you have already put in your game («Configurar el juego»), per save and only on this device. */
const ticksKey = (save: string) => `hfg-setup-ticks-${save}`;

function read(save: string): string[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(ticksKey(save)) ?? '[]');
    return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function useSetupTicks(save: string): [ReadonlySet<string>, (setting: string) => void] {
  const [ticks, setTicks] = useState(() => new Set(read(save)));
  const toggle = (setting: string) => {
    const next = new Set(ticks);
    if (!next.delete(setting)) next.add(setting);
    setTicks(next);
    try { localStorage.setItem(ticksKey(save), JSON.stringify([...next])); } catch { /* storage full: it stays for this visit */ }
  };
  return [ticks, toggle];
}

/** With the save it belongs to, when it is deleted. */
export function clearSetupTicks(save: string) {
  try { localStorage.removeItem(ticksKey(save)); } catch { /* ignore */ }
}

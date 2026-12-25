import { useEffect, useState } from 'react';
import { refreshRumors, RUMORS_CHANGED_EVENT, unseenRumorIds } from '../rumors';

/**
 * How many rumor headlines have not been seen yet in Traspasos → Rumores.
 * Reads the latest list on opening and when the app comes back to the foreground.
 */
export function useNewRumors(enabled: boolean): number {
  const [count, setCount] = useState(() => unseenRumorIds().size);
  useEffect(() => {
    if (!enabled) return;
    const recount = () => setCount(unseenRumorIds().size);
    const check = () => { refreshRumors().then(recount); };
    const onVisible = () => { if (document.visibilityState === 'visible') check(); };
    check();
    window.addEventListener(RUMORS_CHANGED_EVENT, recount);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener(RUMORS_CHANGED_EVENT, recount);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [enabled]);
  return enabled ? count : 0;
}

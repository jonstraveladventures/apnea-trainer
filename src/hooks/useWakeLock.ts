import { useEffect } from 'react';
import * as logger from '../utils/logger';

interface WakeLockSentinelLike {
  released: boolean;
  release: () => Promise<void>;
}

/**
 * Keep the screen on while `active` is true, so a phone doesn't lock in the
 * middle of a hold and cut off the timer and voice. Browsers drop the lock
 * when the page is hidden, so it is asked for again when the page returns.
 * Does nothing where the Screen Wake Lock API is missing.
 */
export default function useWakeLock(active: boolean): void {
  useEffect(() => {
    const api = (navigator as Navigator & { wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> } }).wakeLock;
    if (!active || !api) return undefined;

    let lock: WakeLockSentinelLike | null = null;
    let cancelled = false;

    const acquire = async () => {
      if (cancelled || document.visibilityState !== 'visible' || (lock && !lock.released)) return;
      try {
        const sentinel = await api.request('screen');
        if (cancelled) {
          sentinel.release().catch(() => undefined);
        } else {
          lock = sentinel;
        }
      } catch (e) {
        logger.log('Screen wake lock refused:', e);
      }
    };

    acquire();
    document.addEventListener('visibilitychange', acquire);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', acquire);
      lock?.release().catch(() => undefined);
    };
  }, [active]);
}

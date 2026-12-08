import { useEffect, useRef, useState } from 'react';
import { today } from '../constants';

interface UseTodayOptions {
  onMonthRollover?: (prevMonth: string, nextMonth: string) => void;
}

/**
 * Tracks the local calendar date (`YYYY-MM-DD`) and month (`YYYY-MM`),
 * automatically updating across midnight, tab focus, and visibility changes.
 */
export function useToday(options?: UseTodayOptions): {
  todayStr: string;
  currentMonth: string;
} {
  const [todayStr, setTodayStr] = useState<string>(() => today());
  const onMonthRolloverRef = useRef(options?.onMonthRollover);

  useEffect(() => {
    onMonthRolloverRef.current = options?.onMonthRollover;
  }, [options?.onMonthRollover]);

  useEffect(() => {
    const syncDate = () => {
      const nextDay = today();
      setTodayStr((prevDay) => {
        if (nextDay === prevDay) return prevDay;
        const prevMonth = prevDay.slice(0, 7);
        const nextMonth = nextDay.slice(0, 7);
        if (nextMonth !== prevMonth) {
          onMonthRolloverRef.current?.(prevMonth, nextMonth);
        }
        return nextDay;
      });
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') syncDate();
    };

    window.addEventListener('focus', syncDate);
    document.addEventListener('visibilitychange', handleVisibility);
    const intervalId = window.setInterval(syncDate, 60_000);

    return () => {
      window.removeEventListener('focus', syncDate);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.clearInterval(intervalId);
    };
  }, []);

  return {
    todayStr,
    currentMonth: todayStr.slice(0, 7),
  };
}

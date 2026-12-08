import { useCallback, useEffect, useRef, useState } from 'react';

const TOAST_DURATION_MS = 2600;

export function useToast() {
  const [toastMsg, setToastMsg] = useState('');
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const notify = useCallback((msg: string) => {
    setToastMsg(msg);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      setToastMsg('');
    }, TOAST_DURATION_MS);
  }, []);

  return { toastMsg, notify };
}

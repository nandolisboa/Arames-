import type { User } from '@supabase/supabase-js';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createCoilRecord, fetchCoils, updateCoilRecord } from '../lib/api';
import { formatAppError } from '../lib/errors';
import type {
  AppProfile,
  CoilCreatePayload,
  CoilRow,
  CoilUpdatePayload,
  RecordId,
} from '../types';

const COILS_CACHE_TTL_MS = 30_000;

interface UseCoilsDataOptions {
  user: User | null;
  profile: AppProfile | null;
  notify: (msg: string) => void;
}

export function useCoilsData({ user, profile, notify }: UseCoilsDataOptions) {
  const [coilRows, setCoilRows] = useState<CoilRow[]>([]);
  const [coilsLoaded, setCoilsLoaded] = useState(false);
  const [coilsLoading, setCoilsLoading] = useState(false);
  const [coilsError, setCoilsError] = useState('');

  const coilsLoadedAtRef = useRef<number>(0);
  const coilsLoadedRef = useRef<boolean>(false);
  const profileRef = useRef<AppProfile | null>(profile);

  useEffect(() => {
    coilsLoadedRef.current = coilsLoaded;
    profileRef.current = profile;
  }, [coilsLoaded, profile]);

  const isAdmin = profile?.role === 'master';

  const loadCoils = useCallback(async (force = false) => {
    const activeProfile = profileRef.current;
    const allowed =
      activeProfile?.role === 'master' || activeProfile?.role === 'administration';
    if (!allowed) return;
    if (
      !force &&
      coilsLoadedRef.current &&
      Date.now() - coilsLoadedAtRef.current < COILS_CACHE_TTL_MS
    ) {
      return;
    }

    coilsLoadedRef.current = false;
    setCoilsLoaded(false);
    setCoilsLoading(true);
    setCoilsError('');

    try {
      const records = await fetchCoils();
      setCoilRows(records);
      coilsLoadedRef.current = true;
      setCoilsLoaded(true);
      coilsLoadedAtRef.current = Date.now();
    } catch (e) {
      const msg = formatAppError(e, 'erro de conexão');
      setCoilsError(`Não foi possível carregar as bobinas: ${msg}`);
    } finally {
      setCoilsLoading(false);
    }
  }, []);

  const resetCoils = useCallback(() => {
    setCoilRows([]);
    coilsLoadedRef.current = false;
    setCoilsLoaded(false);
    setCoilsError('');
    coilsLoadedAtRef.current = 0;
  }, []);

  const handleSaveCoil = useCallback(
    async (payload: CoilCreatePayload): Promise<boolean> => {
      if (!isAdmin || !user) return false;
      try {
        await createCoilRecord(user.id, payload);
        notify('Bobina cadastrada');
        coilsLoadedRef.current = false;
        setCoilsLoaded(false);
        await loadCoils(true);
        return true;
      } catch (e) {
        notify(formatAppError(e, 'Não foi possível cadastrar a bobina'));
        return false;
      }
    },
    [isAdmin, loadCoils, notify, user]
  );

  const handleUpdateCoil = useCallback(
    async (id: RecordId, payload: CoilUpdatePayload): Promise<boolean> => {
      if (!isAdmin || !user) return false;
      try {
        await updateCoilRecord(id, payload);
        coilsLoadedRef.current = false;
        setCoilsLoaded(false);
        await loadCoils(true);
        return true;
      } catch (e) {
        notify(formatAppError(e, 'Não foi possível atualizar a bobina'));
        return false;
      }
    },
    [isAdmin, loadCoils, notify, user]
  );

  return {
    coilRows,
    coilsLoaded,
    coilsLoading,
    coilsError,
    loadCoils,
    resetCoils,
    handleSaveCoil,
    handleUpdateCoil,
  };
}

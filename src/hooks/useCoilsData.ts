import type { User } from '@supabase/supabase-js';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  createCoilRecord,
  fetchCoils,
  fetchMachineStatuses,
  updateCoilRecord,
  updateMachineStatus,
} from '../lib/api';
import { formatAppError } from '../lib/errors';
import type {
  AppProfile,
  CoilCreatePayload,
  CoilRow,
  CoilUpdatePayload,
  MachineStatus,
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
  const [machineStatuses, setMachineStatuses] = useState<MachineStatus[]>([]);
  const [machineStatusError, setMachineStatusError] = useState('');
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
      try {
        const statuses = await fetchMachineStatuses();
        setMachineStatuses(statuses);
        setMachineStatusError(
          statuses.length === 5
            ? ''
            : 'Status de máquinas incompleto; administração indisponível.'
        );
      } catch {
        setMachineStatuses([]);
        setMachineStatusError(
          'Status compartilhado indisponível. Aplique a migração de máquinas para habilitar esta função.'
        );
      }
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
    setMachineStatuses([]);
    setMachineStatusError('');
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

  const handleUpdateMachineStatus = useCallback(
    async (machineNumber: number, isActive: boolean) => {
      if (profile?.role !== 'master' || !user) return false;
      try {
        await updateMachineStatus(machineNumber, isActive);
        await loadCoils(true);
        return true;
      } catch (e) {
        notify(formatAppError(e, 'Não foi possível atualizar o status da máquina'));
        return false;
      }
    },
    [loadCoils, notify, profile?.role, user]
  );

  return {
    coilRows,
    machineStatuses,
    machineStatusError,
    handleUpdateMachineStatus,
    coilsLoaded,
    coilsLoading,
    coilsError,
    loadCoils,
    resetCoils,
    handleSaveCoil,
    handleUpdateCoil,
  };
}

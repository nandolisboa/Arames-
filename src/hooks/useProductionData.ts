import type { RealtimeChannel, User } from '@supabase/supabase-js';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DEFAULT_GOALS, fmtDate, isOperatorName, rowDate } from '../constants';
import {
  deleteProductionRecord,
  fetchCurrentProductions,
  fetchHistoricalProductions,
  fetchMonthlyGoals,
  saveMonthlyGoal,
  saveProductionRecord,
} from '../lib/api';
import { formatAppError } from '../lib/errors';
import { supabase } from '../lib/supabase';
import type {
  AppProfile,
  AppTab,
  GoalTargets,
  OperatorName,
  ProductionRow,
  ProductionSavePayload,
  RecordId,
} from '../types';

interface UseProductionDataOptions {
  user: User | null;
  profile: AppProfile | null;
  currentMonth: string;
  activeTab: AppTab;
  notify: (msg: string) => void;
}

export function useProductionData({
  user,
  profile,
  currentMonth,
  activeTab,
  notify,
}: UseProductionDataOptions) {
  const [currentRows, setCurrentRows] = useState<ProductionRow[]>([]);
  const [historyRows, setHistoryRows] = useState<ProductionRow[]>([]);
  const [loadingCurrentRows, setLoadingCurrentRows] = useState(false);
  const [loadingHistoryRows, setLoadingHistoryRows] = useState(false);
  const [productionLoadError, setProductionLoadError] = useState('');
  const [historyLoadError, setHistoryLoadError] = useState('');
  const [goalTargets, setGoalTargets] = useState<GoalTargets>({
    ...DEFAULT_GOALS,
  });
  const [onlineOperators, setOnlineOperators] = useState<Set<string>>(() => new Set());

  const userRef = useRef<User | null>(user);
  const profileRef = useRef<AppProfile | null>(profile);
  const currentMonthRef = useRef<string>(currentMonth);
  const activeTabRef = useRef<AppTab>(activeTab);
  const historyLoadedRef = useRef(false);
  const historyStaleRef = useRef(false);
  const presenceChannelRef = useRef<RealtimeChannel | null>(null);
  const realtimeChannelRef = useRef<RealtimeChannel | null>(null);
  const reloadTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    userRef.current = user;
    profileRef.current = profile;
    currentMonthRef.current = currentMonth;
    activeTabRef.current = activeTab;
  }, [user, profile, currentMonth, activeTab]);

  const isAdmin = profile?.role === 'master';

  const allRows = useMemo(() => {
    const seen = new Set<string>();
    const merged: ProductionRow[] = [];
    for (const row of [...currentRows, ...historyRows]) {
      const key = String(row.id);
      if (!seen.has(key)) {
        seen.add(key);
        merged.push(row);
      }
    }
    return merged;
  }, [currentRows, historyRows]);

  const stopProductionRealtime = useCallback(() => {
    if (reloadTimerRef.current) {
      clearTimeout(reloadTimerRef.current);
      reloadTimerRef.current = null;
    }
    if (realtimeChannelRef.current) {
      const ch = realtimeChannelRef.current;
      realtimeChannelRef.current = null;
      supabase.removeChannel(ch).catch(() => {});
    }
  }, []);

  const stopPresence = useCallback(() => {
    if (presenceChannelRef.current) {
      const ch = presenceChannelRef.current;
      presenceChannelRef.current = null;
      supabase.removeChannel(ch).catch(() => {});
    }
    setOnlineOperators(new Set());
  }, []);

  useEffect(() => {
    return () => {
      stopPresence();
      stopProductionRealtime();
    };
  }, [stopPresence, stopProductionRealtime]);

  const loadGoals = useCallback(async () => {
    try {
      const nextGoals = await fetchMonthlyGoals();
      setGoalTargets(nextGoals);
    } catch (error) {
      console.warn('Monthly goal settings unavailable', error);
      setGoalTargets({ ...DEFAULT_GOALS });
      notify('Não foi possível carregar as metas personalizadas; usando metas padrão.');
    }
  }, [notify]);

  const loadCurrentRows = useCallback(async (month = currentMonthRef.current) => {
    setLoadingCurrentRows(true);
    setProductionLoadError('');
    try {
      const rows = await fetchCurrentProductions(month);
      setCurrentRows(rows);
    } catch (e) {
      const message = formatAppError(e, 'Erro de conexão');
      setProductionLoadError(`Não foi possível carregar as produções: ${message}`);
      throw e;
    } finally {
      setLoadingCurrentRows(false);
    }
  }, []);

  const loadHistoryRows = useCallback(
    async (force = false, beforeMonth = currentMonthRef.current) => {
      if (!userRef.current) return;
      if (!force && historyLoadedRef.current && !historyStaleRef.current) {
        return;
      }
      setLoadingHistoryRows(true);
      setHistoryLoadError('');
      try {
        const rows = await fetchHistoricalProductions(beforeMonth);
        setHistoryRows(rows);
        historyLoadedRef.current = true;
        historyStaleRef.current = false;
      } catch (e) {
        const message = formatAppError(e, 'Erro de conexão');
        setHistoryLoadError(`Não foi possível carregar o histórico: ${message}`);
      } finally {
        setLoadingHistoryRows(false);
      }
    },
    []
  );

  // Reload current month and refresh history if open after month rollover.
  useEffect(() => {
    if (!userRef.current || !profileRef.current) return;
    void loadCurrentRows(currentMonth).catch(() => undefined);
    if (activeTabRef.current === 'history') {
      void loadHistoryRows(true, currentMonth);
    }
  }, [currentMonth, loadCurrentRows, loadHistoryRows]);

  const startProductionRealtime = useCallback(() => {
    if (!userRef.current) return;
    stopProductionRealtime();

    const channel = supabase
      .channel('production-records-sync')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'productions' },
        () => {
          if (!userRef.current) return;
          if (reloadTimerRef.current) clearTimeout(reloadTimerRef.current);
          reloadTimerRef.current = setTimeout(() => {
            historyStaleRef.current = true;
            loadCurrentRows().catch((e) => {
              notify(formatAppError(e, 'Não foi possível atualizar as produções.'));
            });
            if (activeTabRef.current === 'history') {
              void loadHistoryRows(true);
            }
          }, 250);
        }
      )
      .subscribe((status) => {
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          console.warn(
            'Production Realtime unavailable; enable public.productions in the Supabase Realtime publication.'
          );
        }
      });

    realtimeChannelRef.current = channel;
  }, [loadCurrentRows, loadHistoryRows, notify, stopProductionRealtime]);

  const startPresence = useCallback(
    (activeUser: User, activeProfile: AppProfile) => {
      stopPresence();
      const presenceSessionId = `${activeUser.id}-${Date.now()}-${Math.random()
        .toString(36)
        .slice(2, 8)}`;

      const channel = supabase.channel('production-operators-presence', {
        config: { presence: { key: presenceSessionId } },
      });

      channel.on('presence', { event: 'sync' }, () => {
        if (!presenceChannelRef.current) return;
        const state = presenceChannelRef.current.presenceState<{
          display_name?: string;
        }>();
        const next = new Set<string>();
        for (const metas of Object.values(state)) {
          for (const meta of metas || []) {
            if (meta?.display_name && isOperatorName(meta.display_name)) {
              next.add(meta.display_name);
            }
          }
        }
        setOnlineOperators(next);
      });

      channel.subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          try {
            await channel.track({
              display_name: activeProfile.display_name,
              online_at: new Date().toISOString(),
            });
          } catch (e) {
            console.warn('Presence unavailable', e);
          }
        } else if (
          status === 'CHANNEL_ERROR' ||
          status === 'TIMED_OUT' ||
          status === 'CLOSED'
        ) {
          setOnlineOperators((prev) => {
            const next = new Set(prev);
            next.delete(activeProfile.display_name);
            return next;
          });
        }
      });

      presenceChannelRef.current = channel;
    },
    [stopPresence]
  );

  const startForSession = useCallback(
    async (activeUser: User, activeProfile: AppProfile) => {
      userRef.current = activeUser;
      profileRef.current = activeProfile;
      await loadGoals();
      try {
        await loadCurrentRows();
      } catch {
        // The profile is valid; the production panel offers a retry.
      }
      startPresence(activeUser, activeProfile);
      startProductionRealtime();
    },
    [loadCurrentRows, loadGoals, startPresence, startProductionRealtime]
  );

  const resetProductionData = useCallback(() => {
    userRef.current = null;
    profileRef.current = null;
    stopPresence();
    stopProductionRealtime();
    setCurrentRows([]);
    setHistoryRows([]);
    setProductionLoadError('');
    setHistoryLoadError('');
    historyLoadedRef.current = false;
    historyStaleRef.current = false;
  }, [stopPresence, stopProductionRealtime]);

  const markHistoryStale = useCallback(() => {
    historyStaleRef.current = true;
    historyLoadedRef.current = false;
  }, []);

  const handleSaveGoal = useCallback(
    async (op: OperatorName, target: number) => {
      if (!isAdmin || !isOperatorName(op) || !user) return;
      if (!Number.isSafeInteger(target) || target < 1 || target > 100000000) {
        notify('Informe uma meta inteira entre 1 e 100.000.000 peças.');
        return;
      }

      try {
        await saveMonthlyGoal(op, target, user.id);
        setGoalTargets((prev) => ({ ...prev, [op]: target }));
        notify(`Meta de ${op} salva`);
      } catch (e) {
        console.error(e);
        notify(
          formatAppError(
            e,
            'Não foi possível salvar a meta. Confira a tabela monthly_goals.'
          )
        );
      }
    },
    [isAdmin, notify, user]
  );

  const handleSaveProduction = useCallback(
    async (
      payload: ProductionSavePayload
    ): Promise<{ ok: boolean; savedId?: RecordId }> => {
      if (!profile || profile.role === 'administration' || !user) {
        return { ok: false };
      }

      try {
        const saved = await saveProductionRecord(user.id, isAdmin, payload);
        const isHistorical =
          payload.production_date.slice(0, 7) < currentMonthRef.current;
        if (isHistorical) {
          historyStaleRef.current = true;
        }

        if (saved.productionDate && saved.productionDate !== payload.production_date) {
          notify(
            `Produção salva com data ${fmtDate(rowDate(saved.productionDate))}, diferente da escolhida. Confira o registro.`
          );
          try {
            await loadCurrentRows();
            if (historyLoadedRef.current) await loadHistoryRows(true);
          } catch {
            // The retry button remains available.
          }
          return { ok: true, savedId: saved.id };
        }

        try {
          await loadCurrentRows();
          if (isHistorical && historyLoadedRef.current) {
            await loadHistoryRows(true);
          }
        } catch {
          notify(
            'Produção salva, mas a lista não atualizou. Toque em Tentar novamente.'
          );
          return { ok: true, savedId: saved.id };
        }
        notify(
          payload.editingId !== null
            ? 'Alterações salvas'
            : `Produção de ${fmtDate(payload.production_date)} salva`
        );
        return { ok: true, savedId: saved.id };
      } catch (e) {
        notify(formatAppError(e, 'Não foi possível salvar'));
        return { ok: false };
      }
    },
    [isAdmin, loadCurrentRows, loadHistoryRows, notify, profile, user]
  );

  const handleDeleteProduction = useCallback(
    async (id: RecordId) => {
      if (!isAdmin) return;
      try {
        await deleteProductionRecord(id);
        historyStaleRef.current = true;
        try {
          await loadCurrentRows();
          if (historyLoadedRef.current) await loadHistoryRows(true);
        } catch {
          notify(
            'Registro apagado, mas a lista não atualizou. Toque em Tentar novamente.'
          );
          return;
        }
        notify('Registro apagado');
      } catch (e) {
        notify(formatAppError(e, 'Não foi possível apagar'));
      }
    },
    [isAdmin, loadCurrentRows, loadHistoryRows, notify]
  );

  return {
    currentRows,
    allRows,
    loadingCurrentRows,
    loadingHistoryRows,
    productionLoadError,
    historyLoadError,
    goalTargets,
    onlineOperators,
    loadCurrentRows,
    loadHistoryRows,
    startForSession,
    resetProductionData,
    markHistoryStale,
    handleSaveGoal,
    handleSaveProduction,
    handleDeleteProduction,
  };
}

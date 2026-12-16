import type { User } from '@supabase/supabase-js';
import { ClipboardList, Disc, History, Moon, Sun, Target } from 'lucide-react';
import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { ARAMES_LOGO_DATA_URL } from './assets/logo';
import { LoginScreen } from './components/LoginScreen';
import { OfflineIndicator } from './components/OfflineIndicator';
import { ProductionPanel } from './components/ProductionPanel';
import { PWAInstallButton } from './components/PWAInstallButton';
import { fmtMonthYear } from './constants';
import { useAuthSession } from './hooks/useAuthSession';
import { useCoilsData } from './hooks/useCoilsData';
import { useProductionData } from './hooks/useProductionData';
import { useTheme } from './hooks/useTheme';
import { useToast } from './hooks/useToast';
import { useToday } from './hooks/useToday';
import type { AppProfile, AppTab } from './types';

const GoalProgress = lazy(() =>
  import('./components/GoalProgress').then((m) => ({ default: m.GoalProgress }))
);
const CoilsPanel = lazy(() =>
  import('./components/CoilsPanel').then((m) => ({ default: m.CoilsPanel }))
);
const MonthlyHistoryPanel = lazy(() =>
  import('./components/MonthlyHistoryPanel').then((m) => ({
    default: m.MonthlyHistoryPanel,
  }))
);

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('production');
  const [goalsOpen, setGoalsOpen] = useState(false);
  const [coilsVisited, setCoilsVisited] = useState(false);
  const [historyVisited, setHistoryVisited] = useState(false);

  const { theme, toggleTheme } = useTheme();
  const { toastMsg, notify } = useToast();

  const markHistoryStaleRef = useRef<() => void>(() => {});

  const { todayStr, currentMonth } = useToday({
    onMonthRollover: (prevMonth) => {
      markHistoryStaleRef.current();
      notify(
        `Virada do mês: os registros de ${fmtMonthYear(prevMonth)} agora aparecem no Histórico mensal, calculados a partir dos lançamentos existentes.`
      );
    },
  });

  const sessionHandlersRef = useRef<{
    onReady: (activeUser: User, activeProfile: AppProfile) => Promise<void>;
    onCleared: () => void;
  }>({
    onReady: async () => undefined,
    onCleared: () => undefined,
  });

  const handleSessionReady = useCallback(
    (activeUser: User, activeProfile: AppProfile) =>
      sessionHandlersRef.current.onReady(activeUser, activeProfile),
    []
  );
  const handleSessionCleared = useCallback(
    () => sessionHandlersRef.current.onCleared(),
    []
  );

  const {
    user,
    profile,
    checkingSession,
    loginBusy,
    loginError,
    handleLogin,
    handleLogout,
  } = useAuthSession({
    onSessionReady: handleSessionReady,
    onSessionCleared: handleSessionCleared,
  });

  const {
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
  } = useProductionData({
    user,
    profile,
    currentMonth,
    activeTab,
    notify,
  });

  const {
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
  } = useCoilsData({
    user,
    profile,
    notify,
  });

  useEffect(() => {
    markHistoryStaleRef.current = markHistoryStale;
  }, [markHistoryStale]);

  useEffect(() => {
    sessionHandlersRef.current = {
      onReady: async (activeUser, activeProfile) => {
        setActiveTab('production');
        await startForSession(activeUser, activeProfile);
      },
      onCleared: () => {
        resetProductionData();
        resetCoils();
        setActiveTab('production');
        setGoalsOpen(false);
        setCoilsVisited(false);
        setHistoryVisited(false);
      },
    };
  }, [resetCoils, resetProductionData, startForSession]);

  const isAdmin = profile?.role === 'master';
  const readAll = profile?.role === 'master' || profile?.role === 'administration';
  const canSeeCoils = readAll;

  const handleTabSwitch = (tab: AppTab) => {
    const next: AppTab =
      tab === 'coils' && canSeeCoils
        ? 'coils'
        : tab === 'history'
          ? 'history'
          : 'production';
    setActiveTab(next);
    if (next === 'history') {
      setHistoryVisited(true);
      void loadHistoryRows();
    }
    if (next === 'coils') {
      setCoilsVisited(true);
    }
    if (next === 'coils' || (next === 'history' && canSeeCoils)) {
      void loadCoils();
    }
  };

  return (
    <>
      {checkingSession ? (
        <main className="session-loading" role="status" aria-live="polite">
          <span className="session-spinner" aria-hidden="true" />
          <span>Carregando o sistema…</span>
        </main>
      ) : !profile ? (
        <LoginScreen busy={loginBusy} error={loginError} onLogin={handleLogin} />
      ) : (
        <div className="wrap" id="app">
          <header className="top">
            <div className="brand">
              <img
                alt="Arames Brasil"
                className="brand-logo"
                src={ARAMES_LOGO_DATA_URL}
              />
            </div>

            <nav aria-label="Navegação principal" className="app-tabs" id="appTabs">
              <button
                className={`app-tab${activeTab === 'production' && !goalsOpen ? ' active' : ''}`}
                id="productionTab"
                type="button"
                onClick={() => handleTabSwitch('production')}
              >
                <ClipboardList aria-hidden="true" className="app-tab-icon" size={18} />
                <span>Produção</span>
              </button>
              {canSeeCoils && (
                <button
                  className={`app-tab${activeTab === 'coils' && !goalsOpen ? ' active' : ''}`}
                  id="coilsTab"
                  type="button"
                  onClick={() => handleTabSwitch('coils')}
                >
                  <Disc aria-hidden="true" className="app-tab-icon" size={18} />
                  <span>Bobinas</span>
                </button>
              )}
              <button
                className={`app-tab${goalsOpen ? ' active' : ''}`}
                id="goalsTab"
                type="button"
                onClick={() => setGoalsOpen(true)}
              >
                <Target aria-hidden="true" className="app-tab-icon" size={18} />
                <span>METAS</span>
              </button>
              <button
                className={`app-tab${activeTab === 'history' && !goalsOpen ? ' active' : ''}`}
                id="historyTab"
                type="button"
                onClick={() => handleTabSwitch('history')}
              >
                <History aria-hidden="true" className="app-tab-icon" size={18} />
                <span>Histórico</span>
              </button>
            </nav>

            <div className="who">
              <span className="who-name" title={profile.display_name}>
                {profile.display_name}
              </span>
              <PWAInstallButton />
              <button
                aria-label={
                  theme === 'dark' ? 'Ativar tema claro' : 'Ativar tema escuro'
                }
                className="btn secondary small theme-toggle-btn"
                id="themeToggleBtn"
                title={theme === 'dark' ? 'Tema claro' : 'Tema escuro'}
                type="button"
                onClick={toggleTheme}
              >
                {theme === 'dark' ? (
                  <Sun aria-hidden="true" size={15} />
                ) : (
                  <Moon aria-hidden="true" size={15} />
                )}
              </button>
              <button
                className="btn secondary small"
                id="logoutBtn"
                type="button"
                onClick={() => void handleLogout()}
              >
                Sair
              </button>
            </div>
          </header>

          {goalsOpen && (
            <Suspense fallback={null}>
              <GoalProgress
                allRows={currentRows}
                currentMonth={currentMonth}
                goalTargets={goalTargets}
                isAdmin={isAdmin}
                open={goalsOpen}
                profile={profile}
                readAll={readAll}
                onClose={() => setGoalsOpen(false)}
                onSaveGoal={handleSaveGoal}
              />
            </Suspense>
          )}

          {canSeeCoils && (activeTab === 'coils' || coilsVisited) && (
            <Suspense
              fallback={
                activeTab === 'coils' ? (
                  <div className="card empty">Carregando bobinas…</div>
                ) : null
              }
            >
              <CoilsPanel
                canSeeCoils={canSeeCoils}
                coilRows={coilRows}
                machineStatuses={machineStatuses}
                machineStatusError={machineStatusError}
                onUpdateMachineStatus={handleUpdateMachineStatus}
                coilsError={coilsError}
                coilsLoaded={coilsLoaded}
                coilsLoading={coilsLoading}
                currentMonth={currentMonth}
                isAdmin={isAdmin}
                todayStr={todayStr}
                visible={activeTab === 'coils' && canSeeCoils}
                onNotify={notify}
                onSaveCoil={handleSaveCoil}
                onUpdateCoil={handleUpdateCoil}
              />
            </Suspense>
          )}

          {(activeTab === 'history' || historyVisited) && (
            <Suspense
              fallback={
                activeTab === 'history' ? (
                  <div className="card empty">Carregando histórico…</div>
                ) : null
              }
            >
              <MonthlyHistoryPanel
                allRows={allRows}
                coilRows={coilRows}
                currentMonth={currentMonth}
                goalTargets={goalTargets}
                loadError={
                  historyLoadError ||
                  productionLoadError ||
                  (canSeeCoils ? coilsError : '')
                }
                loadingRows={loadingHistoryRows || (canSeeCoils && coilsLoading)}
                profile={profile}
                readAll={readAll}
                showCoils={canSeeCoils}
                visible={activeTab === 'history'}
                onNotify={notify}
                onRetryLoad={() => {
                  void loadCurrentRows().catch(() => undefined);
                  void loadHistoryRows(true);
                  if (canSeeCoils) void loadCoils(true);
                }}
              />
            </Suspense>
          )}

          <ProductionPanel
            allRows={allRows}
            currentMonth={currentMonth}
            goalTargets={goalTargets}
            isAdmin={isAdmin}
            loadError={productionLoadError}
            loadingRows={loadingCurrentRows}
            onlineOperators={onlineOperators}
            profile={profile}
            readAll={readAll}
            todayStr={todayStr}
            visible={activeTab === 'production'}
            onDeleteProduction={handleDeleteProduction}
            onNotify={notify}
            onRetryLoad={() => {
              void loadCurrentRows().catch(() => undefined);
            }}
            onLoadHistory={() => {
              void loadHistoryRows(true);
            }}
            historyLoading={loadingHistoryRows}
            historyLoadError={historyLoadError}
            onSaveProduction={handleSaveProduction}
          />
        </div>
      )}

      <OfflineIndicator />
      <div className={`toast${toastMsg ? '' : ' hidden'}`} id="toast">
        {toastMsg}
      </div>
      <div id="printArea" />
    </>
  );
}

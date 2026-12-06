import { useCallback, useEffect, useState } from 'react';
import {
  AudioWaveform,
  BookOpen,
  Box,
  CircleDashed,
  Gauge,
  Plus,
  User
} from 'lucide-react';
import { api } from './lib/api.js';
import { applyThemeToDocument } from './lib/themes.js';
import type { BootstrapPayload, ShotLog, SupplyItem, UserProfile } from './lib/types.js';
import { AddSupplyModal } from './components/AddSupplyModal.js';
import { AllLogsModal } from './components/AllLogsModal.js';
import { AuthScreen } from './components/AuthScreen.js';
import { BrandLogo } from './components/BrandLogo.js';
import { CalculatorsModal, type CalculatorToolId } from './components/CalculatorsModal.js';
import { ConfettiBurst } from './components/ConfettiBurst.js';
import { HomeTab } from './components/HomeTab.js';
import { LogShotModal } from './components/LogShotModal.js';
import { LogWeightEffectsModal } from './components/LogWeightEffectsModal.js';
import { ProgressTab } from './components/ProgressTab.js';
import { ReportsTab } from './components/ReportsTab.js';
import { SettingsModal } from './components/SettingsModal.js';
import { SupplyTab } from './components/SupplyTab.js';
import { WisdomTab } from './components/WisdomTab.js';

type ActiveTab = 'home' | 'progress' | 'reports' | 'wisdom' | 'supply';

export function App() {
  const [data, setData] = useState<BootstrapPayload | null>(null);
  const [authRequired, setAuthRequired] = useState(false);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<ActiveTab>('home');

  // Modals
  const [showLogShot, setShowLogShot] = useState(false);
  const [editingShot, setEditingShot] = useState<ShotLog | null>(null);
  const [showLogWeight, setShowLogWeight] = useState(false);
  const [editingLogDate, setEditingLogDate] = useState<string | undefined>(undefined);
  const [allLogsModal, setAllLogsModal] = useState<'logs' | 'import' | null>(null);
  const [showAddSupply, setShowAddSupply] = useState(false);
  const [scanSupplyOnOpen, setScanSupplyOnOpen] = useState(false);
  const [editingSupply, setEditingSupply] = useState<SupplyItem | null>(null);
  const [calculatorsTool, setCalculatorsTool] = useState<CalculatorToolId | null | undefined>(
    undefined
  );
  const [showSettings, setShowSettings] = useState(false);
  const [confettiKey, setConfettiKey] = useState(0);

  const loadBootstrap = useCallback(async () => {
    try {
      const payload = await api.bootstrap();
      setData(payload);
      setAuthRequired(false);
      applyThemeToDocument(
        payload.user.appearance.themeMode,
        payload.user.appearance.accentColor,
        payload.user.appearance.accentLightColor
      );
    } catch (err) {
      const status = (err as Error & { status?: number }).status;
      if (status === 401) {
        setAuthRequired(true);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBootstrap();
  }, [loadBootstrap]);

  function triggerCelebrationIfEnabled(profile: UserProfile) {
    if (profile.appearance.celebrationsEnabled) {
      setConfettiKey((k) => k + 1);
    }
  }

  function applyUpdate(next: BootstrapPayload) {
    setData(next);
    applyThemeToDocument(
      next.user.appearance.themeMode,
      next.user.appearance.accentColor,
      next.user.appearance.accentLightColor
    );
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <BrandLogo
            logoId="orbit"
            accentColor="#F97316"
            accentLightColor="#FB7185"
            className="w-12 h-12 animate-pulse"
          />
          <span className="text-sm text-[var(--dc-muted)]">Loading DoseCraft...</span>
        </div>
      </div>
    );
  }

  if (authRequired || !data) {
    return <AuthScreen onSuccess={loadBootstrap} />;
  }

  const { user, shots, dailyLogs, supplyItems, auth } = data;
  const accent = user.appearance.accentColor;

  const pageTitle =
    activeTab === 'home'
      ? 'Health control center'
      : activeTab === 'progress'
      ? 'Progress'
      : activeTab === 'reports'
      ? 'Reports'
      : activeTab === 'wisdom'
      ? 'Wisdom'
      : 'Supply';

  return (
    <div className="min-h-screen pb-28">
      <ConfettiBurst
        triggerKey={confettiKey}
        styleMode={user.appearance.celebrationStyle}
      />

      {/* Top Sticky Header */}
      <header className="sticky top-0 z-30 backdrop-blur-xl bg-[var(--dc-bg)]/85 border-b border-[var(--dc-border)] no-print">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <BrandLogo
              logoId={user.appearance.logoId}
              accentColor={user.appearance.accentColor}
              accentLightColor={user.appearance.accentLightColor}
              className="w-9 h-9 shrink-0"
            />
            <div className="min-w-0">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--dc-muted)]">
                DoseCraft
              </div>
              <h1 className="text-lg sm:text-xl font-bold tracking-tight truncate">
                {pageTitle}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {activeTab === 'supply' && (
              <button
                type="button"
                onClick={() => {
                  setEditingSupply(null);
                  setShowAddSupply(true);
                }}
                className="px-3.5 py-1.5 rounded-full text-xs font-semibold border border-[var(--dc-border-strong)] hover:border-[var(--dc-accent)] inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Add
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowSettings(true)}
              className="flex items-center gap-2 pl-2 pr-3 py-1.5 rounded-full dc-card-elevated hover:border-[var(--dc-accent)] transition cursor-pointer"
              title="Profile & Settings"
            >
              <span
                className="w-7 h-7 rounded-full flex items-center justify-center text-white text-xs font-bold"
                style={{ backgroundColor: accent }}
              >
                {user.displayName.slice(0, 2).toUpperCase() || <User className="w-4 h-4" />}
              </span>
              <span className="hidden sm:inline text-xs font-medium">{user.displayName}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="max-w-5xl mx-auto px-4 sm:px-6 pt-5">
        {activeTab === 'home' && (
          <HomeTab
            profile={user}
            shots={shots}
            dailyLogs={dailyLogs}
            supplyItems={supplyItems}
            onOpenLogShot={() => {
              setEditingShot(null);
              setShowLogShot(true);
            }}
            onOpenLogWeight={() => {
              setEditingLogDate(undefined);
              setShowLogWeight(true);
            }}
            onOpenAllLogs={() => setAllLogsModal('logs')}
            onOpenImport={() => setAllLogsModal('import')}
            onDismissImportCard={async () => {
              const next = await api.updateProfile({
                appearance: { ...user.appearance, hideImportCard: true }
              });
              applyUpdate(next);
            }}
            onNavigateTab={setActiveTab}
          />
        )}

        {activeTab === 'progress' && (
          <ProgressTab
            profile={user}
            shots={shots}
            dailyLogs={dailyLogs}
            supplyItems={supplyItems}
            onUpdateProfile={async (patch) => {
              const next = await api.updateProfile(patch);
              applyUpdate(next);
            }}
          />
        )}

        {activeTab === 'reports' && (
          <ReportsTab profile={user} shots={shots} dailyLogs={dailyLogs} />
        )}

        {activeTab === 'wisdom' && <WisdomTab profile={user} />}

        {activeTab === 'supply' && (
          <SupplyTab
            profile={user}
            shots={shots}
            supplyItems={supplyItems}
            onOpenAddSupply={() => {
              setEditingSupply(null);
              setScanSupplyOnOpen(false);
              setShowAddSupply(true);
            }}
            onOpenScanSupply={() => {
              setEditingSupply(null);
              setScanSupplyOnOpen(true);
              setShowAddSupply(true);
            }}
            onEditSupply={(item) => {
              setEditingSupply(item);
              setScanSupplyOnOpen(false);
              setShowAddSupply(true);
            }}
            onUpdateSupplyStatus={async (item, status) => {
              const next = await api.updateSupply(item.id, {
                status,
                remainingMg: status === 'empty' ? 0 : item.remainingMg
              });
              applyUpdate(next);
            }}
            onOpenCalculators={(toolId) => setCalculatorsTool(toolId ?? null)}
          />
        )}
      </main>

      {/* Floating Bottom Glassmorphic Pill Navigation Bar */}
      <nav
        aria-label="Primary navigation"
        className="fixed bottom-4 inset-x-0 z-40 px-4 flex justify-center pointer-events-none no-print"
      >
        <div className="dc-glass-pill pointer-events-auto rounded-full px-2 py-1.5 shadow-2xl flex items-center gap-1 sm:gap-2 max-w-md w-full justify-between">
          {(
            [
              { id: 'home', label: 'Home', Icon: CircleDashed },
              { id: 'progress', label: 'Progress', Icon: Gauge },
              { id: 'reports', label: 'Reports', Icon: BookOpen },
              { id: 'wisdom', label: 'Wisdom', Icon: AudioWaveform },
              { id: 'supply', label: 'Supply', Icon: Box }
            ] as const
          ).map(({ id, label, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className="flex-1 flex flex-col items-center justify-center py-1.5 px-2 rounded-full transition cursor-pointer"
                style={
                  active
                    ? {
                        backgroundColor: 'var(--dc-accent-soft)',
                        color: user.appearance.accentLightColor
                      }
                    : { color: 'var(--dc-muted)' }
                }
              >
                <Icon className="w-5 h-5" />
                <span className="text-[11px] font-medium mt-0.5">{label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Modals */}
      {showLogShot && (
        <LogShotModal
          profile={user}
          shots={shots}
          supplyItems={supplyItems}
          editingShot={editingShot}
          onClose={() => {
            setShowLogShot(false);
            setEditingShot(null);
          }}
          onSave={async (payload) => {
            const next = payload.id
              ? await api.updateShot(payload.id, payload)
              : await api.createShot(payload);
            applyUpdate(next);
            triggerCelebrationIfEnabled(next.user);
          }}
          onDelete={async (id) => {
            const next = await api.deleteShot(id);
            applyUpdate(next);
          }}
        />
      )}

      {showLogWeight && (
        <LogWeightEffectsModal
          profile={user}
          dailyLogs={dailyLogs}
          initialDate={editingLogDate}
          onClose={() => {
            setShowLogWeight(false);
            setEditingLogDate(undefined);
          }}
          onSave={async (payload) => {
            const next = await api.upsertDailyLog(payload);
            applyUpdate(next);
            triggerCelebrationIfEnabled(next.user);
          }}
          onDelete={async (id) => {
            const next = await api.deleteDailyLog(id);
            applyUpdate(next);
          }}
        />
      )}

      {allLogsModal && (
        <AllLogsModal
          profile={user}
          shots={shots}
          dailyLogs={dailyLogs}
          initialTab={allLogsModal}
          onClose={() => setAllLogsModal(null)}
          onEditShot={(shot) => {
            setAllLogsModal(null);
            setEditingShot(shot);
            setShowLogShot(true);
          }}
          onDeleteShot={async (id) => {
            const next = await api.deleteShot(id);
            applyUpdate(next);
          }}
          onEditDailyLog={(date) => {
            setEditingLogDate(date);
            setShowLogWeight(true);
          }}
          onDeleteDailyLog={async (id) => {
            const next = await api.deleteDailyLog(id);
            applyUpdate(next);
          }}
          onImport={async (format, content) => {
            const res = await api.importData(format, content);
            applyUpdate(res.bootstrap);
            return { imported: res.imported, skipped: res.skipped };
          }}
          onLoadDemo={async () => {
            const next = await api.loadDemoJourney();
            applyUpdate(next);
          }}
        />
      )}

      {showAddSupply && (
        <AddSupplyModal
          profile={user}
          editingItem={editingSupply}
          prescriptions={data.prescriptions ?? []}
          existingSupply={supplyItems}
          initialScanOpen={scanSupplyOnOpen}
          onClose={() => {
            setShowAddSupply(false);
            setScanSupplyOnOpen(false);
            setEditingSupply(null);
          }}
          onSave={async (payload) => {
            const next = payload.id
              ? await api.updateSupply(payload.id, payload)
              : await api.createSupply(payload);
            applyUpdate(next);
          }}
          onDelete={async (id) => {
            const next = await api.deleteSupply(id);
            applyUpdate(next);
          }}
        />
      )}

      {calculatorsTool !== undefined && (
        <CalculatorsModal
          profile={user}
          initialToolId={calculatorsTool}
          onClose={() => setCalculatorsTool(undefined)}
        />
      )}

      {showSettings && (
        <SettingsModal
          profile={user}
          auth={auth}
          onClose={() => setShowSettings(false)}
          onSaveProfile={async (patch) => {
            const next = await api.updateProfile(patch);
            applyUpdate(next);
          }}
          onOpenAllLogs={() => setAllLogsModal('logs')}
          onOpenCalculators={() => setCalculatorsTool(null)}
          onLogout={async () => {
            await api.logout();
            setShowSettings(false);
            setAuthRequired(true);
            setData(null);
          }}
          onRefreshBootstrap={loadBootstrap}
          onTriggerConfetti={() => setConfettiKey((k) => k + 1)}
        />
      )}
    </div>
  );
}

export default App;

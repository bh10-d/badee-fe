import { X } from 'lucide-react';
import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { api, getAuthToken, setAuthToken } from '@/api';
import { AddPrinterModal } from '@/components/devices/AddPrinterModal';
import { FarmAnalyticsPanel } from '@/components/farm/FarmAnalyticsPanel';
import { FilamentSpoolsPanel } from '@/components/farm/FilamentSpoolsPanel';
import { OrdersPipelineView } from '@/components/farm/OrdersPipelineView';
import { PrintQueueView } from '@/components/farm/PrintQueueView';
import { RentalsTab } from '@/components/farm/RentalsTab';
import { AccountSettingsView } from '@/components/layout/AccountSettingsView';
import { AppHeader } from '@/components/layout/AppHeader';
import { AppSidebar, type AppTab } from '@/components/layout/AppSidebar';
import { FleetGrid } from '@/components/layout/FleetGrid';
import { FleetKpiStrip, type FleetStatusFilter } from '@/components/layout/FleetKpiStrip';
import { LoginView } from '@/components/layout/LoginView';
import {
  AppShellSkeleton,
  DatasetHubSkeleton,
  PrinterConsoleSkeleton,
  SlicerStudioSkeleton,
  TableViewSkeleton,
} from '@/components/ui/skeleton';
import { useI18n } from '@/lib/i18n';
import type {
  AuthUser,
  BrandCatalog,
  PrinterRecord,
  PrintJobRecord,
  PrintOrderRecord,
  RentalSessionRecord,
  UnifiedPrinterState,
} from '@/types';

const AdminDevicesTab = lazy(() =>
  import('@/components/devices/AdminDevicesTab').then((m) => ({ default: m.AdminDevicesTab })),
);
const SlicerStudioView = lazy(() =>
  import('@/components/slicer/SlicerStudioView').then((m) => ({ default: m.SlicerStudioView })),
);
const PrinterConsoleView = lazy(() =>
  import('@/components/devices/console/PrinterConsoleView').then((m) => ({
    default: m.PrinterConsoleView,
  })),
);
const DatasetHubView = lazy(() =>
  import('@/components/dataset/DatasetHubView').then((m) => ({
    default: m.DatasetHubView,
  })),
);
const FarmLoopStudioView = lazy(() =>
  import('@/components/farmloop/FarmLoopStudioView').then((m) => ({
    default: m.FarmLoopStudioView,
  })),
);

const VALID_TABS: readonly AppTab[] = [
  'farm',
  'slicer',
  'farmloop',
  'queue',
  'orders',
  'spools',
  'analytics',
  'dataset',
  'rentals',
  'devices',
  'account',
];

function readTabFromHash(): AppTab {
  const raw = window.location.hash.replace(/^#\/?/, '').trim();
  return (VALID_TABS as readonly string[]).includes(raw) ? (raw as AppTab) : 'farm';
}

export function App() {
  const { bi } = useI18n();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [tab, setTab] = useState<AppTab>(() => readTabFromHash());
  const [theme, setTheme] = useState<'dark' | 'light'>(() =>
    document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light',
  );
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('badee-sidebar-collapsed') === '1';
    } catch {
      return false;
    }
  });
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [fleetFilter, setFleetFilter] = useState<FleetStatusFilter>('all');

  const [printers, setPrinters] = useState<PrinterRecord[]>([]);
  const [queue, setQueue] = useState<PrintJobRecord[]>([]);
  const [orders, setOrders] = useState<PrintOrderRecord[]>([]);
  const [rentals, setRentals] = useState<RentalSessionRecord[]>([]);
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [catalog, setCatalog] = useState<BrandCatalog>({
    elegoo: ['cc2'],
    anycubic: ['kobra-x'],
    bambu: ['a1', 'a1-mini'],
    flashforge: ['creator-5-pro', 'creator-5'],
  });
  const [loading, setLoading] = useState(true);
  const [wsOnline, setWsOnline] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [selectedPrinterId, setSelectedPrinterId] = useState<string | null>(null);
  const [datasetDraftsCount, setDatasetDraftsCount] = useState(0);

  const isStaff = user?.role === 'admin' || user?.role === 'operator';

  useEffect(() => {
    const onHashChange = () => {
      setTab(readTabFromHash());
      setSelectedPrinterId(null);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const navigateTab = useCallback((nextTab: AppTab) => {
    setSelectedPrinterId(null);
    setTab(nextTab);
    if (window.location.hash !== `#${nextTab}`) {
      window.history.replaceState(null, '', `#${nextTab}`);
    }
  }, []);

  useEffect(() => {
    const token = getAuthToken();
    if (!token) {
      setAuthChecked(true);
      return;
    }
    api
      .me()
      .then((u) => setUser(u))
      .catch(() => setAuthToken(null))
      .finally(() => setAuthChecked(true));
  }, []);

  const refreshAll = useCallback(async () => {
    if (!user) return;
    try {
      const [printerList, rentalList] = await Promise.all([api.getPrinters(), api.getRentals()]);
      setPrinters(printerList);
      setRentals(rentalList);

      if (user.role === 'admin' || user.role === 'operator') {
        const [queueList, orderList, brandCatalog] = await Promise.all([
          api.getQueue(),
          api.getOrders(),
          api.getCatalog(),
        ]);
        setQueue(queueList);
        setOrders(orderList);
        setCatalog(brandCatalog);
        if (user.role === 'admin') {
          setUsers(await api.getUsers());
        }
      }
      if (user.role === 'admin' || user.role === 'operator') {
        void api
          .getDatasetStats()
          .then((st) => setDatasetDraftsCount(st.draftCount))
          .catch(() => undefined);
      }
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  useEffect(() => {
    if (!user) return;
    const token = getAuthToken();
    if (!token) return;

    let ws: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let closed = false;

    const connect = () => {
      const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
      ws = new WebSocket(`${proto}//${location.host}/ws?token=${encodeURIComponent(token)}`);
      ws.onopen = () => setWsOnline(true);
      ws.onclose = () => {
        setWsOnline(false);
        if (!closed) reconnectTimer = setTimeout(connect, 3000);
      };
      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data) as {
            type: string;
            printers?: UnifiedPrinterState[];
          };
          if ((msg.type === 'snapshot' || msg.type === 'telemetry_batch') && Array.isArray(msg.printers)) {
            const updates = new Map(msg.printers.map((s) => [s.printerId, s]));
            setPrinters((prev) =>
              prev.map((p) => {
                const live = updates.get(p.id);
                return live ? { ...p, live } : p;
              }),
            );
          }
        } catch {
          /* ignore malformed frames */
        }
      };
    };

    connect();
    return () => {
      closed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      ws?.close();
    };
  }, [user]);

  const applyTheme = useCallback((next: 'dark' | 'light') => {
    setTheme(next);
    document.documentElement.setAttribute('data-theme', next);
    localStorage.setItem('printfarm-theme', next);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', next === 'dark' ? '#090a0d' : '#fafafc');
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      localStorage.setItem('printfarm-theme', next);
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute('content', next === 'dark' ? '#090a0d' : '#fafafc');
      return next;
    });
  }, []);

  const applySidebarCollapsed = useCallback((next: boolean) => {
    setSidebarCollapsed(next);
    try {
      localStorage.setItem('badee-sidebar-collapsed', next ? '1' : '0');
    } catch {
      /* ignore storage errors */
    }
  }, []);

  const handleRefreshAll = useCallback(() => {
    void refreshAll();
  }, [refreshAll]);

  const handleDatasetStatsUpdated = useCallback((st: { draftCount: number }) => {
    setDatasetDraftsCount(st.draftCount);
  }, []);

  const toggleSidebarCollapsed = useCallback(() => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('badee-sidebar-collapsed', next ? '1' : '0');
      } catch {
        /* ignore storage errors */
      }
      return next;
    });
  }, []);

  const kpis = useMemo(() => {
    const online = printers.filter((p) => p.live?.connectionState === 'connected').length;
    const printing = printers.filter((p) => p.live?.workState === 'printing').length;
    const awaitingBed = printers.filter((p) => {
      const w = p.live?.workState;
      const active = w === 'printing' || w === 'paused' || w === 'busy';
      return !active && p.bedStatus !== 'clean';
    }).length;
    const alerts = printers.filter(
      (p) =>
        p.live?.workState === 'error' ||
        p.live?.workState === 'estop' ||
        (p.live?.hmsAlerts?.some((a) => a.severity === 'error' || a.severity === 'warn') ?? false),
    ).length;
    return { online, printing, awaitingBed, alerts };
  }, [printers]);

  const selectedPrinter = useMemo(
    () => (selectedPrinterId ? (printers.find((p) => p.id === selectedPrinterId) ?? null) : null),
    [printers, selectedPrinterId],
  );

  if (!authChecked) {
    return <AppShellSkeleton />;
  }
  if (!user) {
    return <LoginView theme={theme} onToggleTheme={toggleTheme} onAuthenticated={(u) => setUser(u)} />;
  }

  // Full-screen CAD Slicer Studio mode
  if (tab === 'slicer' && isStaff && !selectedPrinterId) {
    return (
      <div className="flex h-dvh w-screen flex-col overflow-hidden bg-background text-foreground">
        {error && (
          <div
            role="alert"
            className="flex items-center justify-between border-b border-destructive/45 bg-destructive/15 px-4 py-1.5 text-xs text-destructive"
          >
            <span>{error}</span>
            <button
              type="button"
              onClick={() => setError(null)}
              aria-label={bi('Đóng thông báo lỗi', 'Dismiss error')}
              className="ml-3 rounded p-0.5 hover:bg-destructive/20 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}
        <div className="min-h-0 flex-1">
          <Suspense fallback={<SlicerStudioSkeleton />}>
            <SlicerStudioView
              printers={printers}
              theme={theme}
              onToggleTheme={toggleTheme}
              onBack={() => navigateTab('farm')}
              onDispatched={handleRefreshAll}
              onOpenConsole={(pid) => {
                navigateTab('farm');
                setSelectedPrinterId(pid);
              }}
              onError={setError}
            />
          </Suspense>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh bg-background text-foreground">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[100] focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-xs focus:font-medium focus:text-primary-foreground"
      >
        {bi('Chuyển tới nội dung chính', 'Skip to main content')}
      </a>

      <AppSidebar
        user={user}
        tab={tab}
        selectedPrinterId={selectedPrinterId}
        counts={{
          printers: printers.length,
          onlinePrinters: kpis.online,
          queued: queue.filter((j) => j.status === 'queued').length,
          pendingOrders: orders.filter((o) => o.status === 'quoted' || o.status === 'paid').length,
          activeRentals: rentals.filter((r) => r.status === 'active').length,
          datasetDrafts: datasetDraftsCount,
        }}
        collapsed={sidebarCollapsed}
        mobileOpen={mobileNavOpen}
        onToggleCollapse={toggleSidebarCollapsed}
        onCloseMobile={() => setMobileNavOpen(false)}
        onSelectTab={navigateTab}
        onSignOut={() => {
          setAuthToken(null);
          setUser(null);
        }}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <AppHeader
          user={user}
          tab={tab}
          theme={theme}
          selectedPrinterName={selectedPrinter?.name ?? null}
          wsOnline={wsOnline}
          onOpenMobileNav={() => setMobileNavOpen(true)}
          onBackToFleet={() => setSelectedPrinterId(null)}
          onToggleTheme={toggleTheme}
          onOpenAddPrinter={() => setShowAddModal(true)}
        />

        <main id="main-content" className="w-full flex-1 space-y-6 px-4 py-5 lg:px-7 lg:py-6">
          {error && (
            <div
              role="alert"
              className="flex items-center justify-between gap-3 rounded-md border border-destructive/45 bg-destructive/12 px-3.5 py-2.5 text-sm text-destructive"
            >
              <span>{error}</span>
              <button
                type="button"
                onClick={() => setError(null)}
                aria-label={bi('Đóng thông báo lỗi', 'Dismiss error')}
                className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded hover:bg-destructive/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}

          {selectedPrinterId ? (
            <Suspense fallback={<PrinterConsoleSkeleton />}>
              <PrinterConsoleView
                printerId={selectedPrinterId}
                liveOverride={selectedPrinter?.live ?? null}
                userRole={user.role}
                onBack={() => setSelectedPrinterId(null)}
                onChanged={handleRefreshAll}
              />
            </Suspense>
          ) : (
            <>
              {tab === 'farm' && (
                <>
                  <FleetKpiStrip
                    online={kpis.online}
                    total={printers.length}
                    printing={kpis.printing}
                    awaitingBed={kpis.awaitingBed}
                    alerts={kpis.alerts}
                    loading={loading && printers.length === 0}
                    activeFilter={fleetFilter}
                    onSelectFilter={setFleetFilter}
                  />
                  <FleetGrid
                    printers={printers}
                    loading={loading}
                    isStaff={isStaff}
                    statusFilter={fleetFilter}
                    onClearStatusFilter={() => setFleetFilter('all')}
                    onAddPrinter={() => setShowAddModal(true)}
                    onSelectPrinter={(id) => setSelectedPrinterId(id)}
                    onRefresh={handleRefreshAll}
                  />
                </>
              )}

              {tab === 'farmloop' && isStaff && (
                <Suspense fallback={<TableViewSkeleton rows={5} showTabs />}>
                  <FarmLoopStudioView printers={printers} onChanged={handleRefreshAll} onError={setError} />
                </Suspense>
              )}

              {tab === 'queue' && isStaff && (
                <PrintQueueView
                  queue={queue}
                  printers={printers}
                  onChanged={handleRefreshAll}
                  onOpenConsole={(pid) => {
                    navigateTab('farm');
                    setSelectedPrinterId(pid);
                  }}
                  onError={setError}
                />
              )}

              {tab === 'orders' && isStaff && (
                <OrdersPipelineView
                  orders={orders}
                  printers={printers}
                  onChanged={handleRefreshAll}
                  onError={setError}
                />
              )}

              {tab === 'spools' && isStaff && <FilamentSpoolsPanel printers={printers} onError={setError} />}

              {tab === 'analytics' && isStaff && <FarmAnalyticsPanel onError={setError} />}

              {tab === 'dataset' && isStaff && (
                <Suspense fallback={<DatasetHubSkeleton />}>
                  <DatasetHubView printers={printers} onStatsUpdated={handleDatasetStatsUpdated} />
                </Suspense>
              )}

              {tab === 'rentals' && (
                <RentalsTab
                  user={user}
                  printers={printers}
                  users={users}
                  rentals={rentals}
                  onChanged={handleRefreshAll}
                  onError={setError}
                />
              )}

              {tab === 'devices' && user.role === 'admin' && (
                <Suspense fallback={<TableViewSkeleton rows={5} showTabs />}>
                  <AdminDevicesTab
                    printers={printers}
                    onChanged={handleRefreshAll}
                    onError={setError}
                    onOpenConsole={(id) => setSelectedPrinterId(id)}
                    onOpenAddModal={() => setShowAddModal(true)}
                  />
                </Suspense>
              )}

              {tab === 'account' && (
                <AccountSettingsView
                  user={user}
                  users={users}
                  theme={theme}
                  sidebarCollapsed={sidebarCollapsed}
                  onSetTheme={applyTheme}
                  onSetSidebarCollapsed={applySidebarCollapsed}
                  onUserUpdated={(updated) => setUser(updated)}
                  onUsersChanged={handleRefreshAll}
                  onSignOut={() => {
                    setAuthToken(null);
                    setUser(null);
                  }}
                />
              )}
            </>
          )}
        </main>
      </div>

      {showAddModal && (
        <AddPrinterModal
          catalog={catalog}
          userRole={user.role}
          onClose={() => setShowAddModal(false)}
          onCreated={() => void refreshAll()}
        />
      )}
    </div>
  );
}

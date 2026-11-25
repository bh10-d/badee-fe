import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Cpu,
  KeyRound,
  Layers,
  ListOrdered,
  LogOut,
  Moon,
  Package,
  Plus,
  ServerCog,
  SlidersHorizontal,
  Sun,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { api, getAuthToken, setAuthToken } from '@/api';
import { AddPrinterModal } from '@/components/AddPrinterModal';
import { AdminDevicesTab } from '@/components/AdminDevicesTab';
import { BatchPlannerPanel } from '@/components/BatchPlannerPanel';
import { LoginView } from '@/components/LoginView';
import { PrinterConsoleView } from '@/components/PrinterConsoleView';
import { RentalsTab } from '@/components/RentalsTab';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input, Select } from '@/components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { cn } from '@/lib/utils';
import type {
  AuthUser,
  BrandCatalog,
  PrinterRecord,
  PrintJobRecord,
  PrintOrderRecord,
  RentalSessionRecord,
  UnifiedPrinterState,
} from '@/types';

type Tab = 'farm' | 'queue' | 'orders' | 'rentals' | 'devices';

export function App() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [tab, setTab] = useState<Tab>('farm');
  const [theme, setTheme] = useState<'dark' | 'light'>(() =>
    document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark',
  );
  const [printers, setPrinters] = useState<PrinterRecord[]>([]);
  const [queue, setQueue] = useState<PrintJobRecord[]>([]);
  const [orders, setOrders] = useState<PrintOrderRecord[]>([]);
  const [rentals, setRentals] = useState<RentalSessionRecord[]>([]);
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [catalog, setCatalog] = useState<BrandCatalog>({ elegoo: ['cc2'], anycubic: ['kobra-x'] });
  const [loading, setLoading] = useState(true);
  const [wsOnline, setWsOnline] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [selectedPrinterId, setSelectedPrinterId] = useState<string | null>(null);

  const [newFilename, setNewFilename] = useState('');
  const [newJobPrinterId, setNewJobPrinterId] = useState('');

  const isStaff = user?.role === 'admin' || user?.role === 'operator';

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
          if (
            (msg.type === 'snapshot' || msg.type === 'telemetry_batch') &&
            Array.isArray(msg.printers)
          ) {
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

  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    document.documentElement.setAttribute('data-theme', next);
    localStorage.setItem('printfarm-theme', next);
  };

  const kpis = useMemo(() => {
    const online = printers.filter((p) => p.live?.connectionState === 'connected').length;
    const printing = printers.filter((p) => p.live?.workState === 'printing').length;
    const awaitingBed = printers.filter((p) => p.bedStatus !== 'clean').length;
    const alerts = printers.filter(
      (p) => p.live?.workState === 'error' || p.live?.workState === 'estop',
    ).length;
    return { online, printing, awaitingBed, alerts };
  }, [printers]);

  const handleEnqueue = async (e: FormEvent) => {
    e.preventDefault();
    if (!newFilename.trim()) return;
    try {
      await api.enqueueJob({
        filename: newFilename.trim(),
        printerId: newJobPrinterId || null,
      });
      setNewFilename('');
      await refreshAll();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  if (!authChecked) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-muted-foreground">
        Checking session...
      </div>
    );
  }
  if (!user) {
    return <LoginView onAuthenticated={(u) => setUser(u)} />;
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-40 flex h-14 items-center justify-between gap-4 border-b border-border bg-card px-4 lg:px-6">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-sm bg-primary text-primary-foreground">
            <Cpu className="h-4 w-4" aria-hidden="true" />
          </span>
          <span className="text-sm font-bold tracking-tight">PrintFarm Console</span>
          <Badge variant="outline">{user.role}</Badge>
        </div>

        <nav
          className="flex items-center gap-1 overflow-x-auto rounded-md border border-border bg-muted p-1"
          aria-label="Primary views"
        >
          {(
            [
              { id: 'farm', label: isStaff ? 'Fleet' : 'My Printers', count: printers.length, icon: Layers, show: true },
              { id: 'queue', label: 'Queue', count: queue.filter((j) => j.status === 'queued').length, icon: ListOrdered, show: isStaff },
              { id: 'orders', label: 'Orders', count: orders.filter((o) => o.status === 'quoted' || o.status === 'paid').length, icon: Package, show: isStaff },
              { id: 'rentals', label: 'Rentals', count: rentals.filter((r) => r.status === 'active').length, icon: KeyRound, show: true },
              { id: 'devices', label: 'Devices', count: printers.filter((p) => p.isEnabled).length, icon: ServerCog, show: user.role === 'admin' },
            ] as const
          )
            .filter((item) => item.show)
            .map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={cn(
                    'inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-sm px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer',
                    tab === item.id
                      ? 'bg-primary text-primary-foreground'
                      : 'text-muted-foreground hover:bg-accent hover:text-foreground',
                  )}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{item.label}</span>
                  <span className="tabular opacity-80">({item.count})</span>
                </button>
              );
            })}
        </nav>

        <div className="flex items-center gap-2">
          <Badge variant={wsOnline ? 'success' : 'outline'}>
            {wsOnline ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
            {wsOnline ? 'Live' : 'Offline'}
          </Badge>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={toggleTheme}
            aria-label="Toggle color theme"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </Button>
          {isStaff && (
            <Button type="button" size="sm" onClick={() => setShowAddModal(true)}>
              <Plus className="h-3.5 w-3.5" /> Add Printer
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            title="Sign out"
            aria-label="Sign out"
            onClick={() => {
              setAuthToken(null);
              setUser(null);
            }}
          >
            <LogOut className="h-4 w-4" />
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-5 p-4 lg:p-6">
        {error && (
          <div
            role="alert"
            className="rounded-md border border-destructive/50 bg-destructive/15 px-3.5 py-2.5 text-sm text-destructive"
          >
            {error}
          </div>
        )}

        {selectedPrinterId ? (
          <PrinterConsoleView
            printerId={selectedPrinterId}
            liveOverride={printers.find((p) => p.id === selectedPrinterId)?.live ?? null}
            userRole={user.role}
            onBack={() => setSelectedPrinterId(null)}
            onChanged={() => void refreshAll()}
          />
        ) : (
          <>
            <section
              className="grid grid-cols-2 divide-y divide-border overflow-hidden rounded-md border border-border bg-card md:grid-cols-4 md:divide-x md:divide-y-0"
              aria-label="Fleet summary"
            >
          <div className="p-4">
            <div className="text-xs font-medium text-muted-foreground">Printers Online</div>
            <div className="mt-1 text-2xl font-semibold tracking-tight tabular">
              {kpis.online} / {printers.length}
            </div>
          </div>
          <div className="p-4">
            <div className="text-xs font-medium text-muted-foreground">Printing Now</div>
            <div className="mt-1 text-2xl font-semibold tracking-tight tabular">{kpis.printing}</div>
          </div>
          <div className="p-4">
            <div className="text-xs font-medium text-muted-foreground">Awaiting Bed Clear</div>
            <div className="mt-1 text-2xl font-semibold tracking-tight tabular">
              {kpis.awaitingBed}
            </div>
          </div>
          <div className="p-4">
            <div className="text-xs font-medium text-muted-foreground">Active Alerts</div>
            <div className="mt-1 text-2xl font-semibold tracking-tight tabular">{kpis.alerts}</div>
          </div>
        </section>

        {tab === 'farm' && (
          <>
            {loading ? (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                <div className="h-48 animate-pulse rounded-md border border-border bg-card" />
                <div className="h-48 animate-pulse rounded-md border border-border bg-card" />
                <div className="h-48 animate-pulse rounded-md border border-border bg-card" />
              </div>
            ) : printers.length === 0 ? (
              <Card className="p-12 text-center">
                <p className="mb-4 text-sm text-muted-foreground">
                  {isStaff
                    ? 'No printers registered in PostgreSQL yet.'
                    : 'You do not have any active rented printers right now.'}
                </p>
                {isStaff && (
                  <Button type="button" onClick={() => setShowAddModal(true)}>
                    <Plus className="h-4 w-4" /> Add your first Elegoo or Anycubic printer
                  </Button>
                )}
              </Card>
            ) : (
              <section
                className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3"
                aria-label="Printer fleet"
              >
                {printers.map((p) => {
                  const work = p.live?.workState ?? 'offline';
                  const badgeVariant =
                    work === 'printing'
                      ? 'success'
                      : work === 'error' || work === 'estop'
                        ? 'destructive'
                        : p.bedStatus !== 'clean'
                          ? 'warning'
                          : 'outline';
                  const progress = Math.min(100, p.live?.print?.progress ?? 0);

                  return (
                    <Card
                      key={p.id}
                      className={cn('hover:border-foreground/25', !p.isEnabled && 'opacity-65')}
                    >
                      <CardHeader>
                        <div className="min-w-0">
                          <CardTitle className="truncate">{p.name}</CardTitle>
                          <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground tabular">
                            <span>
                              {p.brand}/{p.model}
                            </span>
                            <span>{p.ip}</span>
                          </div>
                        </div>
                        <Badge variant={!p.isEnabled ? 'outline' : badgeVariant}>
                          {!p.isEnabled ? 'Excluded' : (p.live?.statusText ?? 'Offline')}
                        </Badge>
                      </CardHeader>

                      <CardContent className="space-y-3">
                        <div className="grid grid-cols-2 divide-x divide-border rounded-sm border border-border bg-muted">
                          <div className="px-3 py-2">
                            <div className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                              Nozzle
                            </div>
                            <div className="mt-0.5 text-sm font-semibold tabular">
                              {p.live?.temperatures.nozzle.actual ?? 0}° /{' '}
                              {p.live?.temperatures.nozzle.target ?? 0}°C
                            </div>
                          </div>
                          <div className="px-3 py-2">
                            <div className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                              Bed
                            </div>
                            <div className="mt-0.5 text-sm font-semibold tabular">
                              {p.live?.temperatures.bed.actual ?? 0}° /{' '}
                              {p.live?.temperatures.bed.target ?? 0}°C
                            </div>
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs text-muted-foreground">
                            <span className="truncate">
                              {p.live?.print?.filename || 'No active job'}
                            </span>
                            <span className="tabular font-medium text-foreground">{progress}%</span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                            <div
                              className="h-full bg-primary transition-[width] duration-300"
                              style={{ width: `${progress}%` }}
                            />
                          </div>
                        </div>
                      </CardContent>

                      <CardFooter>
                        <div className="flex items-center gap-1.5">
                          <Badge variant="outline">{p.mode}</Badge>
                          <Badge variant={p.bedStatus !== 'clean' ? 'warning' : 'outline'}>
                            Bed: {p.bedStatus}
                          </Badge>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {isStaff && p.bedStatus !== 'clean' && (
                            <Button
                              type="button"
                              variant="warning"
                              size="sm"
                              onClick={() => void api.confirmBedClear(p.id).then(refreshAll)}
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" /> Clear
                            </Button>
                          )}
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={() => setSelectedPrinterId(p.id)}
                          >
                            <SlidersHorizontal className="h-3.5 w-3.5" /> Open Console
                          </Button>
                        </div>
                      </CardFooter>
                    </Card>
                  );
                })}
              </section>
            )}
          </>
        )}

        {tab === 'queue' && isStaff && (
          <Card>
            <CardHeader className="flex-col items-stretch gap-3 border-b border-border sm:flex-row sm:items-center">
              <CardTitle>Farm Print Queue</CardTitle>
              <form onSubmit={handleEnqueue} className="flex flex-wrap items-center gap-2">
                <Input
                  className="h-8 w-52 text-xs tabular"
                  placeholder="benchy.gcode or part.3mf"
                  value={newFilename}
                  onChange={(e) => setNewFilename(e.target.value)}
                />
                <Select
                  className="h-8 w-44 text-xs"
                  value={newJobPrinterId}
                  onChange={(e) => setNewJobPrinterId(e.target.value)}
                >
                  <option value="">Any Pool Printer</option>
                  {printers.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </Select>
                <Button type="submit" size="sm">
                  <Plus className="h-3.5 w-3.5" /> Enqueue
                </Button>
              </form>
            </CardHeader>

            {queue.length === 0 ? (
              <div className="p-10 text-center text-sm text-muted-foreground">Queue is empty.</div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>File</TableHead>
                    <TableHead>Target Printer</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {queue.map((job) => (
                    <TableRow key={job.id}>
                      <TableCell className="tabular font-medium">{job.filename}</TableCell>
                      <TableCell>{job.printer?.name ?? 'Unassigned Pool'}</TableCell>
                      <TableCell>
                        <Badge variant="outline">{job.status}</Badge>
                      </TableCell>
                      <TableCell>
                        {job.status === 'queued' && (
                          <div className="flex items-center gap-1.5">
                            {job.printerId && (
                              <Button
                                type="button"
                                size="sm"
                                onClick={() =>
                                  void api
                                    .dispatchJob(job.id, job.printerId!)
                                    .then(refreshAll)
                                    .catch((err: Error) => setError(err.message))
                                }
                              >
                                Start
                              </Button>
                            )}
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => void api.cancelJob(job.id).then(refreshAll)}
                            >
                              Cancel
                            </Button>
                          </div>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Card>
        )}

        {tab === 'orders' && isStaff && (
          <div className="space-y-4">
            <BatchPlannerPanel
              printers={printers}
              ordersSignature={orders.map((o) => `${o.id}:${o.status}`).join('|')}
              onApproved={() => void refreshAll()}
              onError={(msg) => setError(msg)}
            />
            <Card>
              <CardHeader className="items-center border-b border-border">
                <CardTitle>On-Demand Orders (Manual Control)</CardTitle>
                <span className="text-xs text-muted-foreground">
                  Approve individual orders manually or cancel at any time
                </span>
              </CardHeader>
            {orders.length === 0 ? (
              <div className="p-10 text-center text-sm text-muted-foreground">
                No on-demand orders yet.
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Order</TableHead>
                    <TableHead>Customer</TableHead>
                    <TableHead>File &amp; Material</TableHead>
                    <TableHead>Qty / Grams</TableHead>
                    <TableHead>Total</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {orders.map((order) => (
                    <TableRow key={order.id}>
                      <TableCell className="tabular font-medium">{order.orderCode}</TableCell>
                      <TableCell>
                        <div>{order.customerName}</div>
                        <div className="text-xs text-muted-foreground">{order.customerEmail}</div>
                      </TableCell>
                      <TableCell>
                        <div className="tabular text-xs">{order.filename}</div>
                        <div className="text-xs text-muted-foreground">{order.material.name}</div>
                      </TableCell>
                      <TableCell className="tabular text-xs">
                        {order.quantity} × {order.estimatedGrams}g
                      </TableCell>
                      <TableCell className="tabular font-medium">
                        {order.totalPriceVnd.toLocaleString('vi-VN')} ₫
                      </TableCell>
                      <TableCell>
                        <Badge variant={order.priority === 'express' ? 'warning' : 'outline'}>
                          {order.status}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        {(order.status === 'quoted' || order.status === 'paid') && (
                          <div className="flex items-center gap-1.5">
                            <Button
                              type="button"
                              size="sm"
                              onClick={() =>
                                void api
                                  .approveOrder(order.id)
                                  .then(refreshAll)
                                  .catch((err: Error) => setError(err.message))
                              }
                            >
                              Approve &amp; Queue
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => void api.cancelOrder(order.id).then(refreshAll)}
                            >
                              Cancel
                            </Button>
                          </div>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
            </Card>
          </div>
        )}

        {tab === 'rentals' && (
          <RentalsTab
            user={user}
            printers={printers}
            users={users}
            rentals={rentals}
            onChanged={() => void refreshAll()}
            onError={(msg) => setError(msg)}
          />
        )}

        {tab === 'devices' && user.role === 'admin' && (
          <AdminDevicesTab
            printers={printers}
            onChanged={() => void refreshAll()}
            onError={(msg) => setError(msg)}
            onOpenConsole={(id) => setSelectedPrinterId(id)}
            onOpenAddModal={() => setShowAddModal(true)}
          />
        )}
          </>
        )}
      </main>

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

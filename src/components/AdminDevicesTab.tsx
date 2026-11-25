import { useState } from 'react';
import {
  CheckCircle2,
  Plus,
  Power,
  PowerOff,
  Radar,
  SlidersHorizontal,
  Trash2,
  Wifi,
} from 'lucide-react';
import { api } from '@/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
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
  DiscoveredPrinterRecord,
  LanDiscoveryResponse,
  PrinterMode,
  PrinterRecord,
} from '@/types';

interface Props {
  printers: PrinterRecord[];
  onChanged: () => void;
  onError: (msg: string) => void;
  onOpenConsole: (printerId: string) => void;
  onOpenAddModal: () => void;
}

/**
 * Admin Device Admission & Lifecycle Management Tab:
 * - Scan LAN for new Elegoo/Anycubic printers and admit them into the Farm in 1 click.
 * - Enable / Disable any printer (immediately connects/disconnects its driver & pool eligibility).
 * - Switch operating mode (Pool / Rental / Maintenance) or permanently remove from Farm.
 */
export function AdminDevicesTab({
  printers,
  onChanged,
  onError,
  onOpenConsole,
  onOpenAddModal,
}: Props) {
  const [subnetInput, setSubnetInput] = useState('');
  const [scanning, setScanning] = useState(false);
  const [scanResult, setScanResult] = useState<LanDiscoveryResponse | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [admitMode, setAdmitMode] = useState<PrinterMode>('pool');

  const activeCount = printers.filter((p) => p.isEnabled).length;
  const disabledCount = printers.length - activeCount;

  const handleScan = async () => {
    setScanning(true);
    try {
      const res = await api.discoverPrinters({
        subnet: subnetInput.trim() || undefined,
      });
      setScanResult(res);
    } catch (err) {
      onError((err as Error).message);
    } finally {
      setScanning(false);
    }
  };

  const handleAdmitDiscovered = async (item: DiscoveredPrinterRecord) => {
    setBusyId(item.ip);
    try {
      await api.createPrinter({
        name: item.name,
        brand: item.brand,
        model: item.model,
        ip: item.ip,
        mode: admitMode,
        credentials: {},
      });
      onChanged();
      // Mark as registered locally so Admin sees instant confirmation
      setScanResult((prev) =>
        prev
          ? {
              ...prev,
              printers: prev.printers.map((p) =>
                p.ip === item.ip ? { ...p, alreadyRegistered: true } : p,
              ),
            }
          : prev,
      );
    } catch (err) {
      onError((err as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleEnabled = async (printer: PrinterRecord) => {
    setBusyId(printer.id);
    try {
      await api.updatePrinter(printer.id, { isEnabled: !printer.isEnabled });
      onChanged();
    } catch (err) {
      onError((err as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  const handleModeChange = async (printer: PrinterRecord, mode: PrinterMode) => {
    setBusyId(printer.id);
    try {
      await api.updatePrinter(printer.id, { mode });
      onChanged();
    } catch (err) {
      onError((err as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  const handleRemove = async (printer: PrinterRecord) => {
    if (
      !window.confirm(
        `Remove "${printer.name}" (${printer.ip}) from the Print Farm permanently? Active driver connection will be closed.`,
      )
    ) {
      return;
    }
    setBusyId(printer.id);
    try {
      await api.deletePrinter(printer.id);
      onChanged();
    } catch (err) {
      onError((err as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* 1. LAN Discovery & Quick Admission Card */}
      <Card>
        <CardHeader className="flex-col items-stretch gap-3 border-b border-border sm:flex-row sm:items-center">
          <div className="space-y-0.5">
            <CardTitle className="flex items-center gap-2">
              <Radar className="h-4 w-4 text-primary" /> Discover &amp; Admit Printers to Farm
            </CardTitle>
            <p className="text-xs text-muted-foreground">
              Scan LAN for newly plugged-in Elegoo (SDCP) &amp; Anycubic (LAN Mode) printers and
              admit them into the Farm in 1 click.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Input
              className="h-8 w-52 text-xs tabular"
              placeholder="Auto LAN (e.g. 192.168.1.0/24)"
              value={subnetInput}
              onChange={(e) => setSubnetInput(e.target.value)}
              aria-label="Private LAN subnet"
            />
            <Select
              className="h-8 w-36 text-xs"
              value={admitMode}
              onChange={(e) => setAdmitMode(e.target.value as PrinterMode)}
              aria-label="Default mode for admitted printers"
            >
              <option value="pool">Admit as Pool</option>
              <option value="rental">Admit as Rental</option>
              <option value="maintenance">Maintenance</option>
            </Select>
            <Button type="button" size="sm" disabled={scanning} onClick={() => void handleScan()}>
              <Radar className={cn('h-3.5 w-3.5', scanning && 'animate-spin')} />
              {scanning ? 'Scanning...' : 'Scan LAN'}
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={onOpenAddModal}>
              <Plus className="h-3.5 w-3.5" /> Manual Setup
            </Button>
          </div>
        </CardHeader>

        {scanResult && (
          <CardContent className="space-y-2.5 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground tabular">
              <span>Scanned subnets: {scanResult.scannedSubnets.join(', ') || 'none'}</span>
              <span>
                Found <strong className="text-foreground">{scanResult.printers.length}</strong>{' '}
                printer(s) in {scanResult.durationMs}ms
              </span>
            </div>

            {scanResult.printers.length === 0 ? (
              <div className="rounded-md border border-dashed border-border py-6 text-center text-xs text-muted-foreground">
                No printers responded on the scanned LAN. Ensure printers are powered on, connected
                to the same router, and LAN Mode is enabled.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                {scanResult.printers.map((item) => (
                  <div
                    key={`${item.brand}-${item.ip}`}
                    className="flex items-center justify-between gap-3 rounded-md border border-border bg-muted/40 p-3 text-xs"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Wifi className="h-3.5 w-3.5 text-success" />
                        <span className="truncate font-semibold">{item.name}</span>
                        <Badge variant="default">{item.brand}</Badge>
                        <Badge variant="outline">{item.model}</Badge>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground tabular">
                        <span>{item.ip}</span>
                        {item.serialNumber && <span>· SN {item.serialNumber}</span>}
                        {item.firmware && <span>· FW {item.firmware}</span>}
                      </div>
                    </div>

                    {item.alreadyRegistered ? (
                      <Badge variant="success" className="shrink-0">
                        <CheckCircle2 className="h-3 w-3" /> In Farm
                      </Badge>
                    ) : (
                      <Button
                        type="button"
                        size="sm"
                        disabled={busyId === item.ip}
                        onClick={() => void handleAdmitDiscovered(item)}
                      >
                        <Plus className="h-3.5 w-3.5" />
                        {busyId === item.ip ? 'Adding...' : 'Admit to Farm'}
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        )}
      </Card>

      {/* 2. Farm Device Registry — Enable / Disable / Mode / Remove */}
      <Card>
        <CardHeader className="flex-col items-stretch gap-3 border-b border-border sm:flex-row sm:items-center">
          <div className="space-y-0.5">
            <CardTitle>Farm Device Governance</CardTitle>
            <p className="text-xs text-muted-foreground">
              Allow or suspend printers in the Farm, switch Pool/Rental/Maintenance roles, or remove
              decommissioned hardware.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="success" className="tabular">
              Active: {activeCount}
            </Badge>
            <Badge variant={disabledCount > 0 ? 'warning' : 'outline'} className="tabular">
              Excluded: {disabledCount}
            </Badge>
          </div>
        </CardHeader>

        {printers.length === 0 ? (
          <div className="p-10 text-center text-sm text-muted-foreground">
            No printers registered yet. Click <strong>Scan LAN</strong> or{' '}
            <strong>Manual Setup</strong> above to add your first printer.
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Printer</TableHead>
                <TableHead>Network / Link</TableHead>
                <TableHead>Farm Access</TableHead>
                <TableHead>Operating Mode</TableHead>
                <TableHead>Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {printers.map((p) => {
                const isBusy = busyId === p.id;
                const connected = p.live?.connectionState === 'connected';
                return (
                  <TableRow key={p.id} className={cn(!p.isEnabled && 'opacity-65')}>
                    <TableCell>
                      <div className="font-medium">{p.name}</div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-muted-foreground tabular">
                        <span>
                          {p.brand.toUpperCase()} / {p.model}
                        </span>
                        {p.serialNumber && <span>· SN {p.serialNumber}</span>}
                      </div>
                    </TableCell>

                    <TableCell>
                      <div className="tabular text-xs font-medium">{p.ip}</div>
                      <div className="mt-0.5">
                        <Badge
                          variant={
                            !p.isEnabled ? 'outline' : connected ? 'success' : 'warning'
                          }
                        >
                          {!p.isEnabled ? 'Disconnected' : (p.live?.statusText ?? 'Offline')}
                        </Badge>
                      </div>
                    </TableCell>

                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Badge variant={p.isEnabled ? 'success' : 'outline'}>
                          {p.isEnabled ? 'Active' : 'Excluded'}
                        </Badge>
                        <Button
                          type="button"
                          size="sm"
                          variant={p.isEnabled ? 'ghost' : 'secondary'}
                          disabled={isBusy}
                          onClick={() => void handleToggleEnabled(p)}
                          title={
                            p.isEnabled
                              ? 'Exclude printer from Farm and disconnect driver'
                              : 'Allow printer into Farm and connect driver'
                          }
                        >
                          {p.isEnabled ? (
                            <>
                              <PowerOff className="h-3.5 w-3.5" /> Exclude
                            </>
                          ) : (
                            <>
                              <Power className="h-3.5 w-3.5 text-success" /> Allow
                            </>
                          )}
                        </Button>
                      </div>
                    </TableCell>

                    <TableCell>
                      <Select
                        className="h-8 w-40 text-xs"
                        value={p.mode}
                        disabled={isBusy}
                        onChange={(e) => void handleModeChange(p, e.target.value as PrinterMode)}
                        aria-label={`Operating mode for ${p.name}`}
                      >
                        <option value="pool">Pool (On-Demand)</option>
                        <option value="rental">Rental (Dedicated)</option>
                        <option value="maintenance">Maintenance</option>
                      </Select>
                    </TableCell>

                    <TableCell>
                      <div className="flex items-center gap-1.5">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => onOpenConsole(p.id)}
                        >
                          <SlidersHorizontal className="h-3.5 w-3.5" /> Console
                        </Button>
                        <Button
                          type="button"
                          variant="destructive"
                          size="sm"
                          disabled={isBusy}
                          onClick={() => void handleRemove(p)}
                        >
                          <Trash2 className="h-3.5 w-3.5" /> Remove
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </Card>
    </div>
  );
}

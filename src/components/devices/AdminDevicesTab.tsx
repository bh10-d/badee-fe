import {
  Bot,
  CheckCircle2,
  KeyRound,
  Plus,
  Power,
  PowerOff,
  Radar,
  RotateCcw,
  ServerCog,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Wifi,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { api } from '@/api';
import { AgentKeysPanel } from '@/components/devices/AgentKeysPanel';
import { Badge } from '@/components/ui/badge';
import { BrandBadge } from '@/components/ui/brand-badge';
import { Button } from '@/components/ui/button';
import { CadEmptyState, CadSchematicGraphic } from '@/components/ui/cad-blueprint';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Label, Select } from '@/components/ui/input';
import { TableViewSkeleton } from '@/components/ui/skeleton';
import { SubTabBar } from '@/components/ui/sub-tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { DiscoveredPrinterRecord, LanDiscoveryResponse, PrinterMode, PrinterRecord } from '@/types';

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
export function AdminDevicesTab({ printers, onChanged, onError, onOpenConsole, onOpenAddModal }: Props) {
  const { bi } = useI18n();
  const [subTab, setSubTab] = useState<'devices' | 'discovery' | 'agent'>('devices');
  const [subnetInput, setSubnetInput] = useState('');
  const [scanning, setScanning] = useState(false);
  const [scanResult, setScanResult] = useState<LanDiscoveryResponse | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [admitMode, setAdmitMode] = useState<PrinterMode>('pool');
  const [admitPins, setAdmitPins] = useState<Record<string, string>>({});
  const [editingLimitsId, setEditingLimitsId] = useState<string | null>(null);
  const [limitsForm, setLimitsForm] = useState({
    buildX: 256,
    buildY: 256,
    buildZ: 256,
    minX: -15,
    maxX: 266,
    minY: -15,
    maxY: 268,
    minZ: -2,
    maxZ: 260,
    maxNozzleTemp: 300,
    maxBedTemp: 110,
    maxChamberTemp: 0,
    maxAccelMmS2: 20000,
    maxFeedratePct: 160,
    maxFlowPct: 150,
    maxJogStepMm: 50,
  });

  const openLimitsEditor = (printer: PrinterRecord) => {
    const s = printer.specs;
    setEditingLimitsId(printer.id);
    setLimitsForm({
      buildX: s?.buildVolumeMm.x ?? 250,
      buildY: s?.buildVolumeMm.y ?? 250,
      buildZ: s?.buildVolumeMm.z ?? 250,
      minX: s?.travelLimitsMm.minX ?? -15,
      maxX: s?.travelLimitsMm.maxX ?? 265,
      minY: s?.travelLimitsMm.minY ?? -15,
      maxY: s?.travelLimitsMm.maxY ?? 265,
      minZ: s?.travelLimitsMm.minZ ?? -2,
      maxZ: s?.travelLimitsMm.maxZ ?? 255,
      maxNozzleTemp: s?.thermalLimits.maxNozzleTemp ?? 300,
      maxBedTemp: s?.thermalLimits.maxBedTemp ?? 110,
      maxChamberTemp: s?.thermalLimits.maxChamberTemp ?? 0,
      maxAccelMmS2: s?.motionLimits.maxAccelMmS2 ?? 20000,
      maxFeedratePct: s?.motionLimits.maxFeedratePct ?? 160,
      maxFlowPct: s?.motionLimits.maxFlowPct ?? 150,
      maxJogStepMm: s?.motionLimits.maxJogStepMm ?? 50,
    });
  };

  const handleSaveLimits = async (printerId: string) => {
    setBusyId(printerId);
    try {
      await api.updatePrinter(printerId, {
        hardwareSpecs: {
          buildVolumeMm: {
            x: Number(limitsForm.buildX),
            y: Number(limitsForm.buildY),
            z: Number(limitsForm.buildZ),
          },
          travelLimitsMm: {
            minX: Number(limitsForm.minX),
            maxX: Number(limitsForm.maxX),
            minY: Number(limitsForm.minY),
            maxY: Number(limitsForm.maxY),
            minZ: Number(limitsForm.minZ),
            maxZ: Number(limitsForm.maxZ),
          },
          thermalLimits: {
            maxNozzleTemp: Number(limitsForm.maxNozzleTemp),
            maxBedTemp: Number(limitsForm.maxBedTemp),
            maxChamberTemp: Number(limitsForm.maxChamberTemp),
          },
          motionLimits: {
            maxAccelMmS2: Number(limitsForm.maxAccelMmS2),
            maxFeedratePct: Number(limitsForm.maxFeedratePct),
            maxFlowPct: Number(limitsForm.maxFlowPct),
            maxJogStepMm: Number(limitsForm.maxJogStepMm),
          },
        },
      });
      setEditingLimitsId(null);
      onChanged();
    } catch (err) {
      onError((err as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  const handleResetLimits = async (printerId: string) => {
    setBusyId(printerId);
    try {
      await api.updatePrinter(printerId, { hardwareSpecs: null });
      setEditingLimitsId(null);
      onChanged();
    } catch (err) {
      onError((err as Error).message);
    } finally {
      setBusyId(null);
    }
  };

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
      const pin = (admitPins[item.ip] ?? '').trim();
      const credentials =
        item.brand === 'bambu' && pin
          ? { accessCode: pin }
          : item.brand === 'flashforge' && pin
            ? { checkCode: pin }
            : item.brand === 'elegoo' && pin
              ? { password: pin }
              : pin
                ? { lanToken: pin }
                : {};
      await api.createPrinter({
        name: item.name,
        brand: item.brand,
        model: item.model,
        ip: item.ip,
        serialNumber: item.serialNumber ?? undefined,
        mode: admitMode,
        credentials,
      });
      onChanged();
      // Mark as registered locally so Admin sees instant confirmation
      setScanResult((prev) =>
        prev
          ? {
              ...prev,
              printers: prev.printers.map((p) => (p.ip === item.ip ? { ...p, alreadyRegistered: true } : p)),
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

  const handleUpdatePin = async (printer: PrinterRecord) => {
    if (printer.brand === 'flashforge') {
      const nextPin = window.prompt(
        bi(
          `Nhập CheckCode trên màn hình "${printer.name}" (Settings → Network → LAN Mode, để trống để giữ nguyên CheckCode cũ):`,
          `Enter CheckCode shown on "${printer.name}" screen (Settings → Network → LAN Mode, leave blank to keep current):`,
        ),
        '',
      );
      if (nextPin === null) return;

      const nextSn = window.prompt(
        bi(
          `Nhập Serial Number (SN) máy "${printer.name}" (xem tại Settings → About/Network, để trống để tự dò):`,
          `Enter Serial Number (SN) for "${printer.name}" (Settings → About/Network, leave blank to auto-detect):`,
        ),
        printer.serialNumber ?? '',
      );
      if (nextSn === null) return;

      const trimmedPin = nextPin.trim();
      const trimmedSn = nextSn.trim();
      const patch: { credentials?: Record<string, unknown>; serialNumber?: string | null } = {};
      if (trimmedPin) {
        patch.credentials = { checkCode: trimmedPin };
      }
      if (trimmedSn !== (printer.serialNumber ?? '')) {
        patch.serialNumber = trimmedSn || null;
      }
      if (Object.keys(patch).length === 0) return;

      setBusyId(printer.id);
      try {
        await api.updatePrinter(printer.id, patch);
        onChanged();
      } catch (err) {
        onError((err as Error).message);
      } finally {
        setBusyId(null);
      }
      return;
    }

    const promptText =
      printer.brand === 'bambu'
        ? bi(
            `Nhập mã LAN Access Code 8 ký tự trên màn hình "${printer.name}" (Settings → LAN Only Mode):`,
            `Enter the 8-char LAN Access Code shown on "${printer.name}" screen (Settings → LAN Only Mode):`,
          )
        : printer.brand === 'elegoo'
          ? bi(`Nhập mã SDCP cho "${printer.name}":`, `Enter SDCP password for "${printer.name}":`)
          : bi(`Nhập LAN Token cho "${printer.name}":`, `Enter LAN Token for "${printer.name}":`);
    const nextPin = window.prompt(promptText, '');
    if (nextPin === null || !nextPin.trim()) return;
    setBusyId(printer.id);
    try {
      const trimmed = nextPin.trim();
      const credentials =
        printer.brand === 'bambu'
          ? { accessCode: trimmed }
          : printer.brand === 'elegoo'
            ? { password: trimmed }
            : { lanToken: trimmed };
      await api.updatePrinter(printer.id, { credentials });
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
        bi(
          `Xóa vĩnh viễn "${printer.name}" (${printer.ip}) khỏi xưởng in? Kết nối điều khiển đang mở sẽ bị ngắt.`,
          `Remove "${printer.name}" (${printer.ip}) from the Print Farm permanently? Active driver connection will be closed.`,
        ),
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
      {/* Tactile Segmented Sub-Tabs (Devices / LAN Discovery / AI Agent) */}
      <SubTabBar
        ariaLabel={bi('Phân mục quản trị thiết bị', 'Device governance sections')}
        value={subTab}
        onChange={setSubTab}
        items={[
          {
            id: 'devices',
            label: bi('Danh sách thiết bị', 'Farm Devices'),
            count: printers.length,
            icon: ServerCog,
          },
          {
            id: 'discovery',
            label: bi('Quét mạng LAN', 'LAN Discovery'),
            count: scanResult?.printers.length ?? null,
            icon: Radar,
          },
          {
            id: 'agent',
            label: bi('Cổng AI Agent', 'AI Agent Gateway'),
            icon: Bot,
          },
        ]}
        rightSlot={
          <div className="flex items-center gap-3 text-xs text-muted-foreground tabular">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
              {bi('Hoạt động', 'Active')}:{' '}
              <strong className="font-semibold text-foreground">{activeCount}</strong>
            </span>
            {disabledCount > 0 && (
              <span className="inline-flex items-center gap-1.5 text-warning">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-500" aria-hidden="true" />
                {bi('Tạm ngưng', 'Excluded')}: <strong className="font-semibold">{disabledCount}</strong>
              </span>
            )}
          </div>
        }
      />

      {/* Sub-tab 2: LAN Discovery & Quick Admission */}
      {subTab === 'discovery' && (
        <section className="space-y-4">
          <div className="flex flex-col items-stretch justify-between gap-3 border-b border-border/75 pb-4 sm:flex-row sm:items-center">
            <div className="space-y-0.5">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <Radar className="h-4 w-4 text-primary" aria-hidden="true" />{' '}
                {bi('Quét & Tiếp nhận máy in qua LAN', 'Discover & Admit Printers via LAN')}
              </h2>
              <p className="text-xs text-muted-foreground">
                {bi(
                  'Tự động dò máy in Elegoo (SDCP), Anycubic (LAN), Bambu Lab (TLS :8883 / SSDP) & FlashForge (:19000/:8898) và thêm vào Farm chỉ với 1 click.',
                  'Scan LAN for Elegoo (SDCP), Anycubic (LAN), Bambu Lab (TLS :8883 / SSDP) & FlashForge (:19000/:8898) printers and admit them in 1 click.',
                )}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Input
                className="h-8 w-52 text-xs tabular"
                placeholder={bi('Tự động LAN (vd: 192.168.1.0/24)…', 'Auto LAN (e.g. 192.168.1.0/24)…')}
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
                <option value="pool">{bi('Tiếp nhận: Pool', 'Admit as Pool')}</option>
                <option value="rental">{bi('Tiếp nhận: Thuê', 'Admit as Rental')}</option>
                <option value="maintenance">{bi('Bảo trì', 'Maintenance')}</option>
              </Select>
              <Button type="button" size="sm" disabled={scanning} onClick={() => void handleScan()}>
                <Radar className={cn('h-3.5 w-3.5', scanning && 'animate-spin')} aria-hidden="true" />
                {scanning ? bi('Đang quét…', 'Scanning…') : bi('Quét LAN', 'Scan LAN')}
              </Button>
              <Button type="button" variant="ghost" size="sm" onClick={onOpenAddModal}>
                <Plus className="h-3.5 w-3.5" aria-hidden="true" /> {bi('Thêm thủ công', 'Manual')}
              </Button>
            </div>
          </div>

          {scanning ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-4 border-y border-border/70 bg-sidebar/45 px-4 py-3">
                <CadSchematicGraphic
                  variant="device"
                  mode="loading"
                  className="h-[64px] w-[108px] shrink-0"
                />
                <div className="space-y-1">
                  <p className="text-xs font-medium text-foreground">
                    {bi(
                      'Đang quét thiết bị máy in 3D trên mạng LAN…',
                      'Scanning local network for 3D printers…',
                    )}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {bi(
                      'Đang kiểm tra phản hồi MQTT/SSDP từ các máy đang bật chế độ LAN Mode.',
                      'Listening for MQTT/SSDP beacons from printers with LAN Mode enabled.',
                    )}
                  </p>
                </div>
              </div>
              <TableViewSkeleton rows={3} showTabs={false} />
            </div>
          ) : !scanResult ? (
            <CadEmptyState
              variant="device"
              title={bi('Sẵn sàng quét mạng LAN', 'Ready for LAN discovery')}
              description={bi(
                'Bấm "Quét LAN" để tìm toàn bộ máy in 3D đang bật trong cùng mạng nội bộ.',
                'Click "Scan LAN" to discover powered-on 3D printers on your local network.',
              )}
              action={
                <Button type="button" size="sm" disabled={scanning} onClick={() => void handleScan()}>
                  <Radar className={cn('h-3.5 w-3.5', scanning && 'animate-spin')} aria-hidden="true" />
                  {bi('Quét LAN ngay', 'Scan LAN now')}
                </Button>
              }
            />
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground tabular">
                <span>
                  {bi('Dải mạng đã quét:', 'Scanned subnets:')}{' '}
                  {scanResult.scannedSubnets.join(', ') || 'none'}
                </span>
                <span>
                  {bi('Tìm thấy', 'Found')}{' '}
                  <strong className="text-foreground">{scanResult.printers.length}</strong>{' '}
                  {bi('máy in trong', 'printer(s) in')} {scanResult.durationMs}ms
                </span>
              </div>

              {scanResult.printers.length === 0 ? (
                <CadEmptyState
                  variant="device"
                  className="py-10"
                  title={bi('Không tìm thấy máy in trên mạng LAN', 'No printers found on LAN')}
                  description={bi(
                    'Hãy kiểm tra nguồn máy, kết nối cùng router và đảm bảo đã bật chế độ LAN Mode.',
                    'Ensure printers are powered on, connected to the same router, and LAN Mode is enabled.',
                  )}
                />
              ) : (
                <div className="divide-y divide-border/60 border-t border-border/80">
                  {scanResult.printers.map((item) => (
                    <div
                      key={`${item.brand}-${item.ip}`}
                      className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Wifi className="h-3.5 w-3.5 text-success" aria-hidden="true" />
                          <span className="truncate font-semibold text-foreground">{item.name}</span>
                          <BrandBadge brand={item.brand} model={item.model} />
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground tabular">
                          <span>{item.ip}</span>
                          {item.serialNumber && <span>· SN {item.serialNumber}</span>}
                          {item.firmware && <span>· FW {item.firmware}</span>}
                        </div>
                      </div>

                      {item.alreadyRegistered ? (
                        <Badge variant="success" className="shrink-0">
                          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />{' '}
                          {bi('Đã có trong Farm', 'In Farm')}
                        </Badge>
                      ) : (
                        <div className="flex shrink-0 items-center gap-1.5">
                          {(item.brand === 'bambu' || item.brand === 'flashforge') && (
                            <Input
                              type="password"
                              placeholder={
                                item.brand === 'bambu'
                                  ? bi('PIN 8 số (tùy chọn)…', '8-char PIN…')
                                  : bi('CheckCode…', 'CheckCode…')
                              }
                              value={admitPins[item.ip] ?? ''}
                              onChange={(e) =>
                                setAdmitPins((prev) => ({ ...prev, [item.ip]: e.target.value }))
                              }
                              className="h-8 w-36 text-xs tabular"
                            />
                          )}
                          <Button
                            type="button"
                            size="xs"
                            disabled={busyId === item.ip}
                            onClick={() => void handleAdmitDiscovered(item)}
                          >
                            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                            {busyId === item.ip ? bi('Đang thêm…', 'Adding…') : bi('Thêm vào Farm', 'Admit')}
                          </Button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* Sub-tab 1: Farm Device Registry — Clean Open Table */}
      {subTab === 'devices' && (
        <div className="space-y-5">
          <div>
            {printers.length === 0 ? (
              <CadEmptyState
                variant="device"
                title={bi('Chưa có máy in nào được đăng ký', 'No printers registered yet')}
                description={bi(
                  'Chuyển sang tab Quét mạng LAN hoặc thêm thiết bị thủ công.',
                  'Switch to LAN Discovery or add a printer manually.',
                )}
                action={
                  <div className="flex items-center justify-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => setSubTab('discovery')}
                    >
                      <Radar className="h-3.5 w-3.5" aria-hidden="true" />
                      {bi('Quét mạng LAN', 'Scan LAN')}
                    </Button>
                    <Button type="button" size="sm" onClick={onOpenAddModal}>
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      {bi('Thêm thủ công', 'Manual Setup')}
                    </Button>
                  </div>
                }
              />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{bi('Máy in', 'Printer')}</TableHead>
                    <TableHead>{bi('Mạng / Kết nối', 'Network / Link')}</TableHead>
                    <TableHead>{bi('Giới hạn phần cứng', 'Hardware Limits')}</TableHead>
                    <TableHead>{bi('Quyền Farm', 'Farm Access')}</TableHead>
                    <TableHead>{bi('Chế độ vận hành', 'Operating Mode')}</TableHead>
                    <TableHead className="text-right">{bi('Thao tác', 'Actions')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {printers.map((p) => {
                    const isBusy = busyId === p.id;
                    const connected = p.live?.connectionState === 'connected';
                    return (
                      <TableRow key={p.id} className={cn(!p.isEnabled && 'opacity-65')}>
                        <TableCell>
                          <div className="font-semibold text-foreground">{p.name}</div>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground tabular">
                            <BrandBadge brand={p.brand} model={p.model} />
                            {p.serialNumber && <span>SN {p.serialNumber}</span>}
                          </div>
                        </TableCell>

                        <TableCell>
                          <div className="text-xs font-medium tabular">{p.ip}</div>
                          <div className="mt-0.5">
                            <Badge variant={!p.isEnabled ? 'outline' : connected ? 'success' : 'warning'}>
                              {!p.isEnabled ? 'Disconnected' : (p.live?.statusText ?? 'Offline')}
                            </Badge>
                          </div>
                        </TableCell>

                        <TableCell>
                          {p.specs ? (
                            <div className="space-y-0.5 text-xs tabular">
                              <div className="font-medium text-foreground">
                                {p.specs.buildVolumeMm.x}×{p.specs.buildVolumeMm.y}×{p.specs.buildVolumeMm.z}
                                mm
                              </div>
                              <div className="text-[11px] text-muted-foreground">
                                Max {p.specs.thermalLimits.maxNozzleTemp}° /{' '}
                                {p.specs.thermalLimits.maxBedTemp}°C ·{' '}
                                {p.specs.source === 'override'
                                  ? 'Custom Lock'
                                  : p.specs.source === 'firmware'
                                    ? 'Firmware'
                                    : 'Catalog'}
                              </div>
                            </div>
                          ) : (
                            <span className="text-xs text-muted-foreground">--</span>
                          )}
                        </TableCell>

                        <TableCell>
                          <div className="flex items-center gap-1.5">
                            <Badge variant={p.isEnabled ? 'success' : 'outline'}>
                              {p.isEnabled ? bi('Hoạt động', 'Active') : bi('Tạm ngưng', 'Excluded')}
                            </Badge>
                            <Button
                              type="button"
                              size="xs"
                              variant={p.isEnabled ? 'ghost' : 'secondary'}
                              disabled={isBusy}
                              onClick={() => void handleToggleEnabled(p)}
                              title={
                                p.isEnabled
                                  ? bi(
                                      'Loại máy khỏi Farm và ngắt kết nối driver',
                                      'Exclude printer from Farm and disconnect driver',
                                    )
                                  : bi(
                                      'Cho phép máy vào Farm và kết nối driver',
                                      'Allow printer into Farm and connect driver',
                                    )
                              }
                            >
                              {p.isEnabled ? (
                                <>
                                  <PowerOff className="h-3.5 w-3.5" aria-hidden="true" />{' '}
                                  {bi('Tắt', 'Exclude')}
                                </>
                              ) : (
                                <>
                                  <Power className="h-3.5 w-3.5 text-success" aria-hidden="true" />{' '}
                                  {bi('Bật', 'Allow')}
                                </>
                              )}
                            </Button>
                          </div>
                        </TableCell>

                        <TableCell>
                          <Select
                            className="h-7 w-40 text-xs"
                            value={p.mode}
                            disabled={isBusy}
                            onChange={(e) => void handleModeChange(p, e.target.value as PrinterMode)}
                            aria-label={`Operating mode for ${p.name}`}
                          >
                            <option value="pool">{bi('Pool (Xếp đơn chung)', 'Pool (On-Demand)')}</option>
                            <option value="rental">
                              {bi('Rental (Cho thuê riêng)', 'Rental (Dedicated)')}
                            </option>
                            <option value="maintenance">{bi('Bảo trì', 'Maintenance')}</option>
                          </Select>
                        </TableCell>

                        <TableCell className="text-right">
                          <div className="inline-flex items-center justify-end gap-0.5">
                            <Button
                              type="button"
                              variant="ghost"
                              size="xs"
                              disabled={isBusy}
                              onClick={() => void handleUpdatePin(p)}
                              title={bi('Nhập / đổi mã PIN LAN Access Code', 'Set / update LAN Access Code')}
                            >
                              <KeyRound className="h-3.5 w-3.5" aria-hidden="true" /> PIN
                            </Button>
                            <Button
                              type="button"
                              variant={editingLimitsId === p.id ? 'secondary' : 'ghost'}
                              size="xs"
                              onClick={() =>
                                editingLimitsId === p.id ? setEditingLimitsId(null) : openLimitsEditor(p)
                              }
                            >
                              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />{' '}
                              {bi('Giới hạn', 'Limits')}
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="xs"
                              className="text-foreground"
                              onClick={() => onOpenConsole(p.id)}
                            >
                              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" /> Console
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 text-muted-foreground hover:bg-destructive/12 hover:text-destructive"
                              disabled={isBusy}
                              aria-label={`${bi('Xóa máy in', 'Remove printer')} ${p.name}`}
                              title={bi('Xóa máy in', 'Remove printer')}
                              onClick={() => void handleRemove(p)}
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </div>

          {/* Hardware Safety Limits Override Panel */}
          {editingLimitsId &&
            (() => {
              const target = printers.find((p) => p.id === editingLimitsId);
              if (!target) return null;
              const isBusy = busyId === target.id;
              return (
                <Card className="border-primary/40">
                  <CardHeader className="border-b border-border py-3">
                    <div className="space-y-0.5">
                      <CardTitle className="flex items-center gap-2 text-sm">
                        <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
                        {bi('Giới hạn an toàn phần cứng', 'Hardware Safety Limits')} — {target.name}
                      </CardTitle>
                      <p className="text-xs text-muted-foreground">
                        {bi(
                          'Áp dụng chặt chẽ trên kiểm tra G-code, lệnh điều khiển trực tiếp và phiên thuê từ xa.',
                          'Enforced strictly across G-code validation, live commands, and remote rental sessions.',
                        )}
                      </p>
                    </div>
                    <Button type="button" variant="ghost" size="xs" onClick={() => setEditingLimitsId(null)}>
                      <X className="h-3.5 w-3.5" aria-hidden="true" /> {bi('Đóng', 'Close')}
                    </Button>
                  </CardHeader>
                  <CardContent className="space-y-4 pt-4 text-xs">
                    <div className="grid grid-cols-1 gap-5 md:grid-cols-3 md:divide-x md:divide-border">
                      <div className="space-y-3">
                        <div className="text-xs font-semibold text-foreground">
                          {bi('Khổ in & hành trình (mm)', 'Build Volume & Travel (mm)')}
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                          {(
                            [
                              ['buildX', 'X'],
                              ['buildY', 'Y'],
                              ['buildZ', 'Z'],
                            ] as const
                          ).map(([field, label]) => (
                            <div key={field} className="space-y-1">
                              <Label htmlFor={`limit-${field}`} className="text-[11px]">
                                {label}
                              </Label>
                              <Input
                                id={`limit-${field}`}
                                type="number"
                                className="h-8 text-xs tabular"
                                value={limitsForm[field]}
                                onChange={(e) =>
                                  setLimitsForm((prev) => ({ ...prev, [field]: Number(e.target.value) }))
                                }
                              />
                            </div>
                          ))}
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          {(
                            [
                              ['minX', 'Min X'],
                              ['maxX', 'Max X'],
                              ['minY', 'Min Y'],
                              ['maxY', 'Max Y'],
                              ['minZ', 'Min Z'],
                              ['maxZ', 'Max Z'],
                            ] as const
                          ).map(([field, label]) => (
                            <div key={field} className="space-y-1">
                              <Label htmlFor={`limit-${field}`} className="text-[11px]">
                                {label}
                              </Label>
                              <Input
                                id={`limit-${field}`}
                                type="number"
                                className="h-8 text-xs tabular"
                                value={limitsForm[field]}
                                onChange={(e) =>
                                  setLimitsForm((prev) => ({ ...prev, [field]: Number(e.target.value) }))
                                }
                              />
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="space-y-2.5 md:pl-5">
                        <div className="text-xs font-semibold text-foreground">
                          {bi('Trần nhiệt độ (°C)', 'Thermal Ceilings (°C)')}
                        </div>
                        {(
                          [
                            ['maxNozzleTemp', 'Max Nozzle (°C)'],
                            ['maxBedTemp', 'Max Hotbed (°C)'],
                            ['maxChamberTemp', 'Max Chamber (°C, 0 = none)'],
                          ] as const
                        ).map(([field, label]) => (
                          <div key={field} className="space-y-1">
                            <Label htmlFor={`limit-${field}`} className="text-[11px]">
                              {label}
                            </Label>
                            <Input
                              id={`limit-${field}`}
                              type="number"
                              className="h-8 text-xs tabular"
                              value={limitsForm[field]}
                              onChange={(e) =>
                                setLimitsForm((prev) => ({ ...prev, [field]: Number(e.target.value) }))
                              }
                            />
                          </div>
                        ))}
                      </div>

                      <div className="space-y-2.5 md:pl-5">
                        <div className="text-xs font-semibold text-foreground">
                          {bi('Trần chuyển động & tốc độ', 'Motion & Speed Ceilings')}
                        </div>
                        {(
                          [
                            ['maxAccelMmS2', 'Max Accel (mm/s²)'],
                            ['maxFeedratePct', 'Max Speed Override (%)'],
                            ['maxFlowPct', 'Max Flow Override (%)'],
                            ['maxJogStepMm', 'Max Jog Step (mm)'],
                          ] as const
                        ).map(([field, label]) => (
                          <div key={field} className="space-y-1">
                            <Label htmlFor={`limit-${field}`} className="text-[11px]">
                              {label}
                            </Label>
                            <Input
                              id={`limit-${field}`}
                              type="number"
                              className="h-8 text-xs tabular"
                              value={limitsForm[field]}
                              onChange={(e) =>
                                setLimitsForm((prev) => ({ ...prev, [field]: Number(e.target.value) }))
                              }
                            />
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-3">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={isBusy}
                        onClick={() => void handleResetLimits(target.id)}
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />{' '}
                        {bi('Khôi phục mặc định', 'Reset to Default')}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        disabled={isBusy}
                        onClick={() => void handleSaveLimits(target.id)}
                      >
                        <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                        {isBusy
                          ? bi('Đang lưu…', 'Saving…')
                          : bi('Lưu giới hạn an toàn', 'Save Safety Limits')}
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })()}
        </div>
      )}

      {/* Sub-tab 3: AI Agent Gateway */}
      {subTab === 'agent' && <AgentKeysPanel />}
    </div>
  );
}

import { CheckCircle2, Radar, Wifi, X } from 'lucide-react';
import { type FormEvent, useEffect, useState } from 'react';
import { api } from '@/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Label, Select } from '@/components/ui/input';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type {
  BrandCatalog,
  DiscoveredPrinterRecord,
  LanDiscoveryResponse,
  PrinterBrand,
  PrinterMode,
  UserRole,
} from '@/types';

interface Props {
  catalog: BrandCatalog;
  userRole: UserRole;
  onClose: () => void;
  onCreated: () => void;
}

export function AddPrinterModal({ catalog, userRole, onClose, onCreated }: Props) {
  const { bi } = useI18n();
  const brands = Object.keys(catalog) as PrinterBrand[];
  const [brand, setBrand] = useState<PrinterBrand>(brands[0] ?? 'elegoo');
  const models = catalog[brand] ?? [];
  const [model, setModel] = useState<string>(models[0] ?? 'cc2');
  const [name, setName] = useState('');
  const [ip, setIp] = useState('');
  const [serialNumber, setSerialNumber] = useState('');
  const [mode, setMode] = useState<PrinterMode>('pool');
  const [accessCode, setAccessCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Multi-brand LAN discovery state (Admin only)
  const [subnetInput, setSubnetInput] = useState('');
  const [scanning, setScanning] = useState(false);
  const [scanResult, setScanResult] = useState<LanDiscoveryResponse | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleBrandChange = (nextBrand: PrinterBrand) => {
    setBrand(nextBrand);
    const nextModels = catalog[nextBrand] ?? [];
    setModel(nextModels[0] ?? '');
  };

  const handleScanLan = async () => {
    setScanning(true);
    setError(null);
    try {
      const res = await api.discoverPrinters({
        subnet: subnetInput.trim() || undefined,
      });
      setScanResult(res);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setScanning(false);
    }
  };

  const applyDiscovered = (item: DiscoveredPrinterRecord) => {
    setBrand(item.brand);
    const availableModels = catalog[item.brand] ?? [];
    setModel(availableModels.includes(item.model) ? item.model : (availableModels[0] ?? item.model));
    setName(item.name);
    setIp(item.ip);
    if (item.serialNumber) setSerialNumber(item.serialNumber);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const credentials =
        brand === 'elegoo'
          ? accessCode.trim()
            ? { password: accessCode.trim() }
            : {}
          : brand === 'bambu'
            ? accessCode.trim()
              ? { accessCode: accessCode.trim() }
              : {}
            : brand === 'flashforge'
              ? accessCode.trim()
                ? { checkCode: accessCode.trim() }
                : {}
              : accessCode.trim()
                ? { lanToken: accessCode.trim() }
                : {};

      await api.createPrinter({
        name: name.trim(),
        brand,
        model,
        ip: ip.trim(),
        serialNumber: serialNumber.trim() || undefined,
        mode,
        credentials,
      });
      onCreated();
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-printer-title"
    >
      <Card className="max-h-[92vh] w-full max-w-xl overflow-y-auto overscroll-contain shadow-xl">
        <form onSubmit={handleSubmit}>
          <CardHeader className="items-center border-b border-border py-3.5">
            <CardTitle id="add-printer-title">
              {bi('Thêm máy in vào xưởng', 'Add Printer to Fleet')}
            </CardTitle>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={onClose}
              aria-label={bi('Đóng', 'Close')}
            >
              <X className="h-4 w-4" />
            </Button>
          </CardHeader>

          <CardContent className="space-y-4 pt-4">
            {error && (
              <div
                role="alert"
                className="rounded-md border border-destructive/50 bg-destructive/15 px-3 py-2 text-xs text-destructive"
              >
                {error}
              </div>
            )}

            {/* Multi-Brand LAN Auto-Discovery (Admin only) */}
            {userRole === 'admin' && (
              <div className="space-y-2.5 border-b border-border/75 pb-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5 text-xs font-semibold">
                      <Radar className="h-3.5 w-3.5 text-primary" />
                      {bi('Quét máy in đa hãng qua LAN', 'Multi-Brand LAN Scanner')}
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      {bi(
                        'Tự dò Elegoo (SDCP :3000), Anycubic (:18910), Bambu Lab (SSDP/TLS) & FlashForge (:19000/:8898) trong LAN.',
                        'Detects Elegoo (SDCP :3000), Anycubic (:18910), Bambu Lab (SSDP/TLS) & FlashForge (:19000/:8898) on LAN.',
                      )}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Input
                    className="h-8 flex-1 text-xs tabular"
                    placeholder={bi(
                      'Tự nhận LAN (hoặc nhập ví dụ 192.168.1.0/24)',
                      'Auto-detect LAN (or enter e.g. 192.168.1.0/24)',
                    )}
                    value={subnetInput}
                    onChange={(e) => setSubnetInput(e.target.value)}
                    aria-label={bi('Dải mạng LAN', 'LAN subnet override')}
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={scanning}
                    onClick={() => void handleScanLan()}
                  >
                    <Radar className={cn('h-3.5 w-3.5', scanning && 'animate-spin')} />
                    {scanning ? bi('Đang quét...', 'Scanning...') : bi('Quét LAN', 'Scan LAN')}
                  </Button>
                </div>

                {scanResult && (
                  <div className="space-y-2 pt-1">
                    <div className="flex items-center justify-between text-[11px] text-muted-foreground tabular">
                      <span>
                        {bi('Dải mạng', 'Subnets')}:{' '}
                        {scanResult.scannedSubnets.join(', ') || bi('không thấy', 'none detected')}
                      </span>
                      <span>
                        {bi(
                          `Tìm thấy ${scanResult.printers.length} máy (${scanResult.durationMs}ms)`,
                          `${scanResult.printers.length} found in ${scanResult.durationMs}ms`,
                        )}
                      </span>
                    </div>

                    {scanResult.printers.length === 0 ? (
                      <div className="rounded-sm border border-dashed border-border py-3 text-center text-xs text-muted-foreground">
                        {bi(
                          'Không thấy máy Elegoo/Anycubic phản hồi trong LAN. Kiểm tra Wi-Fi/LAN Mode hoặc nhập IP bên dưới.',
                          'No Elegoo or Anycubic printers responded on LAN. Check Wi-Fi/LAN Mode or enter IP manually below.',
                        )}
                      </div>
                    ) : (
                      <div className="max-h-40 space-y-1.5 overflow-y-auto pr-1">
                        {scanResult.printers.map((p) => (
                          <div
                            key={`${p.brand}-${p.ip}`}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-card px-2.5 py-2 text-xs"
                          >
                            <div className="min-w-0 space-y-0.5">
                              <div className="flex items-center gap-1.5">
                                <Wifi className="h-3 w-3 text-success" />
                                <span className="truncate font-medium">{p.name}</span>
                                <Badge variant="default">{p.brand}</Badge>
                                <Badge variant="outline">{p.model}</Badge>
                              </div>
                              <div className="flex items-center gap-2 text-[11px] text-muted-foreground tabular">
                                <span>{p.ip}</span>
                                {p.serialNumber && <span>· SN {p.serialNumber}</span>}
                                {p.firmware && <span>· FW {p.firmware}</span>}
                              </div>
                            </div>

                            {p.alreadyRegistered ? (
                              <Badge variant="success">
                                <CheckCircle2 className="h-3 w-3" /> {bi('Đã đăng ký', 'Registered')}
                              </Badge>
                            ) : (
                              <Button type="button" size="sm" onClick={() => applyDiscovered(p)}>
                                {bi('Chọn máy này', 'Use Printer')}
                              </Button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="printer-name">{bi('Tên máy in', 'Printer Name')}</Label>
              <Input
                id="printer-name"
                required
                maxLength={80}
                placeholder={bi('VD: CC2-Bay-01 hoặc KobraX-02', 'e.g. CC2-Bay-01 or KobraX-02')}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="printer-brand">{bi('Hãng sản xuất', 'Manufacturer')}</Label>
                <Select
                  id="printer-brand"
                  value={brand}
                  onChange={(e) => handleBrandChange(e.target.value as PrinterBrand)}
                >
                  {brands.map((b) => (
                    <option key={b} value={b}>
                      {b.toUpperCase()}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="printer-model">{bi('Dòng máy / Driver', 'Model Driver')}</Label>
                <Select id="printer-model" value={model} onChange={(e) => setModel(e.target.value)}>
                  {models.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="printer-ip">{bi('Địa chỉ IP LAN', 'LAN IPv4 Address')}</Label>
                <Input
                  id="printer-ip"
                  className="tabular"
                  required
                  placeholder="192.168.1.150"
                  value={ip}
                  onChange={(e) => setIp(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="printer-mode">{bi('Chế độ hoạt động', 'Operating Mode')}</Label>
                <Select
                  id="printer-mode"
                  value={mode}
                  onChange={(e) => setMode(e.target.value as PrinterMode)}
                >
                  <option value="pool">{bi('Pool (In theo đơn)', 'Pool (On-Demand)')}</option>
                  <option value="rental">{bi('Rental (Cho thuê riêng)', 'Rental (Dedicated)')}</option>
                  <option value="maintenance">{bi('Bảo trì', 'Maintenance')}</option>
                </Select>
              </div>
            </div>

            {(brand === 'bambu' || brand === 'flashforge') && (
              <div className="space-y-1.5 border-l-2 border-l-emerald-500/70 pl-3 py-0.5">
                <Label htmlFor="printer-sn">
                  {brand === 'bambu'
                    ? bi(
                        'Số Serial máy Bambu (15 ký tự — bắt buộc cho LAN Mode)',
                        'Bambu Serial Number (15 chars — required for LAN Mode)',
                      )
                    : bi(
                        'Số Serial máy FlashForge (tùy chọn, tự nhận hoặc xem trên màn hình)',
                        'FlashForge Serial Number (optional, auto-detected or from screen)',
                      )}
                </Label>
                <Input
                  id="printer-sn"
                  className="tabular"
                  required={brand === 'bambu'}
                  maxLength={32}
                  placeholder={brand === 'bambu' ? '03919A3C0000001' : 'C5P000000000'}
                  value={serialNumber}
                  onChange={(e) => setSerialNumber(e.target.value)}
                />
                <p className="text-[11px] text-muted-foreground">
                  {brand === 'bambu'
                    ? bi(
                        'Bấm "Quét LAN" ở trên để tự động lấy IP + Serial Number. Mã PIN LAN 8 số xem tại: Settings → LAN Only Mode trên màn hình máy.',
                        'Click "Scan LAN" above to auto-fill IP + Serial Number. Find the 8-digit LAN Access Code at Settings → LAN Only Mode on the printer screen.',
                      )
                    : bi(
                        'Bật LAN Mode tại Settings → Network trên màn hình máy FlashForge Creator 5 để lấy CheckCode.',
                        'Enable LAN Mode at Settings → Network on the FlashForge Creator 5 screen to view the CheckCode.',
                      )}
                </p>
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="printer-secret">
                {brand === 'elegoo'
                  ? bi('Mã truy cập SDCP (mặc định 123456)', 'Access Code (default 123456)')
                  : brand === 'bambu'
                    ? bi(
                        'Bambu LAN Access Code (8 ký tự — có thể nhập sau)',
                        'Bambu LAN Access Code (8 chars — can set later)',
                      )
                    : brand === 'flashforge'
                      ? bi(
                          'FlashForge CheckCode (bắt buộc cho điều khiển & in qua LAN :8898)',
                          'FlashForge CheckCode (required for LAN :8898 control & printing)',
                        )
                      : bi('Mã LAN Mode Token (tùy chọn)', 'LAN Mode Token (optional)')}
              </Label>
              <Input
                id="printer-secret"
                type="password"
                autoComplete="new-password"
                placeholder={
                  brand === 'elegoo'
                    ? '123456'
                    : brand === 'bambu'
                      ? bi(
                          'Mã PIN 8 ký tự trên màn hình Bambu (LAN Only Mode)',
                          '8-char PIN from Bambu screen (LAN Only Mode)',
                        )
                      : brand === 'flashforge'
                        ? bi(
                            'CheckCode trên màn hình máy FlashForge',
                            'CheckCode from FlashForge printer screen',
                          )
                        : bi('Token LAN Anycubic', 'Anycubic LAN token')
                }
                value={accessCode}
                onChange={(e) => setAccessCode(e.target.value)}
              />
            </div>
          </CardContent>

          <CardFooter className="justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              {bi('Hủy', 'Cancel')}
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? bi('Đang lưu...', 'Saving...') : bi('Thêm máy', 'Add Printer')}
            </Button>
          </CardFooter>
        </form>
      </Card>
    </div>
  );
}

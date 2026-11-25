import { useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, Radar, Wifi, X } from 'lucide-react';
import { api } from '@/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Label, Select } from '@/components/ui/input';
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
  const brands = Object.keys(catalog) as PrinterBrand[];
  const [brand, setBrand] = useState<PrinterBrand>(brands[0] ?? 'elegoo');
  const models = catalog[brand] ?? [];
  const [model, setModel] = useState<string>(models[0] ?? 'cc2');
  const [name, setName] = useState('');
  const [ip, setIp] = useState('');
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
          : accessCode.trim()
            ? { lanToken: accessCode.trim() }
            : {};

      await api.createPrinter({
        name: name.trim(),
        brand,
        model,
        ip: ip.trim(),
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
      <Card className="max-h-[92vh] w-full max-w-xl overflow-y-auto">
        <form onSubmit={handleSubmit}>
          <CardHeader className="items-center border-b border-border py-3.5">
            <CardTitle id="add-printer-title">Add Printer to Fleet</CardTitle>
            <Button type="button" variant="ghost" size="icon" onClick={onClose} aria-label="Close">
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
              <div className="space-y-2.5 rounded-md border border-border bg-muted/40 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5 text-xs font-semibold">
                      <Radar className="h-3.5 w-3.5 text-primary" />
                      Multi-Brand LAN Scanner
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      Detects Elegoo (SDCP UDP :3000) &amp; Anycubic (LAN HTTP :18910) on the same
                      network.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Input
                    className="h-8 flex-1 text-xs tabular"
                    placeholder="Auto-detect LAN (or enter e.g. 192.168.1.0/24)"
                    value={subnetInput}
                    onChange={(e) => setSubnetInput(e.target.value)}
                    aria-label="LAN subnet override"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={scanning}
                    onClick={() => void handleScanLan()}
                  >
                    <Radar className={cn('h-3.5 w-3.5', scanning && 'animate-spin')} />
                    {scanning ? 'Scanning...' : 'Scan LAN'}
                  </Button>
                </div>

                {scanResult && (
                  <div className="space-y-2 pt-1">
                    <div className="flex items-center justify-between text-[11px] text-muted-foreground tabular">
                      <span>
                        Subnets: {scanResult.scannedSubnets.join(', ') || 'none detected'}
                      </span>
                      <span>
                        {scanResult.printers.length} found in {scanResult.durationMs}ms
                      </span>
                    </div>

                    {scanResult.printers.length === 0 ? (
                      <div className="rounded-sm border border-dashed border-border py-3 text-center text-xs text-muted-foreground">
                        No Elegoo or Anycubic printers responded on LAN. Check Wi-Fi/LAN Mode or
                        enter IP manually below.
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
                                <CheckCircle2 className="h-3 w-3" /> Registered
                              </Badge>
                            ) : (
                              <Button
                                type="button"
                                size="sm"
                                onClick={() => applyDiscovered(p)}
                              >
                                Use Printer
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
              <Label htmlFor="printer-name">Printer Name</Label>
              <Input
                id="printer-name"
                required
                maxLength={80}
                placeholder="e.g. CC2-Bay-01 or KobraX-02"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="printer-brand">Manufacturer</Label>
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
                <Label htmlFor="printer-model">Model Driver</Label>
                <Select
                  id="printer-model"
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                >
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
                <Label htmlFor="printer-ip">LAN IPv4 Address</Label>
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
                <Label htmlFor="printer-mode">Operating Mode</Label>
                <Select
                  id="printer-mode"
                  value={mode}
                  onChange={(e) => setMode(e.target.value as PrinterMode)}
                >
                  <option value="pool">Pool (On-Demand)</option>
                  <option value="rental">Rental (Dedicated)</option>
                  <option value="maintenance">Maintenance</option>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="printer-secret">
                {brand === 'elegoo' ? 'Access Code (default 123456)' : 'LAN Mode Token (optional)'}
              </Label>
              <Input
                id="printer-secret"
                type="password"
                autoComplete="new-password"
                placeholder={brand === 'elegoo' ? '123456' : 'Anycubic LAN token'}
                value={accessCode}
                onChange={(e) => setAccessCode(e.target.value)}
              />
            </div>
          </CardContent>

          <CardFooter className="justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? 'Saving...' : 'Add Printer'}
            </Button>
          </CardFooter>
        </form>
      </Card>
    </div>
  );
}

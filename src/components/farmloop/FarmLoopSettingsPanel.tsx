import { Bot, ShieldCheck, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { api } from '@/api';
import { Badge } from '@/components/ui/badge';
import { BrandBadge } from '@/components/ui/brand-badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useI18n } from '@/lib/i18n';
import type { BedClearPolicy, EjectionProfileRecord, PrinterRecord } from '@/types';

interface Props {
  printers: PrinterRecord[];
  presets: EjectionProfileRecord[];
  onChanged: () => void;
  onError: (msg: string) => void;
}

export function FarmLoopSettingsPanel({ printers, presets, onChanged, onError }: Props) {
  const { bi } = useI18n();
  const [busyId, setBusyId] = useState<string | null>(null);

  const handleUpdatePrinter = async (
    printerId: string,
    patch: {
      autoEjectEnabled?: boolean;
      ejectionProfileId?: string | null;
      bedClearPolicy?: BedClearPolicy;
    },
  ) => {
    setBusyId(printerId);
    try {
      await api.updatePrinter(printerId, patch);
      onChanged();
    } catch (err) {
      onError((err as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  const handleDeletePreset = async (presetId: string) => {
    setBusyId(presetId);
    try {
      await api.deleteFarmLoopPreset(presetId);
      onChanged();
    } catch (err) {
      onError((err as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="border-b border-border">
          <CardTitle className="flex items-center gap-2 text-sm">
            <Bot className="h-4 w-4 text-primary" />
            {bi(
              'Chính sách Tự động Đẩy mẫu & Kiểm tra bàn theo từng máy',
              'Per-Printer Auto-Eject & Bed-Clear Policies',
            )}
          </CardTitle>
          <p className="text-xs text-muted-foreground">
            {bi(
              'Mặc định luôn giữ chế độ Manual để đảm bảo an toàn phần cứng. Chỉ bật Auto After Eject sau khi đã test Dry-Run và hiệu chuẩn 4 góc camera.',
              'Manual confirmation is enabled by default for hardware safety. Enable Auto After Eject only after Dry-Run and camera calibration.',
            )}
          </p>
        </CardHeader>
        <CardContent className="pt-4">
          {printers.length === 0 ? (
            <p className="py-4 text-center text-xs text-muted-foreground">
              {bi('Chưa có máy in nào.', 'No printers registered.')}
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{bi('Máy in', 'Printer')}</TableHead>
                  <TableHead>{bi('Tự động đẩy mẫu', 'Auto-Eject')}</TableHead>
                  <TableHead>{bi('Preset mặc định', 'Default Preset')}</TableHead>
                  <TableHead>{bi('Chính sách xác nhận bàn trống', 'Bed Clear Policy')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {printers.map((p) => {
                  const busy = busyId === p.id;
                  const matchingPresets = presets.filter(
                    (pr) => pr.brand === p.brand || pr.model === p.model,
                  );
                  return (
                    <TableRow key={p.id}>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold">{p.name}</span>
                          <BrandBadge brand={p.brand} model={p.model} />
                        </div>
                      </TableCell>
                      <TableCell>
                        <Button
                          type="button"
                          size="xs"
                          variant={p.autoEjectEnabled ? 'default' : 'outline'}
                          disabled={busy}
                          onClick={() =>
                            void handleUpdatePrinter(p.id, {
                              autoEjectEnabled: !p.autoEjectEnabled,
                            })
                          }
                        >
                          {p.autoEjectEnabled ? bi('Đang bật', 'Enabled') : bi('Đang tắt', 'Disabled')}
                        </Button>
                      </TableCell>
                      <TableCell>
                        <Select
                          className="h-7 w-56 text-xs"
                          disabled={busy}
                          value={p.ejectionProfileId ?? ''}
                          onChange={(e) =>
                            void handleUpdatePrinter(p.id, {
                              ejectionProfileId: e.target.value || null,
                            })
                          }
                        >
                          <option value="">{bi('-- Tự động theo mẫu --', '-- Auto by Geometry --')}</option>
                          {(matchingPresets.length > 0 ? matchingPresets : presets).map((pr) => (
                            <option key={pr.id} value={pr.id}>
                              {pr.name}
                            </option>
                          ))}
                        </Select>
                      </TableCell>
                      <TableCell>
                        <Select
                          className="h-7 w-52 text-xs"
                          disabled={busy}
                          value={p.bedClearPolicy ?? 'manual'}
                          onChange={(e) =>
                            void handleUpdatePrinter(p.id, {
                              bedClearPolicy: e.target.value as BedClearPolicy,
                            })
                          }
                        >
                          <option value="manual">
                            {bi('Thủ công (An toàn tuyệt đối)', 'Manual (Safest)')}
                          </option>
                          <option value="camera_review">
                            {bi('Chụp Camera chờ duyệt', 'Camera Review')}
                          </option>
                          <option value="auto_after_eject">
                            {bi('Tự động nếu Camera xác nhận sạch', 'Auto if Camera Clean')}
                          </option>
                        </Select>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="border-b border-border">
          <CardTitle className="flex items-center gap-2 text-sm">
            <ShieldCheck className="h-4 w-4 text-primary" />
            {bi('Thư viện Preset Tách mẫu (Detachment Presets)', 'Detachment Presets Library')} (
            {presets.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="pt-4">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{bi('Tên Preset', 'Name')}</TableHead>
                <TableHead>{bi('Máy / Vật liệu', 'Machine / Material')}</TableHead>
                <TableHead>{bi('Làm nguội & Đẩy', 'Cooldown & Push')}</TableHead>
                <TableHead>{bi('Lớp đáy', 'Bottom Tuning')}</TableHead>
                <TableHead className="text-right">{bi('Thao tác', 'Actions')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {presets.map((pr) => (
                <TableRow key={pr.id}>
                  <TableCell className="text-xs font-medium">
                    <div className="flex items-center gap-1.5">
                      <span>{pr.name}</span>
                      {pr.isSystemDefault && (
                        <Badge variant="outline" className="text-[10px]">
                          System
                        </Badge>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="text-xs tabular">
                    <BrandBadge
                      brand={pr.brand as 'elegoo' | 'anycubic' | 'bambu' | 'flashforge'}
                      model={pr.model}
                    />{' '}
                    <Badge variant="secondary" className="ml-1 text-[10px]">
                      {pr.materialCode}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground tabular">
                    {pr.cooldownType === 'temperature'
                      ? `<= ${pr.cooldownTargetTempC}°C`
                      : `${pr.cooldownDurationSec}s`}{' '}
                    · Z={pr.pushHeightMm}mm · Clear={pr.sweepConfigJson.clearings}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground tabular">
                    Z-Off {pr.zOffsetMm >= 0 ? `+${pr.zOffsetMm}` : pr.zOffsetMm}mm · Flow{' '}
                    {pr.bottomSurfaceFlow}
                  </TableCell>
                  <TableCell className="text-right">
                    {!pr.isSystemDefault && (
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7 text-muted-foreground hover:text-destructive"
                        disabled={busyId === pr.id}
                        onClick={() => void handleDeletePreset(pr.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

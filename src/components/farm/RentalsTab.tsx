import { Ban, Plus, X } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { api } from '@/api';
import { Badge } from '@/components/ui/badge';
import { BrandBadge } from '@/components/ui/brand-badge';
import { Button } from '@/components/ui/button';
import { CadEmptyState } from '@/components/ui/cad-blueprint';
import { Checkbox } from '@/components/ui/checkbox';
import { Input, Label, Select } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useI18n } from '@/lib/i18n';
import type { AuthUser, PrinterRecord, RentalSessionRecord } from '@/types';

interface Props {
  user: AuthUser;
  printers: PrinterRecord[];
  users: AuthUser[];
  rentals: RentalSessionRecord[];
  onChanged: () => void;
  onError: (msg: string) => void;
}

export function RentalsTab({ user, printers, users, rentals, onChanged, onError }: Props) {
  const { bi } = useI18n();
  const isStaff = user.role === 'admin' || user.role === 'operator';
  const renters = users.filter((u) => u.role === 'renter');

  const [showCreate, setShowCreate] = useState(false);
  const [printerId, setPrinterId] = useState(printers[0]?.id ?? '');
  const [renterId, setRenterId] = useState(renters[0]?.id ?? '');
  const [hours, setHours] = useState('24');
  const [maxNozzleTemp, setMaxNozzleTemp] = useState('260');
  const [allowTempControl, setAllowTempControl] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const activeCount = rentals.filter((r) => r.status === 'active').length;

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!printerId || !renterId) return;
    setSubmitting(true);
    const now = new Date();
    const ends = new Date(now.getTime() + Math.max(1, Number(hours) || 1) * 3600 * 1000);
    try {
      await api.createRental({
        printerId,
        renterId,
        startsAt: now.toISOString(),
        endsAt: ends.toISOString(),
        maxNozzleTemp: Number(maxNozzleTemp) || 260,
        allowTempControl,
      });
      setShowCreate(false);
      onChanged();
    } catch (err) {
      onError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="text-xs text-muted-foreground tabular">
          <strong className="font-semibold text-foreground">{activeCount}</strong>{' '}
          {bi('phiên đang hoạt động', 'active sessions')} · {rentals.length} {bi('tổng phiên', 'total')}
        </div>

        {isStaff && (
          <Button type="button" size="sm" onClick={() => setShowCreate((v) => !v)}>
            {showCreate ? (
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {showCreate ? bi('Đóng biểu mẫu', 'Close') : bi('Cấp phiên thuê mới', 'Assign Rental')}
          </Button>
        )}
      </div>

      {/* Collapsible Properly-Labeled Create Rental Form — flat hairline drafting band */}
      {isStaff && showCreate && (
        <form onSubmit={handleCreate} className="space-y-4 border-y border-border/75 bg-sidebar/45 px-4 py-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1.5">
              <Label htmlFor="rental-printer">{bi('Máy in *', 'Printer *')}</Label>
              <Select
                id="rental-printer"
                className="h-8 text-xs"
                value={printerId}
                onChange={(e) => setPrinterId(e.target.value)}
                required
              >
                <option value="">{bi('Chọn máy in', 'Select Printer')}</option>
                {printers.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="rental-user">{bi('Khách thuê *', 'Renter *')}</Label>
              <Select
                id="rental-user"
                className="h-8 text-xs"
                value={renterId}
                onChange={(e) => setRenterId(e.target.value)}
                required
              >
                <option value="">{bi('Chọn khách thuê', 'Select Renter')}</option>
                {renters.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} ({r.email})
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="rental-hours">{bi('Thời lượng (giờ)', 'Duration (hours)')}</Label>
              <Input
                id="rental-hours"
                type="number"
                min={1}
                max={720}
                className="h-8 text-xs tabular"
                value={hours}
                onChange={(e) => setHours(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="rental-max-temp">
                {bi('Trần nhiệt đầu phun (°C)', 'Max Nozzle Temp (°C)')}
              </Label>
              <Input
                id="rental-max-temp"
                type="number"
                min={180}
                max={300}
                className="h-8 text-xs tabular"
                value={maxNozzleTemp}
                onChange={(e) => setMaxNozzleTemp(e.target.value)}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
            <div className="inline-flex items-center gap-2 text-xs text-foreground">
              <Checkbox
                id="rental-allow-temp"
                checked={allowTempControl}
                onCheckedChange={setAllowTempControl}
                aria-label={bi('Cho phép khách tự chỉnh nhiệt', 'Allow temperature control')}
              />
              <Label htmlFor="rental-allow-temp" className="cursor-pointer font-normal text-foreground">
                {bi(
                  'Cho phép khách tự chỉnh nhiệt độ trong giới hạn an toàn',
                  'Allow renter to adjust temperatures within safety cap',
                )}
              </Label>
            </div>

            <div className="flex items-center gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setShowCreate(false)}>
                {bi('Hủy', 'Cancel')}
              </Button>
              <Button type="submit" size="sm" disabled={submitting || !printerId || !renterId}>
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                {submitting ? bi('Đang tạo…', 'Creating…') : bi('Xác nhận cấp phiên', 'Create Session')}
              </Button>
            </div>
          </div>
        </form>
      )}

      {/* Rental Sessions Table (Clean open hairline list) */}
      {rentals.length === 0 ? (
        <CadEmptyState
          variant="rental"
          title={bi('Chưa có phiên thuê máy nào', 'No rental sessions yet')}
          description={
            isStaff
              ? bi(
                  'Bấm "Cấp phiên thuê mới" để gán máy in và giới hạn nhiệt an toàn cho khách thuê.',
                  'Click "Assign Rental" to grant timed printer access to a renter.',
                )
              : bi(
                  'Các phiên thuê máy của bạn sẽ hiển thị đầy đủ thời hạn và chính sách tại đây.',
                  'Your active and past rental sessions will appear here.',
                )
          }
          action={
            isStaff ? (
              <Button type="button" size="sm" onClick={() => setShowCreate(true)}>
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                {bi('Cấp phiên thuê mới', 'Assign Rental')}
              </Button>
            ) : undefined
          }
        />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{bi('Máy in', 'Printer')}</TableHead>
              <TableHead>{bi('Khách thuê', 'Renter')}</TableHead>
              <TableHead>{bi('Thời hạn', 'Window')}</TableHead>
              <TableHead>{bi('Chính sách an toàn', 'Safety Policy')}</TableHead>
              <TableHead>{bi('Trạng thái', 'Status')}</TableHead>
              {isStaff && <TableHead className="text-right">{bi('Thao tác', 'Actions')}</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rentals.map((r) => (
              <TableRow key={r.id}>
                <TableCell>
                  <div className="font-semibold text-foreground">{r.printer.name}</div>
                  <div className="mt-1">
                    <BrandBadge brand={r.printer.brand} model={r.printer.model} />
                  </div>
                </TableCell>
                <TableCell>
                  <div className="font-medium text-foreground">{r.renter.name}</div>
                  <div className="text-xs text-muted-foreground">{r.renter.email}</div>
                </TableCell>
                <TableCell className="text-xs tabular">
                  <div className="text-foreground">{new Date(r.startsAt).toLocaleString()}</div>
                  <div className="text-muted-foreground">→ {new Date(r.endsAt).toLocaleString()}</div>
                </TableCell>
                <TableCell className="font-mono text-xs tabular text-muted-foreground">
                  Max {r.maxNozzleTemp}°/{r.maxBedTemp}°C · Temp:{' '}
                  <strong className="font-medium text-foreground">{r.allowTempControl ? 'ON' : 'OFF'}</strong>{' '}
                  · Home:{' '}
                  <strong className="font-medium text-foreground">{r.allowHome ? 'ON' : 'OFF'}</strong>
                </TableCell>
                <TableCell>
                  <Badge variant={r.status === 'active' ? 'success' : 'outline'}>{r.status}</Badge>
                </TableCell>
                {isStaff && (
                  <TableCell className="text-right">
                    {r.status === 'active' && (
                      <Button
                        type="button"
                        variant="destructive"
                        size="xs"
                        onClick={() =>
                          void api
                            .revokeRental(r.id)
                            .then(onChanged)
                            .catch((err: Error) => onError(err.message))
                        }
                      >
                        <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                        {bi('Thu hồi', 'Revoke')}
                      </Button>
                    )}
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}

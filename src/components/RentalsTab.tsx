import { useState, type FormEvent } from 'react';
import { Ban, Plus } from 'lucide-react';
import { api } from '@/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Select } from '@/components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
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
  const isStaff = user.role === 'admin' || user.role === 'operator';
  const renters = users.filter((u) => u.role === 'renter');

  const [printerId, setPrinterId] = useState(printers[0]?.id ?? '');
  const [renterId, setRenterId] = useState(renters[0]?.id ?? '');
  const [hours, setHours] = useState('24');
  const [maxNozzleTemp, setMaxNozzleTemp] = useState('260');
  const [allowTempControl, setAllowTempControl] = useState(false);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!printerId || !renterId) return;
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
      onChanged();
    } catch (err) {
      onError((err as Error).message);
    }
  };

  return (
    <Card>
      <CardHeader className="flex-col items-stretch gap-3 border-b border-border lg:flex-row lg:items-center">
        <CardTitle>Remote Rental Sessions</CardTitle>
        {isStaff && (
          <form onSubmit={handleCreate} className="flex flex-wrap items-center gap-2">
            <Select
              className="h-8 w-44 text-xs"
              value={printerId}
              onChange={(e) => setPrinterId(e.target.value)}
              required
            >
              <option value="">Select Printer</option>
              {printers.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
            <Select
              className="h-8 w-48 text-xs"
              value={renterId}
              onChange={(e) => setRenterId(e.target.value)}
              required
            >
              <option value="">Select Renter</option>
              {renters.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} ({r.email})
                </option>
              ))}
            </Select>
            <Input
              type="number"
              min={1}
              max={720}
              className="h-8 w-20 text-xs tabular"
              value={hours}
              onChange={(e) => setHours(e.target.value)}
              title="Duration in hours"
              aria-label="Duration in hours"
            />
            <Input
              type="number"
              min={180}
              max={300}
              className="h-8 w-20 text-xs tabular"
              value={maxNozzleTemp}
              onChange={(e) => setMaxNozzleTemp(e.target.value)}
              title="Max nozzle temp (°C)"
              aria-label="Max nozzle temp"
            />
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-muted-foreground">
              <input
                type="checkbox"
                checked={allowTempControl}
                onChange={(e) => setAllowTempControl(e.target.checked)}
                className="h-3.5 w-3.5 accent-primary"
              />
              Temp Ctrl
            </label>
            <Button type="submit" size="sm">
              <Plus className="h-3.5 w-3.5" /> Assign Rental
            </Button>
          </form>
        )}
      </CardHeader>

      {rentals.length === 0 ? (
        <div className="p-10 text-center text-sm text-muted-foreground">No rental sessions yet.</div>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Printer</TableHead>
              <TableHead>Renter</TableHead>
              <TableHead>Window</TableHead>
              <TableHead>Safety Policy</TableHead>
              <TableHead>Status</TableHead>
              {isStaff && <TableHead>Actions</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rentals.map((r) => (
              <TableRow key={r.id}>
                <TableCell>
                  <div className="font-medium">{r.printer.name}</div>
                  <div className="text-xs text-muted-foreground tabular">
                    {r.printer.brand}/{r.printer.model}
                  </div>
                </TableCell>
                <TableCell>
                  <div>{r.renter.name}</div>
                  <div className="text-xs text-muted-foreground">{r.renter.email}</div>
                </TableCell>
                <TableCell className="text-xs tabular">
                  <div>{new Date(r.startsAt).toLocaleString()}</div>
                  <div className="text-muted-foreground">→ {new Date(r.endsAt).toLocaleString()}</div>
                </TableCell>
                <TableCell className="text-xs tabular">
                  Max {r.maxNozzleTemp}°/{r.maxBedTemp}°C · Temp:{r.allowTempControl ? 'ON' : 'OFF'} ·
                  Home:{r.allowHome ? 'ON' : 'OFF'}
                </TableCell>
                <TableCell>
                  <Badge variant={r.status === 'active' ? 'success' : 'outline'}>{r.status}</Badge>
                </TableCell>
                {isStaff && (
                  <TableCell>
                    {r.status === 'active' && (
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        onClick={() =>
                          void api
                            .revokeRental(r.id)
                            .then(onChanged)
                            .catch((err: Error) => onError(err.message))
                        }
                      >
                        <Ban className="h-3.5 w-3.5" /> Revoke
                      </Button>
                    )}
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </Card>
  );
}

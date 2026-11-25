export type PrinterBrand = 'elegoo' | 'anycubic';
export type PrinterMode = 'pool' | 'rental' | 'maintenance';
export type BedStatus = 'clean' | 'dirty' | 'unknown';
export type PrintJobStatus =
  | 'queued'
  | 'dispatched'
  | 'printing'
  | 'paused'
  | 'completed'
  | 'failed'
  | 'cancelled';

export interface UnifiedPrinterState {
  printerId: string;
  brand: PrinterBrand;
  model: string;
  ip: string;
  serialNumber: string | null;
  connectionState: 'disconnected' | 'connecting' | 'awaiting_sn' | 'registering' | 'rejected' | 'connected';
  workState: 'offline' | 'idle' | 'printing' | 'paused' | 'busy' | 'error' | 'estop';
  statusText: string;
  temperatures: {
    nozzle: { actual: number; target: number };
    bed: { actual: number; target: number };
    chamber: { actual: number | null };
  };
  print: {
    filename: string;
    progress: number;
    currentLayer: number | null;
    totalLayers: number | null;
    elapsedSec: number | null;
    remainingSec: number | null;
  } | null;
  fans: {
    model: number | null;
    aux: number | null;
    case: number | null;
  };
  lightOn: boolean | null;
  camera: {
    available: boolean;
    streamUrl: string | null;
    protocol: 'mjpeg' | 'flv' | 'webrtc' | 'none';
  };
  filamentSlots?: Array<{
    slot: number;
    material: string;
    colorHex: string;
    status: 'empty' | 'loaded' | 'active';
  }>;
  updatedAt: number;
}

export interface PrinterRecord {
  id: string;
  name: string;
  brand: PrinterBrand;
  model: string;
  ip: string;
  serialNumber: string | null;
  cameraUrl: string | null;
  mode: PrinterMode;
  bedStatus: BedStatus;
  isEnabled: boolean;
  queuedJobs?: number;
  live: UnifiedPrinterState | null;
  events?: Array<{
    id: string;
    level: 'info' | 'warn' | 'error';
    type: string;
    message: string;
    createdAt: string;
  }>;
  jobs?: Array<{
    id: string;
    filename: string;
    status: PrintJobStatus;
    priority: number;
    createdAt: string;
  }>;
}

export interface PrintJobRecord {
  id: string;
  printerId: string | null;
  filename: string;
  status: PrintJobStatus;
  priority: number;
  estimatedSec: number | null;
  filamentGrams: number | null;
  createdAt: string;
  printer?: {
    id: string;
    name: string;
    brand: PrinterBrand;
    model: string;
    bedStatus: BedStatus;
  } | null;
}

export type BrandCatalog = Record<PrinterBrand, string[]>;

export interface PrintOrderRecord {
  id: string;
  orderCode: string;
  customerName: string;
  customerEmail: string;
  filename: string;
  quantity: number;
  priority: 'normal' | 'express';
  estimatedGrams: number;
  totalPriceVnd: number;
  status: 'quoted' | 'paid' | 'queued' | 'printing' | 'completed' | 'cancelled';
  createdAt: string;
  material: {
    code: string;
    name: string;
  };
}

export type UserRole = 'admin' | 'operator' | 'renter';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
}

export interface RentalSessionRecord {
  id: string;
  printerId: string;
  renterId: string;
  status: 'scheduled' | 'active' | 'expired' | 'revoked';
  startsAt: string;
  endsAt: string;
  maxNozzleTemp: number;
  maxBedTemp: number;
  allowPauseResume: boolean;
  allowStop: boolean;
  allowTempControl: boolean;
  allowHome: boolean;
  allowLight: boolean;
  printer: { id: string; name: string; brand: PrinterBrand; model: string };
  renter: { id: string; name: string; email: string };
}

export interface GcodeValidationResult {
  safe: boolean;
  violations: string[];
  metadata: {
    estimatedSec: number | null;
    filamentGrams: number | null;
  };
  stats: {
    maxNozzleTemp: number;
    maxBedTemp: number;
    boundsMm: { minX: number; maxX: number; minY: number; maxY: number; maxZ: number };
    lineCount: number;
  };
}

export interface PlacedOrderItem {
  orderId: string;
  orderCode: string;
  filename: string;
  unitIndex: number;
  xMm: number;
  yMm: number;
  widthMm: number;
  depthMm: number;
  priority: 'normal' | 'express';
}

export interface BatchPlatePlan {
  plateIndex: number;
  materialCode: string;
  materialName: string;
  plateWidthMm: number;
  plateDepthMm: number;
  isolated: boolean;
  reason: string;
  utilizationPercent: number;
  totalGrams: number;
  items: PlacedOrderItem[];
}

export interface BatchPlanResponse {
  plateWidthMm: number;
  plateDepthMm: number;
  orderCount: number;
  plates: BatchPlatePlan[];
}

export interface DiscoveredPrinterRecord {
  ip: string;
  brand: PrinterBrand;
  model: string;
  name: string;
  serialNumber: string | null;
  firmware: string | null;
  protocol: 'sdcp-udp' | 'anycubic-lan-http';
  alreadyRegistered: boolean;
  existingPrinterId: string | null;
}

export interface LanDiscoveryResponse {
  scannedSubnets: string[];
  durationMs: number;
  printers: DiscoveredPrinterRecord[];
}

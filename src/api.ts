import type { PrintQualityReport } from './lib/print-quality-analyzer';
import type {
  ActiveGcodeResponse,
  AgentApiKeyRecord,
  AgentToolAuditLogRecord,
  AgentToolsCatalogResponse,
  AuthUser,
  BatchPlanResponse,
  BedClearPolicy,
  BedVisionCalibration,
  BedVisionScanResponse,
  BedVisionStatusResponse,
  BrandCatalog,
  CalibrationListResponse,
  CalibrationRunRecord,
  CreatedAgentApiKeyResponse,
  CustomPrintProfileRecord,
  DatasetAnnotationRecord,
  DatasetMediaAngle,
  DatasetMediaRecord,
  DatasetOutcome,
  DatasetSampleDetail,
  DatasetSampleListResponse,
  DatasetStatsResponse,
  DatasetTagsResponse,
  EjectionProfileRecord,
  FarmAnalyticsResponse,
  FarmLoopInspectResponse,
  FarmLoopPreviewResponse,
  FarmLoopProcessResponse,
  FarmLoopSettings,
  FarmLoopSweepSpeed,
  FilamentSpoolRecord,
  GcodeValidationResult,
  KnowledgeEntryRecord,
  KnowledgeEntryType,
  KnowledgeImportCommitResponse,
  KnowledgeImportPreviewResponse,
  KnowledgeListResponse,
  KnowledgeSchemaResponse,
  KnowledgeScope,
  KnowledgeSourceKind,
  KnowledgeTemplateId,
  KnowledgeTrustLevel,
  LanDiscoveryResponse,
  PrinterHistoryResponse,
  PrinterRecord,
  PrinterSdFileEntry,
  PrinterTunedProfileRecord,
  PrintJobRecord,
  PrintOrderRecord,
  PrintPresetSpec,
  PrintStartOptions,
  RentalSessionRecord,
  SliceHistoryRecord,
  SliceJobRecord,
  SlicerSettings,
  SlicerWorkerStatus,
  StlAnalyzeResponse,
} from './types';

const TOKEN_KEY = 'printfarm-token';

export function getAuthToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setAuthToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* ignore storage errors */
  }
}

async function request<T>(url: string, init?: RequestInit, timeoutMs = 12_000): Promise<T> {
  const token = getAuthToken();
  const isFormData = typeof FormData !== 'undefined' && init?.body instanceof FormData;
  const headers: Record<string, string> = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(init?.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let res: Response;
  try {
    res = await fetch(url, { ...init, headers, signal: init?.signal ?? controller.signal });
  } catch (err) {
    if ((err as Error).name === 'AbortError') {
      throw new Error(`Request timed out after ${Math.round(timeoutMs / 1000)}s`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }

  const data = await res.json().catch(() => ({}));
  if (res.status === 401) {
    setAuthToken(null);
  }
  if (!res.ok) {
    let msg: string | null = null;
    if (typeof data?.message === 'string') {
      msg = data.message;
    } else if (Array.isArray(data?.message)) {
      msg = data.message.join(', ');
    } else if (data && typeof data === 'object') {
      const rawFields =
        data.fieldErrors && typeof data.fieldErrors === 'object' && !Array.isArray(data.fieldErrors)
          ? (data.fieldErrors as Record<string, unknown>)
          : (data as Record<string, unknown>);
      const parts: string[] = [];
      for (const [k, v] of Object.entries(rawFields)) {
        if (k === 'statusCode' || k === 'error') continue;
        if (Array.isArray(v)) {
          const msgs = v.filter((item): item is string => typeof item === 'string' && item.trim().length > 0);
          if (msgs.length > 0) parts.push(`${k}: ${msgs.join(', ')}`);
        }
      }
      if (parts.length > 0) {
        msg = parts.join('; ');
      }
    }
    throw new Error(msg || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  login: (email: string, password: string) =>
    request<{ accessToken: string; user: AuthUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  me: () => request<AuthUser>('/api/auth/me'),
  updateProfile: (body: { name?: string; email?: string }) =>
    request<{ accessToken: string; user: AuthUser }>('/api/auth/me', {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  changePassword: (body: { currentPassword: string; newPassword: string }) =>
    request<{ updated: boolean }>('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  getUsers: () => request<AuthUser[]>('/api/auth/users'),
  createSystemUser: (body: { email: string; name: string; password: string; role: 'admin' | 'operator' }) =>
    request<AuthUser>('/api/auth/users/system', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  updateSystemUser: (id: string, body: { name?: string; role?: 'admin' | 'operator'; isActive?: boolean }) =>
    request<AuthUser>(`/api/auth/users/system/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  createCustomerUser: (body: { email: string; name: string; password: string }) =>
    request<AuthUser>('/api/auth/users/customers', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  updateCustomerUser: (id: string, body: { name?: string; isActive?: boolean }) =>
    request<AuthUser>(`/api/auth/users/customers/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  getCatalog: () => request<BrandCatalog>('/api/printers/catalog'),
  discoverPrinters: (body?: { subnet?: string; timeoutMs?: number }) =>
    request<LanDiscoveryResponse>('/api/printers/discover', {
      method: 'POST',
      body: JSON.stringify(body ?? {}),
    }),
  getPrinters: () => request<PrinterRecord[]>('/api/printers'),
  getPrinter: (id: string) => request<PrinterRecord>(`/api/printers/${encodeURIComponent(id)}`),
  createPrinter: (body: {
    name: string;
    brand: string;
    model: string;
    ip: string;
    serialNumber?: string | null;
    mode: string;
    cameraUrl?: string;
    credentials?: Record<string, unknown>;
  }) => request<PrinterRecord>('/api/printers', { method: 'POST', body: JSON.stringify(body) }),
  updatePrinter: (
    id: string,
    body: {
      name?: string;
      ip?: string;
      serialNumber?: string | null;
      mode?: string;
      isEnabled?: boolean;
      cameraUrl?: string | null;
      credentials?: Record<string, unknown>;
      hardwareSpecs?: Record<string, unknown> | null;
      autoEjectEnabled?: boolean;
      ejectionProfileId?: string | null;
      bedClearPolicy?: BedClearPolicy;
    },
  ) =>
    request<PrinterRecord>(`/api/printers/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  deletePrinter: (id: string) =>
    request<{ deleted: boolean }>(`/api/printers/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  confirmBedClear: (id: string) =>
    request<PrinterRecord>(`/api/printers/${encodeURIComponent(id)}/bed-clear`, {
      method: 'POST',
    }),
  sendCommand: (id: string, body: Record<string, unknown>) =>
    request<{ ok: boolean }>(`/api/printers/${encodeURIComponent(id)}/commands`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  validateGcode: (id: string, filename: string, gcodeText: string) =>
    request<GcodeValidationResult>(`/api/printers/${encodeURIComponent(id)}/validate-gcode`, {
      method: 'POST',
      body: JSON.stringify({ filename, gcodeText }),
    }),
  uploadAndPrint: (
    id: string,
    body: {
      filename: string;
      gcodeText: string;
      startNow?: boolean;
      autoLevel?: boolean;
      slotIndex?: number;
      amsMapping?: number[];
      timelapse?: boolean;
      flowCali?: boolean;
      vibrationCali?: boolean;
      useAms?: boolean;
      estimatedSec?: number | null;
      filamentGrams?: number | null;
    },
  ) =>
    request<{
      uploaded: boolean;
      started: boolean;
      filename: string;
      jobId?: string;
      validation: GcodeValidationResult;
    }>(
      `/api/printers/${encodeURIComponent(id)}/upload-print`,
      {
        method: 'POST',
        body: JSON.stringify(body),
      },
      90_000,
    ),
  getPrinterFiles: (id: string, dir = '/') =>
    request<{ dir: string; items: PrinterSdFileEntry[] }>(
      `/api/printers/${encodeURIComponent(id)}/files?dir=${encodeURIComponent(dir)}`,
      {},
      25_000,
    ),
  deletePrinterFile: (id: string, remotePath: string) =>
    request<{ deleted: boolean; path: string }>(
      `/api/printers/${encodeURIComponent(id)}/files?path=${encodeURIComponent(remotePath)}`,
      { method: 'DELETE' },
      25_000,
    ),
  startPrinterLocalFile: (id: string, body: { filename: string } & PrintStartOptions) =>
    request<{ started: boolean; filename: string }>(
      `/api/printers/${encodeURIComponent(id)}/files/print`,
      { method: 'POST', body: JSON.stringify(body) },
      30_000,
    ),
  getPrinterCameraInfo: (id: string) =>
    request<{ protocol: 'mjpeg' | 'flv' | 'webrtc' | 'none'; webrtcUrl: string | null }>(
      `/api/printers/${encodeURIComponent(id)}/camera-info`,
    ),
  getPrinterActiveGcode: (id: string) =>
    request<ActiveGcodeResponse>(`/api/printers/${encodeURIComponent(id)}/active-gcode`, {}, 30_000),
  getPrinterHistory: (id: string, limit = 50) =>
    request<PrinterHistoryResponse>(`/api/printers/${encodeURIComponent(id)}/history?limit=${limit}`),
  getQueue: () => request<PrintJobRecord[]>('/api/queue'),
  enqueueJob: (body: {
    filename: string;
    printerId?: string | null;
    priority?: number;
    gcodeText?: string;
    estimatedSec?: number;
    filamentGrams?: number;
  }) => request<PrintJobRecord>('/api/queue', { method: 'POST', body: JSON.stringify(body) }, 60_000),
  dispatchJob: (jobId: string, printerId: string, slotIndex = 0) =>
    request<PrintJobRecord>(
      `/api/queue/${encodeURIComponent(jobId)}/dispatch`,
      {
        method: 'POST',
        body: JSON.stringify({ printerId, slotIndex }),
      },
      60_000,
    ),
  updateJobPriority: (jobId: string, priority: number) =>
    request<PrintJobRecord>(`/api/queue/${encodeURIComponent(jobId)}/priority`, {
      method: 'PATCH',
      body: JSON.stringify({ priority }),
    }),
  assignJobPrinter: (jobId: string, printerId: string | null) =>
    request<PrintJobRecord>(`/api/queue/${encodeURIComponent(jobId)}/assign`, {
      method: 'PATCH',
      body: JSON.stringify({ printerId }),
    }),
  retryJob: (jobId: string) =>
    request<PrintJobRecord>(`/api/queue/${encodeURIComponent(jobId)}/retry`, {
      method: 'POST',
    }),
  cancelJob: (jobId: string) =>
    request<PrintJobRecord>(`/api/queue/${encodeURIComponent(jobId)}`, { method: 'DELETE' }),
  getOrders: () => request<PrintOrderRecord[]>('/api/orders'),
  getPresets: () => request<PrintPresetSpec[]>('/api/public/presets'),
  analyzeStl: (body: {
    filename: string;
    stlBase64: string;
    materialCode: string;
    presetCode: string;
    quantity?: number;
    priority?: 'normal' | 'express';
  }) =>
    request<StlAnalyzeResponse>(
      '/api/orders/analyze-stl',
      { method: 'POST', body: JSON.stringify(body) },
      60_000,
    ),
  createQuoteOrder: (body: Record<string, unknown>) =>
    request<{ order: PrintOrderRecord }>(
      '/api/public/quotes',
      {
        method: 'POST',
        body: JSON.stringify(body),
      },
      60_000,
    ),
  approveOrderDfm: (orderId: string) =>
    request<PrintOrderRecord>(`/api/orders/${encodeURIComponent(orderId)}/dfm-approve`, {
      method: 'POST',
    }),
  getSlicerStatus: () => request<SlicerWorkerStatus>('/api/slicer/status'),
  clearSliceCache: () => request<{ cleared: number }>('/api/slicer/cache', { method: 'DELETE' }),
  createSliceJob: (body: {
    printerId: string;
    files: Array<{ filename: string; stlBase64: string }>;
    settings: SlicerSettings;
    replaceQueued?: boolean;
  }) => request<SliceJobRecord>('/api/slicer/jobs', { method: 'POST', body: JSON.stringify(body) }, 60_000),
  createSliceJobMultipart: (body: {
    printerId: string;
    files: Array<{ filename: string; bytes: Uint8Array }>;
    settings: SlicerSettings;
    replaceQueued?: boolean;
  }) => {
    const form = new FormData();
    form.append('printerId', body.printerId);
    form.append('settings', JSON.stringify(body.settings));
    if (body.replaceQueued) form.append('replaceQueued', 'true');
    for (const f of body.files) {
      form.append(
        'files',
        new Blob([new Uint8Array(f.bytes)], { type: 'application/octet-stream' }),
        f.filename,
      );
    }
    return request<SliceJobRecord>('/api/slicer/jobs/upload', { method: 'POST', body: form }, 90_000);
  },
  getSliceJob: (jobId: string) => request<SliceJobRecord>(`/api/slicer/jobs/${encodeURIComponent(jobId)}`),
  getSliceJobGcode: (jobId: string) =>
    request<{ filename: string; gcodeText: string }>(
      `/api/slicer/jobs/${encodeURIComponent(jobId)}/gcode`,
      {},
      30_000,
    ),
  getSliceHistory: (printerId?: string, limit = 40) => {
    const qs = new URLSearchParams();
    if (printerId) qs.set('printerId', printerId);
    qs.set('limit', String(limit));
    return request<SliceHistoryRecord[]>(`/api/slicer/history?${qs.toString()}`);
  },
  getSliceHistoryGcode: (recordId: string) =>
    request<{ filename: string; gcodeText: string; record: SliceHistoryRecord }>(
      `/api/slicer/history/${encodeURIComponent(recordId)}/gcode`,
      {},
      30_000,
    ),
  updateSliceHistoryThumbnail: (
    recordId: string,
    body: { thumbnailBase64?: string; qualityScore?: number },
  ) =>
    request<{ updated: boolean }>(`/api/slicer/history/${encodeURIComponent(recordId)}/thumbnail`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  deleteSliceHistory: (recordId: string) =>
    request<{ deleted: boolean }>(`/api/slicer/history/${encodeURIComponent(recordId)}`, {
      method: 'DELETE',
    }),
  queueSliceJob: (jobId: string) =>
    request<PrintJobRecord>(`/api/slicer/jobs/${encodeURIComponent(jobId)}/queue`, {
      method: 'POST',
    }),
  printSliceJob: (jobId: string, opts: number | PrintStartOptions = 0) => {
    const body = typeof opts === 'number' ? { slotIndex: opts } : opts;
    return request<{ uploaded: boolean; started: boolean; filename: string }>(
      `/api/slicer/jobs/${encodeURIComponent(jobId)}/print`,
      { method: 'POST', body: JSON.stringify(body) },
      60_000,
    );
  },
  getAutoDispatchState: () =>
    request<{ enabled: boolean; intervalSec: number; lastRunAt: string | null; dispatchedCount: number }>(
      '/api/queue/auto-dispatch',
    ),
  setAutoDispatchState: (enabled: boolean) =>
    request<{ enabled: boolean; intervalSec: number; lastRunAt: string | null; dispatchedCount: number }>(
      '/api/queue/auto-dispatch',
      { method: 'PATCH', body: JSON.stringify({ enabled }) },
    ),
  getSpools: () => request<FilamentSpoolRecord[]>('/api/spools'),
  createSpool: (body: {
    name: string;
    brand?: string;
    materialCode: string;
    colorHex: string;
    initialGrams?: number;
    remainingGrams?: number;
    costVndPerKg?: number;
    assignedPrinterId?: string | null;
    assignedSlot?: number | null;
    notes?: string | null;
  }) => request<FilamentSpoolRecord>('/api/spools', { method: 'POST', body: JSON.stringify(body) }),
  updateSpool: (id: string, body: Partial<FilamentSpoolRecord>) =>
    request<FilamentSpoolRecord>(`/api/spools/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  deleteSpool: (id: string) =>
    request<{ deleted: boolean }>(`/api/spools/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  getFarmAnalytics: () => request<FarmAnalyticsResponse>('/api/orders/analytics'),
  sliceBatchOrders: (body: { orderIds: string[]; printerId: string }) =>
    request<{ sliceJob: SliceJobRecord; missingStlOrderCodes: string[] }>(
      '/api/orders/batch-slice',
      { method: 'POST', body: JSON.stringify(body) },
      60_000,
    ),
  getBatchPlan: (plateX = 256, plateY = 256) =>
    request<BatchPlanResponse>(`/api/orders/batch-plan?plateX=${plateX}&plateY=${plateY}`),
  approveBatch: (orderIds: string[], printerId?: string | null) =>
    request<{ ordersApproved: number; jobsCreated: number }>('/api/orders/batch-approve', {
      method: 'POST',
      body: JSON.stringify({ orderIds, printerId: printerId || null }),
    }),
  approveOrder: (orderId: string) =>
    request<{ jobsCreated: number }>(`/api/orders/${encodeURIComponent(orderId)}/approve`, {
      method: 'POST',
    }),
  updateOrderStatus: (orderId: string, status: PrintOrderRecord['status']) =>
    request<PrintOrderRecord>(`/api/orders/${encodeURIComponent(orderId)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
  cancelOrder: (orderId: string) =>
    request<PrintOrderRecord>(`/api/orders/${encodeURIComponent(orderId)}`, { method: 'DELETE' }),
  getRentals: () => request<RentalSessionRecord[]>('/api/rentals'),
  createRental: (body: Record<string, unknown>) =>
    request<RentalSessionRecord>('/api/rentals', { method: 'POST', body: JSON.stringify(body) }),
  revokeRental: (id: string) =>
    request<RentalSessionRecord>(`/api/rentals/${encodeURIComponent(id)}/revoke`, {
      method: 'POST',
    }),
  getCalibrations: (printerId?: string, materialCode?: string) => {
    const qs = new URLSearchParams();
    if (printerId) qs.set('printerId', printerId);
    if (materialCode) qs.set('materialCode', materialCode);
    return request<CalibrationListResponse>(`/api/calibrations?${qs.toString()}`);
  },
  getPrinterTunedProfile: (printerId: string, materialCode = 'PLA') =>
    request<PrinterTunedProfileRecord | null>(
      `/api/calibrations/profile/${encodeURIComponent(printerId)}?materialCode=${encodeURIComponent(materialCode)}`,
    ),
  createCalibrationRun: (body: {
    printerId: string;
    materialCode: string;
    testType: string;
    filename?: string;
    status?: 'created' | 'printing' | 'completed' | 'evaluated';
    testParamsJson?: Record<string, unknown>;
  }) =>
    request<CalibrationRunRecord>('/api/calibrations', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  uploadCalibrationPhotos: (runId: string, files: File[]) => {
    const form = new FormData();
    for (const f of files) {
      form.append('photos', f, f.name);
    }
    return request<CalibrationRunRecord>(
      `/api/calibrations/${encodeURIComponent(runId)}/photos`,
      { method: 'POST', body: form },
      60_000,
    );
  },
  evaluateCalibrationRun: (
    runId: string,
    body: {
      winningValues?: Partial<{
        optimalNozzleTemp: number | null;
        optimalBedTemp: number | null;
        optimalFlowRatio: number | null;
        optimalTopFlowRatio: number | null;
        optimalPaK: number | null;
        optimalRetractLen: number | null;
        optimalRetractSpeed: number | null;
        optimalOuterSpeed: number | null;
        optimalOuterAccel: number | null;
        optimalJerk: number | null;
      }>;
      evaluatorNotes?: string;
      applyToProfile?: boolean;
    },
  ) =>
    request<{ run: CalibrationRunRecord; profile: PrinterTunedProfileRecord | null }>(
      `/api/calibrations/${encodeURIComponent(runId)}/evaluate`,
      { method: 'PATCH', body: JSON.stringify(body) },
    ),
  deleteCalibrationRun: (runId: string) =>
    request<{ deleted: boolean }>(`/api/calibrations/${encodeURIComponent(runId)}`, {
      method: 'DELETE',
    }),

  // ==================== BACKEND PRINT CONFIG (SINGLE SOURCE OF TRUTH) ====================
  getPrintConfigSchema: () => request<unknown>('/api/print-config/schema'),
  getPrintConfigPresets: (brand?: string, model?: string) => {
    const qs = new URLSearchParams();
    if (brand) qs.set('brand', brand);
    if (model) qs.set('model', model);
    return request<{
      brand: string;
      model: string | null;
      builtIn: {
        machines: Array<{ name: string; brand: string; values: Record<string, string | number | boolean> }>;
        filaments: Array<{
          name: string;
          brand: string;
          filamentType?: string;
          values: Record<string, string | number | boolean>;
        }>;
        processes: Array<{
          name: string;
          brand: string;
          nozzle?: string;
          values: Record<string, string | number | boolean>;
        }>;
      };
      customProfiles: CustomPrintProfileRecord[];
    }>(`/api/print-config/presets?${qs.toString()}`);
  },
  listCustomPrintProfiles: (scope?: 'machine' | 'filament' | 'process', brand?: string) => {
    const qs = new URLSearchParams();
    if (scope) qs.set('scope', scope);
    if (brand) qs.set('brand', brand);
    return request<CustomPrintProfileRecord[]>(`/api/print-config/custom-presets?${qs.toString()}`);
  },
  upsertCustomPrintProfile: (body: {
    scope: 'machine' | 'filament' | 'process';
    name: string;
    brand?: string;
    model?: string;
    materialCode?: string | null;
    basePreset?: string | null;
    source?: string;
    values: Record<string, string | number | boolean>;
    notes?: string | null;
  }) =>
    request<CustomPrintProfileRecord>('/api/print-config/custom-presets', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  bulkUpsertCustomPrintProfiles: (
    profiles: Array<{
      scope: 'machine' | 'filament' | 'process';
      name: string;
      brand?: string;
      model?: string;
      basePreset?: string | null;
      source?: string;
      values: Record<string, string | number | boolean>;
    }>,
  ) =>
    request<{ imported: number }>('/api/print-config/custom-presets/bulk', {
      method: 'POST',
      body: JSON.stringify({ profiles }),
    }),
  deleteCustomPrintProfile: (id: string) =>
    request<{ deleted: boolean; id: string }>(`/api/print-config/custom-presets/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
  analyzeGcode: (
    body: {
      gcodeText?: string;
      sliceRecordId?: string;
      printerId?: string;
      brand?: string;
      model?: string;
      materialCode?: string;
      process?: Record<string, string | number | boolean>;
      filament?: Record<string, string | number | boolean>;
      machine?: Record<string, string | number | boolean>;
      sceneContext?: {
        objectCount?: number;
        maxTiltDeg?: number;
        buildVolumeMm?: { x?: number; y?: number; z?: number };
        activeStrategyIds?: string[];
      };
      lang?: 'vi' | 'en';
    },
    signal?: AbortSignal,
  ) =>
    request<{
      metadata: Record<string, unknown>;
      gcodeSummary: Record<string, unknown>;
      report: PrintQualityReport;
      intelligenceV2?: {
        canonicalPipelineVersion: string;
        evaluation: {
          predictedQuality: {
            compositeQualityIndex: number;
            stairSteppingRisk: number;
            stringingRisk: number;
          };
          reliabilityRisk: { compositeReliabilityIndex: number; firmwareCompatibilityStatus: string };
          cost: { totalMaterialGrams: number; supportMaterialGrams: number; wasteRatio: number };
          confidence: { overallConfidence: number; unknownFactors: string[] };
          physicalQc: { status: 'PASS' | 'FAIL' | 'PARTIAL' | 'UNKNOWN' };
        };
        measurement: {
          layers: { totalLayerCount: number; objectLayerCount: number; supportOnlyLayerCount: number };
          support: { supportMassRatio: number };
        };
        ragRetrieval: {
          hitsCount: number;
          rejectedCount: number;
          conflictsCount: number;
          semanticFallbackUsed: boolean;
        } | null;
        candidateProposals: Array<{
          id: string;
          strategy: string;
          rationale: string;
          safetyValidationPassed: boolean;
          requiresPhysicalValidation: boolean;
          evidenceIds: string[];
          patches: Array<{
            parameter: string;
            target: 'process' | 'filament' | 'printer' | 'scene';
            previousValue: unknown;
            proposedValue: unknown;
            reason: string;
          }>;
        }>;
      } | null;
    }>(
      '/api/print-config/analyze-gcode',
      {
        method: 'POST',
        body: JSON.stringify(body),
        signal,
      },
      45_000,
    ),

  analyzeStlGeometry: (body: {
    filename?: string;
    stlBase64: string;
    rotationDeg?: { x?: number; y?: number; z?: number };
    scalePct?: { x?: number; y?: number; z?: number };
    brand?: string;
    model?: string;
  }) =>
    request<Record<string, unknown>>(
      '/api/print-config/analyze-stl',
      {
        method: 'POST',
        body: JSON.stringify(body),
      },
      30_000,
    ),

  // ==================== DATASET & KNOWLEDGE HUB ====================
  getDatasetStats: () => request<DatasetStatsResponse>('/api/dataset/stats'),
  getDatasetTags: () => request<DatasetTagsResponse>('/api/dataset/tags'),
  listDatasetSamples: (params?: {
    status?: string;
    outcome?: string;
    brand?: string;
    model?: string;
    material?: string;
    defectTag?: string;
    hasMedia?: boolean;
    needsAiReview?: boolean;
    search?: string;
    limit?: number;
    page?: number;
    cursor?: string;
  }) => {
    const qs = new URLSearchParams();
    if (params?.status) qs.set('status', params.status);
    if (params?.outcome) qs.set('outcome', params.outcome);
    if (params?.brand) qs.set('brand', params.brand);
    if (params?.model) qs.set('model', params.model);
    if (params?.material) qs.set('material', params.material);
    if (params?.defectTag) qs.set('defectTag', params.defectTag);
    if (params?.hasMedia) qs.set('hasMedia', 'true');
    if (params?.needsAiReview) qs.set('needsAiReview', 'true');
    if (params?.search) qs.set('search', params.search);
    if (params?.limit) qs.set('limit', String(params.limit));
    if (params?.page) qs.set('page', String(params.page));
    if (params?.cursor) qs.set('cursor', params.cursor);
    return request<DatasetSampleListResponse>(`/api/dataset/samples?${qs.toString()}`);
  },
  getDatasetSampleDetail: (id: string) =>
    request<DatasetSampleDetail>(`/api/dataset/samples/${encodeURIComponent(id)}`),
  createDatasetSample: (body: {
    title: string;
    sourceType?: 'system_sliced' | 'customer_gcode' | 'manual_import';
    status?: 'draft' | 'reviewed';
    outcome?: DatasetOutcome;
    printerId?: string | null;
    printerName?: string;
    printerBrand?: string;
    printerModel?: string;
    nozzleMm?: number;
    materialCode?: string;
    filamentBrand?: string;
    bedType?: string;
    layerHeightMm?: number | null;
    nozzleTempC?: number | null;
    bedTempC?: number | null;
    outerWallSpeedMmS?: number | null;
    gcodeFilename?: string | null;
    gcodeText?: string;
    defectTags?: string[];
    observations?: string;
    suspectedCauses?: string | null;
    recommendedChanges?: string | null;
  }) =>
    request<DatasetSampleDetail>(
      '/api/dataset/samples',
      { method: 'POST', body: JSON.stringify(body) },
      60_000,
    ),
  reviewDatasetSample: (
    id: string,
    body: {
      title?: string;
      outcome: 'pass' | 'minor_issues' | 'fail';
      filamentBrand?: string;
      bedType?: string;
      defectTags: string[];
      observations: string;
      suspectedCauses?: string | null;
      recommendedChanges?: string | null;
    },
  ) =>
    request<DatasetSampleDetail>(`/api/dataset/samples/${encodeURIComponent(id)}/review`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  discardDatasetSample: (id: string) =>
    request<{ discarded: boolean; id: string; filesPurged: boolean }>(
      `/api/dataset/samples/${encodeURIComponent(id)}/discard`,
      { method: 'POST' },
    ),
  deleteDatasetSample: (id: string) =>
    request<{ deleted: boolean }>(`/api/dataset/samples/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
  uploadDatasetMedia: (
    sampleId: string,
    file: File,
    meta?: { angleTag?: DatasetMediaAngle; caption?: string },
  ) => {
    const form = new FormData();
    form.append('file', file, file.name);
    if (meta?.angleTag) form.append('angleTag', meta.angleTag);
    if (meta?.caption) form.append('caption', meta.caption);
    return request<DatasetMediaRecord>(
      `/api/dataset/samples/${encodeURIComponent(sampleId)}/media`,
      { method: 'POST', body: form },
      180_000,
    );
  },
  deleteDatasetMedia: (mediaId: string) =>
    request<{ deleted: boolean }>(`/api/dataset/media/${encodeURIComponent(mediaId)}`, {
      method: 'DELETE',
    }),
  addDatasetAnnotation: (
    sampleId: string,
    body: {
      authorType?: 'qc' | 'operator' | 'customer' | 'community' | 'ai_vision';
      authorName?: string;
      defectTags?: string[];
      observations: string;
      suspectedCauses?: string | null;
      recommendedChanges?: string | null;
    },
  ) =>
    request<{ annotation: DatasetAnnotationRecord; clampedWarnings: string[] }>(
      `/api/dataset/samples/${encodeURIComponent(sampleId)}/annotations`,
      { method: 'POST', body: JSON.stringify(body) },
    ),
  verifyAiAnnotation: (
    annotationId: string,
    body: {
      humanVerification: 'agreed' | 'edited' | 'rejected';
      verifiedNote?: string | null;
      defectTags?: string[];
    },
  ) =>
    request<DatasetAnnotationRecord>(`/api/dataset/annotations/${encodeURIComponent(annotationId)}/verify`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  datasetMediaUrl: (mediaId: string): string => {
    const token = getAuthToken();
    return `/api/dataset/media/${encodeURIComponent(mediaId)}${token ? `?token=${encodeURIComponent(token)}` : ''}`;
  },
  datasetGcodeDownloadUrl: (sampleId: string): string =>
    `/api/dataset/samples/${encodeURIComponent(sampleId)}/gcode`,

  // ==================== KNOWLEDGE BASE ====================
  getKnowledgeSchema: () => request<KnowledgeSchemaResponse>('/api/dataset/knowledge/schema'),
  listKnowledgeEntries: (params?: {
    scope?: KnowledgeScope;
    entryType?: string;
    brand?: string;
    model?: string;
    material?: string;
    defectTag?: string;
    trustLevel?: string;
    search?: string;
    limit?: number;
    page?: number;
    summaryOnly?: boolean;
  }) => {
    const qs = new URLSearchParams();
    if (params?.scope) qs.set('scope', params.scope);
    if (params?.entryType) qs.set('entryType', params.entryType);
    if (params?.brand) qs.set('brand', params.brand);
    if (params?.model) qs.set('model', params.model);
    if (params?.material) qs.set('material', params.material);
    if (params?.defectTag) qs.set('defectTag', params.defectTag);
    if (params?.trustLevel) qs.set('trustLevel', params.trustLevel);
    if (params?.search) qs.set('search', params.search);
    if (params?.limit) qs.set('limit', String(params.limit));
    if (params?.page) qs.set('page', String(params.page));
    if (params?.summaryOnly) qs.set('summaryOnly', 'true');
    return request<KnowledgeListResponse>(`/api/dataset/knowledge?${qs.toString()}`);
  },
  getKnowledgeDetail: (id: string) =>
    request<KnowledgeEntryRecord>(`/api/dataset/knowledge/${encodeURIComponent(id)}`),
  createKnowledgeEntry: (body: {
    template?: KnowledgeTemplateId;
    entryType?: KnowledgeEntryType;
    kicker?: string;
    title: string;
    summary?: string;
    content: string;
    sourceUrl?: string | null;
    authorCredit?: string;
    sourceKind?: KnowledgeSourceKind;
    sourceRef?: string;
    appliesToBrands?: string[];
    appliesToModels?: string[];
    appliesToMaterials?: string[];
    defectTags?: string[];
    parameterPatchJson?: Record<string, unknown> | null;
    hardwareFlags?: {
      requiresEnclosure?: boolean;
      requiresHardenedNozzle?: boolean;
      forbidAms?: boolean;
      forbiddenMaterials?: string[];
      warning?: string;
      machineScope?: string;
    };
    trustLevel?: KnowledgeTrustLevel;
  }) =>
    request<KnowledgeEntryRecord>('/api/dataset/knowledge', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  updateKnowledgeEntry: (
    id: string,
    body: {
      template?: KnowledgeTemplateId;
      entryType?: KnowledgeEntryType;
      kicker?: string;
      title?: string;
      summary?: string;
      content?: string;
      sourceUrl?: string | null;
      authorCredit?: string;
      sourceKind?: KnowledgeSourceKind;
      sourceRef?: string;
      appliesToBrands?: string[];
      appliesToModels?: string[];
      appliesToMaterials?: string[];
      defectTags?: string[];
      parameterPatchJson?: Record<string, unknown> | null;
      hardwareFlags?: {
        requiresEnclosure?: boolean;
        requiresHardenedNozzle?: boolean;
        forbidAms?: boolean;
        forbiddenMaterials?: string[];
        warning?: string;
        machineScope?: string;
      };
      trustLevel?: KnowledgeTrustLevel;
    },
  ) =>
    request<KnowledgeEntryRecord>(`/api/dataset/knowledge/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  updateKnowledgeTrust: (id: string, body: { trustLevel: KnowledgeTrustLevel; reviewNote?: string }) =>
    request<KnowledgeEntryRecord>(`/api/dataset/knowledge/${encodeURIComponent(id)}/trust`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  importKnowledge: <TDryRun extends boolean>(body: {
    format?: 'auto' | 'json' | 'markdown';
    rawText?: string;
    entries?: unknown[];
    dryRun: TDryRun;
    defaultTrustLevel?: 'unverified' | 'community';
    onDuplicate?: 'skip' | 'update_draft' | 'create_new';
  }) =>
    request<TDryRun extends true ? KnowledgeImportPreviewResponse : KnowledgeImportCommitResponse>(
      '/api/dataset/knowledge/import',
      {
        method: 'POST',
        body: JSON.stringify(body),
      },
      60_000,
    ),
  uploadKnowledgeMedia: (entryId: string, file: File) => {
    const form = new FormData();
    form.append('file', file, file.name);
    return request<{ id: string; mediaUrl: string; mediaFilename: string | null }>(
      `/api/dataset/knowledge/${encodeURIComponent(entryId)}/media`,
      { method: 'POST', body: form },
      180_000,
    );
  },
  deleteKnowledgeEntry: (id: string) =>
    request<{ deleted: boolean }>(`/api/dataset/knowledge/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
  knowledgeMediaUrl: (entryId: string): string => {
    const token = getAuthToken();
    return `/api/dataset/knowledge/${encodeURIComponent(entryId)}/media${token ? `?token=${encodeURIComponent(token)}` : ''}`;
  },

  // ==================== AGENT TOOLS & API KEYS ====================
  getAgentToolsCatalog: () => request<AgentToolsCatalogResponse>('/api/agent/tools'),
  listAgentApiKeys: () => request<AgentApiKeyRecord[]>('/api/agent/keys'),
  createAgentApiKey: (body: { name: string; scope: 'read_only' | 'vision_annotator' | 'advisor' }) =>
    request<CreatedAgentApiKeyResponse>('/api/agent/keys', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  revokeAgentApiKey: (id: string) =>
    request<{ revoked: boolean; id: string }>(`/api/agent/keys/${encodeURIComponent(id)}/revoke`, {
      method: 'POST',
    }),
  deleteAgentApiKey: (id: string) =>
    request<{ deleted: boolean; id: string }>(`/api/agent/keys/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
  listAgentAuditLogs: (limit = 40) =>
    request<AgentToolAuditLogRecord[]>(`/api/agent/audit-logs?limit=${limit}`),

  // ==================== FARMLOOP AUTO-EJECT & BED VISION ====================
  inspectFarmLoopFile: (body: {
    filename: string;
    fileBase64: string;
    printerId?: string;
    brand?: 'elegoo' | 'anycubic' | 'bambu' | 'flashforge';
    model?: string;
    materialCode?: string;
  }) =>
    request<FarmLoopInspectResponse>(
      '/api/farmloop/inspect',
      { method: 'POST', body: JSON.stringify(body) },
      60_000,
    ),
  previewFarmLoopGcode: (body: {
    printerId?: string;
    brand: 'elegoo' | 'anycubic' | 'bambu' | 'flashforge';
    model: string;
    settings: FarmLoopSettings;
    geometry?: {
      minX: number;
      maxX: number;
      minY: number;
      maxY: number;
      maxZ: number;
      hasBrimOrRaft?: boolean;
    };
  }) =>
    request<FarmLoopPreviewResponse>('/api/farmloop/preview-gcode', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  processFarmLoopBatch: (body: {
    printerId?: string;
    brand: 'elegoo' | 'anycubic' | 'bambu' | 'flashforge';
    model: string;
    items: Array<{
      filename: string;
      fileBase64: string;
      copies: number;
      settings?: FarmLoopSettings;
    }>;
    settings: FarmLoopSettings;
    outputAction: 'download' | 'enqueue' | 'upload_and_print';
    loopMode?: 'single_file' | 'queue_cycle';
    ejectionProfileId?: string;
    slotIndex?: number;
  }) =>
    request<FarmLoopProcessResponse>(
      '/api/farmloop/process',
      { method: 'POST', body: JSON.stringify(body) },
      120_000,
    ),
  listFarmLoopPresets: (brand?: string, model?: string) => {
    const qs = new URLSearchParams();
    if (brand) qs.set('brand', brand);
    if (model) qs.set('model', model);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<EjectionProfileRecord[]>(`/api/farmloop/presets${suffix}`);
  },
  createFarmLoopPreset: (body: Record<string, unknown>) =>
    request<EjectionProfileRecord>('/api/farmloop/presets', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  deleteFarmLoopPreset: (id: string) =>
    request<{ deleted: boolean }>(`/api/farmloop/presets/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
  getBedVisionStatus: (printerId: string) =>
    request<BedVisionStatusResponse>(`/api/farmloop/vision/${encodeURIComponent(printerId)}`),
  updateBedVisionCalibration: (printerId: string, body: BedVisionCalibration) =>
    request<BedVisionCalibration>(`/api/farmloop/vision/${encodeURIComponent(printerId)}/calibration`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  captureBedVisionBaseline: (printerId: string, imageBase64?: string) =>
    request<{ saved: boolean; width: number; height: number; baselineCapturedAt: string | null }>(
      `/api/farmloop/vision/${encodeURIComponent(printerId)}/baseline`,
      {
        method: 'POST',
        body: JSON.stringify(imageBase64 ? { imageBase64 } : {}),
      },
      25_000,
    ),
  scanBedVision: (
    printerId: string,
    body: {
      imageBase64?: string;
      baselineBase64?: string;
      pushHeightMm?: number;
      pushAccelMmS2?: number;
      speed?: FarmLoopSweepSpeed;
    },
  ) =>
    request<BedVisionScanResponse>(
      `/api/farmloop/vision/${encodeURIComponent(printerId)}/scan`,
      { method: 'POST', body: JSON.stringify(body) },
      30_000,
    ),
  executeTargetedResweep: (printerId: string, gcodeText: string, attempt: 1 | 2 = 1) =>
    request<{ triggered: boolean; attempt: number }>(
      `/api/farmloop/vision/${encodeURIComponent(printerId)}/resweep`,
      { method: 'POST', body: JSON.stringify({ gcodeText, attempt }) },
      30_000,
    ),
  bedVisionImageUrl: (printerId: string, kind: 'baseline' | 'latest'): string => {
    const token = getAuthToken();
    return `/api/farmloop/vision/${encodeURIComponent(printerId)}/image/${kind}?t=${Date.now()}${token ? `&token=${encodeURIComponent(token)}` : ''}`;
  },
};

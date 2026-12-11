import { MiniBuildPlateSchematic } from '@/components/ui/cad-blueprint';
import { cn } from '@/lib/utils';
import { cadMotion } from '@/motion';

/**
 * Base CAD-Precision Skeleton primitive with subtle OKLCH diagonal light-sweep shimmer.
 * Automatically switches to a calm static tint under `prefers-reduced-motion: reduce`.
 */
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cn(cadMotion.skeleton, 'rounded-[4px]', className)} />;
}

/**
 * Full-app boot skeleton shown while checking JWT session (`authChecked === false`).
 * Mirrors exact AppSidebar + AppHeader + FleetKpiStrip + FleetGrid dimensions (zero CLS).
 */
export function AppShellSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Loading workspace"
      className="flex min-h-dvh bg-background text-foreground"
    >
      {/* Left Sidebar Rail Skeleton */}
      <aside className="hidden h-screen w-[228px] shrink-0 flex-col justify-between border-r border-sidebar-border/80 bg-sidebar lg:flex">
        <div>
          <div className="flex h-[52px] items-center justify-between px-4">
            <div className="flex items-center gap-2.5">
              <Skeleton className="h-6 w-6 rounded-md" />
              <Skeleton className="h-4 w-16" />
            </div>
            <Skeleton className="h-6 w-6 rounded-md" />
          </div>

          <div className="space-y-6 px-3 py-4">
            {['g1', 'g2', 'g3'].map((grp) => (
              <div key={grp} className="space-y-2">
                <Skeleton className="ml-2 h-2.5 w-14" />
                <div className="space-y-1.5">
                  {['i1', 'i2', 'i3'].map((item) => (
                    <div key={item} className="flex h-8 items-center gap-2.5 px-2">
                      <Skeleton className="h-4 w-4 rounded-sm" />
                      <Skeleton className="h-3.5 w-24" />
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2.5 border-t border-sidebar-border/80 px-4 py-3">
          <Skeleton className="h-7 w-7 rounded-full" />
          <div className="flex-1 space-y-1.5">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-2.5 w-16" />
          </div>
        </div>
      </aside>

      {/* Main Content Canvas Skeleton */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-[52px] items-center justify-between border-b border-border/75 px-4 lg:px-7">
          <div className="flex items-center gap-3">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="hidden h-3 w-52 md:block" />
          </div>
          <div className="flex items-center gap-2.5">
            <Skeleton className="h-5 w-20 rounded-full" />
            <Skeleton className="h-7 w-7 rounded-md" />
            <Skeleton className="h-7 w-24 rounded-md" />
          </div>
        </header>

        <main className="w-full flex-1 space-y-6 px-4 py-5 lg:px-7 lg:py-6">
          {/* KPI Strip Skeleton */}
          <div className="grid grid-cols-2 border-b border-border/75 pb-4 lg:grid-cols-4 lg:divide-x lg:divide-border/65">
            {['k1', 'k2', 'k3', 'k4'].map((k, idx) => (
              <div key={k} className={cn('space-y-2', idx === 0 ? 'pr-4 lg:pr-6' : 'px-3 lg:px-6')}>
                <Skeleton className="h-3 w-24" />
                <Skeleton className="h-7 w-16" />
                <Skeleton className="h-2.5 w-28" />
              </div>
            ))}
          </div>

          <FleetGridSkeleton viewMode="grid" />
        </main>
      </div>
    </div>
  );
}

/**
 * Anatomical Fleet Grid / List Skeleton matching exact printer tile geometry.
 */
export function FleetGridSkeleton({ viewMode = 'grid' }: { viewMode?: 'grid' | 'list' }) {
  if (viewMode === 'list') {
    return (
      <div role="status" aria-busy="true" aria-label="Loading printers" className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Skeleton className="h-8 w-56" />
            <Skeleton className="h-7 w-16" />
            <Skeleton className="h-7 w-20" />
          </div>
          <Skeleton className="h-7 w-20" />
        </div>
        <TableViewSkeleton rows={4} showTabs={false} />
      </div>
    );
  }

  return (
    <div role="status" aria-busy="true" aria-label="Loading printers" className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Skeleton className="h-8 w-56" />
          <Skeleton className="hidden h-7 w-16 sm:block" />
          <Skeleton className="hidden h-7 w-20 sm:block" />
        </div>
        <Skeleton className="h-7 w-20" />
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {['p1', 'p2', 'p3'].map((k) => (
          <div
            key={k}
            className="flex flex-col justify-between rounded-lg border border-border/80 bg-card p-5"
          >
            <div className="space-y-4">
              {/* Header */}
              <div className="flex items-start justify-between gap-2.5">
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <Skeleton className="h-2 w-2 rounded-full" />
                    <Skeleton className="h-4 w-32" />
                  </div>
                  <div className="flex items-center gap-2">
                    <Skeleton className="h-3 w-20" />
                    <Skeleton className="h-3 w-24" />
                  </div>
                </div>
                <Skeleton className="h-5 w-16 rounded-full" />
              </div>

              {/* Middle CAD plate stage */}
              <div className="flex items-center gap-3.5 border-y border-border/55 py-3">
                <MiniBuildPlateSchematic loading className="opacity-85" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-3.5 w-36" />
                  <Skeleton className="h-3 w-28" />
                </div>
              </div>

              {/* 2 calibrated thermal bars */}
              <div className="grid grid-cols-2 gap-4">
                {['t1', 't2'].map((t) => (
                  <div key={t} className="space-y-1.5">
                    <div className="flex justify-between">
                      <Skeleton className="h-3 w-14" />
                      <Skeleton className="h-3 w-12" />
                    </div>
                    <Skeleton className="h-1.5 w-full rounded-none" />
                  </div>
                ))}
              </div>

              {/* Filament dots */}
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1.5">
                  {['d1', 'd2', 'd3', 'd4'].map((d) => (
                    <Skeleton key={d} className="h-3 w-3 rounded-full" />
                  ))}
                </div>
                <Skeleton className="h-3 w-20" />
              </div>
            </div>

            {/* Footer */}
            <div className="mt-4 flex items-center justify-between border-t border-border/55 pt-3">
              <Skeleton className="h-3 w-28" />
              <Skeleton className="h-5 w-20" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Anatomical 2-plane PrinterConsoleView skeleton (Left Camera + Progress, Right bg-sidebar Instrument Deck).
 */
export function PrinterConsoleSkeleton() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading printer console" className="space-y-4">
      {/* Top device identity bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/75 pb-3.5">
        <div className="flex items-center gap-3">
          <Skeleton className="h-7 w-20" />
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <Skeleton className="h-5 w-36" />
              <Skeleton className="h-5 w-16 rounded-full" />
              <Skeleton className="hidden h-3.5 w-44 sm:block" />
            </div>
            <Skeleton className="h-3 w-48" />
          </div>
        </div>
        <Skeleton className="h-7 w-24" />
      </div>

      {/* 2-Plane split */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1.35fr_1fr] xl:items-start">
        <div className="space-y-5">
          {/* 16:9 Camera Stage */}
          <div className="overflow-hidden rounded-lg border border-border/80 bg-card">
            <Skeleton className="aspect-video w-full rounded-none" />
            <div className="flex items-center justify-between border-t border-border/75 px-3.5 py-2.5">
              <Skeleton className="h-3 w-44" />
              <div className="flex items-center gap-2">
                <Skeleton className="h-7 w-20" />
                <Skeleton className="h-7 w-7" />
              </div>
            </div>
          </div>

          {/* Open Playback & Progress */}
          <div className="space-y-3 border-b border-border/75 pb-5">
            <div className="flex items-center justify-between">
              <div className="space-y-1.5">
                <Skeleton className="h-3 w-20" />
                <Skeleton className="h-4 w-52" />
              </div>
              <div className="flex gap-1.5">
                <Skeleton className="h-7 w-24" />
                <Skeleton className="h-7 w-18" />
              </div>
            </div>
            <Skeleton className="h-1.5 w-full rounded-none" />
            <div className="flex justify-between">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-3 w-20" />
            </div>
          </div>

          {/* Lower tabs */}
          <TableViewSkeleton rows={4} showTabs />
        </div>

        {/* Right bg-sidebar Instrument Deck */}
        <aside className="divide-y divide-border/75 rounded-lg border border-border/80 bg-sidebar">
          <div className="space-y-4 p-5">
            <div className="flex justify-between">
              <Skeleton className="h-4 w-32" />
              <div className="flex gap-1.5">
                <Skeleton className="h-6 w-12" />
                <Skeleton className="h-6 w-12" />
                <Skeleton className="h-6 w-12" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Skeleton className="h-3 w-20" />
                <Skeleton className="h-1.5 w-full rounded-none" />
              </div>
              <div className="space-y-1.5">
                <Skeleton className="h-3 w-20" />
                <Skeleton className="h-1.5 w-full rounded-none" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Skeleton className="h-8 w-full" />
              <Skeleton className="h-8 w-full" />
            </div>
          </div>

          <div className="flex items-center justify-around gap-4 p-5">
            <Skeleton className="h-36 w-36 rounded-full" />
            <div className="space-y-2">
              <Skeleton className="h-7 w-16" />
              <Skeleton className="h-7 w-16" />
              <Skeleton className="h-7 w-16" />
            </div>
          </div>

          <div className="space-y-3 p-5">
            <Skeleton className="h-4 w-36" />
            <div className="grid grid-cols-4 gap-2">
              {['b1', 'b2', 'b3', 'b4'].map((b) => (
                <Skeleton key={b} className="h-20 w-full rounded-md" />
              ))}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

/**
 * Filament Spools Rack / Table Skeleton.
 */
export function SpoolRackSkeleton({ viewMode = 'rack' }: { viewMode?: 'rack' | 'table' }) {
  if (viewMode === 'table') {
    return <TableViewSkeleton rows={5} showTabs={false} />;
  }
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Loading filament spools"
      className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3"
    >
      {['sp1', 'sp2', 'sp3'].map((k) => (
        <div key={k} className="flex flex-col justify-between rounded-lg border border-border/80 bg-card p-4">
          <div className="flex items-start gap-3.5">
            <Skeleton className="h-14 w-14 shrink-0 rounded-full" />
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-5 w-12 rounded-full" />
              </div>
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-1.5 w-full rounded-none" />
              <Skeleton className="h-3 w-36" />
            </div>
          </div>
          <div className="mt-4 flex items-center justify-between border-t border-border/55 pt-3">
            <Skeleton className="h-3 w-24" />
            <div className="flex gap-1.5">
              <Skeleton className="h-6 w-12" />
              <Skeleton className="h-6 w-12" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * Farm Analytics 5-column KPI + 2-column Utilization/Material breakdown skeleton.
 */
export function AnalyticsSkeleton() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading farm analytics" className="space-y-6">
      <div className="grid grid-cols-2 gap-y-4 border-b border-border/75 pb-5 lg:grid-cols-5 lg:divide-x lg:divide-border/65">
        {['a1', 'a2', 'a3', 'a4', 'a5'].map((k, idx) => (
          <div key={k} className={cn('space-y-2', idx === 0 ? 'pr-4 lg:pr-5' : 'px-3 lg:px-5')}>
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-7 w-20" />
            <Skeleton className="h-2.5 w-28" />
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-8 xl:grid-cols-3">
        <div className="space-y-3 xl:col-span-2">
          <Skeleton className="h-4 w-48" />
          <TableViewSkeleton rows={4} showTabs={false} />
        </div>
        <div className="space-y-3">
          <Skeleton className="h-4 w-44" />
          <div className="divide-y divide-border/60 border-t border-border/80">
            {['m1', 'm2', 'm3', 'm4'].map((m) => (
              <div key={m} className="space-y-2 py-3">
                <div className="flex justify-between">
                  <Skeleton className="h-4 w-28" />
                  <Skeleton className="h-4 w-20" />
                </div>
                <Skeleton className="h-1.5 w-full rounded-none" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Dataset Sample Media Cards Grid Skeleton.
 */
export function DatasetSamplesSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Loading dataset samples"
      className="grid gap-4 md:grid-cols-2 xl:grid-cols-3"
    >
      {['s1', 's2', 's3', 's4', 's5', 's6'].slice(0, count).map((k) => (
        <div key={k} className="flex flex-col overflow-hidden rounded-lg border border-border/80 bg-card">
          <Skeleton className="h-36 w-full rounded-none" />
          <div className="space-y-2.5 p-3.5">
            <Skeleton className="h-4 w-3/4" />
            <div className="flex items-center gap-2">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-3 w-16" />
            </div>
            <div className="flex gap-1.5 pt-1">
              <Skeleton className="h-4 w-14 rounded-full" />
              <Skeleton className="h-4 w-16 rounded-full" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * Full Dataset Hub Suspense Fallback Skeleton.
 */
export function DatasetHubSkeleton() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading dataset hub" className="space-y-5">
      <div className="flex items-center justify-between border-b border-border/80 pb-2.5">
        <div className="flex items-center gap-4">
          <Skeleton className="h-5 w-24" />
          <Skeleton className="h-5 w-24" />
          <Skeleton className="h-5 w-28" />
        </div>
        <Skeleton className="h-7 w-28" />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Skeleton className="h-8 w-52" />
        <Skeleton className="h-8 w-28" />
        <Skeleton className="h-8 w-28" />
        <Skeleton className="h-8 w-32" />
      </div>
      <DatasetSamplesSkeleton count={6} />
    </div>
  );
}

/**
 * Generic clean Hairline Table View Skeleton (used for Devices, Knowledge Docs, SD Files, History).
 */
export function TableViewSkeleton({
  rows = 5,
  showTabs = true,
  className,
}: {
  rows?: number;
  showTabs?: boolean;
  className?: string;
}) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Loading table rows"
      className={cn('space-y-3', className)}
    >
      {showTabs && (
        <div className="flex items-center justify-between border-b border-border/80 pb-2.5">
          <div className="flex items-center gap-4">
            <Skeleton className="h-5 w-28" />
            <Skeleton className="h-5 w-24" />
            <Skeleton className="h-5 w-24" />
          </div>
          <Skeleton className="h-4 w-24" />
        </div>
      )}

      <div className="divide-y divide-border/65 border-y border-border/80">
        {['r1', 'r2', 'r3', 'r4', 'r5', 'r6', 'r7', 'r8'].slice(0, rows).map((r) => (
          <div key={r} className="flex items-center justify-between gap-4 py-3">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <Skeleton className="h-4 w-4 shrink-0 rounded-sm" />
              <div className="min-w-0 flex-1 space-y-1.5">
                <Skeleton className="h-3.5 w-48 max-w-[65%]" />
                <Skeleton className="h-2.5 w-32 max-w-[45%]" />
              </div>
            </div>
            <Skeleton className="hidden h-4 w-24 sm:block" />
            <Skeleton className="hidden h-5 w-16 rounded-full md:block" />
            <Skeleton className="h-7 w-20" />
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Document Reader Drawer Skeleton (used in DatasetKnowledgeReaderDrawer).
 */
export function DocumentReaderSkeleton() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading document" className="flex-1 space-y-6 p-6">
      <div className="space-y-3 border-b border-border/75 pb-5">
        <Skeleton className="h-6 w-3/4" />
        <div className="flex flex-wrap gap-2">
          <Skeleton className="h-5 w-20 rounded-full" />
          <Skeleton className="h-5 w-24 rounded-full" />
          <Skeleton className="h-5 w-16 rounded-full" />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {['p1', 'p2', 'p3'].map((p) => (
          <div key={p} className="space-y-1.5 border-l-2 border-border pl-3">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-4 w-16" />
          </div>
        ))}
      </div>

      <div className="space-y-2.5">
        <Skeleton className="h-3.5 w-full" />
        <Skeleton className="h-3.5 w-[92%]" />
        <Skeleton className="h-3.5 w-[86%]" />
        <Skeleton className="h-3.5 w-3/5" />
      </div>

      <div className="space-y-2.5 pt-2">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-3.5 w-full" />
        <Skeleton className="h-3.5 w-[88%]" />
        <Skeleton className="h-3.5 w-4/5" />
      </div>
    </div>
  );
}

/**
 * Full-screen CAD Slicer Studio Suspense Fallback Skeleton.
 */
export function SlicerStudioSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Loading Slicer Studio"
      className="flex h-dvh flex-col bg-studio-bg text-studio-fg"
    >
      {/* Top Studio Bar */}
      <div className="flex h-11 items-center justify-between border-b border-studio-border bg-studio-panel px-4">
        <div className="flex items-center gap-3">
          <Skeleton className="h-6 w-18" />
          <Skeleton className="h-5 w-24" />
          <Skeleton className="h-5 w-24" />
        </div>
        <div className="flex items-center gap-2">
          <Skeleton className="h-7 w-28" />
          <Skeleton className="h-7 w-24" />
        </div>
      </div>

      {/* Left Param Rail + Center 3D CAD Stage */}
      <div className="flex min-h-0 flex-1">
        <div className="hidden w-[300px] shrink-0 space-y-4 border-r border-studio-border bg-studio-panel p-4 md:block">
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-8 w-full" />
          <div className="space-y-2.5 border-t border-studio-border pt-4">
            {['s1', 's2', 's3', 's4', 's5', 's6'].map((s) => (
              <div key={s} className="flex items-center justify-between gap-2">
                <Skeleton className="h-3.5 w-32" />
                <Skeleton className="h-7 w-20" />
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6">
          <MiniBuildPlateSchematic loading className="h-24 w-40 opacity-90" />
          <Skeleton className="h-3.5 w-44" />
        </div>
      </div>
    </div>
  );
}

/**
 * 3D Build Plate / Viewport Suspense Fallback Skeleton.
 */
export function Viewport3DSkeleton({ label, className }: { label?: string; className?: string }) {
  return (
    <div
      role="status"
      aria-busy="true"
      className={cn(
        'flex h-64 flex-col items-center justify-center gap-2.5 rounded-lg border border-border/75 bg-sidebar/50 text-xs text-muted-foreground',
        className,
      )}
    >
      <MiniBuildPlateSchematic loading className="h-16 w-28 opacity-90" />
      <Skeleton className="h-3 w-36" />
      {label && <span className="sr-only">{label}</span>}
    </div>
  );
}

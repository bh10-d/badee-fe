import { ChevronDown, ChevronUp, Download, Scissors, X } from 'lucide-react';
import { useState } from 'react';
import type { LoadedStl } from '@/components/slicer/studio/slicer-studio.helpers';
import { Checkbox } from '@/components/ui/checkbox';
import { Select } from '@/components/ui/input';
import { NumberStepper } from '@/components/ui/number-stepper';
import { useI18n } from '@/lib/i18n';
import type { CutAxis, JointType } from '@/lib/stl-joint-csg';
import { cn } from '@/lib/utils';

export type JointStudioTab = 'cut' | 'join' | 'export';

interface SlicerJointCutPanelProps {
  open: boolean;
  jointStudioTab: JointStudioTab;
  plateStlFiles: LoadedStl[];
  selectedStl: LoadedStl | null;
  cutBusy: boolean;
  decimateRatio: number;
  cutAxis: CutAxis;
  cutPlaneZ: number;
  cutLocalEnabled: boolean;
  cutLocalRadiusMm: number;
  cutJointType: JointType;
  cutFlipDir: boolean;
  cutJointSizeMm: number;
  cutJointDepthMm: number;
  cutJointTolMm: number;
  cutJointOffsetU: number;
  cutJointOffsetV: number;
  joinPartAId: string;
  joinPartBId: string;
  explodeFactor: number;
  onChangeTab: (tab: JointStudioTab) => void;
  onClose: () => void;
  onChangeDecimateRatio: (ratio: number) => void;
  onDecimateSelected: (ratio: number) => void;
  onChangeCutAxis: (axis: CutAxis, resetPlaneZ?: number) => void;
  onChangeCutPlaneZ: (z: number) => void;
  onChangeCutLocalEnabled: (enabled: boolean) => void;
  onChangeCutLocalRadiusMm: (radius: number) => void;
  onChangeCutJointType: (type: JointType) => void;
  onToggleCutFlipDir: () => void;
  onChangeCutJointSizeMm: (v: number) => void;
  onChangeCutJointDepthMm: (v: number) => void;
  onChangeCutJointTolMm: (v: number) => void;
  onChangeCutJointOffsetU: (v: number) => void;
  onChangeCutJointOffsetV: (v: number) => void;
  onCenterJoint: () => void;
  onPerformCut: () => void;
  onChangeJoinPartAId: (id: string) => void;
  onChangeJoinPartBId: (id: string) => void;
  onJoinTwoParts: () => void;
  onChangeExplodeFactor: (factor: number) => void;
  onRenameStl: (id: string, filename: string) => void;
  onAutoArrangePlate: () => void;
  onExportAllStls: () => void;
}

export function SlicerJointCutPanel({
  open,
  jointStudioTab,
  plateStlFiles,
  selectedStl,
  cutBusy,
  decimateRatio,
  cutAxis,
  cutPlaneZ,
  cutLocalEnabled,
  cutLocalRadiusMm,
  cutJointType,
  cutFlipDir,
  cutJointSizeMm,
  cutJointDepthMm,
  cutJointTolMm,
  cutJointOffsetU,
  cutJointOffsetV,
  joinPartAId,
  joinPartBId,
  explodeFactor,
  onChangeTab,
  onClose,
  onChangeDecimateRatio,
  onDecimateSelected,
  onChangeCutAxis,
  onChangeCutPlaneZ,
  onChangeCutLocalEnabled,
  onChangeCutLocalRadiusMm,
  onChangeCutJointType,
  onToggleCutFlipDir,
  onChangeCutJointSizeMm,
  onChangeCutJointDepthMm,
  onChangeCutJointTolMm,
  onChangeCutJointOffsetU,
  onChangeCutJointOffsetV,
  onCenterJoint,
  onPerformCut,
  onChangeJoinPartAId,
  onChangeJoinPartBId,
  onJoinTwoParts,
  onChangeExplodeFactor,
  onRenameStl,
  onAutoArrangePlate,
  onExportAllStls,
}: SlicerJointCutPanelProps) {
  const { bi } = useI18n();
  const [collapsed, setCollapsed] = useState(false);

  if (!open) return null;

  return (
    <div className="absolute top-12 right-3 z-30 w-[332px] max-w-[calc(100%-24px)] max-h-[calc(100%-116px)] overflow-y-auto space-y-2 rounded-[6px] border border-studio-orange/50 bg-studio-panel/95 p-2.5 text-[11px] shadow-2xl backdrop-blur-md">
      {/* Header + Collapse + Close (docked top-right so 3D object stays unobstructed) */}
      <div className="flex items-center justify-between gap-1 border-b border-studio-border pb-1.5">
        <div className="flex min-w-0 items-center gap-1.5 font-semibold text-studio-fg">
          <Scissors className="h-3.5 w-3.5 shrink-0 text-studio-orange" />
          <span className="truncate">{bi('Cắt & Tạo Khớp 3D', 'Cut & Joint Studio')}</span>
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            title={collapsed ? bi('Mở rộng bảng', 'Expand panel') : bi('Thu gọn để xem vật thể', 'Collapse to view model')}
            className="rounded p-0.5 text-studio-fg-muted hover:bg-studio-elevated hover:text-studio-fg cursor-pointer"
          >
            {collapsed ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label={bi('Đóng bảng cắt khớp', 'Close Joint & Mesh Studio')}
            className="rounded p-0.5 text-studio-fg-muted hover:bg-studio-elevated hover:text-studio-fg cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
      {!collapsed && (
        <>
          <div className="flex items-center gap-1">
            {(
              [
                { id: 'cut', label: bi('1. Cắt & Lưới', '1. Cut') },
                { id: 'join', label: bi('2. Khớp A↔B', '2. Joint') },
                {
                  id: 'export',
                  label: `${bi('3. Xuất', '3. Export')} (${plateStlFiles.length})`,
                },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => onChangeTab(t.id)}
                className={cn(
                  'flex-1 rounded-[3px] px-1.5 py-1 text-[10px] font-medium transition-colors cursor-pointer',
                  jointStudioTab === t.id
                    ? 'bg-studio-orange text-white'
                    : 'bg-studio-input text-studio-fg-muted hover:text-studio-fg',
                )}
              >
                {t.label}
              </button>
            ))}
          </div>

      {/* TAB 1: 1. CẮT TÁCH + GIẢM LƯỚI MODEL AI */}
      {jointStudioTab === 'cut' &&
        (selectedStl ? (
          <div className="space-y-2">
            {/* AI Mesh Decimate Bar (WASM meshoptimizer) */}
            <div className="flex items-center justify-between gap-2 rounded-[4px] border border-studio-border bg-studio-panel px-2.5 py-1.5">
              <div className="min-w-0">
                <div className="text-[10px] font-medium text-studio-fg">
                  {bi('Giảm lưới model AI (WASM)', 'AI Mesh Decimate (WASM)')}
                </div>
                <div className="text-[10px] tabular-nums text-studio-fg-muted">
                  {bi('Hiện tại:', 'Current:')}{' '}
                  <strong className="text-cyan-700 dark:text-cyan-300">
                    {selectedStl.parsed.triangleCount.toLocaleString()}
                  </strong>{' '}
                  {bi('tam giác', 'triangles')}
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                {[
                  { label: '50%', r: 0.5 },
                  { label: '25%', r: 0.25 },
                  { label: '10%', r: 0.1 },
                ].map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    disabled={cutBusy}
                    onClick={() => onChangeDecimateRatio(p.r)}
                    className={cn(
                      'rounded px-1.5 py-0.5 text-[10px] font-mono cursor-pointer',
                      decimateRatio === p.r
                        ? 'bg-cyan-600 text-white'
                        : 'bg-studio-surface text-studio-fg-muted hover:text-studio-fg',
                    )}
                  >
                    {p.label}
                  </button>
                ))}
                <button
                  type="button"
                  disabled={cutBusy}
                  onClick={() => onDecimateSelected(decimateRatio)}
                  className="rounded bg-cyan-600 px-2 py-0.5 text-[10px] font-medium text-white hover:bg-cyan-500 disabled:opacity-45 cursor-pointer"
                >
                  {cutBusy ? '...' : bi('Giảm lưới', 'Decimate')}
                </button>
              </div>
            </div>

            {/* Row 1: Axis + Plane Position */}
            <div className="flex items-center gap-2">
              <div className="flex shrink-0 items-center rounded-[3px] border border-studio-border-strong bg-studio-panel p-0.5">
                {(['z', 'x', 'y'] as const).map((ax) => (
                  <button
                    key={ax}
                    type="button"
                    onClick={() =>
                      onChangeCutAxis(
                        ax,
                        ax === 'z' ? Math.round((selectedStl.parsed.sizeMm.z / 2) * 10) / 10 : 0,
                      )
                    }
                    className={cn(
                      'rounded-[2px] px-2 py-0.5 text-[10px] font-semibold uppercase cursor-pointer',
                      cutAxis === ax
                        ? 'bg-studio-orange text-white'
                        : 'text-studio-fg-muted hover:text-studio-fg',
                    )}
                  >
                    {ax}
                  </button>
                ))}
              </div>
              <input
                type="range"
                min={
                  cutAxis === 'z'
                    ? 0.5
                    : cutAxis === 'x'
                      ? -Math.max(1, selectedStl.parsed.sizeMm.x / 2 - 0.5)
                      : -Math.max(1, selectedStl.parsed.sizeMm.y / 2 - 0.5)
                }
                max={
                  cutAxis === 'z'
                    ? Math.max(1, selectedStl.parsed.sizeMm.z - 0.5)
                    : cutAxis === 'x'
                      ? Math.max(1, selectedStl.parsed.sizeMm.x / 2 - 0.5)
                      : Math.max(1, selectedStl.parsed.sizeMm.y / 2 - 0.5)
                }
                step={0.5}
                value={cutPlaneZ}
                onChange={(e) => onChangeCutPlaneZ(Number(e.target.value))}
                className="min-w-0 flex-1 accent-[#F1754E]"
              />
              <div className="w-[82px] shrink-0">
                <NumberStepper
                  value={cutPlaneZ}
                  step={0.5}
                  unit="mm"
                  onChange={(v) => {
                    if (typeof v === 'number') onChangeCutPlaneZ(v);
                  }}
                />
              </div>
            </div>

            {/* Local Cut Toggle */}
            <div className="flex items-center justify-between gap-2 rounded-[4px] border border-studio-border bg-studio-panel/90 px-2.5 py-1.5">
              <label className="flex cursor-pointer items-center gap-2 text-[11px] text-studio-fg">
                <Checkbox checked={cutLocalEnabled} onCheckedChange={onChangeCutLocalEnabled} />
                <span>
                  {bi(
                    'Cắt cục bộ (chỉ tách tay/mũi, không cắt xuyên thân)',
                    'Local cut (detach limb/part only, no full-body slice)',
                  )}
                </span>
              </label>
              {cutLocalEnabled && (
                <div className="w-[86px] shrink-0">
                  <NumberStepper
                    value={cutLocalRadiusMm}
                    min={4}
                    max={120}
                    step={2}
                    unit="R"
                    onChange={(v) => {
                      if (typeof v === 'number') onChangeCutLocalRadiusMm(v);
                    }}
                  />
                </div>
              )}
            </div>

            {/* Row 2: Joint Type Selector + Flip Direction */}
            <div className="flex items-center gap-2">
              <div className="min-w-0 flex-1">
                <Select
                  value={cutJointType}
                  onChange={(e) => onChangeCutJointType(e.target.value as JointType)}
                  className="h-7 border-studio-border-strong bg-studio-panel text-[11px] text-studio-fg"
                >
                  <option value="none">
                    {bi('Flat Cut — Cắt phẳng (không khớp)', 'Flat Cut — Straight Plane (no joint)')}
                  </option>
                  <option value="plug">
                    {bi('Assembly: Cylinder Plug — Chốt trụ + Lỗ', 'Assembly: Cylinder Plug + Socket')}
                  </option>
                  <option value="square_key">
                    {bi('Assembly: Square Key — Chốt vuông', 'Assembly: Square Key')}
                  </option>
                  <option value="triangle_key">
                    {bi('Assembly: Triangle Key — Chốt tam giác (Olaf)', 'Assembly: Triangle Key')}
                  </option>
                  <option value="dowel">
                    {bi('Assembly: Dowel Pin — Chốt rời (3 mảnh)', 'Assembly: Dowel Pin (3 parts)')}
                  </option>
                  <option value="dovetail">
                    {bi('Assembly: Dovetail — Khớp đuôi én trượt', 'Assembly: Sliding Dovetail')}
                  </option>
                  <option value="ball_socket">
                    {bi('Articulated: Ball-and-Socket — Khớp cầu xoay', 'Articulated: Ball-and-Socket')}
                  </option>
                  <option value="hinge">
                    {bi(
                      'Articulated: Hinge — Khớp bản lề + Trục (3 mảnh)',
                      'Articulated: Hinge + Pin (3 parts)',
                    )}
                  </option>
                </Select>
              </div>
              {cutJointType !== 'none' && (
                <button
                  type="button"
                  onClick={onToggleCutFlipDir}
                  title={bi(
                    'Đổi chiều chốt dương giữa Phần A và Phần B',
                    'Flip male pin direction between Part A & B',
                  )}
                  className={cn(
                    'h-7 shrink-0 rounded border px-2 text-[10px] font-medium cursor-pointer',
                    cutFlipDir
                      ? 'border-cyan-500 bg-cyan-600/25 text-cyan-700 dark:text-cyan-200'
                      : 'border-studio-border-strong bg-studio-panel text-studio-fg-secondary hover:text-studio-fg',
                  )}
                >
                  {bi('Đổi chiều', 'Flip')} {cutFlipDir ? 'B→A' : 'A→B'}
                </button>
              )}
            </div>

            {/* Row 3: Joint Dimensions, Clearance & Offset */}
            {cutJointType !== 'none' && (
              <div className="grid grid-cols-3 gap-2 rounded-[4px] border border-studio-border bg-studio-panel/95 p-2">
                <div>
                  <div className="mb-1 text-[10px] text-studio-fg-muted">
                    {cutJointType === 'ball_socket' ? 'Ball Ø' : 'Size / Ø'}
                  </div>
                  <NumberStepper
                    value={cutJointSizeMm}
                    min={2}
                    max={60}
                    step={0.5}
                    unit="mm"
                    onChange={(v) => {
                      if (typeof v === 'number') onChangeCutJointSizeMm(v);
                    }}
                  />
                </div>
                <div>
                  <div className="mb-1 text-[10px] text-studio-fg-muted">Depth</div>
                  <NumberStepper
                    value={cutJointDepthMm}
                    min={2}
                    max={50}
                    step={0.5}
                    unit="mm"
                    onChange={(v) => {
                      if (typeof v === 'number') onChangeCutJointDepthMm(v);
                    }}
                  />
                </div>
                <div>
                  <div className="mb-1 text-[10px] text-studio-fg-muted">Clearance</div>
                  <NumberStepper
                    value={cutJointTolMm}
                    min={0.05}
                    max={1.0}
                    step={0.05}
                    unit="mm"
                    onChange={(v) => {
                      if (typeof v === 'number') onChangeCutJointTolMm(v);
                    }}
                  />
                </div>
                <div>
                  <div className="mb-1 text-[10px] text-studio-fg-muted">Offset U</div>
                  <NumberStepper
                    value={cutJointOffsetU}
                    min={-100}
                    max={100}
                    step={1}
                    unit="mm"
                    onChange={(v) => {
                      if (typeof v === 'number') onChangeCutJointOffsetU(v);
                    }}
                  />
                </div>
                <div>
                  <div className="mb-1 text-[10px] text-studio-fg-muted">Offset V</div>
                  <NumberStepper
                    value={cutJointOffsetV}
                    min={-100}
                    max={100}
                    step={1}
                    unit="mm"
                    onChange={(v) => {
                      if (typeof v === 'number') onChangeCutJointOffsetV(v);
                    }}
                  />
                </div>
                <div className="flex items-end">
                  <button
                    type="button"
                    onClick={onCenterJoint}
                    className="h-6 w-full rounded border border-studio-border-strong bg-studio-surface text-[10px] text-studio-fg-secondary hover:text-studio-fg cursor-pointer"
                  >
                    Center Joint
                  </button>
                </div>
              </div>
            )}

            <div className="flex items-center justify-between pt-0.5">
              <span className="text-[10px] text-cyan-700 dark:text-cyan-300/80">
                {bi(
                  'Khối xanh cyan trên 3D là vị trí chốt thực tế',
                  'Cyan block in 3D preview shows exact joint position',
                )}
              </span>
              <button
                type="button"
                disabled={cutBusy}
                onClick={onPerformCut}
                className="rounded bg-studio-orange px-3 py-1 font-medium text-white hover:brightness-110 disabled:opacity-50 cursor-pointer"
              >
                {cutBusy
                  ? bi('Đang xử lý CSG...', 'Computing CSG...')
                  : bi('Thực hiện Cắt & Tạo khớp', 'Perform Cut & Joint')}
              </button>
            </div>
          </div>
        ) : (
          <div className="py-4 text-center text-studio-fg-muted">
            {bi(
              'Click chọn 1 mẫu STL trên bàn in để cắt hoặc giảm lưới.',
              'Click an STL model on the build plate to cut or decimate.',
            )}
          </div>
        ))}

      {/* TAB 2: 2. JOIN TWO EXISTING PARTS (PART A <-> PART B) */}
      {jointStudioTab === 'join' && (
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <div className="mb-1 text-[10px] text-studio-fg-muted">
                {bi('Phần A', 'Part A')} ({cutFlipDir ? bi('Đục lỗ', 'Socket') : bi('Chốt dương', 'Pin')})
              </div>
              <Select
                value={joinPartAId || plateStlFiles[0]?.id || ''}
                onChange={(e) => onChangeJoinPartAId(e.target.value)}
                className="h-7 border-studio-border-strong bg-studio-panel text-[11px] text-studio-fg"
              >
                {plateStlFiles.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.filename}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <div className="mb-1 text-[10px] text-studio-fg-muted">
                {bi('Phần B', 'Part B')} ({cutFlipDir ? bi('Chốt dương', 'Pin') : bi('Đục lỗ', 'Socket')})
              </div>
              <Select
                value={joinPartBId || plateStlFiles[1]?.id || ''}
                onChange={(e) => onChangeJoinPartBId(e.target.value)}
                className="h-7 border-studio-border-strong bg-studio-panel text-[11px] text-studio-fg"
              >
                {plateStlFiles.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.filename}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex shrink-0 items-center rounded-[3px] border border-studio-border-strong bg-studio-panel p-0.5">
              {(['z', 'x', 'y'] as const).map((ax) => (
                <button
                  key={ax}
                  type="button"
                  onClick={() => onChangeCutAxis(ax)}
                  className={cn(
                    'rounded-[2px] px-2 py-0.5 text-[10px] font-semibold uppercase cursor-pointer',
                    cutAxis === ax ? 'bg-studio-orange text-white' : 'text-studio-fg-muted',
                  )}
                >
                  {ax}
                </button>
              ))}
            </div>
            <div className="min-w-0 flex-1">
              <Select
                value={cutJointType === 'none' ? 'plug' : cutJointType}
                onChange={(e) => onChangeCutJointType(e.target.value as JointType)}
                className="h-7 border-studio-border-strong bg-studio-panel text-[11px] text-studio-fg"
              >
                <option value="plug">{bi('Cylinder Plug — Chốt trụ', 'Cylinder Plug')}</option>
                <option value="square_key">{bi('Square Key — Chốt vuông', 'Square Key')}</option>
                <option value="triangle_key">{bi('Triangle Key — Chốt tam giác', 'Triangle Key')}</option>
                <option value="dowel">{bi('Dowel Pin — Chốt rời (3 mảnh)', 'Dowel Pin (3 parts)')}</option>
                <option value="dovetail">{bi('Dovetail — Khớp đuôi én', 'Dovetail Joint')}</option>
                <option value="ball_socket">
                  {bi('Ball-and-Socket — Khớp cầu xoay', 'Ball-and-Socket')}
                </option>
                <option value="hinge">{bi('Hinge — Khớp bản lề + Trục', 'Hinge + Pin')}</option>
              </Select>
            </div>
            <button
              type="button"
              onClick={onToggleCutFlipDir}
              className="h-7 shrink-0 rounded border border-studio-border-strong bg-studio-panel px-2 text-[10px] text-studio-fg-secondary hover:text-studio-fg cursor-pointer"
            >
              {bi('Đổi', 'Flip')} {cutFlipDir ? 'B→A' : 'A→B'}
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2 rounded-[4px] border border-studio-border bg-studio-panel/95 p-2">
            <div>
              <div className="mb-1 text-[10px] text-studio-fg-muted">Size / Ø</div>
              <NumberStepper
                value={cutJointSizeMm}
                min={2}
                max={60}
                step={0.5}
                unit="mm"
                onChange={(v) => {
                  if (typeof v === 'number') onChangeCutJointSizeMm(v);
                }}
              />
            </div>
            <div>
              <div className="mb-1 text-[10px] text-studio-fg-muted">Depth</div>
              <NumberStepper
                value={cutJointDepthMm}
                min={2}
                max={50}
                step={0.5}
                unit="mm"
                onChange={(v) => {
                  if (typeof v === 'number') onChangeCutJointDepthMm(v);
                }}
              />
            </div>
            <div>
              <div className="mb-1 text-[10px] text-studio-fg-muted">Clearance</div>
              <NumberStepper
                value={cutJointTolMm}
                min={0.05}
                max={1.0}
                step={0.05}
                unit="mm"
                onChange={(v) => {
                  if (typeof v === 'number') onChangeCutJointTolMm(v);
                }}
              />
            </div>
          </div>

          <div className="flex items-center justify-between pt-0.5">
            <span className="text-[10px] text-studio-fg-muted">
              {bi(
                'Tạo khớp trực tiếp giữa 2 mảnh đã tách sẵn',
                'Generate joint directly between 2 existing parts',
              )}
            </span>
            <button
              type="button"
              disabled={cutBusy || plateStlFiles.length < 2}
              onClick={onJoinTwoParts}
              className="rounded bg-primary px-3 py-1 font-medium text-white hover:brightness-110 disabled:opacity-45 cursor-pointer"
            >
              {cutBusy ? bi('Đang xử lý CSG...', 'Applying CSG...') : bi('Tạo Khớp CSG', 'Create CSG Joint')}
            </button>
          </div>
        </div>
      )}

      {/* TAB 3: 3. MANAGE, EXPLODE & BATCH EXPORT STL */}
      {jointStudioTab === 'export' && (
        <div className="space-y-2">
          {/* Explode View Slider */}
          <div className="flex items-center gap-2 rounded-[4px] border border-studio-border bg-studio-panel px-2.5 py-1.5">
            <span className="shrink-0 text-[10px] font-medium text-studio-fg">
              {bi('Tách xem khớp (Explode):', 'Explode View:')}
            </span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={explodeFactor}
              onChange={(e) => onChangeExplodeFactor(Number(e.target.value))}
              className="min-w-0 flex-1 accent-cyan-500"
            />
            <span className="w-9 text-right font-mono text-[10px] tabular-nums text-cyan-700 dark:text-cyan-300">
              {Math.round(explodeFactor * 100)}%
            </span>
          </div>

          {/* Inline Renameable Parts List */}
          <div className="max-h-40 space-y-1 overflow-y-auto pr-1">
            {plateStlFiles.length === 0 ? (
              <div className="py-3 text-center text-studio-fg-muted">
                {bi('Chưa có mảnh STL nào.', 'No STL parts on this plate.')}
              </div>
            ) : (
              plateStlFiles.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center gap-2 rounded-[3px] border border-studio-border bg-studio-panel px-2 py-1"
                >
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: item.color }}
                  />
                  <input
                    type="text"
                    value={item.filename}
                    onChange={(e) => onRenameStl(item.id, e.target.value)}
                    className="min-w-0 flex-1 bg-transparent font-mono text-[11px] text-studio-fg outline-none focus:text-cyan-700 dark:focus:text-cyan-300"
                  />
                  <span className="shrink-0 font-mono text-[10px] tabular-nums text-studio-fg-muted">
                    {(item.parsed.triangleCount / 1000).toFixed(1)}k
                  </span>
                </div>
              ))
            )}
          </div>

          <div className="flex items-center justify-between pt-0.5">
            <button
              type="button"
              onClick={onAutoArrangePlate}
              className="rounded border border-studio-border-strong bg-studio-panel px-2.5 py-1 text-[10px] text-studio-fg hover:text-studio-fg cursor-pointer"
            >
              {bi('Xếp gọn lên bàn in', 'Auto Arrange Plate')}
            </button>
            <button
              type="button"
              disabled={plateStlFiles.length === 0}
              onClick={onExportAllStls}
              className="inline-flex items-center gap-1 rounded bg-emerald-600 px-3 py-1 font-medium text-white hover:bg-emerald-500 disabled:opacity-45 cursor-pointer"
            >
              <Download className="h-3 w-3" />
              {bi('Xuất tất cả', 'Export All')} ({plateStlFiles.length} STL)
            </button>
          </div>
        </div>
      )}
        </>
      )}
    </div>
  );
}

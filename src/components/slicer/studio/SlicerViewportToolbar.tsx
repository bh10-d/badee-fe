import {
  AlignJustify,
  ArrowDownToLine,
  BoxSelect,
  ChevronDown,
  CircleDot,
  Columns3,
  Combine,
  Compass,
  Copy,
  FileImage,
  FlipHorizontal,
  Grid2x2Plus,
  HelpCircle,
  LayoutGrid,
  Link2,
  Maximize2,
  Move,
  PackagePlus,
  Palette,
  PenTool,
  Redo2,
  RotateCw,
  Ruler,
  Save,
  Scissors,
  Shapes,
  Sparkles,
  Split,
  Trash2,
  Type,
  Undo2,
  Ungroup,
  Wrench,
} from 'lucide-react';
import { useState } from 'react';
import type { GizmoTool } from '@/components/slicer/viewport/SlicerViewport3D';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { StudioStageMode } from './SlicerTopBar';

interface Props {
  stageMode: StudioStageMode;
  plateStlCount: number;
  selectedStlId: string | null;
  undoCount: number;
  redoCount: number;
  gizmoTool: GizmoTool;
  primitiveMenuOpen: boolean;
  varLayerOpen: boolean;
  cutPanelOpen: boolean;
  textPanelOpen: boolean;
  svgPanelOpen?: boolean;
  hollowPanelOpen?: boolean;
  paintCounts: { support: number; seam: number };
  onUploadFiles: (files: FileList | null) => void;
  onExport3mf: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onAddPlate: () => void;
  onAutoOrient: () => void;
  onCenterSelected?: () => void;
  on2dAutoArrange: () => void;
  onTogglePrimitiveMenu: () => void;
  onCloneSelected: () => void;
  onRemoveSelected: () => void;
  onSplitObjects: () => void;
  onSplitParts?: () => void;
  onToggleVarLayer: () => void;
  onSelectGizmoTool: (tool: GizmoTool) => void;
  onToggleLayFace: () => void;
  onToggleCutPanel: () => void;
  onOpenBooleanModal: () => void;
  onMirrorAxis?: (axis: 'x' | 'y' | 'z') => void;
  onMirrorX: () => void;
  onTogglePaintColor: () => void;
  onTogglePaintSupport: () => void;
  onTogglePaintSeam: () => void;
  onTogglePaintFuzzy?: () => void;
  onToggleBrimEars?: () => void;
  onToggleSvgPanel?: () => void;
  onToggleAssemble?: () => void;
  onToggleHollowPanel?: () => void;
  onToggleTextPanel: () => void;
  onToggleMeasure: () => void;
  onOpenQuickGuide?: () => void;
  onClearPlate: () => void;
}

type OpenMenu = 'mirror' | 'paint' | 'tools' | null;

export function SlicerViewportToolbar({
  stageMode,
  plateStlCount,
  selectedStlId,
  undoCount,
  redoCount,
  gizmoTool,
  primitiveMenuOpen,
  varLayerOpen,
  cutPanelOpen,
  textPanelOpen,
  svgPanelOpen = false,
  hollowPanelOpen = false,
  paintCounts,
  onUploadFiles,
  onExport3mf,
  onUndo,
  onRedo,
  onAddPlate,
  onAutoOrient,
  on2dAutoArrange,
  onTogglePrimitiveMenu,
  onCloneSelected,
  onRemoveSelected,
  onSplitObjects,
  onSplitParts,
  onToggleVarLayer,
  onSelectGizmoTool,
  onToggleLayFace,
  onToggleCutPanel,
  onOpenBooleanModal,
  onMirrorAxis,
  onMirrorX,
  onTogglePaintColor,
  onTogglePaintSupport,
  onTogglePaintSeam,
  onTogglePaintFuzzy,
  onToggleBrimEars,
  onToggleSvgPanel,
  onToggleAssemble,
  onToggleHollowPanel,
  onToggleTextPanel,
  onToggleMeasure,
  onOpenQuickGuide,
}: Props) {
  const { bi } = useI18n();
  const [openMenu, setOpenMenu] = useState<OpenMenu>(null);
  const [hoverHint, setHoverHint] = useState<string | null>(null);

  const isPrepare = stageMode === 'prepare';
  const hasModels = plateStlCount > 0;
  const hasSelection = Boolean(selectedStlId);

  const iconBtn =
    'relative inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[4px] transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-30';

  const hintProps = (text: string) => ({
    title: text,
    onMouseEnter: () => setHoverHint(text),
    onMouseLeave: () => setHoverHint(null),
  });

  const triggerMirror = (axis: 'x' | 'y' | 'z') => {
    setOpenMenu(null);
    if (onMirrorAxis) onMirrorAxis(axis);
    else if (axis === 'x') onMirrorX();
  };

  const isPaintActive =
    gizmoTool === 'paint_color' ||
    gizmoTool === 'paint_support' ||
    gizmoTool === 'paint_seam' ||
    gizmoTool === 'paint_fuzzy';

  const activePaintLabel =
    gizmoTool === 'paint_color'
      ? bi('Tô màu', 'Color')
      : gizmoTool === 'paint_support'
        ? 'Support'
        : gizmoTool === 'paint_seam'
          ? 'Seam'
          : gizmoTool === 'paint_fuzzy'
            ? 'Fuzzy'
            : bi('Tô 3D', 'Paint');

  const isToolsActive =
    textPanelOpen ||
    svgPanelOpen ||
    primitiveMenuOpen ||
    hollowPanelOpen ||
    gizmoTool === 'brim_ears' ||
    gizmoTool === 'assemble' ||
    gizmoTool === 'measure';

  return (
    <div className="pointer-events-none absolute top-2.5 right-3 left-3 z-20 flex flex-col items-center gap-1">
      <div className="pointer-events-auto relative flex max-w-full flex-nowrap items-center gap-0.5 rounded-[7px] border border-studio-border-strong bg-studio-panel/96 px-1.5 py-1 text-[11px] text-studio-fg-secondary shadow-lg backdrop-blur-md">
        {/* GROUP 1: SCENE & PLATE */}
        <label
          {...hintProps(bi('Thêm file 3D (.STL / .3MF / .OBJ / .GCODE)', 'Add 3D Model (.STL / .3MF / .OBJ)'))}
          className={cn(
            iconBtn,
            'bg-primary/14 text-primary hover:bg-primary hover:text-white',
            !isPrepare && 'pointer-events-none opacity-35',
          )}
        >
          <PackagePlus className="h-4 w-4" />
          <input
            type="file"
            accept=".stl,.3mf,.obj,.gcode,.gco"
            multiple
            className="hidden"
            onChange={(e) => {
              onUploadFiles(e.target.files);
              e.target.value = '';
            }}
          />
        </label>

        <button
          type="button"
          {...hintProps(bi('Thêm bàn in mới (Add Plate)', 'Add Build Plate'))}
          disabled={!isPrepare}
          onClick={onAddPlate}
          className={cn(iconBtn, 'hover:bg-studio-elevated hover:text-studio-fg')}
        >
          <Grid2x2Plus className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          {...hintProps(bi('Tự xoay mặt phẳng tốt nhất xuống bàn (Auto-Orient)', 'Auto-Orient'))}
          disabled={!isPrepare || !hasModels}
          onClick={onAutoOrient}
          className={cn(iconBtn, 'hover:bg-studio-elevated hover:text-studio-fg')}
        >
          <Compass className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          {...hintProps(bi('Tự sắp xếp tất cả mẫu gọn trên bàn (A)', 'Auto-Arrange Plate (A)'))}
          disabled={!isPrepare || !hasModels}
          onClick={on2dAutoArrange}
          className={cn(iconBtn, 'hover:bg-studio-elevated hover:text-studio-fg')}
        >
          <LayoutGrid className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          {...hintProps(bi('Chiều cao lớp biến thiên (Variable Layer Height — mịn chỗ cong, dày chỗ thẳng)', 'Variable Layer Height'))}
          disabled={!isPrepare || !hasSelection}
          onClick={() => {
            setOpenMenu(null);
            onToggleVarLayer();
          }}
          className={cn(
            iconBtn,
            varLayerOpen ? 'bg-primary text-white' : 'hover:bg-studio-elevated hover:text-studio-fg',
          )}
        >
          <AlignJustify className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          {...hintProps(bi('Nhân bản vật thể đang chọn (Clone)', 'Clone Selected'))}
          disabled={!isPrepare || !hasSelection}
          onClick={onCloneSelected}
          className={cn(iconBtn, 'hover:bg-studio-elevated hover:text-studio-fg')}
        >
          <Copy className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          {...hintProps(bi('Tách thành các vật thể độc lập (Split to Objects)', 'Split to Objects'))}
          disabled={!isPrepare || !hasSelection}
          onClick={onSplitObjects}
          className={cn(iconBtn, 'hover:bg-studio-elevated hover:text-studio-fg')}
        >
          <Ungroup className="h-3.5 w-3.5" />
        </button>

        {onSplitParts && (
          <button
            type="button"
            {...hintProps(bi('Tách thành các phần con giữ nguyên vị trí (Split to Parts)', 'Split to Parts'))}
            disabled={!isPrepare || !hasSelection}
            onClick={onSplitParts}
            className={cn(iconBtn, 'hover:bg-studio-elevated hover:text-studio-fg')}
          >
            <Split className="h-3.5 w-3.5" />
          </button>
        )}

        <span className="mx-1 h-4 w-px shrink-0 bg-studio-border-strong" />

        {/* GROUP 2: CORE TRANSFORM & CUT */}
        <button
          type="button"
          {...hintProps(bi('Di chuyển vật thể (Move - M)', 'Move (M)'))}
          disabled={!isPrepare || !hasSelection}
          onClick={() => {
            setOpenMenu(null);
            onSelectGizmoTool(gizmoTool === 'translate' ? 'orbit' : 'translate');
          }}
          className={cn(
            iconBtn,
            gizmoTool === 'translate' ? 'bg-primary text-white' : 'hover:bg-studio-elevated hover:text-studio-fg',
          )}
        >
          <Move className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          {...hintProps(bi('Xoay vật thể (Rotate - R)', 'Rotate (R)'))}
          disabled={!isPrepare || !hasSelection}
          onClick={() => {
            setOpenMenu(null);
            onSelectGizmoTool(gizmoTool === 'rotate' ? 'orbit' : 'rotate');
          }}
          className={cn(
            iconBtn,
            gizmoTool === 'rotate' ? 'bg-primary text-white' : 'hover:bg-studio-elevated hover:text-studio-fg',
          )}
        >
          <RotateCw className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          {...hintProps(bi('Phóng to / Thu nhỏ tỷ lệ (Scale - S)', 'Scale (S)'))}
          disabled={!isPrepare || !hasSelection}
          onClick={() => {
            setOpenMenu(null);
            onSelectGizmoTool(gizmoTool === 'scale' ? 'orbit' : 'scale');
          }}
          className={cn(
            iconBtn,
            gizmoTool === 'scale' ? 'bg-primary text-white' : 'hover:bg-studio-elevated hover:text-studio-fg',
          )}
        >
          <Maximize2 className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          {...hintProps(bi('Úp mặt phẳng xuống bàn — hiện mảng trắng Convex Hull (Lay on Face - F)', 'Lay on Face (F)'))}
          disabled={!isPrepare || !hasSelection}
          onClick={() => {
            setOpenMenu(null);
            onToggleLayFace();
          }}
          className={cn(
            iconBtn,
            gizmoTool === 'lay_face' ? 'bg-primary text-white' : 'hover:bg-studio-elevated hover:text-studio-fg',
          )}
        >
          <ArrowDownToLine className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          {...hintProps(bi('Cắt đôi mẫu & Tự đục khớp nối chốt/rãnh (Cut & Joint - C)', 'Cut & Connector Joints (C)'))}
          disabled={!isPrepare || !hasModels}
          onClick={() => {
            setOpenMenu(null);
            onToggleCutPanel();
          }}
          className={cn(
            iconBtn,
            cutPanelOpen
              ? 'bg-orange-500 text-white shadow-xs'
              : 'text-orange-600 dark:text-orange-400 hover:bg-orange-500/15',
          )}
        >
          <Scissors className="h-3.5 w-3.5" />
        </button>

        {/* Mirror X/Y/Z popover */}
        <div className="relative">
          <button
            type="button"
            {...hintProps(bi('Lật gương theo trục X / Y / Z (Mirror)', 'Mirror along X / Y / Z'))}
            disabled={!isPrepare || !hasSelection}
            onClick={() => setOpenMenu((m) => (m === 'mirror' ? null : 'mirror'))}
            className={cn(
              iconBtn,
              openMenu === 'mirror' ? 'bg-primary text-white' : 'hover:bg-studio-elevated hover:text-studio-fg',
            )}
          >
            <FlipHorizontal className="h-3.5 w-3.5" />
          </button>
          {openMenu === 'mirror' && isPrepare && hasSelection && (
            <div className="absolute top-8 left-1/2 z-30 flex -translate-x-1/2 items-center gap-1 rounded-md border border-studio-border-strong bg-studio-surface p-1 shadow-xl">
              {(['x', 'y', 'z'] as const).map((axis) => (
                <button
                  key={axis}
                  type="button"
                  onClick={() => triggerMirror(axis)}
                  className="rounded px-2 py-0.5 text-[10px] font-bold uppercase text-studio-fg hover:bg-primary hover:text-white cursor-pointer"
                >
                  {axis}
                </button>
              ))}
            </div>
          )}
        </div>

        <span className="mx-1 h-4 w-px shrink-0 bg-studio-border-strong" />

        {/* GROUP 3: LABELED "TÔ 3D" (PAINT) DROPDOWN */}
        <div className="relative">
          <button
            type="button"
            {...hintProps(bi('Nhóm công cụ Tô 3D: Tô màu, Support, Seam, Nhám Fuzzy Skin', '3D Painting Tools'))}
            disabled={!isPrepare || !hasModels}
            onClick={() => setOpenMenu((m) => (m === 'paint' ? null : 'paint'))}
            className={cn(
              'inline-flex h-7 items-center gap-1 rounded-[4px] px-2 text-[11px] font-medium transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-30',
              isPaintActive
                ? 'bg-emerald-600 text-white'
                : openMenu === 'paint'
                  ? 'bg-studio-elevated text-studio-fg'
                  : 'hover:bg-studio-elevated hover:text-studio-fg',
            )}
          >
            <Palette className="h-3.5 w-3.5 shrink-0" />
            <span>{activePaintLabel}</span>
            <ChevronDown className="h-3 w-3 opacity-75" />
          </button>

          {openMenu === 'paint' && isPrepare && hasModels && (
            <div className="absolute top-8 left-0 z-30 w-[236px] rounded-lg border border-studio-border-strong bg-studio-surface p-1.5 shadow-2xl">
              <div className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wide text-studio-fg-muted">
                {bi('Tô trực tiếp lên mẫu 3D', '3D Surface Painting')}
              </div>
              <button
                type="button"
                onClick={() => {
                  setOpenMenu(null);
                  onTogglePaintColor();
                }}
                className={cn(
                  'flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left transition-colors cursor-pointer',
                  gizmoTool === 'paint_color' ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : 'hover:bg-studio-elevated',
                )}
              >
                <Palette className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
                <div className="min-w-0">
                  <div className="font-semibold text-studio-fg">{bi('Tô màu đa sắc (N)', 'Color Painting (N)')}</div>
                  <div className="text-[10px] text-studio-fg-muted">{bi('Tô nhiều màu nhựa AMS/ACE lên bề mặt', 'Paint multi-filament colors')}</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setOpenMenu(null);
                  onTogglePaintSupport();
                }}
                className={cn(
                  'flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left transition-colors cursor-pointer',
                  gizmoTool === 'paint_support' ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : 'hover:bg-studio-elevated',
                )}
              >
                <Columns3 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-500" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between font-semibold text-studio-fg">
                    <span>{bi('Tô Support (Ép / Chặn)', 'Support Painting')}</span>
                    {paintCounts.support > 0 && (
                      <span className="rounded bg-sky-500/20 px-1 text-[9px] font-mono text-sky-600 dark:text-sky-300">
                        {paintCounts.support}
                      </span>
                    )}
                  </div>
                  <div className="text-[10px] text-studio-fg-muted">{bi('Xanh = ép support · Đỏ = chặn support', 'Green forces · Red blocks')}</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setOpenMenu(null);
                  onTogglePaintSeam();
                }}
                className={cn(
                  'flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left transition-colors cursor-pointer',
                  gizmoTool === 'paint_seam' ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300' : 'hover:bg-studio-elevated',
                )}
              >
                <PenTool className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between font-semibold text-studio-fg">
                    <span>{bi('Tô Đường nối Seam', 'Seam Painting')}</span>
                    {paintCounts.seam > 0 && (
                      <span className="rounded bg-amber-500/20 px-1 text-[9px] font-mono text-amber-600 dark:text-amber-300">
                        {paintCounts.seam}
                      </span>
                    )}
                  </div>
                  <div className="text-[10px] text-studio-fg-muted">{bi('Giấu đường nối seam ra mặt sau', 'Force or hide seam lines')}</div>
                </div>
              </button>

              {onTogglePaintFuzzy && (
                <button
                  type="button"
                  onClick={() => {
                    setOpenMenu(null);
                    onTogglePaintFuzzy();
                  }}
                  className={cn(
                    'flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left transition-colors cursor-pointer',
                    gizmoTool === 'paint_fuzzy' ? 'bg-purple-500/15 text-purple-700 dark:text-purple-300' : 'hover:bg-studio-elevated',
                  )}
                >
                  <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-purple-500" />
                  <div className="min-w-0">
                    <div className="font-semibold text-studio-fg">{bi('Tô Nhám (Fuzzy Skin)', 'Fuzzy Skin Painting')}</div>
                    <div className="text-[10px] text-studio-fg-muted">{bi('Tạo bề mặt nhám che vân lớp in', 'Add textured skin on walls')}</div>
                  </div>
                </button>
              )}
            </div>
          )}
        </div>

        {/* GROUP 4: LABELED "CÔNG CỤ" (GEOMETRY & ADD-ONS) DROPDOWN */}
        <div className="relative">
          <button
            type="button"
            {...hintProps(bi('Công cụ nâng cao: Chữ 3D, SVG, Khoét lỗ, Boolean, Brim Ears, Ghép mặt, Làm rỗng, Đo', 'Advanced Geometry & Modeling Tools'))}
            disabled={!isPrepare}
            onClick={() => setOpenMenu((m) => (m === 'tools' ? null : 'tools'))}
            className={cn(
              'inline-flex h-7 items-center gap-1 rounded-[4px] px-2 text-[11px] font-medium transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-30',
              isToolsActive
                ? 'bg-primary text-white'
                : openMenu === 'tools'
                  ? 'bg-studio-elevated text-studio-fg'
                  : 'hover:bg-studio-elevated hover:text-studio-fg',
            )}
          >
            <Wrench className="h-3.5 w-3.5 shrink-0" />
            <span>{bi('Công cụ', 'Tools')}</span>
            <ChevronDown className="h-3 w-3 opacity-75" />
          </button>

          {openMenu === 'tools' && isPrepare && (
            <div className="absolute top-8 right-0 z-30 w-[256px] rounded-lg border border-studio-border-strong bg-studio-surface p-1.5 shadow-2xl">
              <div className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wide text-studio-fg-muted">
                {bi('Tạo & Sửa hình học 3D', 'Geometry & Helpers')}
              </div>

              <button
                type="button"
                onClick={() => {
                  setOpenMenu(null);
                  onToggleTextPanel();
                }}
                className="flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left hover:bg-studio-elevated cursor-pointer"
              >
                <Type className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                <div>
                  <div className="font-semibold text-studio-fg">{bi('Chữ 3D nổi / khắc chìm (T)', '3D Text Emboss (T)')}</div>
                  <div className="text-[10px] text-studio-fg-muted">{bi('Tạo chữ nổi, khoét chìm hoặc Modifier', 'Join, Cut, or Modifier text')}</div>
                </div>
              </button>

              {onToggleSvgPanel && (
                <button
                  type="button"
                  onClick={() => {
                    setOpenMenu(null);
                    onToggleSvgPanel();
                  }}
                  className="flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left hover:bg-studio-elevated cursor-pointer"
                >
                  <FileImage className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                  <div>
                    <div className="font-semibold text-studio-fg">{bi('Chèn / Khắc file SVG 3D', '3D SVG Emboss / Cut')}</div>
                    <div className="text-[10px] text-studio-fg-muted">{bi('Import logo .SVG thành khối 3D', 'Extrude .SVG vectors to 3D')}</div>
                  </div>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setOpenMenu(null);
                  onTogglePrimitiveMenu();
                }}
                className="flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left hover:bg-studio-elevated cursor-pointer"
              >
                <Shapes className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
                <div>
                  <div className="font-semibold text-studio-fg">{bi('Khối hình / Khoét lỗ / Modifier', 'Primitives / Negative / Modifier')}</div>
                  <div className="text-[10px] text-studio-fg-muted">{bi('Thêm khối lập phương, trụ, cầu để khoét lỗ', 'Add solid, cutout, or modifier shapes')}</div>
                </div>
              </button>

              <button
                type="button"
                disabled={plateStlCount < 2}
                onClick={() => {
                  setOpenMenu(null);
                  onOpenBooleanModal();
                }}
                className="flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left hover:bg-studio-elevated disabled:opacity-35 cursor-pointer"
              >
                <Combine className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-500" />
                <div>
                  <div className="font-semibold text-studio-fg">{bi('Boolean (Cộng / Trừ / Giao)', 'Mesh Boolean')}</div>
                  <div className="text-[10px] text-studio-fg-muted">{bi('Gộp hoặc đục 2 vật thể với nhau', 'Union / Difference / Intersect')}</div>
                </div>
              </button>

              {onToggleBrimEars && (
                <button
                  type="button"
                  disabled={!hasModels}
                  onClick={() => {
                    setOpenMenu(null);
                    onToggleBrimEars();
                  }}
                  className="flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left hover:bg-studio-elevated disabled:opacity-35 cursor-pointer"
                >
                  <CircleDot className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-500" />
                  <div>
                    <div className="font-semibold text-studio-fg">{bi('Tai Brim chống cong góc', 'Manual Brim Ears')}</div>
                    <div className="text-[10px] text-studio-fg-muted">{bi('Click góc nhọn để gắn đĩa 1 lớp chống vênh', 'Click corners to add anti-warp discs')}</div>
                  </div>
                </button>
              )}

              {onToggleAssemble && (
                <button
                  type="button"
                  disabled={plateStlCount < 2}
                  onClick={() => {
                    setOpenMenu(null);
                    onToggleAssemble();
                  }}
                  className="flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left hover:bg-studio-elevated disabled:opacity-35 cursor-pointer"
                >
                  <Link2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-500" />
                  <div>
                    <div className="font-semibold text-studio-fg">{bi('Ghép mặt-với-mặt (Assemble)', 'Assemble (Mate Faces)')}</div>
                    <div className="text-[10px] text-studio-fg-muted">{bi('Click 2 mặt để ghép khít 2 chi tiết', 'Snap Face A flush onto Face B')}</div>
                  </div>
                </button>
              )}

              {onToggleHollowPanel && (
                <button
                  type="button"
                  disabled={!hasSelection}
                  onClick={() => {
                    setOpenMenu(null);
                    onToggleHollowPanel();
                  }}
                  className="flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left hover:bg-studio-elevated disabled:opacity-35 cursor-pointer"
                >
                  <BoxSelect className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-500" />
                  <div>
                    <div className="font-semibold text-studio-fg">{bi('Làm rỗng & Đục lỗ thoát', 'Hollow & Drain Holes')}</div>
                    <div className="text-[10px] text-studio-fg-muted">{bi('Đặt Infill 0% theo độ dày thành + lỗ thoát', 'Hollow shell wall + bottom drain hole')}</div>
                  </div>
                </button>
              )}

              <button
                type="button"
                disabled={!hasModels}
                onClick={() => {
                  setOpenMenu(null);
                  onToggleMeasure();
                }}
                className="flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left hover:bg-studio-elevated disabled:opacity-35 cursor-pointer"
              >
                <Ruler className="mt-0.5 h-3.5 w-3.5 shrink-0 text-cyan-500" />
                <div>
                  <div className="font-semibold text-studio-fg">{bi('Đo khoảng cách 3D (U)', 'Measure Distance (U)')}</div>
                  <div className="text-[10px] text-studio-fg-muted">{bi('Click 2 điểm trên mẫu để đo mm', 'Click 2 points to measure mm')}</div>
                </div>
              </button>
            </div>
          )}
        </div>

        <span className="mx-1 h-4 w-px shrink-0 bg-studio-border-strong" />

        {/* GROUP 5: UTILITIES + QUICK GUIDE (?) */}
        <button
          type="button"
          {...hintProps(bi('Hoàn tác (Ctrl+Z)', 'Undo (Ctrl+Z)'))}
          disabled={!isPrepare || undoCount === 0}
          onClick={onUndo}
          className={cn(iconBtn, 'hover:bg-studio-elevated hover:text-studio-fg')}
        >
          <Undo2 className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          {...hintProps(bi('Làm lại (Ctrl+Y)', 'Redo (Ctrl+Y)'))}
          disabled={!isPrepare || redoCount === 0}
          onClick={onRedo}
          className={cn(iconBtn, 'hover:bg-studio-elevated hover:text-studio-fg')}
        >
          <Redo2 className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          {...hintProps(bi('Xuất file dự án đa màu (.3MF)', 'Export Project (.3MF)'))}
          disabled={!hasModels}
          onClick={onExport3mf}
          className={cn(iconBtn, 'hover:bg-studio-elevated hover:text-emerald-600 dark:hover:text-emerald-400')}
        >
          <Save className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          {...hintProps(bi('Xóa vật thể đang chọn (Del)', 'Delete Selected (Del)'))}
          disabled={!isPrepare || !hasSelection}
          onClick={onRemoveSelected}
          className={cn(iconBtn, 'hover:bg-rose-500/20 hover:text-rose-600 dark:hover:text-rose-400')}
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>

        {onOpenQuickGuide && (
          <button
            type="button"
            {...hintProps(bi('Mở bảng Hướng dẫn dùng nhanh tất cả chức năng & phím tắt', 'Open Quick Guide & Shortcuts'))}
            onClick={() => {
              setOpenMenu(null);
              onOpenQuickGuide();
            }}
            className={cn(
              'ml-0.5 inline-flex h-7 items-center gap-1 rounded-[4px] border border-primary/35 bg-primary/10 px-2 text-[11px] font-semibold text-primary hover:bg-primary hover:text-white transition-colors cursor-pointer',
            )}
          >
            <HelpCircle className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{bi('Hướng dẫn', 'Guide')}</span>
          </button>
        )}
      </div>

      {/* Instant hover tooltip pill (zero delay — immediately shows what any icon does!) */}
      {hoverHint && !openMenu && (
        <div className="pointer-events-none rounded-md bg-slate-900/90 px-2.5 py-1 text-[11px] font-medium text-white shadow-md backdrop-blur-xs">
          {hoverHint}
        </div>
      )}
    </div>
  );
}

import {
  AlignJustify,
  ArrowDownToLine,
  Columns3,
  Combine,
  Compass,
  Copy,
  FlipHorizontal,
  Grid2x2Plus,
  LayoutGrid,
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
  Split,
  Trash2,
  Type,
  Undo2,
  Ungroup,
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
  onToggleTextPanel: () => void;
  onToggleMeasure: () => void;
  onClearPlate: () => void;
}

/**
 * Standard 4-Slicer Top Plater Toolbar matching BambuStudio, ElegooSlicer,
 * Anycubic Slicer Next, and Orca-Flashforge (`GLToolbar` + `GLGizmosManager`):
 * - Group 1: Scene & Plate (Add Model, Add Plate, Auto-Orient, Arrange, Clone, Split to Objects, Split to Parts, Variable Layer)
 * - Group 2: Transform, Geometry & Paint Gizmos (Move, Rotate, Scale, Lay on Face, Cut, Boolean, Mirror X/Y/Z, Support Paint, Seam Paint, Color Paint, Text 3D, Measure, Primitives)
 * - Group 3: Quick Utility (Undo, Redo, Export .3MF, Delete)
 * Uniform compact 28×28 icon tiles — zero horizontal scrollbar or clipped buttons.
 */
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
  onToggleTextPanel,
  onToggleMeasure,
}: Props) {
  const { bi } = useI18n();
  const [mirrorMenuOpen, setMirrorMenuOpen] = useState(false);

  const isPrepare = stageMode === 'prepare';
  const hasModels = plateStlCount > 0;
  const hasSelection = Boolean(selectedStlId);

  const iconBtn =
    'relative inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[4px] transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-30';

  const triggerMirror = (axis: 'x' | 'y' | 'z') => {
    setMirrorMenuOpen(false);
    if (onMirrorAxis) onMirrorAxis(axis);
    else if (axis === 'x') onMirrorX();
  };

  return (
    <div className="pointer-events-auto absolute top-2.5 left-1/2 z-20 flex max-w-[calc(100%-24px)] -translate-x-1/2 items-center gap-0.5 rounded-[6px] border border-studio-border-strong bg-studio-panel/95 px-1.5 py-1 text-studio-fg-secondary shadow-lg backdrop-blur-md">
      {/* GROUP 1: SCENE & PLATE (Matches GLToolbar left section in all 4 slicers) */}
      <label
        title={bi('Thêm mô hình (.STL / .3MF / .OBJ / .GCODE)', 'Add Model (.STL / .3MF / .OBJ / .GCODE)')}
        className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-[4px] bg-primary/14 text-primary transition-colors hover:bg-primary hover:text-white"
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
        title={bi('Thêm tấm bàn in mới (Add Plate)', 'Add Build Plate')}
        onClick={onAddPlate}
        className={cn(iconBtn, 'hover:bg-studio-elevated hover:text-studio-fg')}
      >
        <Grid2x2Plus className="h-4 w-4" />
      </button>

      <button
        type="button"
        title={bi('Tự động xoay mặt đáy phẳng nhất (Auto-Orient)', 'Auto-Orient (flattest base)')}
        disabled={!isPrepare || !hasModels}
        onClick={onAutoOrient}
        className={cn(iconBtn, 'hover:bg-studio-elevated hover:text-studio-fg')}
      >
        <Compass className="h-4 w-4" />
      </button>

      <button
        type="button"
        title={bi('Tự động xếp gọn 2D toàn bộ bàn in (A)', 'Arrange All Objects (A)')}
        disabled={!isPrepare || !hasModels}
        onClick={on2dAutoArrange}
        className={cn(iconBtn, 'hover:bg-studio-elevated hover:text-studio-fg')}
      >
        <LayoutGrid className="h-4 w-4" />
      </button>

      <button
        type="button"
        title={bi('Nhân bản vật thể đang chọn (Clone)', 'Clone Selected')}
        disabled={!isPrepare || !hasSelection}
        onClick={onCloneSelected}
        className={cn(iconBtn, 'hover:bg-studio-elevated hover:text-studio-fg')}
      >
        <Copy className="h-3.5 w-3.5" />
      </button>

      <button
        type="button"
        title={bi('Tách thành các vật thể độc lập (Split to Objects)', 'Split to Objects')}
        disabled={!isPrepare || !hasSelection}
        onClick={onSplitObjects}
        className={cn(iconBtn, 'hover:bg-studio-elevated hover:text-studio-fg')}
      >
        <Ungroup className="h-3.5 w-3.5" />
      </button>

      <button
        type="button"
        title={bi('Tách thành các phần con liên kết (Split to Parts)', 'Split to Parts')}
        disabled={!isPrepare || !hasSelection}
        onClick={onSplitParts ?? onSplitObjects}
        className={cn(iconBtn, 'hover:bg-studio-elevated hover:text-studio-fg')}
      >
        <Split className="h-3.5 w-3.5" />
      </button>

      <button
        type="button"
        title={bi('Chiều cao lớp thích ứng (Variable Layer Height)', 'Variable Layer Height')}
        disabled={!isPrepare || !hasSelection}
        onClick={onToggleVarLayer}
        className={cn(
          iconBtn,
          varLayerOpen ? 'bg-primary text-white' : 'hover:bg-studio-elevated hover:text-studio-fg',
        )}
      >
        <AlignJustify className="h-3.5 w-3.5" />
      </button>

      <span className="mx-1 h-4 w-px shrink-0 bg-studio-border-strong" />

      {/* GROUP 2: TRANSFORM, GEOMETRY & PAINT GIZMOS (Matches GLGizmosManager in all 4 slicers) */}
      {(
        [
          { id: 'translate', icon: Move, label: bi('Di chuyển (M)', 'Move (M)') },
          { id: 'rotate', icon: RotateCw, label: bi('Xoay (R)', 'Rotate (R)') },
          { id: 'scale', icon: Maximize2, label: bi('Tỷ lệ / Phóng to thu nhỏ (S)', 'Scale (S)') },
        ] as const
      ).map((tool) => {
        const Icon = tool.icon;
        const active = gizmoTool === tool.id && isPrepare;
        return (
          <button
            key={tool.id}
            type="button"
            title={tool.label}
            disabled={!isPrepare || !hasSelection}
            onClick={() => onSelectGizmoTool(active ? 'orbit' : tool.id)}
            className={cn(
              iconBtn,
              active ? 'bg-primary text-white' : 'hover:bg-studio-elevated hover:text-studio-fg',
            )}
          >
            <Icon className="h-4 w-4" />
          </button>
        );
      })}

      <button
        type="button"
        title={bi('Đặt mặt bất kỳ úp phẳng xuống bàn (F)', 'Lay on Face (F)')}
        disabled={!isPrepare || !hasSelection}
        onClick={onToggleLayFace}
        className={cn(
          iconBtn,
          gizmoTool === 'lay_face' ? 'bg-sky-600 text-white' : 'hover:bg-studio-elevated hover:text-studio-fg',
        )}
      >
        <ArrowDownToLine className="h-4 w-4" />
      </button>

      <button
        type="button"
        title={bi('Cắt mặt phẳng & Tạo khớp nối (Cut & Joint - C)', 'Planar Cut & Joint Studio (C)')}
        disabled={!isPrepare || !hasModels}
        onClick={onToggleCutPanel}
        className={cn(
          iconBtn,
          cutPanelOpen
            ? 'bg-studio-orange text-white'
            : 'text-studio-orange hover:bg-studio-orange/15',
        )}
      >
        <Scissors className="h-3.5 w-3.5" />
      </button>

      <button
        type="button"
        title={bi('Phép toán khối Mesh Boolean (Gộp / Trừ / Giao)', 'Mesh Boolean (Union / Diff / Intersect)')}
        disabled={!isPrepare || plateStlCount < 2}
        onClick={onOpenBooleanModal}
        className={cn(iconBtn, 'hover:bg-studio-elevated hover:text-studio-fg')}
      >
        <Combine className="h-3.5 w-3.5" />
      </button>

      {/* Mirror with compact X / Y / Z axis chooser */}
      <div className="relative">
        <button
          type="button"
          title={bi('Lật gương đối xứng (Mirror X / Y / Z)', 'Mirror (X / Y / Z)')}
          disabled={!isPrepare || !hasSelection}
          onClick={() => setMirrorMenuOpen((o) => !o)}
          className={cn(
            iconBtn,
            mirrorMenuOpen ? 'bg-primary text-white' : 'hover:bg-studio-elevated hover:text-studio-fg',
          )}
        >
          <FlipHorizontal className="h-3.5 w-3.5" />
        </button>
        {mirrorMenuOpen && hasSelection && (
          <div className="absolute top-9 left-1/2 z-30 flex -translate-x-1/2 items-center gap-1 rounded-[5px] border border-studio-border-strong bg-studio-panel p-1 shadow-xl">
            {(['x', 'y', 'z'] as const).map((ax) => (
              <button
                key={ax}
                type="button"
                onClick={() => triggerMirror(ax)}
                className="h-6 w-6 rounded-[3px] bg-studio-elevated text-[10px] font-bold uppercase text-studio-fg hover:bg-primary hover:text-white cursor-pointer"
              >
                {ax}
              </button>
            ))}
          </div>
        )}
      </div>

      <button
        type="button"
        title={bi('Tô Support 3D (Enforcer / Blocker)', 'Support Painting (Enforcer / Blocker)')}
        disabled={!isPrepare || !hasModels}
        onClick={onTogglePaintSupport}
        className={cn(
          iconBtn,
          gizmoTool === 'paint_support'
            ? 'bg-emerald-600 text-white'
            : 'hover:bg-studio-elevated hover:text-studio-fg',
        )}
      >
        <Columns3 className="h-3.5 w-3.5" />
        {paintCounts.support > 0 && (
          <span className="absolute -top-0.5 -right-0.5 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-emerald-600 px-0.5 text-[8px] font-bold text-white tabular">
            {paintCounts.support}
          </span>
        )}
      </button>

      <button
        type="button"
        title={bi('Tô đường nối Seam 3D (Seam Painting)', 'Seam Painting')}
        disabled={!isPrepare || !hasModels}
        onClick={onTogglePaintSeam}
        className={cn(
          iconBtn,
          gizmoTool === 'paint_seam' ? 'bg-amber-600 text-white' : 'hover:bg-studio-elevated hover:text-studio-fg',
        )}
      >
        <PenTool className="h-3.5 w-3.5" />
        {paintCounts.seam > 0 && (
          <span className="absolute -top-0.5 -right-0.5 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-amber-600 px-0.5 text-[8px] font-bold text-white tabular">
            {paintCounts.seam}
          </span>
        )}
      </button>

      <button
        type="button"
        title={bi('Tô màu đa sắc 3D (Color Painting - N)', 'Color Painting (N)')}
        disabled={!isPrepare || !hasModels}
        onClick={onTogglePaintColor}
        className={cn(
          iconBtn,
          gizmoTool === 'paint_color'
            ? 'bg-emerald-600 text-white'
            : 'hover:bg-studio-elevated hover:text-studio-fg',
        )}
      >
        <Palette className="h-3.5 w-3.5" />
      </button>

      <button
        type="button"
        title={bi('Tạo chữ nổi 3D (Text Shape - T)', 'Text Shape (T)')}
        disabled={!isPrepare}
        onClick={onToggleTextPanel}
        className={cn(
          iconBtn,
          textPanelOpen ? 'bg-primary text-white' : 'hover:bg-studio-elevated hover:text-studio-fg',
        )}
      >
        <Type className="h-3.5 w-3.5" />
      </button>

      <button
        type="button"
        title={bi('Đo khoảng cách 3D (Measure - U)', 'Measure Distance (U)')}
        disabled={!isPrepare || !hasModels}
        onClick={onToggleMeasure}
        className={cn(
          iconBtn,
          gizmoTool === 'measure' ? 'bg-cyan-600 text-white' : 'hover:bg-studio-elevated hover:text-studio-fg',
        )}
      >
        <Ruler className="h-3.5 w-3.5" />
      </button>

      <button
        type="button"
        title={bi('Thêm khối hình / Khoét lỗ Negative / Modifier', 'Add Primitive / Negative / Modifier Volume')}
        disabled={!isPrepare}
        onClick={onTogglePrimitiveMenu}
        className={cn(
          iconBtn,
          primitiveMenuOpen ? 'bg-primary text-white' : 'hover:bg-studio-elevated hover:text-studio-fg',
        )}
      >
        <Shapes className="h-3.5 w-3.5" />
      </button>

      <span className="mx-1 h-4 w-px shrink-0 bg-studio-border-strong" />

      {/* GROUP 3: COMPACT UTILITIES (Undo / Redo / Export .3MF / Delete) */}
      <button
        type="button"
        title={bi('Hoàn tác (Ctrl+Z)', 'Undo (Ctrl+Z)')}
        disabled={!isPrepare || undoCount === 0}
        onClick={onUndo}
        className={cn(iconBtn, 'hover:bg-studio-elevated hover:text-studio-fg')}
      >
        <Undo2 className="h-3.5 w-3.5" />
      </button>

      <button
        type="button"
        title={bi('Làm lại (Ctrl+Y)', 'Redo (Ctrl+Y)')}
        disabled={!isPrepare || redoCount === 0}
        onClick={onRedo}
        className={cn(iconBtn, 'hover:bg-studio-elevated hover:text-studio-fg')}
      >
        <Redo2 className="h-3.5 w-3.5" />
      </button>

      <button
        type="button"
        title={bi('Xuất dự án đa màu (.3MF)', 'Export Project (.3MF)')}
        disabled={!hasModels}
        onClick={onExport3mf}
        className={cn(iconBtn, 'hover:bg-studio-elevated hover:text-emerald-600 dark:hover:text-emerald-400')}
      >
        <Save className="h-3.5 w-3.5" />
      </button>

      <button
        type="button"
        title={bi('Xóa vật thể đang chọn (Del)', 'Delete Selected (Del)')}
        disabled={!isPrepare || !hasSelection}
        onClick={onRemoveSelected}
        className={cn(iconBtn, 'hover:bg-rose-500/20 hover:text-rose-600 dark:hover:text-rose-400')}
      >
        <Trash2 className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

import {
  AlignVerticalJustifyEnd,
  Box,
  Combine,
  Copy,
  Crosshair,
  Eraser,
  FlipHorizontal,
  LayoutGrid,
  Maximize2,
  MousePointer2,
  Move,
  Paintbrush,
  Palette,
  Plus,
  Redo2,
  RotateCw,
  Ruler,
  Save,
  Scissors,
  Shapes,
  Sliders,
  Sparkles,
  Split,
  Trash2,
  Type,
  Undo2,
  Wrench,
} from 'lucide-react';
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
  onToggleVarLayer: () => void;
  onSelectGizmoTool: (tool: GizmoTool) => void;
  onToggleLayFace: () => void;
  onToggleCutPanel: () => void;
  onOpenBooleanModal: () => void;
  onMirrorX: () => void;
  onTogglePaintColor: () => void;
  onTogglePaintSupport: () => void;
  onTogglePaintSeam: () => void;
  onToggleTextPanel: () => void;
  onToggleMeasure: () => void;
  onClearPlate: () => void;
}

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
  onCenterSelected,
  on2dAutoArrange,
  onTogglePrimitiveMenu,
  onCloneSelected,
  onRemoveSelected,
  onSplitObjects,
  onToggleVarLayer,
  onSelectGizmoTool,
  onToggleLayFace,
  onToggleCutPanel,
  onOpenBooleanModal,
  onMirrorX,
  onTogglePaintColor,
  onTogglePaintSupport,
  onTogglePaintSeam,
  onToggleTextPanel,
  onToggleMeasure,
  onClearPlate,
}: Props) {
  const { bi } = useI18n();

  return (
    <div className="pointer-events-auto absolute top-2.5 left-1/2 z-20 flex max-w-[calc(100%-24px)] -translate-x-1/2 items-center gap-0.5 overflow-x-auto rounded-[4px] border border-studio-border-strong bg-studio-panel/95 px-1.5 py-1 text-[11px] text-studio-fg-secondary shadow-lg backdrop-blur-xs">
      <label
        title="Upload .STL, .3MF, .OBJ model(s) or .GCODE/.GCO file to preview & print"
        className="inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded-[3px] bg-primary/15 px-2 font-medium text-primary hover:bg-primary hover:text-white transition-colors"
      >
        <Plus className="h-3.5 w-3.5" />
        <span className="text-[11px]">STL / 3MF</span>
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
        title={bi(
          'Xuất dự án đa màu (.3MF) tương thích BambuStudio / ElegooSlicer',
          'Export multi-color project (.3MF)',
        )}
        disabled={plateStlCount === 0}
        onClick={onExport3mf}
        className="inline-flex h-7 shrink-0 items-center gap-0.5 rounded-[3px] px-1.5 text-[10px] hover:bg-studio-elevated hover:text-studio-fg disabled:opacity-35 cursor-pointer"
      >
        <Save className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
        <span>.3mf</span>
      </button>

      <button
        type="button"
        title="Undo (Ctrl+Z)"
        disabled={undoCount === 0 || stageMode !== 'prepare'}
        onClick={onUndo}
        className="inline-flex h-7 shrink-0 items-center rounded-[3px] px-1 hover:bg-studio-elevated hover:text-studio-fg disabled:opacity-30 cursor-pointer"
      >
        <Undo2 className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        title="Redo (Ctrl+Y)"
        disabled={redoCount === 0 || stageMode !== 'prepare'}
        onClick={onRedo}
        className="inline-flex h-7 shrink-0 items-center rounded-[3px] px-1 hover:bg-studio-elevated hover:text-studio-fg disabled:opacity-30 cursor-pointer"
      >
        <Redo2 className="h-3.5 w-3.5" />
      </button>

      <button
        type="button"
        title="Add Build Plate"
        onClick={onAddPlate}
        className="inline-flex h-7 shrink-0 items-center rounded-[3px] px-1.5 hover:bg-studio-elevated hover:text-studio-fg cursor-pointer"
      >
        <Box className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        title="Auto-Orient selected object (flattest base)"
        disabled={!selectedStlId || stageMode !== 'prepare'}
        onClick={onAutoOrient}
        className="inline-flex h-7 shrink-0 items-center rounded-[3px] px-1.5 hover:bg-studio-elevated hover:text-studio-fg disabled:opacity-35 cursor-pointer"
      >
        <Sparkles className="h-3.5 w-3.5" />
      </button>
      {onCenterSelected && (
        <button
          type="button"
          title={bi('Đặt vật thể về tâm bàn in (0, 0)', 'Center selected object(s) on plate')}
          disabled={!selectedStlId || stageMode !== 'prepare'}
          onClick={onCenterSelected}
          className="inline-flex h-7 shrink-0 items-center rounded-[3px] px-1.5 hover:bg-studio-elevated hover:text-studio-fg disabled:opacity-35 cursor-pointer"
        >
          <Crosshair className="h-3.5 w-3.5" />
        </button>
      )}
      <button
        type="button"
        title="2D Auto-Arrange objects on plate (A)"
        disabled={plateStlCount === 0 || stageMode !== 'prepare'}
        onClick={on2dAutoArrange}
        className="inline-flex h-7 shrink-0 items-center rounded-[3px] px-1.5 hover:bg-studio-elevated hover:text-studio-fg disabled:opacity-35 cursor-pointer"
      >
        <LayoutGrid className="h-3.5 w-3.5" />
      </button>

      <span className="mx-0.5 h-4 w-px shrink-0 bg-studio-elevated" />

      <button
        type="button"
        title="Add 3D Primitive (Cube / Cylinder / Disc)"
        disabled={stageMode !== 'prepare'}
        onClick={onTogglePrimitiveMenu}
        className={cn(
          'inline-flex h-7 shrink-0 items-center rounded-[3px] px-1.5 cursor-pointer disabled:opacity-35',
          primitiveMenuOpen ? 'bg-primary text-white' : 'hover:bg-studio-elevated hover:text-studio-fg',
        )}
      >
        <Shapes className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        title="Clone selected object"
        disabled={!selectedStlId || stageMode !== 'prepare'}
        onClick={onCloneSelected}
        className="inline-flex h-7 shrink-0 items-center rounded-[3px] px-1.5 hover:bg-studio-elevated hover:text-studio-fg disabled:opacity-35 cursor-pointer"
      >
        <Copy className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        title={bi('Xóa vật thể đang chọn (Del)', 'Delete selected object (Del)')}
        aria-label={bi('Xóa vật thể đang chọn', 'Delete selected object')}
        disabled={!selectedStlId || stageMode !== 'prepare'}
        onClick={onRemoveSelected}
        className="inline-flex h-7 shrink-0 items-center rounded-[3px] px-1.5 hover:bg-rose-500/20 hover:text-rose-800 dark:hover:text-rose-300 disabled:opacity-35 cursor-pointer"
      >
        <Trash2 className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        title="Split to Objects (separate disconnected shells)"
        disabled={!selectedStlId || stageMode !== 'prepare'}
        onClick={onSplitObjects}
        className="inline-flex h-7 shrink-0 items-center rounded-[3px] px-1.5 hover:bg-studio-elevated hover:text-studio-fg disabled:opacity-35 cursor-pointer"
      >
        <Split className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        title="Variable Layer Height"
        disabled={!selectedStlId || stageMode !== 'prepare'}
        onClick={onToggleVarLayer}
        className={cn(
          'inline-flex h-7 shrink-0 items-center rounded-[3px] px-1.5 cursor-pointer disabled:opacity-35',
          varLayerOpen ? 'bg-primary text-white' : 'hover:bg-studio-elevated hover:text-studio-fg',
        )}
      >
        <Sliders className="h-3.5 w-3.5" />
      </button>

      <span className="mx-0.5 h-4 w-px shrink-0 bg-studio-elevated" />

      {(
        [
          { id: 'orbit', icon: MousePointer2, label: 'Select (Esc)' },
          { id: 'translate', icon: Move, label: 'Move (M)' },
          { id: 'rotate', icon: RotateCw, label: 'Rotate (R)' },
          { id: 'scale', icon: Maximize2, label: 'Scale (S)' },
        ] as const
      ).map((tool) => {
        const Icon = tool.icon;
        return (
          <button
            key={tool.id}
            type="button"
            title={tool.label}
            disabled={stageMode !== 'prepare'}
            onClick={() => onSelectGizmoTool(tool.id)}
            className={cn(
              'inline-flex h-7 shrink-0 items-center rounded-[3px] px-1.5 cursor-pointer transition-colors disabled:opacity-35',
              gizmoTool === tool.id && stageMode === 'prepare'
                ? 'bg-primary text-white'
                : 'hover:bg-studio-elevated hover:text-studio-fg',
            )}
          >
            <Icon className="h-3.5 w-3.5" />
          </button>
        );
      })}

      <button
        type="button"
        title="Lay on Any Face (F) — click any triangle face to rotate flat onto bed"
        disabled={stageMode !== 'prepare' || !selectedStlId}
        onClick={onToggleLayFace}
        className={cn(
          'inline-flex h-7 shrink-0 items-center rounded-[3px] px-1.5 cursor-pointer disabled:opacity-35',
          gizmoTool === 'lay_face'
            ? 'bg-sky-600 text-white'
            : 'hover:bg-studio-elevated hover:text-studio-fg',
        )}
      >
        <AlignVerticalJustifyEnd className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        title="Planar Cut (C) — slice model at Z height"
        disabled={stageMode !== 'prepare' || !selectedStlId}
        onClick={onToggleCutPanel}
        className={cn(
          'inline-flex h-7 shrink-0 items-center rounded-[3px] px-1.5 cursor-pointer disabled:opacity-35',
          cutPanelOpen ? 'bg-studio-orange text-white' : 'hover:bg-studio-elevated hover:text-studio-fg',
        )}
      >
        <Scissors className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        title="Mesh Boolean (CSG Union / Subtract / Intersect)"
        disabled={stageMode !== 'prepare' || plateStlCount < 2}
        onClick={onOpenBooleanModal}
        className="inline-flex h-7 shrink-0 items-center rounded-[3px] px-1.5 hover:bg-studio-elevated hover:text-studio-fg cursor-pointer disabled:opacity-35"
      >
        <Combine className="h-3.5 w-3.5 text-sky-700 dark:text-sky-400" />
      </button>
      <button
        type="button"
        title="Mirror selected object along X axis"
        disabled={stageMode !== 'prepare' || !selectedStlId}
        onClick={onMirrorX}
        className="inline-flex h-7 shrink-0 items-center rounded-[3px] px-1.5 hover:bg-studio-elevated hover:text-studio-fg cursor-pointer disabled:opacity-35"
      >
        <FlipHorizontal className="h-3.5 w-3.5" />
      </button>

      <span className="mx-0.5 h-4 w-px shrink-0 bg-studio-elevated" />

      <button
        type="button"
        title="Color Painting (N) — Brush / Smart-Fill / Bucket / Height-Range"
        disabled={stageMode !== 'prepare' || plateStlCount === 0}
        onClick={onTogglePaintColor}
        className={cn(
          'inline-flex h-7 shrink-0 items-center gap-0.5 rounded-[3px] px-1.5 cursor-pointer disabled:opacity-35',
          gizmoTool === 'paint_color'
            ? 'bg-emerald-600 text-white'
            : 'hover:bg-studio-elevated hover:text-studio-fg',
        )}
      >
        <Palette className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
        <span className="text-[10px] font-semibold">Tô màu</span>
      </button>

      <button
        type="button"
        title="Support Painting (click mesh surface to place support enforcers)"
        disabled={stageMode !== 'prepare'}
        onClick={onTogglePaintSupport}
        className={cn(
          'inline-flex h-7 shrink-0 items-center gap-0.5 rounded-[3px] px-1.5 cursor-pointer disabled:opacity-35',
          gizmoTool === 'paint_support'
            ? 'bg-emerald-600 text-white'
            : 'hover:bg-studio-elevated hover:text-studio-fg',
        )}
      >
        <Wrench className="h-3.5 w-3.5" />
        {paintCounts.support > 0 && <span className="text-[9px] tabular">{paintCounts.support}</span>}
      </button>
      <button
        type="button"
        title="Seam Painting (click mesh surface to mark seam path)"
        disabled={stageMode !== 'prepare'}
        onClick={onTogglePaintSeam}
        className={cn(
          'inline-flex h-7 shrink-0 items-center gap-0.5 rounded-[3px] px-1.5 cursor-pointer disabled:opacity-35',
          gizmoTool === 'paint_seam'
            ? 'bg-amber-600 text-white'
            : 'hover:bg-studio-elevated hover:text-studio-fg',
        )}
      >
        <Paintbrush className="h-3.5 w-3.5" />
        {paintCounts.seam > 0 && <span className="text-[9px] tabular">{paintCounts.seam}</span>}
      </button>
      <button
        type="button"
        title="Add 3D Text Emboss Plaque (T)"
        disabled={stageMode !== 'prepare'}
        onClick={onToggleTextPanel}
        className={cn(
          'inline-flex h-7 shrink-0 items-center rounded-[3px] px-1.5 cursor-pointer disabled:opacity-35',
          textPanelOpen ? 'bg-primary text-white' : 'hover:bg-studio-elevated hover:text-studio-fg',
        )}
      >
        <Type className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        title="Measure Distance (U) — click any 2 points on a model"
        disabled={stageMode !== 'prepare'}
        onClick={onToggleMeasure}
        className={cn(
          'inline-flex h-7 shrink-0 items-center rounded-[3px] px-1.5 cursor-pointer disabled:opacity-35',
          gizmoTool === 'measure'
            ? 'bg-cyan-600 text-white'
            : 'hover:bg-studio-elevated hover:text-studio-fg',
        )}
      >
        <Ruler className="h-3.5 w-3.5" />
      </button>
      <span className="mx-0.5 h-4 w-px shrink-0 bg-studio-elevated" />
      <button
        type="button"
        title={bi('Xóa toàn bộ vật thể trên bàn in hiện tại', 'Clear all models on active plate')}
        aria-label={bi('Xóa toàn bộ bàn in', 'Clear all models on active plate')}
        disabled={stageMode !== 'prepare' || plateStlCount === 0}
        onClick={onClearPlate}
        className="inline-flex h-7 shrink-0 items-center gap-1 rounded-[3px] px-1.5 hover:bg-rose-500/20 hover:text-rose-800 dark:hover:text-rose-300 disabled:opacity-35 cursor-pointer"
      >
        <Eraser className="h-3.5 w-3.5" />
        <span className="text-[10px] font-medium">{bi('Xóa hết', 'Clear all')}</span>
      </button>
    </div>
  );
}

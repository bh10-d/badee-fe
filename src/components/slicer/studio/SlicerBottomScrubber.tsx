import { ChevronDown, ChevronUp, Compass, Pause, Play, X } from 'lucide-react';
import type { CameraPreset } from '@/components/slicer/viewport/SlicerViewport3D';
import { useI18n } from '@/lib/i18n';
import type { GcodeParseResult } from '@/lib/plate-parser';
import { cn } from '@/lib/utils';
import type { LayerAction } from '@/types';
import type { StudioStageMode } from './SlicerTopBar';

interface Props {
  stageMode: StudioStageMode;
  gcodeParsed: GcodeParseResult | null;
  previewLayer: number;
  previewMinLayer: number;
  previewStepPercent: number;
  singleLayer: boolean;
  isPlayingToolhead: boolean;
  layerActions: LayerAction[];
  projectFilamentsCount: number;
  cameraPresetView: CameraPreset;
  onChangePreviewLayer: (updater: number | ((prev: number) => number)) => void;
  onChangePreviewMinLayer: (val: number) => void;
  onToggleSingleLayer: () => void;
  onAddPauseAtLayer: (layer: number) => void;
  onAddFilamentChangeAtLayer: (layer: number) => void;
  onRemoveLayerAction: (idx: number) => void;
  onTogglePlayToolhead: () => void;
  onChangePreviewStepPercent: (val: number) => void;
  onSelectCameraPreset: (view: CameraPreset) => void;
}

export function SlicerBottomScrubber({
  stageMode,
  gcodeParsed,
  previewLayer,
  previewMinLayer,
  previewStepPercent,
  singleLayer,
  isPlayingToolhead,
  layerActions,
  cameraPresetView,
  onChangePreviewLayer,
  onChangePreviewMinLayer,
  onToggleSingleLayer,
  onAddPauseAtLayer,
  onAddFilamentChangeAtLayer,
  onRemoveLayerAction,
  onTogglePlayToolhead,
  onChangePreviewStepPercent,
  onSelectCameraPreset,
}: Props) {
  const { bi } = useI18n();

  return (
    <>
      {stageMode === 'preview' && gcodeParsed && gcodeParsed.layers.length > 0 && (
        <div className="absolute bottom-3 left-1/2 z-10 flex w-[min(540px,calc(100%-340px))] min-w-[300px] -translate-x-1/2 flex-col gap-1.5 rounded-[4px] border border-studio-border-strong bg-studio-panel/95 px-3 py-2 text-[11px] shadow-xl backdrop-blur-xs">
          <div className="flex items-center gap-2">
            <span className="shrink-0 font-medium text-studio-fg">Layer</span>
            <button
              type="button"
              title="Layer -1"
              onClick={() => onChangePreviewLayer((l) => Math.max(1, l - 1))}
              className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded border border-studio-border-strong bg-studio-panel text-studio-fg-secondary hover:text-studio-fg cursor-pointer"
            >
              <ChevronDown className="h-3.5 w-3.5" />
            </button>
            <input
              type="range"
              min={1}
              max={gcodeParsed.layers.length}
              value={previewLayer}
              onChange={(e) => onChangePreviewLayer(Number(e.target.value))}
              aria-label="Layer slider"
              className="h-1.5 min-w-0 flex-1 cursor-pointer accent-[#F1754E]"
            />
            <button
              type="button"
              title="Layer +1"
              onClick={() => onChangePreviewLayer((l) => Math.min(gcodeParsed.layers.length, l + 1))}
              className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded border border-studio-border-strong bg-studio-panel text-studio-fg-secondary hover:text-studio-fg cursor-pointer"
            >
              <ChevronUp className="h-3.5 w-3.5" />
            </button>
            <span className="w-[126px] shrink-0 text-right font-mono text-[10px] text-studio-fg tabular">
              {previewLayer}/{gcodeParsed.layers.length}
              <span className="ml-1 text-studio-fg-muted">
                ({(gcodeParsed.layerZ?.[previewLayer - 1] ?? 0).toFixed(2)}mm)
              </span>
            </span>
            <button
              type="button"
              title="Toggle Single Layer view"
              onClick={onToggleSingleLayer}
              className={cn(
                'shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold cursor-pointer',
                singleLayer
                  ? 'bg-primary text-white'
                  : 'bg-studio-elevated text-studio-fg-secondary hover:text-studio-fg',
              )}
            >
              1L
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-studio-border pt-1 text-[10px]">
            <div className="flex items-center gap-1.5">
              <span className="text-studio-fg-muted">{bi('Từ lớp:', 'From layer:')}</span>
              <input
                type="number"
                min={1}
                max={previewLayer}
                value={previewMinLayer}
                onChange={(e) =>
                  onChangePreviewMinLayer(Math.max(1, Math.min(previewLayer, Number(e.target.value) || 1)))
                }
                aria-label="Minimum preview layer"
                className="h-5 w-12 rounded border border-studio-border-strong bg-studio-panel px-1 text-center font-mono text-studio-fg tabular"
              />
              <span className="text-studio-fg-muted tabular">→ {previewLayer}</span>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => onAddPauseAtLayer(previewLayer)}
                className="rounded border border-amber-500/40 bg-amber-500/15 px-1.5 py-0.5 text-[9.5px] font-semibold text-amber-700 dark:text-amber-300 hover:bg-amber-500/25 cursor-pointer"
              >
                + Pause L{previewLayer}
              </button>
              <button
                type="button"
                onClick={() => onAddFilamentChangeAtLayer(previewLayer)}
                className="rounded border border-emerald-500/40 bg-emerald-500/15 px-1.5 py-0.5 text-[9.5px] font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/25 cursor-pointer"
              >
                + {bi('Đổi màu', 'Color')} L{previewLayer}
              </button>
            </div>
          </div>

          {layerActions.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {layerActions.map((act, idx) => (
                <span
                  key={`${act.layer}-${act.type}-${act.extruder ?? 0}`}
                  className="inline-flex items-center gap-1 rounded border border-amber-500/30 bg-studio-panel px-1.5 py-0.5 text-[9.5px] text-amber-700 dark:text-amber-200"
                >
                  L{act.layer}: {act.type === 'pause' ? 'Pause' : bi('Đổi màu', 'Swap')}
                  <button
                    type="button"
                    onClick={() => onRemoveLayerAction(idx)}
                    aria-label={`Remove action at layer ${act.layer}`}
                    className="text-studio-fg-muted hover:text-studio-fg cursor-pointer"
                  >
                    <X className="h-2.5 w-2.5" />
                  </button>
                </span>
              ))}
            </div>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              title={isPlayingToolhead ? 'Pause toolhead simulation' : 'Play toolhead simulation'}
              onClick={onTogglePlayToolhead}
              className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded bg-primary text-white hover:brightness-110 cursor-pointer"
            >
              {isPlayingToolhead ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
            </button>
            <span className="shrink-0 text-[10px] text-studio-fg-muted">Move</span>
            <input
              type="range"
              min={1}
              max={100}
              value={previewStepPercent}
              onChange={(e) => onChangePreviewStepPercent(Number(e.target.value))}
              aria-label="Move step slider"
              className="h-1.5 min-w-0 flex-1 cursor-pointer accent-[#1677ff]"
            />
            <span className="w-8 shrink-0 text-right font-mono text-[10px] text-studio-fg tabular">
              {previewStepPercent}%
            </span>
          </div>
        </div>
      )}

      <div className="absolute bottom-3 left-3 z-10 flex items-center gap-0.5 rounded-[4px] border border-studio-border-strong bg-studio-panel/95 p-1 text-[10px] shadow-md backdrop-blur-xs">
        <Compass className="mx-1 h-3.5 w-3.5 text-primary" />
        {(
          [
            ['iso', 'Iso'],
            ['top', 'Top'],
            ['front', 'Front'],
            ['side', 'Side'],
          ] as const
        ).map(([view, label]) => (
          <button
            key={view}
            type="button"
            onClick={() => onSelectCameraPreset(view)}
            className={cn(
              'rounded-[2px] px-2 py-0.5 font-medium cursor-pointer transition-colors',
              cameraPresetView === view
                ? 'bg-primary text-white'
                : 'text-studio-fg-muted hover:bg-studio-elevated hover:text-studio-fg',
            )}
          >
            {label}
          </button>
        ))}
      </div>
    </>
  );
}

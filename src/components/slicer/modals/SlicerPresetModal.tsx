import { RotateCcw, Search, X } from 'lucide-react';
import type React from 'react';
import { useMemo, useState } from 'react';
import {
  isParamModified,
  type ParamMap,
  type ParamValue,
  type SlicerOptionMeta,
  type SlicerPageSchema,
  SlicerSchemaPanel,
} from '@/components/slicer/SlicerSchemaPanel';
import { Checkbox } from '@/components/ui/checkbox';
import { useI18n } from '@/lib/i18n';

interface SlicerPresetModalProps {
  open: boolean;
  title: string;
  presetName: string;
  brandBadge?: string;
  pages: SlicerPageSchema[];
  options: Record<string, SlicerOptionMeta>;
  values: ParamMap;
  baseValues: ParamMap;
  brandHiddenKeys?: Set<string>;
  onChange: (key: string, value: ParamValue) => void;
  onResetKey: (key: string) => void;
  onResetAll: () => void;
  onClose: () => void;
}

export const SlicerPresetModal: React.FC<SlicerPresetModalProps> = ({
  open,
  title,
  presetName,
  brandBadge,
  pages,
  options,
  values,
  baseValues,
  brandHiddenKeys,
  onChange,
  onResetKey,
  onResetAll,
  onClose,
}) => {
  const { bi } = useI18n();
  const [activePageId, setActivePageId] = useState<string>(pages[0]?.id || '');
  const [advancedMode, setAdvancedMode] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  const visiblePages = useMemo(() => {
    if (!brandHiddenKeys || brandHiddenKeys.size === 0) return pages;
    return pages.filter((p) =>
      p.groups.some((g) => g.options.some((k) => options[k] && !brandHiddenKeys.has(k))),
    );
  }, [pages, options, brandHiddenKeys]);

  const totalModified = useMemo(() => {
    let count = 0;
    for (const p of visiblePages) {
      for (const g of p.groups) {
        for (const k of g.options) {
          if (brandHiddenKeys?.has(k)) continue;
          if (isParamModified(k, values, baseValues, options[k])) count++;
        }
      }
    }
    return count;
  }, [visiblePages, values, baseValues, options, brandHiddenKeys]);

  if (!open) return null;

  const currentPageId = visiblePages.some((p) => p.id === activePageId)
    ? activePageId
    : visiblePages[0]?.id || '';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-[1px]">
      <div className="flex h-[82vh] w-full max-w-[920px] flex-col overflow-hidden rounded-lg border border-studio-border-strong bg-studio-panel text-studio-fg shadow-2xl">
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-studio-border bg-studio-panel px-4 py-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="text-[13px] font-semibold text-studio-fg">{title}</span>
            {brandBadge && (
              <span className="rounded border border-primary/40 bg-primary/15 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                {brandBadge}
              </span>
            )}
            <span className="truncate rounded border border-studio-border-strong bg-studio-surface px-2 py-0.5 text-[11px] font-medium text-primary">
              {presetName}
            </span>
            {totalModified > 0 && (
              <span className="rounded bg-studio-orange/15 px-1.5 py-0.5 text-[10px] font-medium text-studio-orange">
                {totalModified} {bi('đã sửa', 'modified')}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {totalModified > 0 && (
              <button
                type="button"
                onClick={onResetAll}
                className="flex items-center gap-1 rounded border border-studio-border-strong bg-studio-surface px-2 py-1 text-[11px] text-studio-orange hover:bg-studio-elevated cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
                {bi('Đặt lại tất cả', 'Reset all')}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded p-1 text-studio-fg-muted hover:bg-studio-elevated hover:text-studio-fg cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Tab strip + Search + Adv toggle */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-studio-border bg-studio-panel px-3 py-1.5">
          <div className="no-scrollbar flex items-center gap-1 overflow-x-auto overflow-y-hidden">
            {visiblePages.map((p) => {
              const active = p.id === currentPageId;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setActivePageId(p.id)}
                  className={`whitespace-nowrap rounded px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-primary text-white'
                      : 'text-studio-fg-muted hover:bg-studio-elevated hover:text-studio-fg'
                  }`}
                >
                  {p.title}
                </button>
              );
            })}
          </div>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="absolute top-1/2 left-2 h-3.5 w-3.5 -translate-y-1/2 text-studio-fg-muted" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={bi('Tìm kiếm thông số...', 'Search settings...')}
                className="h-[24px] w-[180px] rounded border border-studio-border-strong bg-studio-panel pr-2 pl-7 text-[11px] text-studio-fg outline-none focus-visible:border-primary"
              />
            </div>
            <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-studio-fg-muted select-none">
              <Checkbox
                checked={advancedMode}
                onCheckedChange={setAdvancedMode}
                aria-label="Advanced settings"
              />
              {bi('Nâng cao', 'Adv')}
            </label>
          </div>
        </div>

        {/* Scrollable parameters */}
        <div className="flex-1 overflow-y-auto bg-studio-panel">
          <SlicerSchemaPanel
            pages={visiblePages}
            activePageId={currentPageId}
            options={options}
            values={values}
            baseValues={baseValues}
            onChange={onChange}
            onResetKey={onResetKey}
            advancedMode={advancedMode}
            searchQuery={searchQuery}
            brandHiddenKeys={brandHiddenKeys}
          />
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-studio-border bg-studio-panel px-4 py-2">
          <span className="text-[11px] text-studio-fg-muted">
            {bi(
              'Rê chuột vào tên thông số để xem mô tả chi tiết gốc.',
              'Hover any parameter label to inspect the original slicer tooltip.',
            )}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded bg-primary px-4 py-1 text-[12px] font-medium text-white hover:brightness-110 cursor-pointer"
          >
            {bi('Áp dụng & Đóng', 'Apply & Close')}
          </button>
        </div>
      </div>
    </div>
  );
};

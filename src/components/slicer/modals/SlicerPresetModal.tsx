import { Check, Plus, RotateCcw, Save, Search, Trash2, X } from 'lucide-react';
import type React from 'react';
import { useEffect, useMemo, useState } from 'react';
import {
  isParamModified,
  type ParamMap,
  type ParamValue,
  type SlicerOptionMeta,
  type SlicerPageSchema,
  SlicerSchemaPanel,
} from '@/components/slicer/SlicerSchemaPanel';
import { Checkbox } from '@/components/ui/checkbox';
import { Select } from '@/components/ui/input';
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
  customPresetNames?: string[];
  systemPresetNames?: string[];
  onSelectPreset?: (name: string) => void;
  onSaveOverwrite?: () => void;
  onSaveAsPreset?: (newName: string) => void;
  onDeletePreset?: (name: string) => void;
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
  customPresetNames = [],
  systemPresetNames = [],
  onSelectPreset,
  onSaveOverwrite,
  onSaveAsPreset,
  onDeletePreset,
  onChange,
  onResetKey,
  onResetAll,
  onClose,
}) => {
  const { bi } = useI18n();
  const [activePageId, setActivePageId] = useState<string>(pages[0]?.id || '');
  const [advancedMode, setAdvancedMode] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [saveAsOpen, setSaveAsOpen] = useState(false);
  const [newPresetName, setNewPresetName] = useState('');
  const [justSaved, setJustSaved] = useState(false);

  useEffect(() => {
    if (!open) {
      setSaveAsOpen(false);
      setJustSaved(false);
    }
  }, [open]);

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

  const isCustomActive = customPresetNames.includes(presetName);
  const currentPageId = visiblePages.some((p) => p.id === activePageId)
    ? activePageId
    : visiblePages[0]?.id || '';

  const openSaveAsPrompt = () => {
    const cleanBase = presetName ? presetName.split('@')[0].trim() : 'Custom Profile';
    setNewPresetName(`${cleanBase} Custom`);
    setSaveAsOpen(true);
  };

  const commitSaveAs = () => {
    const trimmed = newPresetName.trim();
    if (!trimmed || !onSaveAsPreset) return;
    onSaveAsPreset(trimmed);
    setSaveAsOpen(false);
    setJustSaved(true);
    setTimeout(() => setJustSaved(false), 1600);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-[1px]">
      <div className="flex h-[84vh] w-full max-w-[940px] flex-col overflow-hidden rounded-lg border border-studio-border-strong bg-studio-panel text-studio-fg shadow-2xl">
        {/* Modal Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-studio-border bg-studio-panel px-4 py-2.5">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <span className="text-[13px] font-semibold text-studio-fg">{title}</span>
            {brandBadge && (
              <span className="rounded border border-primary/40 bg-primary/15 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                {brandBadge}
              </span>
            )}
            {onSelectPreset && (customPresetNames.length > 0 || systemPresetNames.length > 0) ? (
              <Select
                value={presetName}
                onChange={(e) => onSelectPreset(e.target.value)}
                aria-label={bi('Chọn profile', 'Select profile')}
                className="h-7 max-w-[240px] rounded border-studio-border-strong bg-studio-surface px-2 text-[11px] font-medium text-studio-fg"
              >
                {!customPresetNames.includes(presetName) && !systemPresetNames.includes(presetName) && presetName && (
                  <option value={presetName}>{presetName}</option>
                )}
                {customPresetNames.length > 0 && (
                  <optgroup label={bi('Profile tự tạo (My Profiles)', 'My Custom Profiles')}>
                    {customPresetNames.map((n) => (
                      <option key={`custom-${n}`} value={n}>
                        [My] {n}
                      </option>
                    ))}
                  </optgroup>
                )}
                {systemPresetNames.length > 0 && (
                  <optgroup label={bi('Profile hệ thống', 'System Presets')}>
                    {systemPresetNames.map((n) => (
                      <option key={`sys-${n}`} value={n}>
                        {n}
                      </option>
                    ))}
                  </optgroup>
                )}
              </Select>
            ) : (
              <span className="truncate rounded border border-studio-border-strong bg-studio-surface px-2 py-0.5 text-[11px] font-medium text-primary">
                {presetName}
              </span>
            )}
            {totalModified > 0 && (
              <span className="rounded bg-studio-orange/15 px-1.5 py-0.5 text-[10px] font-medium text-studio-orange">
                {totalModified} {bi('đã sửa', 'modified')}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            {isCustomActive && onSaveOverwrite && (
              <button
                type="button"
                onClick={() => {
                  onSaveOverwrite();
                  setJustSaved(true);
                  setTimeout(() => setJustSaved(false), 1600);
                }}
                title={bi('Lưu đè vào profile đang chọn', 'Overwrite active custom profile')}
                className="flex items-center gap-1 rounded border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/25 cursor-pointer"
              >
                {justSaved ? <Check className="h-3 w-3" /> : <Save className="h-3 w-3" />}
                {justSaved ? bi('Đã lưu', 'Saved') : bi('Lưu', 'Save')}
              </button>
            )}
            {onSaveAsPreset && (
              <button
                type="button"
                onClick={openSaveAsPrompt}
                title={bi('Tạo profile mới từ các thông số này', 'Save as a new custom profile')}
                className="flex items-center gap-1 rounded border border-primary/40 bg-primary/15 px-2.5 py-1 text-[11px] font-semibold text-primary hover:bg-primary hover:text-white cursor-pointer"
              >
                <Plus className="h-3 w-3" />
                {bi('Tạo / Lưu mới', 'Save As')}
              </button>
            )}
            {isCustomActive && onDeletePreset && (
              <button
                type="button"
                onClick={() => onDeletePreset(presetName)}
                title={bi('Xóa profile tự tạo này', 'Delete this custom profile')}
                className="flex items-center gap-1 rounded border border-studio-border-strong bg-studio-surface p-1.5 text-studio-fg-muted hover:border-rose-500/50 hover:text-rose-700 dark:hover:text-rose-300 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
            {totalModified > 0 && (
              <button
                type="button"
                onClick={onResetAll}
                className="flex items-center gap-1 rounded border border-studio-border-strong bg-studio-surface px-2 py-1 text-[11px] text-studio-orange hover:bg-studio-elevated cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
                {bi('Đặt lại', 'Reset')}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label={bi('Đóng', 'Close')}
              className="rounded p-1 text-studio-fg-muted hover:bg-studio-elevated hover:text-studio-fg cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Inline Save As bar */}
        {saveAsOpen && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-primary/30 bg-primary/10 px-4 py-2 text-[11px]">
            <span className="font-medium text-studio-fg">
              {bi('Đặt tên Profile mới để lưu tái sử dụng:', 'Name your new reusable profile:')}
            </span>
            <div className="flex flex-1 items-center justify-end gap-1.5">
              <input
                type="text"
                value={newPresetName}
                onChange={(e) => setNewPresetName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitSaveAs();
                  if (e.key === 'Escape') setSaveAsOpen(false);
                }}
                placeholder={bi('VD: eSUN PLA+ Đen 215°C...', 'e.g. eSUN PLA+ Black 215C...')}
                className="h-7 w-full max-w-[280px] rounded border border-studio-border-strong bg-studio-panel px-2.5 text-[11px] text-studio-fg outline-none focus-visible:border-primary"
              />
              <button
                type="button"
                disabled={!newPresetName.trim()}
                onClick={commitSaveAs}
                className="inline-flex h-7 items-center gap-1 rounded bg-primary px-3 text-[11px] font-semibold text-white hover:brightness-110 disabled:opacity-40 cursor-pointer"
              >
                <Save className="h-3 w-3" />
                {bi('Lưu Profile', 'Save Profile')}
              </button>
              <button
                type="button"
                onClick={() => setSaveAsOpen(false)}
                className="h-7 rounded border border-studio-border-strong bg-studio-panel px-2.5 text-[11px] text-studio-fg-muted hover:text-studio-fg cursor-pointer"
              >
                {bi('Hủy', 'Cancel')}
              </button>
            </div>
          </div>
        )}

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

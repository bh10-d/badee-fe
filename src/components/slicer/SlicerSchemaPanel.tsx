import { ChevronDown, ChevronRight, RotateCcw } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { PatternPreviewSelect } from '@/components/slicer/PatternPreviewSelect';
import { Checkbox } from '@/components/ui/checkbox';
import { Select } from '@/components/ui/input';
import { NumberStepper } from '@/components/ui/number-stepper';
import type {
  ParamMap,
  ParamValue,
  SlicerGroupSchema,
  SlicerOptionMeta,
  SlicerPageSchema,
  SlicerSchemaBundle,
} from '@/data/slicer-schema.types';
import { useI18n } from '@/lib/i18n';

export type {
  ParamMap,
  ParamValue,
  SlicerGroupSchema,
  SlicerOptionMeta,
  SlicerPageSchema,
  SlicerSchemaBundle,
};

export function isParamModified(
  key: string,
  values: ParamMap,
  baseValues: ParamMap,
  meta?: SlicerOptionMeta,
): boolean {
  if (values[key] === undefined) return false;
  const cur = values[key];
  const base = baseValues[key] !== undefined ? baseValues[key] : meta?.defaultValue;
  if (base === undefined) return false;
  return String(cur) !== String(base);
}

interface SlicerSchemaPanelProps {
  pages: SlicerPageSchema[];
  activePageId: string;
  options: Record<string, SlicerOptionMeta>;
  values: ParamMap;
  baseValues: ParamMap;
  onChange: (key: string, value: ParamValue) => void;
  onResetKey: (key: string) => void;
  advancedMode: boolean;
  searchQuery?: string;
  searchAcrossAllPages?: boolean;
  hiddenKeys?: Set<string>;
  /** Keys strictly belonging to another printer brand/architecture — always hidden even during search */
  brandHiddenKeys?: Set<string>;
  disabledKeys?: Set<string>;
}

export const SlicerSchemaPanel: React.FC<SlicerSchemaPanelProps> = React.memo(
  ({
    pages,
    activePageId,
    options,
    values,
    baseValues,
    onChange,
    onResetKey,
    advancedMode,
    searchQuery = '',
    searchAcrossAllPages = true,
    hiddenKeys,
    brandHiddenKeys,
    disabledKeys,
  }) => {
    const { bi } = useI18n();
    const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});

    const toggleGroup = (id: string) => setCollapsedGroups((prev) => ({ ...prev, [id]: !prev[id] }));

    const q = searchQuery.trim().toLowerCase();

    const visibleSections = useMemo(() => {
      const targetPages = q && searchAcrossAllPages ? pages : pages.filter((p) => p.id === activePageId);

      const out: Array<{
        pageTitle: string;
        groupId: string;
        groupTitle: string;
        keys: string[];
        modifiedCount: number;
      }> = [];

      for (const page of targetPages) {
        for (const group of page.groups) {
          const keys: string[] = [];
          let modifiedCount = 0;

          for (const key of group.options) {
            const meta = options[key];
            if (!meta) continue;
            if (brandHiddenKeys?.has(key)) continue;
            if (!q && hiddenKeys?.has(key)) continue;

            const modified = isParamModified(key, values, baseValues, meta);
            if (modified) modifiedCount++;

            if (q) {
              const hay =
                `${meta.label} ${meta.key} ${group.title} ${page.title} ${meta.tooltip || ''}`.toLowerCase();
              if (!hay.includes(q)) continue;
            } else {
              if (!advancedMode && meta.mode !== 'simple' && !modified) continue;
            }

            keys.push(key);
          }

          if (keys.length > 0) {
            out.push({
              pageTitle: page.title,
              groupId: `${page.id}:${group.id}`,
              groupTitle: group.title,
              keys,
              modifiedCount,
            });
          }
        }
      }
      return out;
    }, [
      pages,
      activePageId,
      options,
      values,
      baseValues,
      advancedMode,
      q,
      searchAcrossAllPages,
      hiddenKeys,
      brandHiddenKeys,
    ]);

    if (visibleSections.length === 0) {
      return (
        <div className="px-3 py-8 text-center text-[11px] text-studio-fg-muted">
          {q
            ? bi(`Không có thông số khớp "${searchQuery}".`, `No parameters matching "${searchQuery}".`)
            : bi(
                'Không có thông số ở chế độ Đơn giản cho mục này. Bật Adv để xem toàn bộ.',
                'No parameters in Simple mode for this tab. Enable Adv toggle to view all settings.',
              )}
        </div>
      );
    }

    return (
      <div className="flex flex-col">
        {visibleSections.map((sec) => {
          const isCollapsed = !q && !!collapsedGroups[sec.groupId];
          return (
            <div key={sec.groupId} className="border-b border-studio-border">
              <button
                type="button"
                onClick={() => toggleGroup(sec.groupId)}
                className="flex w-full items-center justify-between bg-studio-surface px-2.5 py-1.5 text-left transition-colors hover:bg-studio-elevated cursor-pointer"
              >
                <span className="flex items-center gap-1.5 truncate text-[11px] font-semibold text-studio-fg">
                  {isCollapsed ? (
                    <ChevronRight className="h-3.5 w-3.5 shrink-0 text-studio-fg-muted" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5 shrink-0 text-primary" />
                  )}
                  <span className="truncate">{sec.groupTitle}</span>
                  {q && searchAcrossAllPages && (
                    <span className="rounded bg-studio-panel px-1 py-0.5 text-[9px] font-normal text-studio-fg-muted">
                      {sec.pageTitle}
                    </span>
                  )}
                </span>
                <span className="flex shrink-0 items-center gap-1.5">
                  {sec.modifiedCount > 0 && (
                    <span
                      className="h-1.5 w-1.5 rounded-full bg-studio-orange"
                      title={`${sec.modifiedCount} modified parameter(s)`}
                    />
                  )}
                  <span className="font-mono text-[10px] text-studio-fg-muted">{sec.keys.length}</span>
                </span>
              </button>

              {!isCollapsed && (
                <div className="bg-studio-panel py-1">
                  {sec.keys.map((key) => {
                    const meta = options[key];
                    const modified = isParamModified(key, values, baseValues, meta);
                    const isDisabled = !!disabledKeys?.has(key);
                    const rawVal =
                      values[key] !== undefined
                        ? values[key]
                        : baseValues[key] !== undefined
                          ? baseValues[key]
                          : (meta.defaultValue ?? '');

                    const isBool = meta.type === 'coBool' || meta.type === 'coBools';
                    const isEnum = meta.type === 'coEnum' && meta.enumValues && meta.enumValues.length > 0;
                    const isNumeric =
                      meta.type === 'coFloat' ||
                      meta.type === 'coFloats' ||
                      meta.type === 'coInt' ||
                      meta.type === 'coInts';
                    const isMultiline = !!(meta.multiline || meta.isCode);

                    if (isMultiline) {
                      return (
                        <div key={key} className="px-2.5 py-1.5 hover:bg-studio-elevated">
                          <div className="mb-1 flex items-center justify-between gap-2">
                            <label
                              title={`${meta.label} (${meta.key})${meta.tooltip ? '\n\n' + meta.tooltip : ''}`}
                              className={`cursor-help truncate text-[11px] ${
                                modified ? 'font-medium text-studio-orange' : 'text-studio-fg-secondary'
                              }`}
                            >
                              {meta.label}
                            </label>
                            {modified && (
                              <button
                                type="button"
                                onClick={() => onResetKey(key)}
                                title="Undo to preset default"
                                className="rounded p-0.5 text-studio-orange hover:bg-studio-orange/20 cursor-pointer"
                              >
                                <RotateCcw className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                          <textarea
                            rows={meta.isCode ? 6 : 3}
                            value={String(rawVal ?? '')}
                            onChange={(e) => onChange(key, e.target.value)}
                            spellCheck={false}
                            className="w-full resize-y rounded-[3px] border border-studio-border-strong bg-studio-panel px-2 py-1 font-mono text-[11px] text-studio-fg outline-none focus-visible:border-primary"
                          />
                        </div>
                      );
                    }

                    return (
                      <div
                        key={key}
                        className={`flex min-h-[26px] items-center justify-between gap-2 px-2.5 py-[3px] transition-colors hover:bg-studio-elevated ${
                          isDisabled ? 'opacity-45' : ''
                        }`}
                      >
                        <label
                          title={`${meta.label} (${meta.key})${isDisabled ? ' [Disabled by parent setting]' : ''}${meta.tooltip ? '\n\n' + meta.tooltip : ''}`}
                          className={`flex-1 cursor-help truncate text-[11px] leading-tight select-none ${
                            modified ? 'font-medium text-studio-orange' : 'text-studio-fg-secondary'
                          }`}
                        >
                          {meta.label}
                        </label>

                        <div className="flex shrink-0 items-center gap-1">
                          {modified && !isDisabled && (
                            <button
                              type="button"
                              onClick={() => onResetKey(key)}
                              title="Undo to preset default"
                              className="rounded p-0.5 text-studio-orange hover:bg-studio-orange/20 cursor-pointer"
                            >
                              <RotateCcw className="h-3 w-3" />
                            </button>
                          )}

                          {isBool ? (
                            <div className="flex w-[124px] items-center justify-start">
                              <Checkbox
                                disabled={isDisabled}
                                checked={
                                  rawVal === true || rawVal === 'true' || rawVal === '1' || rawVal === 1
                                }
                                onCheckedChange={(checked) => onChange(key, checked)}
                                aria-label={meta.label}
                              />
                            </div>
                          ) : isEnum && key.endsWith('_pattern') ? (
                            <PatternPreviewSelect
                              disabled={isDisabled}
                              value={String(rawVal ?? meta.enumValues![0])}
                              options={meta.enumValues!.map((ev, idx) => ({
                                value: ev,
                                label: meta.enumLabels?.[idx] || ev,
                              }))}
                              onChange={(v) => onChange(key, v)}
                            />
                          ) : isEnum ? (
                            <Select
                              disabled={isDisabled}
                              value={String(rawVal ?? meta.enumValues![0])}
                              onChange={(e) => onChange(key, e.target.value)}
                              className="h-[22px] w-[124px] rounded-[3px] border-studio-border-strong bg-studio-panel pl-1.5 pr-1 text-[11px] text-studio-fg"
                            >
                              {meta.enumValues!.map((ev, idx) => (
                                <option key={ev} value={ev}>
                                  {meta.enumLabels?.[idx] || ev}
                                </option>
                              ))}
                            </Select>
                          ) : isNumeric ? (
                            <NumberStepper
                              disabled={isDisabled}
                              isInt={meta.type === 'coInt' || meta.type === 'coInts'}
                              step={
                                meta.type === 'coInt' || meta.type === 'coInts'
                                  ? 1
                                  : key.includes('height') || key.includes('width')
                                    ? 0.04
                                    : 0.1
                              }
                              min={meta.min}
                              max={meta.max}
                              unit={meta.unit}
                              ariaLabel={meta.label}
                              value={rawVal === '' || rawVal === undefined ? '' : Number(rawVal)}
                              onChange={(v) => onChange(key, v)}
                            />
                          ) : (
                            <div className="relative flex w-[124px] items-center">
                              <input
                                type="text"
                                disabled={isDisabled}
                                value={
                                  meta.unit === '%'
                                    ? String(rawVal ?? '').replace(/%$/, '')
                                    : String(rawVal ?? '')
                                }
                                onChange={(e) => {
                                  const raw = e.target.value;
                                  if (meta.unit === '%' && raw.trim() !== '' && !raw.trim().endsWith('%')) {
                                    onChange(key, `${raw.trim()}%`);
                                  } else {
                                    onChange(key, raw);
                                  }
                                }}
                                className={`h-[22px] w-full rounded-[3px] border border-studio-border-strong bg-studio-panel pl-1.5 text-left font-mono text-[11px] text-studio-fg outline-none focus-visible:border-primary disabled:cursor-not-allowed ${
                                  meta.unit ? 'pr-7' : 'pr-1.5'
                                }`}
                              />
                              {meta.unit && (
                                <span
                                  className="pointer-events-none absolute right-1.5 max-w-[28px] truncate text-[10px] text-studio-fg-muted"
                                  title={meta.unit}
                                >
                                  {meta.unit}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    );
  },
);
SlicerSchemaPanel.displayName = 'SlicerSchemaPanel';

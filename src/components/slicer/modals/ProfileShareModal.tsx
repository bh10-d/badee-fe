import { Check, Copy, Download, FileJson, FolderDown, Save, Share2, Trash2, Upload, X } from 'lucide-react';
import type React from 'react';
import { useEffect, useMemo, useState } from 'react';
import { Checkbox } from '@/components/ui/checkbox';
import { Select } from '@/components/ui/input';
import type { ParamMap, SlicerSchemaBundle } from '@/data/slicer-schema.types';
import { useI18n } from '@/lib/i18n';
import {
  buildBadeeBundleJson,
  buildBadeeShareCode,
  buildSchemaScopeSets,
  buildSlicerNativeJson,
  type CustomPresetStore,
  computeProfileDiff,
  extractModifiedDelta,
  type ParsedProfileImport,
  type ProfileScope,
  parseSharedProfileInput,
  type SavedCustomPreset,
} from '@/lib/slicer-profile-io';
import { cn } from '@/lib/utils';

export type ProfileModalTab = 'import' | 'save' | 'share';

interface ProfileShareModalProps {
  open: boolean;
  initialTab?: ProfileModalTab;
  schema: SlicerSchemaBundle;
  processPresetName: string;
  filamentPresetName: string;
  machinePresetName: string;
  processValues: ParamMap;
  filamentValues: ParamMap;
  printerValues: ParamMap;
  baseProcessValues: ParamMap;
  baseFilamentValues: ParamMap;
  basePrinterValues: ParamMap;
  customPresets: CustomPresetStore;
  onApplyImport: (payload: {
    parsed: ParsedProfileImport;
    applyProcess: boolean;
    applyFilament: boolean;
    applyPrinter: boolean;
    saveAsName?: string;
  }) => void;
  onSaveCustomPreset: (scope: ProfileScope | 'bundle', name: string) => void;
  onDeleteCustomPreset: (scope: ProfileScope, id: string) => void;
  onSelectCustomPreset: (preset: SavedCustomPreset) => void;
  onClose: () => void;
}

function downloadTextFile(filename: string, content: string) {
  const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const ProfileShareModal: React.FC<ProfileShareModalProps> = ({
  open,
  initialTab = 'import',
  schema,
  processPresetName,
  filamentPresetName,
  machinePresetName,
  processValues,
  filamentValues,
  printerValues,
  baseProcessValues,
  baseFilamentValues,
  basePrinterValues,
  customPresets,
  onApplyImport,
  onSaveCustomPreset,
  onDeleteCustomPreset,
  onSelectCustomPreset,
  onClose,
}) => {
  const { bi, lang } = useI18n();
  const [tab, setTab] = useState<ProfileModalTab>(initialTab);
  const [rawInput, setRawInput] = useState('');
  const [applyProcess, setApplyProcess] = useState(true);
  const [applyFilament, setApplyFilament] = useState(true);
  const [applyPrinter, setApplyPrinter] = useState(true);
  const [saveAfterImport, setSaveAfterImport] = useState(false);
  const [importPresetName, setImportPresetName] = useState('');

  const [saveScope, setSaveScope] = useState<ProfileScope | 'bundle'>('process');
  const [saveName, setSaveName] = useState('');
  const [shareName, setShareName] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      setCopiedKey(null);
      if (!saveName) {
        const cleanBase = processPresetName.split('@')[0]?.trim() || 'My Process';
        setSaveName(`${cleanBase} Custom`);
      }
      if (!shareName) {
        setShareName(`${processPresetName.split('@')[0]?.trim() || 'Badee'} Setup`);
      }
    }
  }, [open, initialTab]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const scopeSets = useMemo(() => buildSchemaScopeSets(schema), [schema]);

  const parseState = useMemo<{ parsed: ParsedProfileImport | null; error: string | null }>(() => {
    if (!rawInput.trim()) return { parsed: null, error: null };
    try {
      const parsed = parseSharedProfileInput(rawInput, schema, scopeSets);
      return { parsed, error: null };
    } catch (err) {
      return { parsed: null, error: (err as Error).message };
    }
  }, [rawInput, schema, scopeSets]);

  useEffect(() => {
    if (parseState.parsed?.suggestedName) {
      setImportPresetName(parseState.parsed.suggestedName);
    }
  }, [parseState.parsed?.suggestedName]);

  const diffs = useMemo(() => {
    if (!parseState.parsed) return [];
    return computeProfileDiff(
      parseState.parsed,
      { process: processValues, filament: filamentValues, printer: printerValues },
      schema.options,
    );
  }, [parseState.parsed, processValues, filamentValues, printerValues, schema.options]);

  const visibleDiffs = useMemo(
    () =>
      diffs.filter(
        (d) =>
          (d.scope === 'process' && applyProcess) ||
          (d.scope === 'filament' && applyFilament) ||
          (d.scope === 'printer' && applyPrinter),
      ),
    [diffs, applyProcess, applyFilament, applyPrinter],
  );

  const shareCode = useMemo(() => {
    const processDelta = extractModifiedDelta(processValues, baseProcessValues, schema.options);
    const filamentDelta = extractModifiedDelta(filamentValues, baseFilamentValues, schema.options);
    const printerDelta = extractModifiedDelta(printerValues, basePrinterValues, schema.options);
    return buildBadeeShareCode({
      name: shareName,
      processPresetName,
      filamentPresetName,
      machinePresetName,
      processDelta,
      filamentDelta,
      printerDelta,
    });
  }, [
    shareName,
    processPresetName,
    filamentPresetName,
    machinePresetName,
    processValues,
    filamentValues,
    printerValues,
    baseProcessValues,
    baseFilamentValues,
    basePrinterValues,
    schema.options,
  ]);

  if (!open) return null;

  const copyText = (key: string, text: string) => {
    void navigator.clipboard.writeText(text).then(() => {
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    });
  };

  const handleFilePick = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) return;
    const text = await file.text();
    setRawInput(text);
  };

  const totalCustomCount =
    customPresets.process.length + customPresets.filament.length + customPresets.printer.length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="Profile Import, Save and Share"
    >
      <div className="flex max-h-[86vh] w-full max-w-[760px] flex-col overflow-hidden rounded-lg border border-studio-border-strong bg-studio-panel text-studio-fg shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-studio-border bg-studio-panel px-4 py-2.5">
          <div className="flex items-center gap-2">
            <Share2 className="h-4 w-4 text-primary" />
            <span className="text-[13px] font-semibold text-studio-fg">
              {bi('Quản lý, Nạp & Chia sẻ Cấu hình Slicer', 'Manage, Import & Share Slicer Profiles')}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={bi('Đóng hộp thoại', 'Close modal')}
            className="rounded p-1 text-studio-fg-muted hover:bg-studio-elevated hover:text-studio-fg cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Sub-tab switcher */}
        <div className="flex items-center gap-1 border-b border-studio-border bg-studio-panel px-4 py-1.5 text-[11px]">
          {(
            [
              {
                id: 'import',
                label: bi('Nạp cấu hình (Import JSON / Code)', 'Import Profile (JSON / Code)'),
                icon: FolderDown,
              },
              {
                id: 'save',
                label: `${bi('Lưu & My Presets', 'Save & My Presets')} (${totalCustomCount})`,
                icon: Save,
              },
              {
                id: 'share',
                label: bi('Xuất & Chia sẻ (Export / Copy)', 'Export & Share (JSON / Code)'),
                icon: Share2,
              },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-[4px] px-3 py-1.5 font-medium transition-colors cursor-pointer',
                  active
                    ? 'bg-primary text-white'
                    : 'text-studio-fg-muted hover:bg-studio-elevated hover:text-studio-fg',
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 overflow-y-auto p-4 text-[12px]">
          {/* TAB 1: IMPORT */}
          {tab === 'import' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-dashed border-studio-border-strong bg-studio-panel p-3">
                <div className="text-[11px] text-studio-fg-muted">
                  {bi(
                    <>
                      Chọn file <strong className="text-studio-fg">.json</strong> (ElegooSlicer / OrcaSlicer /
                      Badee), <strong className="text-studio-fg">.ini</strong>, hoặc dán trực tiếp bên dưới.
                    </>,
                    <>
                      Pick a <strong className="text-studio-fg">.json</strong> file (ElegooSlicer / OrcaSlicer
                      / Badee), <strong className="text-studio-fg">.ini</strong>, or paste directly below.
                    </>,
                  )}
                </div>
                <label className="inline-flex h-7 shrink-0 cursor-pointer items-center gap-1.5 rounded-[4px] border border-studio-border-strong bg-studio-surface px-3 text-[11px] font-medium text-studio-fg hover:bg-primary hover:text-white transition-colors">
                  <Upload className="h-3.5 w-3.5" />
                  {bi('Chọn file từ máy', 'Choose file')}
                  <input
                    type="file"
                    accept=".json,.ini,.cfg,.txt"
                    className="hidden"
                    onChange={(e) => {
                      void handleFilePick(e.target.files?.[0]);
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between text-[11px] text-studio-fg-muted">
                  <span>
                    {bi(
                      'Dán JSON / Mã chia sẻ (`BADEE1:...`) / INI (`key = value`)',
                      'Paste JSON / Share Code (`BADEE1:...`) / INI (`key = value`)',
                    )}
                  </span>
                  {rawInput && (
                    <button
                      type="button"
                      onClick={() => setRawInput('')}
                      className="text-[10px] text-studio-orange hover:underline cursor-pointer"
                    >
                      {bi('Xóa trống', 'Clear')}
                    </button>
                  )}
                </div>
                <textarea
                  value={rawInput}
                  onChange={(e) => setRawInput(e.target.value)}
                  rows={5}
                  placeholder={bi(
                    'Dán BADEE1:..., hoặc JSON xuất từ ElegooSlicer / OrcaSlicer, hoặc "layer_height = 0.16"...',
                    'Paste BADEE1:..., or JSON from ElegooSlicer / OrcaSlicer, or "layer_height = 0.16"...',
                  )}
                  className="w-full rounded-[4px] border border-studio-border-strong bg-studio-panel p-2.5 font-mono text-[11px] text-studio-fg placeholder:text-studio-fg-muted focus-visible:border-primary focus:outline-none"
                />
              </div>

              {parseState.error && (
                <div className="rounded border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-[11px] text-rose-700 dark:text-rose-300">
                  {parseState.error}
                </div>
              )}

              {parseState.parsed && (
                <div className="space-y-2.5 rounded-md border border-studio-border bg-studio-panel p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                        {parseState.parsed.formatLabel}
                      </span>
                      <span className="font-medium text-studio-fg">{parseState.parsed.suggestedName}</span>
                    </div>
                    <span className="text-[11px] tabular-nums text-studio-fg-muted">
                      {bi('Khớp', 'Matched')}{' '}
                      <strong className="text-cyan-700 dark:text-cyan-300">
                        {parseState.parsed.matchedCount}
                      </strong>{' '}
                      {bi('thông số', 'params')} ·{' '}
                      <strong className="text-studio-orange">{diffs.length}</strong>{' '}
                      {bi('thay đổi so với hiện tại', 'changes vs current')}
                      {parseState.parsed.inferredMaterial && (
                        <>
                          {' '}
                          · <strong className="text-emerald-600 dark:text-emerald-400">{parseState.parsed.inferredMaterial}</strong>
                        </>
                      )}
                      {parseState.parsed.unknownKeysCount > 0 && (
                        <>
                          {' '}
                          ·{' '}
                          <span
                            className="text-amber-600 dark:text-amber-400"
                            title={(parseState.parsed.unknownKeys ?? []).join(', ')}
                          >
                            {bi(`bỏ qua ${parseState.parsed.unknownKeysCount} khóa lạ`, `skipped ${parseState.parsed.unknownKeysCount} unknown`)}
                          </span>
                        </>
                      )}
                    </span>
                  </div>

                  {/* Scope checkboxes */}
                  <div className="flex flex-wrap items-center gap-4 border-y border-studio-border py-2 text-[11px]">
                    <label className="flex cursor-pointer items-center gap-1.5">
                      <Checkbox checked={applyProcess} onCheckedChange={setApplyProcess} />
                      <span>Process ({Object.keys(parseState.parsed.process).length})</span>
                    </label>
                    <label className="flex cursor-pointer items-center gap-1.5">
                      <Checkbox checked={applyFilament} onCheckedChange={setApplyFilament} />
                      <span>Filament ({Object.keys(parseState.parsed.filament).length})</span>
                    </label>
                    <label className="flex cursor-pointer items-center gap-1.5">
                      <Checkbox checked={applyPrinter} onCheckedChange={setApplyPrinter} />
                      <span>Printer ({Object.keys(parseState.parsed.printer).length})</span>
                    </label>
                  </div>

                  {/* Diff preview */}
                  <div className="max-h-48 overflow-y-auto rounded border border-studio-border bg-studio-input">
                    {visibleDiffs.length === 0 ? (
                      <div className="p-3 text-center text-[11px] text-studio-fg-muted">
                        {bi(
                          'Các thông số đang chọn đã trùng khớp hoàn toàn với cấu hình hiện tại.',
                          'Selected parameters already match your current configuration.',
                        )}
                      </div>
                    ) : (
                      <table className="w-full text-left text-[11px]">
                        <thead className="sticky top-0 bg-studio-panel text-[10px] uppercase text-studio-fg-muted">
                          <tr>
                            <th className="px-2.5 py-1.5">{bi('Nhóm', 'Scope')}</th>
                            <th className="px-2.5 py-1.5">{bi('Thông số', 'Parameter')}</th>
                            <th className="px-2.5 py-1.5">{bi('Hiện tại', 'Current')}</th>
                            <th className="px-2.5 py-1.5">{bi('Giá trị mới', 'New Value')}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#232730]">
                          {visibleDiffs.map((d) => (
                            <tr key={`${d.scope}:${d.key}`} className="hover:bg-studio-elevated">
                              <td className="px-2.5 py-1 uppercase text-[9px] font-semibold text-studio-fg-muted">
                                {d.scope}
                              </td>
                              <td className="px-2.5 py-1 text-studio-fg" title={d.key}>
                                {d.label}
                              </td>
                              <td className="px-2.5 py-1 font-mono tabular-nums text-studio-fg-muted">
                                {d.oldValue}
                              </td>
                              <td className="px-2.5 py-1 font-mono tabular-nums font-medium text-cyan-700 dark:text-cyan-300">
                                {String(d.newValue)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>

                  {/* Optional save-as + Apply button */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex items-center gap-2">
                      <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-studio-fg-secondary">
                        <Checkbox checked={saveAfterImport} onCheckedChange={setSaveAfterImport} />
                        <span>{bi('Lưu luôn thành Preset riêng:', 'Also save as Custom Preset:')}</span>
                      </label>
                      {saveAfterImport && (
                        <input
                          type="text"
                          value={importPresetName}
                          onChange={(e) => setImportPresetName(e.target.value)}
                          placeholder={bi('Tên preset...', 'Preset name...')}
                          className="h-7 w-44 rounded-[3px] border border-studio-border-strong bg-studio-panel px-2 text-[11px] text-studio-fg focus-visible:border-primary focus:outline-none"
                        />
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={!applyProcess && !applyFilament && !applyPrinter}
                      onClick={() => {
                        if (!parseState.parsed) return;
                        onApplyImport({
                          parsed: parseState.parsed,
                          applyProcess,
                          applyFilament,
                          applyPrinter,
                          saveAsName: saveAfterImport ? importPresetName.trim() : undefined,
                        });
                        onClose();
                      }}
                      className="inline-flex h-8 items-center gap-1.5 rounded-[4px] bg-primary px-4 text-[11px] font-semibold text-white hover:brightness-110 disabled:opacity-45 cursor-pointer"
                    >
                      <Check className="h-3.5 w-3.5" />
                      {bi('Áp dụng', 'Apply')} ({visibleDiffs.length} {bi('thay đổi', 'changes')})
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: SAVE & MY PRESETS */}
          {tab === 'save' && (
            <div className="space-y-4">
              <div className="space-y-2.5 rounded-md border border-studio-border bg-studio-panel p-3">
                <div className="text-[11px] font-semibold text-studio-fg">
                  {bi(
                    'Lưu cấu hình đang chỉnh vào trình duyệt (hiện ngay trong danh sách Preset)',
                    'Save active profile to browser storage (appears immediately in Preset selector)',
                  )}
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <div>
                    <div className="mb-1 text-[10px] text-studio-fg-muted">
                      {bi('Phạm vi lưu', 'Save Scope')}
                    </div>
                    <Select
                      value={saveScope}
                      onChange={(e) => setSaveScope(e.target.value as ProfileScope | 'bundle')}
                      className="h-8 border-studio-border-strong bg-studio-panel text-[11px] text-studio-fg"
                    >
                      <option value="process">
                        {bi('Chỉ Process (342 thông số)', 'Process Only (342 params)')}
                      </option>
                      <option value="filament">
                        {bi('Chỉ Filament (90 thông số)', 'Filament Only (90 params)')}
                      </option>
                      <option value="printer">
                        {bi('Chỉ Printer / Nozzle (99 thông số)', 'Printer / Nozzle Only (99 params)')}
                      </option>
                      <option value="bundle">
                        {bi(
                          'Lưu cả 3 (Process + Filament + Printer)',
                          'All 3 (Process + Filament + Printer)',
                        )}
                      </option>
                    </Select>
                  </div>
                  <div className="sm:col-span-2">
                    <div className="mb-1 text-[10px] text-studio-fg-muted">
                      {bi('Tên Preset', 'Preset Name')}
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={saveName}
                        onChange={(e) => setSaveName(e.target.value)}
                        placeholder={bi(
                          'Ví dụ: PLA Mịn 0.12 Không Stringing',
                          'e.g. Fine PLA 0.12 No Stringing',
                        )}
                        className="h-8 min-w-0 flex-1 rounded-[4px] border border-studio-border-strong bg-studio-panel px-2.5 text-[11px] text-studio-fg focus-visible:border-primary focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={!saveName.trim()}
                        onClick={() => {
                          onSaveCustomPreset(saveScope, saveName.trim());
                        }}
                        className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-[4px] bg-primary px-3.5 text-[11px] font-semibold text-white hover:brightness-110 disabled:opacity-45 cursor-pointer"
                      >
                        <Save className="h-3.5 w-3.5" />
                        {bi('Lưu Preset', 'Save Preset')}
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Saved Presets list */}
              <div className="space-y-2">
                <div className="text-[11px] font-semibold text-studio-fg-muted">
                  {bi('Danh sách My Presets đã lưu', 'Saved Custom Presets')} ({totalCustomCount})
                </div>
                {totalCustomCount === 0 ? (
                  <div className="rounded-md border border-dashed border-studio-border p-5 text-center text-[11px] text-studio-fg-muted">
                    {bi(
                      <>
                        Chưa có Preset riêng nào. Tinh chỉnh thông số rồi đặt tên bấm{' '}
                        <strong className="text-studio-fg">Lưu Preset</strong> ở trên để dùng lại 1 click cho
                        các lần sau.
                      </>,
                      <>
                        No custom presets yet. Adjust parameters, give it a name, and click{' '}
                        <strong className="text-studio-fg">Save Preset</strong> above for 1-click reuse.
                      </>,
                    )}
                  </div>
                ) : (
                  <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
                    {(['process', 'filament', 'printer'] as const).flatMap((sc) =>
                      customPresets[sc].map((preset) => (
                        <div
                          key={preset.id}
                          className="flex items-center justify-between gap-2 rounded-[4px] border border-studio-border bg-studio-panel px-3 py-2"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="rounded bg-studio-surface px-1.5 py-0.5 text-[9px] font-semibold uppercase text-primary">
                                {sc}
                              </span>
                              <span className="truncate font-medium text-studio-fg">{preset.name}</span>
                            </div>
                            <div className="mt-0.5 text-[10px] text-studio-fg-muted">
                              {bi('Cập nhật:', 'Updated:')}{' '}
                              {new Date(preset.updatedAt).toLocaleString(lang === 'vi' ? 'vi-VN' : 'en-US')}
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                onSelectCustomPreset(preset);
                                onClose();
                              }}
                              className="rounded border border-studio-border-strong bg-studio-surface px-2.5 py-1 text-[10px] font-medium text-studio-fg hover:bg-primary hover:text-white cursor-pointer"
                            >
                              {bi('Áp dụng', 'Apply')}
                            </button>
                            <button
                              type="button"
                              title={bi('Xuất file JSON', 'Export JSON')}
                              onClick={() =>
                                downloadTextFile(
                                  `${preset.name.replace(/[^a-zA-Z0-9._-]/g, '_')}.json`,
                                  buildSlicerNativeJson(
                                    sc,
                                    preset.name,
                                    preset.basePresetName || '',
                                    preset.values,
                                    schema.options,
                                  ),
                                )
                              }
                              className="rounded border border-studio-border-strong p-1 text-studio-fg-muted hover:text-studio-fg cursor-pointer"
                            >
                              <Download className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              title={bi('Xóa Preset', 'Delete Preset')}
                              onClick={() => onDeleteCustomPreset(sc, preset.id)}
                              className="rounded border border-studio-border-strong p-1 text-studio-fg-muted hover:border-rose-500/50 hover:text-rose-800 dark:hover:text-rose-300 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      )),
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: EXPORT & SHARE */}
          {tab === 'share' && (
            <div className="space-y-4">
              <div className="space-y-2 rounded-md border border-studio-border bg-studio-panel p-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-semibold text-studio-fg">
                      {bi('Mã chia sẻ nhanh (`BADEE1:...`)', 'Quick Share Code (`BADEE1:...`)')}
                    </div>
                    <div className="text-[10px] text-studio-fg-muted">
                      {bi(
                        'Chỉ đóng gói tên Preset gốc + các thông số bạn đã chỉnh sửa — gửi qua Zalo / Discord để đồng đội dán 1 chạm.',
                        'Packs base Preset names + modified deltas only — share on Discord / Slack for 1-click import.',
                      )}
                    </div>
                  </div>
                  <input
                    type="text"
                    value={shareName}
                    onChange={(e) => setShareName(e.target.value)}
                    placeholder={bi('Tên cấu hình chia sẻ', 'Shared profile name')}
                    className="h-7 w-44 rounded-[3px] border border-studio-border-strong bg-studio-panel px-2 text-[11px] text-studio-fg focus-visible:border-primary focus:outline-none"
                  />
                </div>
                <textarea
                  readOnly
                  rows={3}
                  value={shareCode}
                  className="w-full rounded-[4px] border border-studio-border bg-studio-input p-2 font-mono text-[10px] text-cyan-700 dark:text-cyan-300 select-all"
                />
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => copyText('code', shareCode)}
                    className="inline-flex h-7 items-center gap-1.5 rounded-[4px] bg-primary px-3 text-[11px] font-medium text-white hover:brightness-110 cursor-pointer"
                  >
                    {copiedKey === 'code' ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        {bi('Đã copy mã chia sẻ!', 'Share code copied!')}
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        {bi('Sao chép mã chia sẻ', 'Copy Share Code')}
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="space-y-2 rounded-md border border-studio-border bg-studio-panel p-3">
                <div className="text-[11px] font-semibold text-studio-fg">
                  {bi(
                    'Xuất file `.json` (Tương thích Badee & ElegooSlicer / OrcaSlicer)',
                    'Export `.json` (Compatible with Badee & ElegooSlicer / OrcaSlicer)',
                  )}
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() =>
                      downloadTextFile(
                        `${(shareName || 'badee-profile').replace(/[^a-zA-Z0-9._-]/g, '_')}.badee.json`,
                        buildBadeeBundleJson({
                          name: shareName,
                          processPresetName,
                          filamentPresetName,
                          machinePresetName,
                          process: processValues,
                          filament: filamentValues,
                          printer: printerValues,
                        }),
                      )
                    }
                    className="flex items-center justify-between rounded-[4px] border border-primary/50 bg-primary/15 px-3 py-2 text-left hover:bg-primary/20 cursor-pointer"
                  >
                    <div>
                      <div className="text-[11px] font-semibold text-studio-fg">
                        Full Studio Bundle (`.badee.json`)
                      </div>
                      <div className="text-[10px] text-primary">
                        {bi(
                          'Trọn bộ Process + Filament + Printer (531 thông số)',
                          'Full Process + Filament + Printer bundle (531 params)',
                        )}
                      </div>
                    </div>
                    <FileJson className="h-4 w-4 shrink-0 text-primary" />
                  </button>

                  {(
                    [
                      {
                        scope: 'process',
                        label: 'Process JSON (Orca/Elegoo)',
                        base: processPresetName,
                        vals: processValues,
                      },
                      {
                        scope: 'filament',
                        label: 'Filament JSON (Orca/Elegoo)',
                        base: filamentPresetName,
                        vals: filamentValues,
                      },
                      {
                        scope: 'printer',
                        label: 'Printer JSON (Orca/Elegoo)',
                        base: machinePresetName,
                        vals: printerValues,
                      },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.scope}
                      type="button"
                      onClick={() =>
                        downloadTextFile(
                          `${item.scope}_${(shareName || 'custom').replace(/[^a-zA-Z0-9._-]/g, '_')}.json`,
                          buildSlicerNativeJson(
                            item.scope,
                            `${shareName} (${item.scope})`,
                            item.base,
                            item.vals,
                            schema.options,
                          ),
                        )
                      }
                      className="flex items-center justify-between rounded-[4px] border border-studio-border-strong bg-studio-panel px-3 py-2 text-left hover:border-primary cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-[11px] font-medium text-studio-fg">{item.label}</div>
                        <div className="truncate text-[10px] text-studio-fg-muted">{item.base}</div>
                      </div>
                      <Download className="h-3.5 w-3.5 shrink-0 text-studio-fg-muted" />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

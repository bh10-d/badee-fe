import { AlertTriangle, ChevronDown, ChevronRight, Code2, Plus, Sparkles, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input, Select } from '@/components/ui/input';
import { useI18n } from '@/lib/i18n';
import { defaultValueForParam } from '@/lib/knowledge-spec-helpers';
import type { KnowledgeParamGroup, KnowledgeParamSpec } from '@/types';

interface Props {
  params: Record<string, string | number | boolean>;
  catalog: KnowledgeParamSpec[];
  recommendedKeys: string[];
  onChange: (next: Record<string, string | number | boolean>) => void;
}

const GROUP_LABELS_VI: Record<KnowledgeParamGroup, string> = {
  temperature: 'Nhiệt độ & Sấy',
  cooling: 'Quạt & Làm mát',
  extrusion: 'Đùn & Rút nhựa',
  speed: 'Tốc độ & Gia tốc',
  quality: 'Vỏ & Bám bàn',
  support: 'Support',
  hardware: 'Phần cứng máy',
};

const GROUP_LABELS_EN: Record<KnowledgeParamGroup, string> = {
  temperature: 'Temperature & Drying',
  cooling: 'Cooling & Fans',
  extrusion: 'Extrusion & Retraction',
  speed: 'Speed & Acceleration',
  quality: 'Quality & Adhesion',
  support: 'Support',
  hardware: 'Machine Hardware',
};

export function KnowledgeParamBuilder({ params, catalog, recommendedKeys, onChange }: Props) {
  const { bi, lang } = useI18n();
  const [selectedKey, setSelectedKey] = useState('');
  const [showJson, setShowJson] = useState(false);
  const [jsonDraft, setJsonDraft] = useState('');
  const [jsonError, setJsonError] = useState<string | null>(null);

  const specByKey = useMemo(() => new Map(catalog.map((p) => [p.key, p])), [catalog]);

  const availableToAdd = useMemo(() => catalog.filter((p) => !(p.key in params)), [catalog, params]);

  const missingRecommended = useMemo(
    () => recommendedKeys.filter((k) => !(k in params) && specByKey.has(k)).map((k) => specByKey.get(k)!),
    [recommendedKeys, params, specByKey],
  );

  const entries = useMemo(() => Object.entries(params), [params]);

  const addParam = (key: string) => {
    const spec = specByKey.get(key);
    if (!spec || key in params) return;
    onChange({ ...params, [key]: defaultValueForParam(spec) });
    setSelectedKey('');
  };

  const addRecommendedBundle = () => {
    if (missingRecommended.length === 0) return;
    const next = { ...params };
    for (const spec of missingRecommended) {
      next[spec.key] = defaultValueForParam(spec);
    }
    onChange(next);
  };

  const updateValue = (key: string, val: string | number | boolean) => {
    onChange({ ...params, [key]: val });
  };

  const removeKey = (key: string) => {
    const next = { ...params };
    delete next[key];
    onChange(next);
  };

  const toggleJsonView = () => {
    if (!showJson) {
      setJsonDraft(JSON.stringify(params, null, 2));
      setJsonError(null);
    }
    setShowJson((v) => !v);
  };

  const applyJsonDraft = () => {
    const trimmed = jsonDraft.trim();
    if (!trimmed) {
      onChange({});
      setJsonError(null);
      return;
    }
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        setJsonError(bi('JSON phải là object dạng {"key": value}.', 'JSON must be a key-value object.'));
        return;
      }
      const next: Record<string, string | number | boolean> = {};
      for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
        if (k.startsWith('_')) continue;
        if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
          next[k] = v;
        }
      }
      onChange(next);
      setJsonError(null);
    } catch {
      setJsonError(bi('Cú pháp JSON không hợp lệ.', 'Invalid JSON syntax.'));
    }
  };

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-foreground">
            {bi('Thông số kỹ thuật chuẩn hóa', 'Structured Slicer Parameters')}
          </span>
          <span className="text-[11px] text-muted-foreground tabular-nums">({entries.length})</span>
        </div>
        <div className="flex items-center gap-1.5">
          {missingRecommended.length > 0 && (
            <Button type="button" size="xs" variant="secondary" onClick={addRecommendedBundle}>
              <Sparkles className="h-3 w-3 text-primary" aria-hidden="true" />
              {bi(
                `Thêm ${missingRecommended.length} thông số gợi ý`,
                `Add ${missingRecommended.length} suggested`,
              )}
            </Button>
          )}
          <Button type="button" size="xs" variant="ghost" onClick={toggleJsonView}>
            {showJson ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
            <Code2 className="h-3 w-3" aria-hidden="true" />
            <span>{showJson ? bi('Ẩn JSON', 'Hide JSON') : bi('JSON', 'JSON')}</span>
          </Button>
        </div>
      </div>

      {/* Picker bar */}
      <div className="flex items-center gap-2">
        <Select
          value={selectedKey}
          onChange={(e) => {
            const val = e.target.value;
            if (val) addParam(val);
            else setSelectedKey('');
          }}
          aria-label={bi('Chọn thông số thêm vào', 'Pick parameter to add')}
          className="h-8 flex-1 text-xs"
        >
          <option value="">
            {bi('Chọn thông số để thêm (không cần nhớ tên khóa)...', 'Select a parameter to add...')}
          </option>
          {availableToAdd.map((p) => {
            const groupLabel = lang === 'vi' ? GROUP_LABELS_VI[p.group] : GROUP_LABELS_EN[p.group];
            const name = lang === 'vi' ? p.labelVi : p.labelEn;
            const unitSuffix = p.unit ? ` (${p.unit})` : '';
            const engineSuffix = p.engineActive ? ' · Engine' : '';
            return (
              <option key={p.key} value={p.key}>
                {`[${groupLabel}] ${name}${unitSuffix}${engineSuffix}`}
              </option>
            );
          })}
        </Select>
        {selectedKey && (
          <Button type="button" size="sm" variant="secondary" onClick={() => addParam(selectedKey)}>
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            {bi('Thêm', 'Add')}
          </Button>
        )}
      </div>

      {/* Active visual parameter rows */}
      {entries.length > 0 ? (
        <div className="divide-y divide-border/70 rounded-md border border-border bg-muted/20">
          {entries.map(([key, val]) => {
            const spec = specByKey.get(key);
            const label = spec ? (lang === 'vi' ? spec.labelVi : spec.labelEn) : key;
            const isOutOfRange =
              spec?.valueType === 'number' &&
              typeof val === 'number' &&
              Number.isFinite(val) &&
              ((spec.min !== undefined && val < spec.min) || (spec.max !== undefined && val > spec.max));

            return (
              <div key={key} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-medium text-foreground">{label}</span>
                    <span className="font-mono text-[10.5px] text-muted-foreground">{key}</span>
                    {spec?.engineActive ? (
                      <Badge variant="info" className="px-1.5 py-0 text-[10px]">
                        Engine
                      </Badge>
                    ) : !spec ? (
                      <Badge variant="outline" className="px-1.5 py-0 text-[10px]">
                        {bi('Mở rộng', 'Custom')}
                      </Badge>
                    ) : null}
                  </div>
                  {isOutOfRange && spec && (
                    <div className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-warning">
                      <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
                      <span>
                        {bi(
                          `Ngoài ngưỡng gợi ý ${spec.min ?? '…'}–${spec.max ?? '…'}${spec.unit ? ` ${spec.unit}` : ''}`,
                          `Outside suggested ${spec.min ?? '…'}–${spec.max ?? '…'}${spec.unit ? ` ${spec.unit}` : ''}`,
                        )}
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  {spec?.valueType === 'boolean' || typeof val === 'boolean' ? (
                    <div className="inline-flex items-center gap-2 rounded-sm border border-border bg-card px-2.5 py-1 text-xs">
                      <Checkbox
                        id={`kb-param-${key}`}
                        checked={Boolean(val)}
                        onCheckedChange={(checked) => updateValue(key, checked)}
                        aria-label={label}
                      />
                      <label
                        htmlFor={`kb-param-${key}`}
                        className="cursor-pointer select-none text-foreground"
                      >
                        {val ? bi('Bật', 'On') : bi('Tắt', 'Off')}
                      </label>
                    </div>
                  ) : spec?.options && spec.options.length > 0 ? (
                    <Select
                      value={String(val)}
                      onChange={(e) => updateValue(key, e.target.value)}
                      aria-label={label}
                      className="h-8 w-48 text-xs"
                    >
                      {spec.options.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </Select>
                  ) : spec?.valueType === 'number' || typeof val === 'number' ? (
                    <div className="flex items-center gap-1">
                      <Input
                        type="number"
                        value={String(val)}
                        step={spec?.step ?? 'any'}
                        min={spec?.min}
                        max={spec?.max}
                        aria-label={label}
                        onChange={(e) => {
                          const raw = e.target.value;
                          if (raw === '') {
                            updateValue(key, 0);
                            return;
                          }
                          const num = Number(raw);
                          if (Number.isFinite(num)) updateValue(key, num);
                        }}
                        className="h-8 w-24 text-right font-mono text-xs tabular-nums"
                      />
                      {spec?.unit && (
                        <span className="w-11 text-[11px] text-muted-foreground tabular-nums">
                          {spec.unit}
                        </span>
                      )}
                    </div>
                  ) : (
                    <Input
                      value={String(val)}
                      aria-label={label}
                      onChange={(e) => updateValue(key, e.target.value)}
                      className="h-8 w-40 text-xs"
                    />
                  )}

                  <button
                    type="button"
                    onClick={() => removeKey(key)}
                    aria-label={bi(`Gỡ thông số ${label}`, `Remove ${label}`)}
                    className="rounded-sm p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="rounded-md border border-dashed border-border px-3 py-2.5 text-xs text-muted-foreground">
          {bi(
            'Chưa gắn thông số kỹ thuật nào. Chọn từ danh sách trên hoặc bấm nút "Thêm thông số gợi ý".',
            'No structured parameters yet. Pick from the dropdown above or add the suggested set.',
          )}
        </div>
      )}

      {/* Optional collapsed raw JSON editor for power users */}
      {showJson && (
        <div className="space-y-2 rounded-md border border-border bg-muted/30 p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-muted-foreground">
              {bi('JSON đồng bộ hai chiều (dành cho kỹ thuật / AI)', 'Two-way synced raw JSON (advanced)')}
            </span>
            <Button type="button" size="xs" variant="outline" onClick={applyJsonDraft}>
              {bi('Áp dụng JSON', 'Apply JSON')}
            </Button>
          </div>
          {jsonError && <div className="text-[11px] text-destructive">{jsonError}</div>}
          <textarea
            rows={4}
            value={jsonDraft}
            onChange={(e) => setJsonDraft(e.target.value)}
            className="w-full rounded-sm border border-input bg-card px-2.5 py-2 font-mono text-[11px] text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>
      )}
    </div>
  );
}

import { Plus, Tag, X } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';

interface DefectTagInputProps {
  value: string[];
  suggestedTags: string[];
  customTags?: string[];
  onChange: (next: string[]) => void;
  compact?: boolean;
}

const TAG_LABELS_VI: Record<string, string> = {
  clean_surface: 'Bề mặt đẹp',
  stringing: 'Kéo tơ',
  warping: 'Cong vênh',
  bed_detachment: 'Bung đế',
  layer_shift: 'Lệch lớp',
  z_banding: 'Sọc Z',
  overhang_sag: 'Xệ gầm',
  seam_pitting: 'Rỗ seam',
  under_extrusion: 'Thiếu nhựa',
  over_extrusion: 'Dư nhựa',
  elephant_foot: 'Chân voi',
  ringing_ghosting: 'Rung bóng ma',
  top_pillowing: 'Phồng mặt trên',
  support_scarring: 'Sẹo support',
  spaghetti: 'Rối sợi',
  color_bleed: 'Lem màu',
  joint_fit_issue: 'Lỗi khớp ghép',
  ams_feed_issue: 'Lỗi cấp AMS',
};

export function formatDefectTagLabel(tag: string, lang: 'vi' | 'en'): string {
  if (lang === 'vi' && TAG_LABELS_VI[tag]) return TAG_LABELS_VI[tag];
  return tag.replace(/_/g, ' ');
}

export function DefectTagInput({
  value,
  suggestedTags,
  customTags = [],
  onChange,
  compact = false,
}: DefectTagInputProps) {
  const { bi, lang } = useI18n();
  const [draft, setDraft] = useState('');

  const normalize = (raw: string) => raw.trim().toLowerCase().replace(/\s+/g, '_').slice(0, 64);

  const toggleTag = (tag: string) => {
    const clean = normalize(tag);
    if (!clean) return;
    if (value.includes(clean)) {
      onChange(value.filter((t) => t !== clean));
    } else {
      onChange([...value, clean]);
    }
  };

  const commitDraft = () => {
    const parts = draft
      .split(/[,;\n]/)
      .map(normalize)
      .filter(Boolean);
    if (parts.length === 0) return;
    const next = Array.from(new Set([...value, ...parts]));
    onChange(next);
    setDraft('');
  };

  const quickPool = Array.from(new Set([...suggestedTags, ...customTags.slice(0, 8)]));

  return (
    <div className="space-y-2">
      {/* Selected tags */}
      {value.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {value.map((tag) => (
            <span
              key={tag}
              className="inline-flex items-center gap-1 rounded-sm border border-primary/40 bg-primary/15 px-2 py-0.5 text-xs font-medium text-foreground"
            >
              <Tag className="h-3 w-3 text-primary" aria-hidden="true" />
              <span>{formatDefectTagLabel(tag, lang)}</span>
              <button
                type="button"
                onClick={() => toggleTag(tag)}
                aria-label={`Remove tag ${tag}`}
                className="ml-0.5 rounded-sm p-0.5 text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      )}

      {/* Free-form tag input */}
      <div className="flex items-center gap-1.5">
        <Input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commitDraft();
            }
          }}
          placeholder={bi(
            'Gõ tag tự do (vd: nhua_am, vo_mong, toc_do_cao) rồi nhấn Enter...',
            'Type custom tag (e.g. wet_filament, thin_wall) and press Enter...',
          )}
          className="h-8 text-xs"
        />
        <Button type="button" size="sm" variant="secondary" onClick={commitDraft} disabled={!draft.trim()}>
          <Plus className="h-3.5 w-3.5" />
          {bi('Thêm', 'Add')}
        </Button>
      </div>

      {/* Suggested clickable chips */}
      <div className="flex flex-wrap gap-1">
        {quickPool.slice(0, compact ? 10 : 22).map((tag) => {
          const active = value.includes(tag);
          return (
            <button
              key={tag}
              type="button"
              onClick={() => toggleTag(tag)}
              className={cn(
                'rounded-sm border px-2 py-0.5 text-[11px] transition-colors cursor-pointer',
                active
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border bg-muted/60 text-muted-foreground hover:border-foreground/30 hover:text-foreground',
              )}
            >
              {formatDefectTagLabel(tag, lang)}
            </button>
          );
        })}
      </div>
    </div>
  );
}

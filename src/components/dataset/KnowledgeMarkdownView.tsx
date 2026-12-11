import { AlertTriangle, ChevronDown, ChevronRight, Code2, Info, ShieldAlert } from 'lucide-react';
import { Fragment, useMemo, useState } from 'react';
import { useI18n } from '@/lib/i18n';
import {
  type InlineToken,
  type MarkdownBlock,
  parseInlineTokens,
  parseMarkdownBlocks,
  stripRawEmojis,
} from '@/lib/markdown-blocks';
import { cn } from '@/lib/utils';

function InlineRun({ text }: { text: string }) {
  const tokens: InlineToken[] = parseInlineTokens(text);
  return (
    <>
      {tokens.map((tok) => {
        if (tok.type === 'code') {
          return (
            <code
              key={tok.id}
              className="rounded-sm border border-border/70 bg-muted px-1.5 py-0.5 font-mono text-[11.5px] text-foreground tabular-nums"
            >
              {tok.value}
            </code>
          );
        }
        if (tok.type === 'bold') {
          return (
            <strong key={tok.id} className="font-semibold text-foreground">
              {tok.value}
            </strong>
          );
        }
        if (tok.type === 'italic') {
          return (
            <em key={tok.id} className="italic text-muted-foreground">
              {tok.value}
            </em>
          );
        }
        if (tok.type === 'link') {
          return (
            <a
              key={tok.id}
              href={tok.href}
              target="_blank"
              rel="noreferrer"
              className="font-medium text-primary underline underline-offset-2 hover:opacity-85"
            >
              {tok.label}
            </a>
          );
        }
        return <Fragment key={tok.id}>{tok.value}</Fragment>;
      })}
    </>
  );
}

function renderCellText(cell: string) {
  if (cell.startsWith('[OK]')) {
    return (
      <span className="inline-flex items-center gap-1.5">
        <span className="inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-success" aria-hidden="true" />
        <InlineRun text={cell.replace(/^\[OK\]\s*/, '')} />
      </span>
    );
  }
  if (cell.startsWith('[Cấm]')) {
    return (
      <span className="inline-flex items-center gap-1.5 text-destructive">
        <span className="inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-destructive" aria-hidden="true" />
        <InlineRun text={cell.replace(/^\[Cấm\]\s*/, '')} />
      </span>
    );
  }
  return <InlineRun text={cell} />;
}

interface KnowledgeMarkdownViewProps {
  content: string;
  className?: string;
}

/**
 * Renders structured Markdown knowledge documents into crisp, human-readable industrial typography
 * (headings, hairline tables, semantic callouts, lists) with zero raw Markdown syntax or emojis.
 */
export function KnowledgeMarkdownView({ content, className }: KnowledgeMarkdownViewProps) {
  const blocks: MarkdownBlock[] = useMemo(() => parseMarkdownBlocks(content), [content]);

  return (
    <div className={cn('space-y-3.5 text-[13px] leading-relaxed text-foreground/90', className)}>
      {blocks.map((block) => {
        if (block.type === 'heading') {
          return block.level === 2 ? (
            <h3
              key={block.id}
              className="border-b border-border pb-1.5 pt-2 text-[13.5px] font-semibold tracking-tight text-foreground first:pt-0"
            >
              <InlineRun text={block.text} />
            </h3>
          ) : (
            <h4 key={block.id} className="pt-1 text-[13px] font-semibold text-foreground">
              <InlineRun text={block.text} />
            </h4>
          );
        }

        if (block.type === 'callout') {
          const isDanger = block.tone === 'danger';
          const isWarn = block.tone === 'warning';
          const Icon = isDanger ? ShieldAlert : isWarn ? AlertTriangle : Info;
          return (
            <div
              key={block.id}
              className={cn(
                'flex items-start gap-2.5 rounded-sm border-l-2 px-3.5 py-2.5 text-xs leading-relaxed',
                isDanger
                  ? 'border-l-destructive bg-destructive/8 text-foreground'
                  : isWarn
                    ? 'border-l-warning bg-warning/10 text-foreground'
                    : 'border-l-primary bg-muted/60 text-foreground/90',
              )}
            >
              <Icon
                className={cn(
                  'mt-0.5 h-4 w-4 shrink-0',
                  isDanger ? 'text-destructive' : isWarn ? 'text-warning' : 'text-primary',
                )}
                aria-hidden="true"
              />
              <div className="min-w-0 flex-1">
                <InlineRun text={block.text} />
              </div>
            </div>
          );
        }

        if (block.type === 'table') {
          return (
            <div key={block.id} className="overflow-x-auto rounded-sm border border-border">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-border bg-muted/70">
                    {block.headers.map((h) => (
                      <th
                        key={h.id}
                        className="whitespace-nowrap px-3 py-2 text-[11px] font-semibold text-muted-foreground"
                      >
                        <InlineRun text={h.text} />
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {block.rows.map((row) => (
                    <tr key={row.id} className="hover:bg-accent/35">
                      {row.cells.map((cell, ci) => (
                        <td
                          key={cell.id}
                          className={cn(
                            'px-3 py-2 align-top text-xs leading-snug tabular-nums',
                            ci === 0 ? 'font-medium text-foreground whitespace-nowrap' : 'text-foreground/90',
                          )}
                        >
                          {renderCellText(cell.text)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }

        if (block.type === 'list') {
          const Tag = block.ordered ? 'ol' : 'ul';
          return (
            <Tag
              key={block.id}
              className={cn(
                'space-y-1.5 pl-5',
                block.ordered
                  ? 'list-decimal marker:font-mono marker:text-xs marker:text-muted-foreground'
                  : 'list-disc marker:text-muted-foreground/70',
              )}
            >
              {block.items.map((item) => (
                <li key={item.id} className="pl-1 leading-relaxed">
                  {renderCellText(item.text)}
                </li>
              ))}
            </Tag>
          );
        }

        return (
          <p key={block.id} className="leading-relaxed">
            <InlineRun text={block.text} />
          </p>
        );
      })}
    </div>
  );
}

const PARAM_LABELS_VI: Record<string, string> = {
  nozzle_temperature: 'Nhiệt đầu phun',
  nozzle_temperature_initial_layer: 'Nhiệt đầu phun lớp đầu',
  hot_plate_temp: 'Nhiệt bàn in',
  drying_temp_c: 'Nhiệt sấy nhựa',
  drying_hours: 'Thời gian sấy',
  hdt_temp_c: 'Nhiệt biến dạng (HDT)',
  fan_min_speed: 'Quạt làm mát (Min)',
  fan_max_speed: 'Quạt làm mát (Max)',
  additional_cooling_fan_speed: 'Quạt phụ (Aux Fan)',
  close_fan_the_first_x_layers: 'Tắt quạt các lớp đầu',
  slow_down_layer_time: 'Thời gian tối thiểu/lớp',
  slow_down_min_speed: 'Tốc độ tối thiểu lớp nhỏ',
  overhang_fan_speed: 'Quạt làm mát Overhang/Bridge',
  overhang_fan_threshold: 'Ngưỡng bật quạt Overhang',
  filament_max_volumetric_speed: 'Lưu lượng tối đa',
  filament_flow_ratio: 'Hệ số đùn nhựa (Flow)',
  filament_retraction_length: 'Rút nhựa theo vật liệu',
  retraction_length: 'Quãng rút nhựa',
  retraction_speed: 'Tốc độ rút nhựa',
  z_hop: 'Nhấc trục Z (Z-hop)',
  pressure_advance: 'Hệ số Pressure Advance (PA)',
  initial_layer_flow_ratio: 'Hệ số đùn lớp đáy',
  top_surface_flow_ratio: 'Hệ số đùn mặt đỉnh',
  bridge_flow: 'Hệ số đùn cầu nối',
  outer_wall_speed: 'Tốc độ vỏ ngoài',
  inner_wall_speed: 'Tốc độ vỏ trong',
  sparse_infill_speed: 'Tốc độ ruột (Infill)',
  default_acceleration: 'Gia tốc in chuẩn',
  outer_wall_acceleration: 'Gia tốc vỏ ngoài',
  overhang_1_4_speed: 'Tốc độ Overhang 10–25%',
  overhang_2_4_speed: 'Tốc độ Overhang 25–50%',
  overhang_3_4_speed: 'Tốc độ Overhang 50–75%',
  initial_layer_speed: 'Tốc độ lớp đầu tiên',
  initial_layer_infill_speed: 'Tốc độ ruột lớp đầu',
  bridge_speed: 'Tốc độ cầu nối (Bridge)',
  top_surface_speed: 'Tốc độ mặt đỉnh',
  support_speed: 'Tốc độ in Support',
  wall_loops: 'Số lớp vỏ (Walls)',
  wall_generator: 'Thuật toán tạo tường',
  wall_sequence: 'Thứ tự in lớp vỏ',
  top_shell_layers: 'Số lớp đỉnh (Top shells)',
  bottom_shell_layers: 'Số lớp đáy (Bottom shells)',
  top_surface_pattern: 'Kiểu vân mặt đỉnh',
  bottom_surface_pattern: 'Kiểu vân mặt đáy',
  internal_solid_infill_pattern: 'Kiểu vân lớp đặc bên trong',
  infill_direction: 'Góc hướng ruột (Infill angle)',
  sparse_infill_density: 'Mật độ ruột (Infill)',
  sparse_infill_pattern: 'Kiểu ruột (Infill pattern)',
  fill_multiline: 'Gộp đa đường ruột (Fill multiline)',
  outer_wall_line_width: 'Bề rộng nét vỏ ngoài',
  inner_wall_line_width: 'Bề rộng nét vỏ trong',
  top_surface_line_width: 'Bề rộng nét mặt đỉnh',
  brim_type: 'Kiểu viền Brim',
  brim_width: 'Bề rộng viền Brim',
  brim_object_gap: 'Khe hở Brim – mẫu',
  elefant_foot_compensation: 'Bù chân voi',
  xy_contour_compensation: 'Bù biên dạng ngoài XY',
  xy_hole_compensation: 'Bù kích thước lỗ XY',
  slice_gap_closing_radius: 'Bán kính đóng khe (Gap Closing)',
  use_beam_interlocking: 'Khóa cơ học đa vật liệu (Beam Interlocking)',
  interlocking_beam_width: 'Bề rộng thanh khóa Interlocking',
  interlocking_beam_layer: 'Số lớp thanh khóa Interlocking',
  interlocking_direction: 'Góc thanh khóa Interlocking',
  seam_position: 'Vị trí đường nối Seam',
  seam_gap: 'Khoảng hở Seam',
  scarf_seam_type: 'Kiểu vuốt Seam (Scarf)',
  scarf_length: 'Chiều dài vuốt Scarf Seam',
  only_one_wall_top: 'Chỉ 1 tường ở mặt đỉnh',
  interface_shells: 'Lớp vỏ giao diện (Interface shells)',
  adaptive_layer_height: 'Chiều cao lớp biến thiên',
  enable_z_layer_anti_aliasing: 'Khử răng cưa trục Z (Z-AA)',
  zaa_slice_plane_offset: 'Độ lệch mặt cắt Z-AA',
  ironing_type: 'Chế độ là phẳng (Ironing)',
  ironing_pattern: 'Kiểu đường là phẳng',
  ironing_speed: 'Tốc độ là phẳng (Ironing)',
  ironing_flow: 'Lưu lượng là phẳng (Ironing)',
  ironing_spacing: 'Bước dòng là phẳng',
  fuzzy_skin: 'Vân nhám Fuzzy Skin',
  fuzzy_skin_point_distance: 'Khoảng cách điểm Fuzzy Skin',
  fuzzy_skin_thickness: 'Độ dày vân Fuzzy Skin',
  print_sequence: 'Thứ tự in bàn nhiều mẫu',
  prime_tower_no_sparse_layers: 'Tháp mồi bỏ lớp rỗng',
  cut_connector_tolerance: 'Khe hở khớp cắt Cut [C]',
  layer_height: 'Độ dày lớp',
  support_type: 'Kiểu Support',
  support_style: 'Kiểu nhánh Support',
  support_threshold_angle: 'Góc ngưỡng Support',
  support_top_z_distance: 'Khoảng Z đỉnh Support',
  support_interface_top_layers: 'Số lớp tiếp xúc Support',
  support_interface_spacing: 'Khoảng cách tiếp xúc Support',
  support_object_xy_distance: 'Khoảng cách XY Support',
  support_object_first_layer_gap: 'Khe hở chân Support lớp 1',
  support_interface_filament: 'Nhựa lớp tiếp xúc Support',
  bridge_counterbore_holes: 'Cầu nối lỗ bậc ốc (Counterbore)',
  nozzle_type: 'Loại đầu phun',
  nozzle_diameter: 'Cỡ đầu phun',
  auxiliary_fan: 'Có quạt phụ Aux',
  support_chamber_temp_control: 'Sưởi buồng chủ động',
  activate_air_filtration: 'Lọc khí & hút mùi',
  curr_bed_type: 'Loại tấm bàn nhiệt',
  timelapse_type: 'Chế độ quay Timelapse',
  heat_set_hole_offset: 'Độ thu lỗ ren đồng (OD offset)',
  heat_set_iron_temp_c: 'Nhiệt mỏ hàn đóng ren đồng',
};

const MAT_SUFFIX_RE = /^(.+)_(pla|petg|abs|asa|tpu)$/i;

function formatParamKey(key: string, lang: 'vi' | 'en'): string {
  if (lang === 'vi') {
    if (PARAM_LABELS_VI[key]) return PARAM_LABELS_VI[key];
    const m = MAT_SUFFIX_RE.exec(key);
    if (m && PARAM_LABELS_VI[m[1]]) {
      return `${PARAM_LABELS_VI[m[1]]} (${m[2].toUpperCase()})`;
    }
  }
  return key.replace(/_/g, ' ');
}

function formatParamValue(key: string, value: unknown): string {
  if (typeof value === 'boolean') return value ? 'Bật (Có)' : 'Tắt (Không)';
  if (typeof value === 'number') {
    if (key.includes('temp')) return `${value} °C`;
    if (key.includes('drying_hours')) return `${value} h`;
    if (key.includes('threshold_angle') || key === 'infill_direction' || key === 'interlocking_direction') {
      return `${value}°`;
    }
    if (key.includes('fan') && (key.includes('speed') || key.includes('threshold'))) return `${value}%`;
    if (key === 'ironing_flow' || key === 'sparse_infill_density' || key === 'seam_gap') return `${value}%`;
    if (key.includes('accel')) return `${value.toLocaleString()} mm/s²`;
    if (key.includes('volumetric')) return `${value} mm³/s`;
    if (key.includes('speed')) return `${value} mm/s`;
    if (key.includes('layer_time')) return `${value} s`;
    if (
      key.includes('distance') ||
      key.includes('length') ||
      key.includes('z_hop') ||
      key.includes('width') ||
      key.includes('height') ||
      key.includes('spacing') ||
      key.includes('compensation') ||
      key.includes('gap') ||
      key.includes('offset') ||
      key.includes('tolerance') ||
      key.includes('thickness') ||
      key.includes('radius')
    ) {
      return `${value} mm`;
    }
    return String(value);
  }
  if (typeof value === 'string') return stripRawEmojis(value);
  if (Array.isArray(value)) return value.map((v) => stripRawEmojis(String(v))).join(', ');
  if (value && typeof value === 'object') {
    return Object.entries(value as Record<string, unknown>)
      .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : String(v)}`)
      .join(' · ');
  }
  return String(value ?? '');
}

interface ParameterSpecTableProps {
  data: Record<string, unknown> | null | undefined;
  title?: string;
  compact?: boolean;
}

/**
 * Displays structured slicer parameters as a crisp human-readable key-value table
 * with optional collapsed raw JSON view for AI Agent / developer inspection.
 */
export function ParameterSpecTable({ data, title, compact = false }: ParameterSpecTableProps) {
  const { bi, lang } = useI18n();
  const [showJson, setShowJson] = useState(false);

  if (!data || Object.keys(data).length === 0) return null;

  const machineScope = typeof data._machineScope === 'string' ? stripRawEmojis(data._machineScope) : null;
  const warningText = typeof data._warning === 'string' ? stripRawEmojis(data._warning) : null;

  const entries = Object.entries(data).filter(
    ([k, v]) => !k.startsWith('_') && v !== null && v !== undefined && v !== '',
  );

  return (
    <div className="space-y-2.5 border-t border-border pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          {title ?? bi('Thông số kỹ thuật áp dụng', 'Applied Technical Parameters')}
        </span>
        <button
          type="button"
          onClick={() => setShowJson((v) => !v)}
          className="inline-flex items-center gap-1 rounded-sm px-2 py-0.5 text-[11px] font-medium text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {showJson ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
          <Code2 className="h-3 w-3" />
          <span>{showJson ? bi('Ẩn JSON gốc', 'Hide JSON') : bi('JSON cho AI', 'Raw JSON')}</span>
        </button>
      </div>

      {machineScope && (
        <div className="text-[11px] text-muted-foreground">
          <span className="font-medium text-foreground/80">{bi('Phạm vi:', 'Scope:')}</span>{' '}
          <span className="font-mono">{machineScope}</span>
        </div>
      )}

      {warningText && (
        <div className="flex items-start gap-2 rounded-sm border-l-2 border-l-warning bg-warning/10 px-3 py-2 text-xs text-foreground">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" aria-hidden="true" />
          <span>{warningText}</span>
        </div>
      )}

      {entries.length > 0 && (
        <div
          className={cn(
            'grid divide-y divide-border/70 rounded-sm border border-border bg-muted/25',
            compact ? 'grid-cols-1' : 'sm:grid-cols-2 sm:divide-y-0',
          )}
        >
          {entries.map(([k, v]) => (
            <div
              key={k}
              className="flex items-baseline justify-between gap-3 border-b border-border/60 px-3 py-2 text-xs last:border-b-0 sm:odd:border-r"
            >
              <span className="text-muted-foreground" title={k}>
                {formatParamKey(k, lang)}
              </span>
              <span className="text-right font-mono text-[11.5px] font-medium text-foreground tabular-nums">
                {formatParamValue(k, v)}
              </span>
            </div>
          ))}
        </div>
      )}

      {showJson && (
        <pre className="max-h-64 overflow-auto rounded-sm border border-border bg-muted p-3 font-mono text-[11px] leading-relaxed text-foreground">
          {JSON.stringify(data, null, 2)}
        </pre>
      )}
    </div>
  );
}

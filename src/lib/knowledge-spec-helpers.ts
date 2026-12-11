import type {
  DatasetSampleDetail,
  KnowledgeDraftSeed,
  KnowledgeEntryRecord,
  KnowledgeParamSpec,
  KnowledgeSchemaResponse,
  KnowledgeTemplateId,
} from '@/types';

export const FALLBACK_KNOWLEDGE_SCHEMA: KnowledgeSchemaResponse = {
  specVersion: '1.0',
  trustLevels: [
    {
      value: 'unverified',
      labelVi: 'Chờ duyệt (Nháp)',
      labelEn: 'Pending Review',
      engineEffectVi: 'Chưa dùng trong bộ chẩn đoán G-code. Chờ chủ xưởng kiểm tra & duyệt.',
      engineEffectEn: 'Inactive in G-code analyzer until reviewed and approved.',
    },
    {
      value: 'community',
      labelVi: 'Tham khảo',
      labelEn: 'Community',
      engineEffectVi: 'Hiển thị gợi ý đọc thêm & cho AI tra cứu, KHÔNG tự sửa thông số in.',
      engineEffectEn: 'Read-only reference and AI context; never overrides parameters.',
    },
    {
      value: 'factory_verified',
      labelVi: 'Chuẩn xưởng',
      labelEn: 'Factory Verified',
      engineEffectVi: 'Kích hoạt Tầng 1–2: phát cảnh báo phần cứng & đề xuất patch an toàn.',
      engineEffectEn: 'Active in Tier 1–2: triggers hardware alerts & safe parameter patches.',
    },
  ],
  templates: [
    {
      id: 'quick_note',
      defaultEntryType: 'tip_advice',
      labelVi: 'Ghi chú / Video nhanh',
      labelEn: 'Quick Note / Video',
      descriptionVi: 'Lưu nhanh mẹo thực chiến, link YouTube/FB hoặc video quay lỗi — chỉ cần 2–3 trường.',
      descriptionEn: 'Fast capture for field tips, video links, or recordings with minimal fields.',
      recommendedParams: [],
      showHardwareFlags: false,
      showParamsBuilder: false,
      showDefectTags: true,
      markdownSkeletonVi: '## Điểm chính\n- \n\n## Áp dụng tại xưởng\n- ',
      markdownSkeletonEn: '## Key Takeaways\n- \n\n## Shop Application\n- ',
    },
    {
      id: 'filament_spec',
      defaultEntryType: 'community_preset',
      labelVi: 'Công thức nhựa',
      labelEn: 'Filament Spec',
      descriptionVi: 'Bảng thông số hãng nhựa: nhiệt, quạt, lưu lượng tối đa, sấy & cờ an toàn.',
      descriptionEn: 'Filament datasheet profile: temps, fans, volumetric cap, drying & safety flags.',
      recommendedParams: [
        'nozzle_temperature',
        'hot_plate_temp',
        'fan_min_speed',
        'fan_max_speed',
        'filament_max_volumetric_speed',
        'drying_temp_c',
        'drying_hours',
      ],
      showHardwareFlags: true,
      showParamsBuilder: true,
      showDefectTags: true,
      markdownSkeletonVi:
        '## Bảng thông số chuẩn (vòi 0.4 mm)\n| Dòng nhựa | Đầu phun | Bàn nhiệt | Quạt | Sấy nhựa |\n| --- | --- | --- | --- | --- |\n| Tiêu chuẩn | 205–220°C | 55–60°C | 100% (tắt lớp 1) | 50°C · 4–6h |\n\n## Lưu ý thực tế\n- ',
      markdownSkeletonEn:
        '## Recommended Settings (0.4 mm nozzle)\n| Variant | Nozzle | Bed | Fan | Drying |\n| --- | --- | --- | --- | --- |\n| Standard | 205–220°C | 55–60°C | 100% (off L1) | 50°C · 4–6h |\n\n## Notes\n- ',
    },
    {
      id: 'machine_profile',
      defaultEntryType: 'community_preset',
      labelVi: 'Hồ sơ & Giới hạn máy',
      labelEn: 'Machine Profile',
      descriptionVi: 'Đặc tính phần cứng dòng máy: vòi zin, buồng kín, quạt phụ, vật liệu cấm.',
      descriptionEn: 'Hardware limits, stock nozzle, enclosure/Aux fan, and forbidden materials.',
      recommendedParams: [
        'nozzle_type',
        'auxiliary_fan',
        'support_chamber_temp_control',
        'activate_air_filtration',
        'default_acceleration',
        'outer_wall_speed',
      ],
      showHardwareFlags: true,
      showParamsBuilder: true,
      showDefectTags: false,
      markdownSkeletonVi:
        '## Đặc tính phần cứng chính\n- Kiểu khung / Buồng in: \n- Đầu phun zin: \n- Quạt phụ & Lọc khí: \n\n## Quy tắc an toàn\n> CẢNH BÁO: ',
      markdownSkeletonEn:
        '## Hardware Specifications\n- Frame / Enclosure: \n- Stock Nozzle: \n- Aux Fan & Filtration: \n\n## Safety Rules\n> WARNING: ',
    },
    {
      id: 'troubleshooting',
      defaultEntryType: 'troubleshooting',
      labelVi: 'Xử lý lỗi & Quy trình',
      labelEn: 'Troubleshooting',
      descriptionVi: 'Playbook trị lỗi in (kéo tơ, sẹo support, sọc Z…) kèm thông số khắc phục.',
      descriptionEn: 'Defect playbook (stringing, support scarring, Z-banding…) with parameter fixes.',
      recommendedParams: [
        'outer_wall_speed',
        'retraction_length',
        'support_top_z_distance',
        'brim_width',
        'wall_loops',
      ],
      showHardwareFlags: false,
      showParamsBuilder: true,
      showDefectTags: true,
      markdownSkeletonVi:
        '## 1. Dấu hiệu nhận biết\n- \n\n## 2. Nguyên nhân chính\n- \n\n## 3. Các bước xử lý\n1. \n2. ',
      markdownSkeletonEn: '## 1. Symptoms\n- \n\n## 2. Root Causes\n- \n\n## 3. Step-by-Step Fixes\n1. \n2. ',
    },
  ],
  brands: [
    { slug: 'bambu', label: 'Bambu Lab' },
    { slug: 'elegoo', label: 'Elegoo' },
    { slug: 'anycubic', label: 'Anycubic' },
  ],
  models: [
    {
      slug: 'a1',
      brand: 'bambu',
      label: 'Bambu A1',
      enclosed: false,
      hasAuxFan: false,
      heatedChamber: false,
      stockNozzle: 'stainless_steel',
    },
    {
      slug: 'a1-mini',
      brand: 'bambu',
      label: 'Bambu A1 mini',
      enclosed: false,
      hasAuxFan: false,
      heatedChamber: false,
      stockNozzle: 'stainless_steel',
    },
    {
      slug: 'p1p',
      brand: 'bambu',
      label: 'Bambu P1P',
      enclosed: false,
      hasAuxFan: false,
      heatedChamber: false,
      stockNozzle: 'stainless_steel',
    },
    {
      slug: 'p1s',
      brand: 'bambu',
      label: 'Bambu P1S',
      enclosed: true,
      hasAuxFan: true,
      heatedChamber: false,
      stockNozzle: 'stainless_steel',
    },
    {
      slug: 'x1c',
      brand: 'bambu',
      label: 'Bambu X1C',
      enclosed: true,
      hasAuxFan: true,
      heatedChamber: false,
      stockNozzle: 'hardened_steel',
    },
    {
      slug: 'x1e',
      brand: 'bambu',
      label: 'Bambu X1E',
      enclosed: true,
      hasAuxFan: true,
      heatedChamber: true,
      stockNozzle: 'hardened_steel',
    },
    {
      slug: 'h2s',
      brand: 'bambu',
      label: 'Bambu H2S',
      enclosed: true,
      hasAuxFan: true,
      heatedChamber: true,
      stockNozzle: 'hardened_steel',
    },
    {
      slug: 'h2d',
      brand: 'bambu',
      label: 'Bambu H2D',
      enclosed: true,
      hasAuxFan: true,
      heatedChamber: true,
      stockNozzle: 'hardened_steel',
    },
    {
      slug: 'cc1',
      brand: 'elegoo',
      label: 'Elegoo CC1',
      enclosed: true,
      hasAuxFan: true,
      heatedChamber: false,
      stockNozzle: 'hardened_steel',
    },
    {
      slug: 'cc2',
      brand: 'elegoo',
      label: 'Elegoo CC2',
      enclosed: true,
      hasAuxFan: true,
      heatedChamber: false,
      stockNozzle: 'hardened_steel',
    },
    {
      slug: 'kobra-x',
      brand: 'anycubic',
      label: 'Anycubic Kobra X',
      enclosed: false,
      hasAuxFan: false,
      heatedChamber: false,
      stockNozzle: 'hardened_steel',
    },
  ],
  materials: [
    { code: 'PLA', family: 'PLA', label: 'PLA', abrasive: false, enclosedOnly: false, forbidAms: false },
    { code: 'PLA+', family: 'PLA', label: 'PLA+', abrasive: false, enclosedOnly: false, forbidAms: false },
    {
      code: 'PLA MATTE',
      family: 'PLA',
      label: 'PLA Matte',
      abrasive: false,
      enclosedOnly: false,
      forbidAms: false,
    },
    {
      code: 'PLA SILK',
      family: 'PLA',
      label: 'PLA Silk',
      abrasive: false,
      enclosedOnly: false,
      forbidAms: false,
    },
    { code: 'PLA-CF', family: 'PLA', label: 'PLA-CF', abrasive: true, enclosedOnly: false, forbidAms: false },
    {
      code: 'PLA-GLOW',
      family: 'PLA',
      label: 'PLA Glow',
      abrasive: true,
      enclosedOnly: false,
      forbidAms: false,
    },
    { code: 'PETG', family: 'PETG', label: 'PETG', abrasive: false, enclosedOnly: false, forbidAms: false },
    {
      code: 'PETG-CF',
      family: 'PETG',
      label: 'PETG-CF',
      abrasive: true,
      enclosedOnly: false,
      forbidAms: false,
    },
    { code: 'ABS', family: 'ABS', label: 'ABS', abrasive: false, enclosedOnly: true, forbidAms: false },
    { code: 'ASA', family: 'ASA', label: 'ASA', abrasive: false, enclosedOnly: true, forbidAms: false },
    { code: 'TPU', family: 'TPU', label: 'TPU', abrasive: false, enclosedOnly: false, forbidAms: true },
    {
      code: 'TPU 95A',
      family: 'TPU',
      label: 'TPU 95A',
      abrasive: false,
      enclosedOnly: false,
      forbidAms: true,
    },
    { code: 'PA-CF', family: 'PA', label: 'PA-CF', abrasive: true, enclosedOnly: true, forbidAms: false },
    { code: 'PC', family: 'PC', label: 'PC', abrasive: false, enclosedOnly: true, forbidAms: false },
  ],
  parameters: [
    {
      key: 'nozzle_temperature',
      scope: 'filament',
      group: 'temperature',
      labelVi: 'Nhiệt đầu phun',
      labelEn: 'Nozzle temp',
      unit: '°C',
      valueType: 'number',
      engineActive: true,
      min: 170,
      max: 350,
      step: 5,
    },
    {
      key: 'hot_plate_temp',
      scope: 'filament',
      group: 'temperature',
      labelVi: 'Nhiệt bàn in',
      labelEn: 'Bed temp',
      unit: '°C',
      valueType: 'number',
      engineActive: true,
      min: 0,
      max: 120,
      step: 5,
    },
    {
      key: 'drying_temp_c',
      scope: 'filament',
      group: 'temperature',
      labelVi: 'Nhiệt sấy nhựa',
      labelEn: 'Drying temp',
      unit: '°C',
      valueType: 'number',
      engineActive: false,
      min: 35,
      max: 100,
      step: 5,
    },
    {
      key: 'drying_hours',
      scope: 'filament',
      group: 'temperature',
      labelVi: 'Thời gian sấy',
      labelEn: 'Drying hours',
      unit: 'h',
      valueType: 'number',
      engineActive: false,
      min: 1,
      max: 24,
      step: 1,
    },
    {
      key: 'fan_min_speed',
      scope: 'filament',
      group: 'cooling',
      labelVi: 'Quạt làm mát (Min)',
      labelEn: 'Min fan',
      unit: '%',
      valueType: 'number',
      engineActive: true,
      min: 0,
      max: 100,
      step: 5,
    },
    {
      key: 'fan_max_speed',
      scope: 'filament',
      group: 'cooling',
      labelVi: 'Quạt làm mát (Max)',
      labelEn: 'Max fan',
      unit: '%',
      valueType: 'number',
      engineActive: true,
      min: 0,
      max: 100,
      step: 5,
    },
    {
      key: 'filament_max_volumetric_speed',
      scope: 'filament',
      group: 'extrusion',
      labelVi: 'Lưu lượng tối đa',
      labelEn: 'Max volumetric speed',
      unit: 'mm³/s',
      valueType: 'number',
      engineActive: true,
      min: 1,
      max: 35,
      step: 0.5,
    },
    {
      key: 'retraction_length',
      scope: 'machine',
      group: 'extrusion',
      labelVi: 'Quãng rút nhựa',
      labelEn: 'Retraction length',
      unit: 'mm',
      valueType: 'number',
      engineActive: true,
      min: 0,
      max: 5,
      step: 0.1,
    },
    {
      key: 'outer_wall_speed',
      scope: 'process',
      group: 'speed',
      labelVi: 'Tốc độ vỏ ngoài',
      labelEn: 'Outer wall speed',
      unit: 'mm/s',
      valueType: 'number',
      engineActive: true,
      min: 20,
      max: 300,
      step: 10,
    },
    {
      key: 'wall_loops',
      scope: 'process',
      group: 'quality',
      labelVi: 'Số lớp vỏ',
      labelEn: 'Wall loops',
      valueType: 'number',
      engineActive: true,
      min: 1,
      max: 12,
      step: 1,
    },
    {
      key: 'brim_width',
      scope: 'process',
      group: 'quality',
      labelVi: 'Bề rộng Brim',
      labelEn: 'Brim width',
      unit: 'mm',
      valueType: 'number',
      engineActive: true,
      min: 0,
      max: 20,
      step: 1,
    },
    {
      key: 'support_top_z_distance',
      scope: 'process',
      group: 'support',
      labelVi: 'Khoảng Z đỉnh Support',
      labelEn: 'Support Top Z',
      unit: 'mm',
      valueType: 'number',
      engineActive: true,
      min: 0.1,
      max: 0.4,
      step: 0.02,
    },
  ],
  suggestedDefectTags: [
    'clean_surface',
    'stringing',
    'warping',
    'bed_detachment',
    'layer_shift',
    'z_banding',
    'overhang_sag',
    'seam_pitting',
    'under_extrusion',
    'over_extrusion',
    'elephant_foot',
    'support_scarring',
  ],
  examples: {
    markdown: `---
template: filament_spec
kicker: CAILAB PETG
title: Thông số in CAILAB PETG tiêu chuẩn 0.4mm
summary: Vòi 235°C, bàn 75°C, quạt 30–60%, sấy 60–65°C trong 6–8h.
author: CAILAB Datasheet
brands: [bambu, elegoo, anycubic]
models: [a1, cc1, kobra-x]
materials: [PETG]
tags: [stringing]
params:
  nozzle_temperature: 235
  hot_plate_temp: 75
  fan_min_speed: 30
  fan_max_speed: 60
---
## Bảng thông số khuyến nghị
- Nhiệt đầu phun: \`235°C\`
- Nhiệt bàn in: \`75°C\``,
    json: { specVersion: '1.0', entries: [] },
  },
};

export function inferEntryTemplate(entry: KnowledgeEntryRecord): KnowledgeTemplateId {
  if (entry.template) return entry.template;
  const metaT = entry.parameterPatch?._template;
  if (
    metaT === 'filament_spec' ||
    metaT === 'machine_profile' ||
    metaT === 'troubleshooting' ||
    metaT === 'quick_note'
  ) {
    return metaT;
  }
  if (entry.entryType === 'troubleshooting') return 'troubleshooting';
  if (entry.entryType === 'video_guide' || entry.entryType === 'tip_advice') return 'quick_note';
  const patch = entry.parameterPatch ?? {};
  if (
    typeof patch.nozzle_type === 'string' ||
    typeof patch.auxiliary_fan === 'boolean' ||
    Array.isArray(patch._forbiddenMaterials)
  ) {
    return 'machine_profile';
  }
  return 'filament_spec';
}

export function extractUserParams(
  patch: Record<string, unknown> | null | undefined,
): Record<string, string | number | boolean> {
  if (!patch) return {};
  const out: Record<string, string | number | boolean> = {};
  for (const [k, v] of Object.entries(patch)) {
    if (k.startsWith('_')) continue;
    if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
      out[k] = v;
    }
  }
  return out;
}

export function defaultValueForParam(param: KnowledgeParamSpec): string | number | boolean {
  if (param.valueType === 'boolean') return true;
  if (param.valueType === 'string') return param.options?.[0] ?? '';
  if (param.key === 'nozzle_temperature') return 210;
  if (param.key === 'hot_plate_temp') return 60;
  if (param.key === 'drying_temp_c') return 50;
  if (param.key === 'drying_hours') return 6;
  if (param.key === 'fan_min_speed') return 60;
  if (param.key === 'fan_max_speed') return 80;
  if (param.key === 'filament_max_volumetric_speed') return 15;
  if (param.key === 'filament_flow_ratio') return 0.98;
  if (param.key === 'retraction_length' || param.key === 'filament_retraction_length') return 0.8;
  if (param.key === 'retraction_speed') return 30;
  if (param.key === 'outer_wall_speed') return 120;
  if (param.key === 'wall_loops') return 3;
  if (param.key === 'brim_width') return 5;
  if (param.key === 'support_top_z_distance') return 0.24;
  return param.min ?? 0;
}

/**
 * Generates a copy-pasteable prompt containing live Knowledge Spec v1 vocabulary
 * so the operator can hand PDFs, datasheet screenshots, or videos to ANY AI assistant.
 */
export function buildAiIngestionPrompt(schema: KnowledgeSchemaResponse, lang: 'vi' | 'en'): string {
  const modelsList = schema.models
    .map((m) => `${m.slug}${m.enclosed ? ' (buồng kín)' : ' (khung hở)'}`)
    .join(', ');
  const matsList = schema.materials.map((m) => m.code).join(', ');
  const paramKeys = schema.parameters
    .filter(
      (p) =>
        p.engineActive || ['drying_temp_c', 'drying_hours', 'nozzle_type', 'auxiliary_fan'].includes(p.key),
    )
    .map((p) => `${p.key}${p.unit ? ` (${p.unit})` : ''}`)
    .join(', ');

  if (lang === 'en') {
    return `Extract 3D printing knowledge from the attached PDF / image / video into PrintFarm Knowledge Spec v${schema.specVersion} (Markdown with YAML Frontmatter, separated by === if multiple entries; or submit via tool propose_knowledge_entry).

Rules:
1. Choose template: filament_spec | machine_profile | troubleshooting | quick_note
2. Use ONLY canonical brands: ${schema.brands.map((b) => b.slug).join(', ')}
3. Use ONLY canonical models: ${modelsList}
4. Use ONLY canonical materials: ${matsList}
5. Safety rule: NEVER assign ABS/ASA/PC/PA-CF filament specs to open-frame printers (a1, a1-mini, p1p, kobra-x).
6. Use canonical param keys under params:: ${paramKeys}
7. Do NOT use raw emojis. Keep Markdown structured with ## headings, bullet points, or | tables |.
8. Always leave trust: unverified (human operator approves after review).

Format example:
${schema.examples.markdown}`;
  }

  return `Hãy trích xuất và chuẩn hóa kiến thức in 3D từ tài liệu PDF / ảnh bảng nhựa / video tôi đính kèm sang chuẩn PrintFarm Knowledge Spec v${schema.specVersion} (Markdown có YAML Frontmatter; nếu tách nhiều bài thì ngăn bằng dòng ===; hoặc gọi thẳng tool propose_knowledge_entry nếu có kết nối API).

Quy tắc bắt buộc:
1. Chọn đúng template: filament_spec | machine_profile | troubleshooting | quick_note
2. Chỉ dùng hãng chuẩn: ${schema.brands.map((b) => b.slug).join(', ')}
3. Chỉ dùng mã dòng máy chuẩn: ${modelsList}
4. Chỉ dùng mã vật liệu chuẩn: ${matsList}
5. Quy tắc an toàn: KHÔNG gắn công thức ABS/ASA/PC/PA-CF cho máy khung hở (a1, a1-mini, p1p, kobra-x). Nếu nhựa mài mòn (PLA-CF, PETG-CF, PLA-GLOW) đặt requiresHardenedNozzle: true. Nếu TPU đặt forbidAms: true.
6. Chỉ dùng các khóa thông số chuẩn trong mục params:: ${paramKeys}
7. Không dùng emoji thô; viết Markdown gọn gàng bằng ##, gạch đầu dòng hoặc bảng | ... |.
8. Luôn để trust: unverified để tôi kiểm tra & duyệt trên web.

Mẫu chuẩn:
${schema.examples.markdown}`;
}

export function exportEntryToSpecMarkdown(entry: KnowledgeEntryRecord): string {
  const template = inferEntryTemplate(entry);
  const userParams = extractUserParams(entry.parameterPatch);
  const lines: string[] = ['---'];
  lines.push(`template: ${template}`);
  lines.push(`title: "${entry.title.replace(/"/g, '\\"')}"`);
  if (entry.summary) lines.push(`summary: "${entry.summary.replace(/"/g, '\\"')}"`);
  if (entry.authorCredit) lines.push(`author: "${entry.authorCredit.replace(/"/g, '\\"')}"`);
  if (entry.sourceUrl) lines.push(`sourceUrl: "${entry.sourceUrl}"`);
  if (entry.appliesToBrands.length > 0) lines.push(`brands: [${entry.appliesToBrands.join(', ')}]`);
  if (entry.appliesToModels.length > 0) lines.push(`models: [${entry.appliesToModels.join(', ')}]`);
  if (entry.appliesToMaterials.length > 0) {
    lines.push(`materials: [${entry.appliesToMaterials.join(', ')}]`);
  }
  if (entry.defectTags.length > 0) lines.push(`tags: [${entry.defectTags.join(', ')}]`);
  lines.push(`trust: ${entry.trustLevel}`);

  const hf = entry.hardwareFlags;
  if (hf?.requiresEnclosure) lines.push('requiresEnclosure: true');
  if (hf?.requiresHardenedNozzle) lines.push('requiresHardenedNozzle: true');
  if (hf?.forbidAms) lines.push('forbidAms: true');
  if (hf?.forbiddenMaterials && hf.forbiddenMaterials.length > 0) {
    lines.push(`forbiddenMaterials: [${hf.forbiddenMaterials.join(', ')}]`);
  }
  if (hf?.warning) lines.push(`warning: "${hf.warning.replace(/"/g, '\\"')}"`);

  const paramEntries = Object.entries(userParams);
  if (paramEntries.length > 0) {
    lines.push('params:');
    for (const [k, v] of paramEntries) {
      lines.push(`  ${k}: ${typeof v === 'string' ? `"${v.replace(/"/g, '\\"')}"` : String(v)}`);
    }
  }
  lines.push('---', '', entry.content.trim());
  return lines.join('\n');
}

export function buildKnowledgeSeedFromSample(sample: DatasetSampleDetail): KnowledgeDraftSeed {
  const allTags = Array.from(new Set(sample.annotations.flatMap((a) => a.defectTags)));
  const isTroubleshooting = sample.outcome !== 'pass' || allTags.some((t) => t !== 'clean_surface');
  const template: KnowledgeTemplateId = isTroubleshooting ? 'troubleshooting' : 'filament_spec';

  const params: Record<string, unknown> = {};
  if (sample.nozzleTempC) params.nozzle_temperature = sample.nozzleTempC;
  if (sample.bedTempC) params.hot_plate_temp = sample.bedTempC;
  if (sample.outerWallSpeedMmS) params.outer_wall_speed = sample.outerWallSpeedMmS;
  if (sample.layerHeightMm) params.layer_height = sample.layerHeightMm;

  const notesSections: string[] = [];
  if (sample.humanAnnotations.length > 0) {
    notesSections.push('## Ghi nhận QC thực tế');
    for (const a of sample.humanAnnotations.slice(0, 3)) {
      notesSections.push(`- **Nhận xét:** ${a.observations}`);
      if (a.suspectedCauses) notesSections.push(`- **Nguyên nhân:** ${a.suspectedCauses}`);
      if (a.recommendedChanges) notesSections.push(`- **Khắc phục:** ${a.recommendedChanges}`);
    }
  }
  if (sample.aiAnnotations.length > 0) {
    notesSections.push('## Nhận định AI Vision đã đối chiếu');
    for (const a of sample.aiAnnotations.slice(0, 2)) {
      notesSections.push(`- ${a.observations}`);
      if (a.recommendedChanges) notesSections.push(`- **Đề xuất:** ${a.recommendedChanges}`);
    }
  }
  if (notesSections.length === 0) {
    notesSections.push(`## Cấu hình thực tế từ mẫu ${sample.title}`, '- Ghi bổ sung kết luận sau khi QC.');
  }

  return {
    template,
    kicker: `${sample.printerBrand.toUpperCase()} ${sample.printerModel.toUpperCase()}`,
    title: `${sample.materialCode} — ${sample.title}`,
    summary:
      sample.humanAnnotations[0]?.observations.slice(0, 180) ||
      `Đúc kết từ mẫu QC ${sample.outcome === 'pass' ? 'Đạt' : 'Thực tế'} trên ${sample.printerBrand.toUpperCase()} ${sample.printerModel.toUpperCase()}.`,
    content: notesSections.join('\n'),
    authorCredit: `QC Xưởng · Mẫu ${sample.id.slice(-6)}`,
    sourceKind: 'qc_sample',
    sourceRef: sample.id,
    appliesToBrands: sample.printerBrand ? [sample.printerBrand.toLowerCase()] : [],
    appliesToModels: sample.printerModel ? [sample.printerModel.toLowerCase()] : [],
    appliesToMaterials: sample.materialCode ? [sample.materialCode.toUpperCase()] : [],
    defectTags: allTags,
    parameterPatch: params,
    trustLevel: 'unverified',
  };
}

import { describe, expect, it } from 'vitest';
import type { DatasetSampleDetail, KnowledgeEntryRecord } from '@/types';
import {
  buildAiIngestionPrompt,
  buildKnowledgeSeedFromSample,
  exportEntryToSpecMarkdown,
  FALLBACK_KNOWLEDGE_SCHEMA,
  inferEntryTemplate,
} from './knowledge-spec-helpers';

describe('knowledge-spec-helpers', () => {
  it('generates a Vietnamese AI ingestion prompt containing canonical models, materials, and safety rules', () => {
    const prompt = buildAiIngestionPrompt(FALLBACK_KNOWLEDGE_SCHEMA, 'vi');
    expect(prompt).toContain('Knowledge Spec v1.0');
    expect(prompt).toContain('propose_knowledge_entry');
    expect(prompt).toContain('kobra-x');
    expect(prompt).toContain('PLA-GLOW');
    expect(prompt).toContain('trust: unverified');
  });

  it('exports a knowledge entry to Spec v1 Markdown Frontmatter cleanly without internal underscore keys', () => {
    const entry: KnowledgeEntryRecord = {
      id: 'kb1',
      entryType: 'community_preset',
      template: 'filament_spec',
      title: '[CAILAB TPU 95A] Thông số chuẩn 0.4mm',
      summary: 'Lưu lượng tối đa 3.6 mm³/s, cấm nạp AMS.',
      content: '## Lưu ý\n- Chỉ nạp cuộn ngoài.',
      sourceUrl: null,
      authorCredit: 'CAILAB',
      hasMedia: false,
      mediaUrl: null,
      mediaFilename: null,
      mediaMimeType: null,
      mediaSizeBytes: null,
      appliesToBrands: ['bambu'],
      appliesToModels: ['a1'],
      appliesToMaterials: ['TPU 95A'],
      defectTags: ['stringing'],
      parameterPatch: {
        _specVersion: '1.0',
        _template: 'filament_spec',
        _forbidAms: true,
        filament_max_volumetric_speed: 3.6,
        nozzle_temperature: 220,
      },
      hardwareFlags: {
        requiresEnclosure: false,
        requiresHardenedNozzle: false,
        forbidAms: true,
        forbiddenMaterials: [],
        warning: null,
        machineScope: null,
      },
      trustLevel: 'factory_verified',
      createdAt: '2026-12-05T00:00:00.000Z',
      updatedAt: '2026-12-05T00:00:00.000Z',
    };

    const md = exportEntryToSpecMarkdown(entry);
    expect(md).toContain('template: filament_spec');
    expect(md).toContain('forbidAms: true');
    expect(md).toContain('filament_max_volumetric_speed: 3.6');
    expect(md).not.toContain('_specVersion');
    expect(md).toContain('## Lưu ý');
  });

  it('builds a structured troubleshooting draft seed from a reviewed QC sample', () => {
    const sample: DatasetSampleDetail = {
      id: 'sample_abc123',
      title: 'Bishop v5 test',
      sourceType: 'system_sliced',
      status: 'reviewed',
      outcome: 'minor_issues',
      printerId: 'p1',
      printerName: 'Kobra X',
      printerBrand: 'anycubic',
      printerModel: 'kobra-x',
      nozzleMm: 0.4,
      materialCode: 'PLA',
      filamentBrand: 'RMERME',
      bedType: 'Textured PEI Plate',
      layerHeightMm: 0.2,
      nozzleTempC: 205,
      bedTempC: 60,
      outerWallSpeedMmS: 120,
      estimatedSec: 5400,
      filamentGrams: 32,
      analyzerScore: 82,
      gcodeFilename: 'bishop.gcode',
      hasGcode: true,
      gcodeSha256: 'abc',
      effectiveConfig: null,
      featureVector: null,
      telemetrySummary: null,
      media: [],
      annotations: [
        {
          id: 'a1',
          sampleId: 'sample_abc123',
          authorType: 'qc',
          authorName: 'Admin',
          defectTags: ['support_scarring'],
          observations: 'Sẹo nhẹ ở gầm tay tượng',
          suspectedCauses: 'Top Z sát quá',
          recommendedChanges: 'Tăng support_top_z_distance lên 0.24mm',
          suggestedPatches: [],
          modelName: null,
          promptVersion: null,
          confidence: null,
          humanVerification: 'agreed',
          verifiedNote: null,
          createdAt: '2026-12-05T00:00:00.000Z',
          updatedAt: '2026-12-05T00:00:00.000Z',
        },
      ],
      humanAnnotations: [
        {
          id: 'a1',
          sampleId: 'sample_abc123',
          authorType: 'qc',
          authorName: 'Admin',
          defectTags: ['support_scarring'],
          observations: 'Sẹo nhẹ ở gầm tay tượng',
          suspectedCauses: 'Top Z sát quá',
          recommendedChanges: 'Tăng support_top_z_distance lên 0.24mm',
          suggestedPatches: [],
          modelName: null,
          promptVersion: null,
          confidence: null,
          humanVerification: 'agreed',
          verifiedNote: null,
          createdAt: '2026-12-05T00:00:00.000Z',
          updatedAt: '2026-12-05T00:00:00.000Z',
        },
      ],
      aiAnnotations: [],
      reviewedAt: '2026-12-05T00:00:00.000Z',
      discardedAt: null,
      createdAt: '2026-12-05T00:00:00.000Z',
      updatedAt: '2026-12-05T00:00:00.000Z',
    };

    const seed = buildKnowledgeSeedFromSample(sample);
    expect(seed.template).toBe('troubleshooting');
    expect(seed.appliesToBrands).toEqual(['anycubic']);
    expect(seed.appliesToModels).toEqual(['kobra-x']);
    expect(seed.appliesToMaterials).toEqual(['PLA']);
    expect(seed.defectTags).toEqual(['support_scarring']);
    expect(seed.parameterPatch.nozzle_temperature).toBe(205);
    expect(seed.trustLevel).toBe('unverified');
    expect(
      inferEntryTemplate({ ...sample, entryType: 'troubleshooting' } as unknown as KnowledgeEntryRecord),
    ).toBe('troubleshooting');
  });
});

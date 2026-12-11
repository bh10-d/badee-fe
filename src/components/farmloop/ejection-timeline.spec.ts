import { describe, expect, it } from 'vitest';
import type {
  FarmLoopModelGeometry,
  FarmLoopSettings,
  PrinterEjectionKinematics,
  SimulatedSweepSegment,
} from '@/types';
import { buildEjectionTimeline, sampleSimulationFrame } from './ejection-timeline';

const MOCK_KINEMATICS: PrinterEjectionKinematics = {
  brand: 'anycubic',
  model: 'kobra-x',
  arch: 'i3',
  enclosed: false,
  firmwareDialect: 'anycubic',
  buildVolumeMm: { x: 260, y: 260, z: 260 },
  travelLimitsMm: { minX: -25, maxX: 270, minY: -15, maxY: 270, minZ: -2, maxZ: 265 },
  safeSweepBoxMm: { minX: 10, maxX: 250, minY: 2, maxY: 256 },
  keepOutZonesMm: [{ id: 'left', label: 'Left Wiper', minX: -25, maxX: 18, minY: -15, maxY: 45 }],
  toolheadPusherWidthMm: 36,
  toolheadBackClearanceMm: 28,
  approachClearanceZMm: 25,
  cameraParkPosMm: { x: 130, y: 239, zOffsetMm: 35 },
  supportsLiftMode: false,
  supportsAuxFan: false,
  supportsCaseFan: false,
  stage1MaxPartHeightMm: null,
  thermalLimits: { maxNozzleTemp: 300, maxBedTemp: 110 },
};

const MOCK_GEOMETRY: FarmLoopModelGeometry = {
  minX: 103,
  maxX: 157,
  minY: 94,
  maxY: 165,
  minZ: 0.2,
  maxZ: 97.3,
  widthMm: 53.4,
  depthMm: 70.9,
  heightMm: 97.3,
  footprintAreaMm2: 3786,
  firstLayerZ: 0.2,
  layerCount: 810,
  maxNozzleTemp: 215,
  maxBedTemp: 60,
  estimatedSec: 13860,
  filamentGrams: 36.16,
  filamentMeters: 12.1,
  hasBrimOrRaft: true,
  hasSupport: false,
  previewSegments: [[103, 94, 157, 165]],
  zProfileSlices: [
    { zMin: 0, zMax: 20, minX: 103, maxX: 157, minY: 94, maxY: 165 },
    { zMin: 20, zMax: 97.3, minX: 112, maxX: 148, minY: 105, maxY: 155 },
  ],
};

const MOCK_SETTINGS: FarmLoopSettings = {
  stage: 'push_only',
  detachmentMode: 'push',
  materialCode: 'PLA',
  cooldownType: 'temperature',
  cooldownTargetTempC: 30,
  cooldownDurationSec: 240,
  naturalCooldownMin: 0,
  cooldownFansOff: false,
  cooldownPlateLift: false,
  pushHeightMm: 25,
  sweepConfig: {
    pushes: [{ xPositions: [130], heightMm: 25, speed: 'medium', startY: 193, endY: 2 }],
    clearings: 1,
    pushAccelMmS2: 800,
    approachClearanceZMm: 25,
  },
  bedTempOverrideC: null,
  zOffsetMm: 0,
  bottomSurfaceFlow: 0.97,
  triggerCalibrationMm: 0,
  rehomeXYAfterEject: true,
};

const MOCK_PATHS: SimulatedSweepSegment[] = [
  {
    laneIndex: 0,
    passType: 'approach',
    x1: 130,
    y1: 193,
    z1: 122.3,
    x2: 130,
    y2: 193,
    z2: 122.3,
    feedrateMmMin: 9000,
  },
  {
    laneIndex: 0,
    passType: 'descend',
    x1: 130,
    y1: 193,
    z1: 122.3,
    x2: 130,
    y2: 193,
    z2: 25,
    feedrateMmMin: 1200,
  },
  { laneIndex: 0, passType: 'push', x1: 130, y1: 193, z1: 25, x2: 130, y2: 2, z2: 25, feedrateMmMin: 1500 },
  {
    laneIndex: 0,
    passType: 'retract_lift',
    x1: 130,
    y1: 2,
    z1: 25,
    x2: 130,
    y2: 10,
    z2: 122.3,
    feedrateMmMin: 3000,
  },
  {
    laneIndex: 1,
    passType: 'approach',
    x1: 130,
    y1: 256,
    z1: 122.3,
    x2: 130,
    y2: 256,
    z2: 122.3,
    feedrateMmMin: 9000,
  },
  {
    laneIndex: 1,
    passType: 'descend',
    x1: 130,
    y1: 256,
    z1: 122.3,
    x2: 130,
    y2: 256,
    z2: 25,
    feedrateMmMin: 1200,
  },
  {
    laneIndex: 1,
    passType: 'clearing',
    x1: 130,
    y1: 256,
    z1: 25,
    x2: 130,
    y2: 2,
    z2: 25,
    feedrateMmMin: 1800,
  },
  {
    laneIndex: 1,
    passType: 'retract_lift',
    x1: 130,
    y1: 2,
    z1: 25,
    x2: 130,
    y2: 10,
    z2: 122.3,
    feedrateMmMin: 3000,
  },
];

describe('FarmLoop 6-Phase Ejection Timeline Engine', () => {
  it('orders all 6 phases cleanly from cooldown through camera_park', () => {
    const timeline = buildEjectionTimeline(MOCK_KINEMATICS, MOCK_GEOMETRY, MOCK_SETTINGS, MOCK_PATHS, true);
    expect(timeline.steps[0].phase).toBe('cooldown');
    expect(timeline.steps[timeline.steps.length - 1].phase).toBe('camera_park');
    expect(timeline.milestones.map((m) => m.phase)).toEqual([
      'cooldown',
      'lift_clear',
      'approach_rear',
      'descend_behind',
      'push_eject',
      'camera_park',
    ]);
  });

  it('interpolates thermal cooldown before push and yields zero NaN across 50 sampled points', () => {
    const timeline = buildEjectionTimeline(MOCK_KINEMATICS, MOCK_GEOMETRY, MOCK_SETTINGS, MOCK_PATHS, true);

    const startFrame = sampleSimulationFrame(timeline, 0);
    expect(startFrame.bedTempC).toBe(60);
    expect(startFrame.nozzleTempC).toBe(215);
    expect(startFrame.fanActive).toBe(true);
    expect(startFrame.part.contacted).toBe(false);

    for (let i = 0; i <= 50; i++) {
      const f = sampleSimulationFrame(timeline, i / 50);
      expect(Number.isFinite(f.toolhead.x)).toBe(true);
      expect(Number.isFinite(f.toolhead.y)).toBe(true);
      expect(Number.isFinite(f.toolhead.z)).toBe(true);
      expect(Number.isFinite(f.part.offsetY)).toBe(true);
      expect(Number.isFinite(f.part.dropZ)).toBe(true);
      expect(Number.isFinite(f.part.tiltRad)).toBe(true);
    }

    const pushMilestone = timeline.milestones.find((m) => m.phase === 'push_eject')!;
    const duringPush = sampleSimulationFrame(timeline, pushMilestone.startProgress + 0.01);
    expect(duringPush.bedTempC).toBe(30);
    expect(duringPush.nozzleTempC).toBeLessThanOrEqual(45);
    expect(duringPush.fanActive).toBe(false);
  });

  it('couples part forward slide and front-lip chute drop during push_eject and keeps part ejected afterward', () => {
    const timeline = buildEjectionTimeline(MOCK_KINEMATICS, MOCK_GEOMETRY, MOCK_SETTINGS, MOCK_PATHS, true);
    const pushMilestone = timeline.milestones.find((m) => m.phase === 'push_eject')!;

    const midPush = sampleSimulationFrame(
      timeline,
      (pushMilestone.startProgress + pushMilestone.endProgress) * 0.5,
    );
    expect(midPush.part.contacted).toBe(true);
    expect(midPush.part.offsetY).toBeLessThan(0);

    const endPush = sampleSimulationFrame(timeline, pushMilestone.endProgress);
    expect(endPush.part.ejected).toBe(true);
    expect(endPush.part.dropZ).toBeLessThan(-10);
    expect(endPush.part.tiltRad).toBeGreaterThan(0.2);

    const finalPark = sampleSimulationFrame(timeline, 1);
    expect(finalPark.phase).toBe('camera_park');
    expect(finalPark.part.ejected).toBe(true);
  });
});

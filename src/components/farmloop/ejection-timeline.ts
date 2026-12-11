import type {
  FarmLoopModelGeometry,
  FarmLoopSettings,
  PrinterEjectionKinematics,
  SimulatedSweepSegment,
} from '@/types';

export type SimPhaseId =
  | 'cooldown'
  | 'lift_clear'
  | 'approach_rear'
  | 'descend_behind'
  | 'push_eject'
  | 'retract_lift'
  | 'clearing'
  | 'camera_park';

export interface TimelinePoint3D {
  x: number;
  y: number;
  z: number;
}

export interface TimelineStep {
  id: string;
  phase: SimPhaseId;
  startTime: number;
  endTime: number;
  duration: number;
  from: TimelinePoint3D;
  to: TimelinePoint3D;
  laneIndex: number;
  isClearing: boolean;
  feedrateMmS: number;
  accelMmS2: number;
  gcodeHint: string;
  titleVi: string;
  titleEn: string;
  explainVi: string;
  explainEn: string;
}

export interface PhaseMilestone {
  id: string;
  phase: SimPhaseId;
  stepNumber: number;
  labelVi: string;
  labelEn: string;
  startProgress: number;
  endProgress: number;
}

export interface EjectionTimeline {
  steps: TimelineStep[];
  totalDuration: number;
  milestones: PhaseMilestone[];
  startNozzleTempC: number;
  startBedTempC: number;
  targetCooldownTempC: number;
  modelMinY: number;
  modelMaxY: number;
  modelMaxZ: number;
  pushZ: number;
  safeClearZ: number;
  fansEnabledDuringCooldown: boolean;
}

export interface SimPartState {
  offsetY: number;
  dropZ: number;
  tiltRad: number;
  contacted: boolean;
  ejected: boolean;
}

export interface SimFrameState {
  time: number;
  totalDuration: number;
  progress: number;
  phase: SimPhaseId;
  stepIndex: number;
  step: TimelineStep;
  toolhead: TimelinePoint3D;
  part: SimPartState;
  bedTempC: number;
  nozzleTempC: number;
  fanActive: boolean;
  activeLaneIndex: number;
  totalPushLanes: number;
}

const PUSHER_FRONT_OFFSET_MM = 8;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function smoothstep(t: number): number {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function fmt(v: number): string {
  return Number(v.toFixed(1)).toString();
}

interface GroupedLane {
  laneIndex: number;
  x: number;
  startY: number;
  endY: number;
  retractY: number;
  pushZ: number;
  safeClearZ: number;
  feedrateMmMin: number;
  isClearing: boolean;
}

function groupSimulatedLanes(
  kinematics: PrinterEjectionKinematics,
  geometry: FarmLoopModelGeometry | null,
  settings: FarmLoopSettings,
  simulatedPaths: readonly SimulatedSweepSegment[],
  includeClearings: boolean,
): GroupedLane[] {
  const byLane = new Map<number, SimulatedSweepSegment[]>();
  for (const seg of simulatedPaths) {
    const arr = byLane.get(seg.laneIndex) ?? [];
    arr.push(seg);
    byLane.set(seg.laneIndex, arr);
  }

  const lanes: GroupedLane[] = [];
  const sortedKeys = Array.from(byLane.keys()).sort((a, b) => a - b);

  for (const laneIdx of sortedKeys) {
    const segs = byLane.get(laneIdx) ?? [];
    const pushSeg = segs.find((s) => s.passType === 'push' || s.passType === 'clearing');
    if (!pushSeg) continue;
    const isClearing = pushSeg.passType === 'clearing';
    if (isClearing && !includeClearings) continue;

    const approachSeg = segs.find((s) => s.passType === 'approach');
    const retractSeg = segs.find((s) => s.passType === 'retract_lift');

    lanes.push({
      laneIndex: laneIdx,
      x: pushSeg.x1,
      startY: pushSeg.y1,
      endY: pushSeg.y2,
      retractY: retractSeg?.y2 ?? Math.min(kinematics.safeSweepBoxMm.maxY, pushSeg.y2 + 8),
      pushZ: pushSeg.z1,
      safeClearZ: approachSeg?.z1 ?? retractSeg?.z2 ?? Math.max(pushSeg.z1 + 20, 40),
      feedrateMmMin: pushSeg.feedrateMmMin || 1500,
      isClearing,
    });
  }

  if (lanes.length === 0) {
    const bx = kinematics.buildVolumeMm.x;
    const by = kinematics.buildVolumeMm.y;
    const modelMaxY = geometry?.maxY ?? by * 0.62;
    const modelMaxZ = geometry?.maxZ ?? 24;
    const pushZ = Math.max(2, settings.pushHeightMm);
    const safeClearZ = Math.min(
      kinematics.travelLimitsMm.maxZ - 2,
      Math.max(modelMaxZ + settings.sweepConfig.approachClearanceZMm, pushZ + 20),
    );
    const startY = Math.min(kinematics.safeSweepBoxMm.maxY, modelMaxY + kinematics.toolheadBackClearanceMm);
    const endY = kinematics.safeSweepBoxMm.minY;
    const firstPass = settings.sweepConfig.pushes[0];
    const xs = firstPass?.xPositions?.length ? firstPass.xPositions : [bx / 2];

    xs.forEach((laneX, idx) => {
      lanes.push({
        laneIndex: idx,
        x: laneX,
        startY,
        endY,
        retractY: Math.min(kinematics.safeSweepBoxMm.maxY, endY + 8),
        pushZ,
        safeClearZ,
        feedrateMmMin: 1500,
        isClearing: false,
      });
    });
  }

  return lanes;
}

/**
 * Builds a deterministic 6-phase continuous kinematic timeline representing how the printhead
 * cools down, clears the part vertically, travels behind it, descends into empty space,
 * pushes the part gently off the front PEI edge, and parks for camera inspection.
 */
export function buildEjectionTimeline(
  kinematics: PrinterEjectionKinematics,
  geometry: FarmLoopModelGeometry | null,
  settings: FarmLoopSettings,
  simulatedPaths: readonly SimulatedSweepSegment[],
  includeClearings = true,
): EjectionTimeline {
  const bx = kinematics.buildVolumeMm.x;
  const by = kinematics.buildVolumeMm.y;
  const modelMinY = geometry?.minY ?? Math.round(by * 0.35);
  const modelMaxY = geometry?.maxY ?? Math.round(by * 0.65);
  const modelMaxZ = geometry?.maxZ ?? Math.max(18, settings.pushHeightMm + 10);
  const modelCenterX = geometry ? (geometry.minX + geometry.maxX) / 2 : bx / 2;

  const lanes = groupSimulatedLanes(kinematics, geometry, settings, simulatedPaths, includeClearings);
  const primaryPushZ = lanes[0]?.pushZ ?? Math.max(2, settings.pushHeightMm);
  const primarySafeClearZ =
    lanes[0]?.safeClearZ ??
    Math.min(
      kinematics.travelLimitsMm.maxZ - 2,
      Math.max(modelMaxZ + settings.sweepConfig.approachClearanceZMm, primaryPushZ + 20),
    );

  const startNozzleTempC =
    geometry?.maxNozzleTemp && geometry.maxNozzleTemp > 0 ? geometry.maxNozzleTemp : 210;
  const startBedTempC =
    settings.bedTempOverrideC && settings.bedTempOverrideC > 0
      ? settings.bedTempOverrideC
      : geometry?.maxBedTemp && geometry.maxBedTemp > 0
        ? geometry.maxBedTemp
        : 60;
  const targetCooldownTempC = settings.cooldownType === 'temperature' ? settings.cooldownTargetTempC : 30;

  const steps: TimelineStep[] = [];
  let cursor = 0;

  const pushStep = (spec: Omit<TimelineStep, 'startTime' | 'endTime'>) => {
    const startTime = cursor;
    const endTime = cursor + spec.duration;
    cursor = endTime;
    steps.push({ ...spec, startTime, endTime });
  };

  // Phase 1: Cooldown
  const finishZ = Math.min(kinematics.travelLimitsMm.maxZ - 2, modelMaxZ + 6);
  const cooldownPos: TimelinePoint3D = { x: modelCenterX, y: modelMaxY, z: finishZ };
  const cooldownCode =
    kinematics.firmwareDialect === 'elegoo_klipper'
      ? `M104 S0 ; TEMPERATURE_WAIT heater_bed <= ${targetCooldownTempC}°C`
      : kinematics.firmwareDialect === 'bambu'
        ? `M104 S0 ; M190 S${targetCooldownTempC} ; M400 S240`
        : `M104 S0 ; M190 R${targetCooldownTempC}`;

  pushStep({
    id: 'cooldown',
    phase: 'cooldown',
    duration: 2.2,
    from: cooldownPos,
    to: cooldownPos,
    laneIndex: 0,
    isClearing: false,
    feedrateMmS: 0,
    accelMmS2: 0,
    gcodeHint: cooldownCode,
    titleVi: '1. Tắt nhiệt & Làm nguội bàn',
    titleEn: '1. Cold Nozzle & Bed Cooldown',
    explainVi: `Tắt đầu phun về nguội (<65°C) và chờ bàn PEI hạ xuống ${targetCooldownTempC}°C để nhựa tự co, giảm lực bám.`,
    explainEn: `Turns hotend off (<65°C) and cools PEI plate to ${targetCooldownTempC}°C so print adhesion releases naturally.`,
  });

  let curPos = { ...cooldownPos };

  for (let i = 0; i < lanes.length; i++) {
    const lane = lanes[i];
    const speedMmS = Math.round((lane.feedrateMmMin / 60) * 10) / 10;
    const pushDuration = lane.feedrateMmMin <= 1000 ? 1.65 : lane.feedrateMmMin >= 2200 ? 0.95 : 1.25;

    // Phase 2: Lift straight up above model before any XY travel
    const liftedPos: TimelinePoint3D = { x: curPos.x, y: curPos.y, z: lane.safeClearZ };
    pushStep({
      id: `lift-${lane.laneIndex}`,
      phase: 'lift_clear',
      duration: 0.65,
      from: curPos,
      to: liftedPos,
      laneIndex: lane.laneIndex,
      isClearing: lane.isClearing,
      feedrateMmS: 50,
      accelMmS2: 5000,
      gcodeHint: `G0 Z${fmt(lane.safeClearZ)} F3000`,
      titleVi: lane.isClearing
        ? `Lượt dọn #${lane.laneIndex} · Nâng lên trần an toàn`
        : '2. Nâng thẳng lên trần an toàn',
      titleEn: lane.isClearing
        ? `Clearing #${lane.laneIndex} · Lift to Safe Clear Z`
        : '2. Lift to Safe Clearance Z',
      explainVi: `Nhấc đầu in lên Z=${fmt(lane.safeClearZ)}mm (vượt đỉnh mẫu ${fmt(lane.safeClearZ - modelMaxZ)}mm) trước khi chạy ngang.`,
      explainEn: `Lifts toolhead to Z=${fmt(lane.safeClearZ)}mm (+${fmt(lane.safeClearZ - modelMaxZ)}mm over part) before XY travel.`,
    });
    curPos = liftedPos;

    // Phase 3: Travel at safeClearZ behind the model
    const rearPos: TimelinePoint3D = { x: lane.x, y: lane.startY, z: lane.safeClearZ };
    pushStep({
      id: `approach-${lane.laneIndex}`,
      phase: 'approach_rear',
      duration: 0.85,
      from: curPos,
      to: rearPos,
      laneIndex: lane.laneIndex,
      isClearing: lane.isClearing,
      feedrateMmS: 150,
      accelMmS2: 5000,
      gcodeHint: `G0 X${fmt(lane.x)} Y${fmt(lane.startY)} F9000`,
      titleVi: lane.isClearing
        ? `Lượt dọn · Bay ra sau ở làn X=${fmt(lane.x)}`
        : '3. Bay trên cao ra phía sau mẫu',
      titleEn: lane.isClearing ? `Clearing · Approach Rear X=${fmt(lane.x)}` : '3. Travel High Behind Part',
      explainVi: `Di chuyển tới làn X=${fmt(lane.x)}mm, Y=${fmt(lane.startY)}mm (phía sau mẫu ${fmt(Math.max(0, lane.startY - modelMaxY))}mm) mà không chạm vật in.`,
      explainEn: `Travels high above to lane X=${fmt(lane.x)}mm, Y=${fmt(lane.startY)}mm (${fmt(Math.max(0, lane.startY - modelMaxY))}mm behind model).`,
    });
    curPos = rearPos;

    // Phase 4: Descend into empty air behind the model
    const pushStartPos: TimelinePoint3D = { x: lane.x, y: lane.startY, z: lane.pushZ };
    pushStep({
      id: `descend-${lane.laneIndex}`,
      phase: 'descend_behind',
      duration: 0.8,
      from: curPos,
      to: pushStartPos,
      laneIndex: lane.laneIndex,
      isClearing: lane.isClearing,
      feedrateMmS: 20,
      accelMmS2: 2000,
      gcodeHint: `G0 Z${fmt(lane.pushZ)} F1200`,
      titleVi: '4. Hạ đầu đẩy vào khoảng trống sau mẫu',
      titleEn: '4. Descend Behind Part',
      explainVi: `Hạ chậm xuống cao độ đẩy Z=${fmt(lane.pushZ)}mm (cách mặt bàn PEI ${fmt(lane.pushZ)}mm >= 2.0mm).`,
      explainEn: `Slowly descends to Push Z=${fmt(lane.pushZ)}mm (safely ${fmt(lane.pushZ)}mm above PEI surface).`,
    });
    curPos = pushStartPos;

    // Phase 5: Gentle low-acceleration forward push / clearing sweep
    const pushEndPos: TimelinePoint3D = { x: lane.x, y: lane.endY, z: lane.pushZ };
    pushStep({
      id: `push-${lane.laneIndex}`,
      phase: lane.isClearing ? 'clearing' : 'push_eject',
      duration: pushDuration,
      from: curPos,
      to: pushEndPos,
      laneIndex: lane.laneIndex,
      isClearing: lane.isClearing,
      feedrateMmS: speedMmS,
      accelMmS2: settings.sweepConfig.pushAccelMmS2,
      gcodeHint: `M204 S${settings.sweepConfig.pushAccelMmS2} ; G1 X${fmt(lane.x)} Y${fmt(lane.endY)} F${lane.feedrateMmMin}`,
      titleVi: lane.isClearing ? 'Lượt quét dọn mặt bàn' : '5. Đẩy mẫu nhẹ về cửa trước',
      titleEn: lane.isClearing ? 'Clearing Sweep Pass' : '5. Gentle Push Toward Front Chute',
      explainVi: lane.isClearing
        ? `Quét dọn bổ sung từ sau ra trước với gia tốc êm ${settings.sweepConfig.pushAccelMmS2} mm/s².`
        : `Đệm TPU mềm áp sát thân mẫu ở Z=${fmt(lane.pushZ)}mm, đẩy êm (${speedMmS} mm/s, gia tốc ${settings.sweepConfig.pushAccelMmS2} mm/s²) trượt ra khỏi mép trước.`,
      explainEn: lane.isClearing
        ? `Additional clearing pass at gentle accel ${settings.sweepConfig.pushAccelMmS2} mm/s².`
        : `Soft TPU bumper pushes gently (${speedMmS} mm/s, accel ${settings.sweepConfig.pushAccelMmS2} mm/s²) sliding part off the front edge.`,
    });
    curPos = pushEndPos;

    // Phase 6a: Retract slightly and lift back to safeClearZ
    const retractPos: TimelinePoint3D = { x: lane.x, y: lane.retractY, z: lane.safeClearZ };
    pushStep({
      id: `retract-${lane.laneIndex}`,
      phase: 'retract_lift',
      duration: 0.7,
      from: curPos,
      to: retractPos,
      laneIndex: lane.laneIndex,
      isClearing: lane.isClearing,
      feedrateMmS: 50,
      accelMmS2: 5000,
      gcodeHint: `G0 Y${fmt(lane.retractY)} F3000 ; G0 Z${fmt(lane.safeClearZ)} F3000`,
      titleVi: '6. Lùi nhẹ & Nâng về trần an toàn',
      titleEn: '6. Retract & Lift Back Up',
      explainVi: 'Lùi +8mm và nâng đầu in lên cao trước khi đổi làn hoặc đỗ camera.',
      explainEn: 'Steps back +8mm and lifts cleanly before changing X lane or parking.',
    });
    curPos = retractPos;
  }

  // Final park for camera inspection
  const parkPos: TimelinePoint3D = {
    x: kinematics.cameraParkPosMm.x,
    y: kinematics.cameraParkPosMm.y,
    z: primarySafeClearZ,
  };
  pushStep({
    id: 'camera-park',
    phase: 'camera_park',
    duration: 0.8,
    from: curPos,
    to: parkPos,
    laneIndex: Math.max(0, lanes.length - 1),
    isClearing: false,
    feedrateMmS: 150,
    accelMmS2: 5000,
    gcodeHint: `G0 X${fmt(parkPos.x)} Y${fmt(parkPos.y)} F9000`,
    titleVi: 'Hoàn tất · Đỗ tránh góc Camera',
    titleEn: 'Done · Park Out of Camera View',
    explainVi:
      'Đỗ cụm đầu in về góc sau giữa để camera soi toàn bộ mặt bàn PEI xác nhận đã trống trước vòng tiếp theo.',
    explainEn:
      'Parks toolhead clear of the camera field of view so bed-cleanliness scan can verify an empty PEI sheet.',
  });

  const totalDuration = Math.max(0.1, cursor);

  // Build clickable 6-phase milestones from first occurrence of each core phase
  const corePhases: Array<{ phase: SimPhaseId; stepNumber: number; labelVi: string; labelEn: string }> = [
    { phase: 'cooldown', stepNumber: 1, labelVi: 'Làm nguội', labelEn: 'Cooldown' },
    { phase: 'lift_clear', stepNumber: 2, labelVi: 'Nâng an toàn', labelEn: 'Lift Clear' },
    { phase: 'approach_rear', stepNumber: 3, labelVi: 'Ra sau mẫu', labelEn: 'Approach' },
    { phase: 'descend_behind', stepNumber: 4, labelVi: 'Hạ đầu đẩy', labelEn: 'Descend' },
    { phase: 'push_eject', stepNumber: 5, labelVi: 'Đẩy mẫu rơi', labelEn: 'Push & Drop' },
    { phase: 'camera_park', stepNumber: 6, labelVi: 'Đỗ Camera', labelEn: 'Park Cam' },
  ];

  const milestones: PhaseMilestone[] = [];
  for (const cp of corePhases) {
    const match = steps.find((s) => s.phase === cp.phase);
    if (match) {
      milestones.push({
        id: cp.phase,
        ...cp,
        startProgress: match.startTime / totalDuration,
        endProgress: match.endTime / totalDuration,
      });
    }
  }

  return {
    steps,
    totalDuration,
    milestones,
    startNozzleTempC,
    startBedTempC,
    targetCooldownTempC,
    modelMinY,
    modelMaxY,
    modelMaxZ,
    pushZ: primaryPushZ,
    safeClearZ: primarySafeClearZ,
    fansEnabledDuringCooldown: !settings.cooldownFansOff,
  };
}

function computePushPartEffect(
  toolheadY: number,
  pushZ: number,
  modelMinY: number,
  modelMaxY: number,
  modelMaxZ: number,
): SimPartState {
  if (pushZ >= modelMaxZ) {
    return { offsetY: 0, dropZ: 0, tiltRad: 0, contacted: false, ejected: false };
  }
  const pusherFrontY = toolheadY - PUSHER_FRONT_OFFSET_MM;
  if (pusherFrontY > modelMaxY) {
    return { offsetY: 0, dropZ: 0, tiltRad: 0, contacted: false, ejected: false };
  }

  const offsetY = pusherFrontY - modelMaxY; // negative as part slides toward Y=0
  const modelCenterY = (modelMinY + modelMaxY) * 0.5 + offsetY;
  if (modelCenterY <= 18) {
    const dropT = clamp((18 - modelCenterY) / 30, 0, 1);
    return {
      offsetY,
      dropZ: -dropT * 48,
      tiltRad: dropT * 0.65,
      contacted: true,
      ejected: dropT > 0.35,
    };
  }
  return {
    offsetY,
    dropZ: 0,
    tiltRad: 0,
    contacted: true,
    ejected: false,
  };
}

/**
 * Evaluates the exact 3D toolhead pose, part displacement/drop physics, and temperatures
 * at normalized timeline progress `progress01 ∈ [0..1]`.
 */
export function sampleSimulationFrame(timeline: EjectionTimeline, progress01: number): SimFrameState {
  const progress = clamp(progress01, 0, 1);
  const time = progress * timeline.totalDuration;

  let stepIndex = timeline.steps.length - 1;
  for (let i = 0; i < timeline.steps.length; i++) {
    if (time <= timeline.steps[i].endTime || i === timeline.steps.length - 1) {
      stepIndex = i;
      break;
    }
  }
  const step = timeline.steps[stepIndex];
  const localRaw = step.duration > 0 ? (time - step.startTime) / step.duration : 1;
  const localT = clamp(localRaw, 0, 1);
  const easedT = step.phase === 'push_eject' || step.phase === 'clearing' ? localT : smoothstep(localT);

  const toolhead: TimelinePoint3D = {
    x: lerp(step.from.x, step.to.x, easedT),
    y: lerp(step.from.y, step.to.y, easedT),
    z: lerp(step.from.z, step.to.z, easedT),
  };

  // Accumulate maximum forward displacement across completed push steps up to stepIndex
  let part: SimPartState = {
    offsetY: 0,
    dropZ: 0,
    tiltRad: 0,
    contacted: false,
    ejected: false,
  };

  for (let i = 0; i <= stepIndex; i++) {
    const s = timeline.steps[i];
    if (s.phase !== 'push_eject') continue;
    const evalY = i < stepIndex ? s.to.y : toolhead.y;
    const candidate = computePushPartEffect(
      evalY,
      s.from.z,
      timeline.modelMinY,
      timeline.modelMaxY,
      timeline.modelMaxZ,
    );
    if (candidate.contacted && candidate.offsetY < part.offsetY) {
      part = candidate;
    } else if (candidate.ejected) {
      part = candidate;
    }
  }

  // Thermal interpolation during & after cooldown
  let bedTempC = timeline.targetCooldownTempC;
  let nozzleTempC = 42;
  let fanActive = false;

  if (step.phase === 'cooldown') {
    bedTempC = Math.round(lerp(timeline.startBedTempC, timeline.targetCooldownTempC, localT));
    nozzleTempC = Math.round(lerp(timeline.startNozzleTempC, 42, localT));
    fanActive = timeline.fansEnabledDuringCooldown;
  }

  const totalPushLanes = timeline.steps.filter((s) => s.phase === 'push_eject').length;

  return {
    time,
    totalDuration: timeline.totalDuration,
    progress,
    phase: step.phase,
    stepIndex,
    step,
    toolhead,
    part,
    bedTempC,
    nozzleTempC,
    fanActive,
    activeLaneIndex: step.laneIndex,
    totalPushLanes: Math.max(1, totalPushLanes),
  };
}

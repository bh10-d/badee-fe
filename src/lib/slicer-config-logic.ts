import type { ParamMap, ParamValue } from '@/data/slicer-schema.types';

export interface SlicerVisibilityResult {
  /** Keys hidden completely (matches C++ `toggle_line(key, false)`) */
  hidden: Set<string>;
  /** Keys shown but locked/greyed out (matches C++ `toggle_field(key, false)`) */
  disabled: Set<string>;
}

function b(vals: ParamMap, key: string, fallback = false): boolean {
  const v: ParamValue | undefined = vals[key];
  if (v === undefined || v === null) return fallback;
  if (typeof v === 'boolean') return v;
  return v === '1' || v === 1 || v === 'true';
}

function n(vals: ParamMap, key: string, fallback = 0): number {
  const v: ParamValue | undefined = vals[key];
  if (v === undefined || v === null || v === '') return fallback;
  const num = Number(String(v).replace(/%$/, ''));
  return Number.isFinite(num) ? num : fallback;
}

function s(vals: ParamMap, key: string, fallback = ''): string {
  const v: ParamValue | undefined = vals[key];
  if (v === undefined || v === null) return fallback;
  return String(v);
}

/**
 * Direct TypeScript port of `ElegooSlicer/src/slic3r/GUI/ConfigManipulation.cpp`
 * (`ConfigManipulation::toggle_print_fff_options`, lines 594-1015).
 * Evaluates all hide/show (`toggle_line`) and enable/disable (`toggle_field`)
 * dependencies across the 342 Process parameters in real time.
 */
export function evaluateProcessConfigRules(
  values: ParamMap,
  printerValues: ParamMap = {},
  isGlobalConfig = true,
): SlicerVisibilityResult {
  const hidden = new Set<string>();
  const disabled = new Set<string>();

  const toggleLine = (key: string, visible: boolean) => {
    if (!visible) hidden.add(key);
    else hidden.delete(key);
  };
  const toggleField = (key: string, enabled: boolean) => {
    if (!enabled) disabled.add(key);
    else disabled.delete(key);
  };

  // --- Perimeters, Shells, Infill, Spiral Vase ---
  const hasSpiralVase = b(values, 'spiral_mode', false);
  const havePerimeters = n(values, 'wall_loops', 2) > 0;
  const hasTopShell = n(values, 'top_shell_layers', 4) > 0;
  const hasBottomShell = n(values, 'bottom_shell_layers', 3) > 0;
  const infillDensity = n(values, 'sparse_infill_density', 15);
  const haveInfill = infillDensity > 0;
  const pattern = s(values, 'sparse_infill_pattern', 'gyroid');

  toggleField('top_surface_pattern', hasTopShell);
  toggleField('bottom_surface_pattern', hasBottomShell);
  toggleField('top_surface_density', hasTopShell);
  toggleField('bottom_surface_density', hasBottomShell);
  toggleField('top_shell_thickness', !hasSpiralVase && hasTopShell);
  toggleField('bottom_shell_thickness', !hasSpiralVase && hasBottomShell);
  toggleField('gap_infill_speed', havePerimeters);
  toggleField('sparse_infill_pattern', haveInfill);

  // --- Skirt & Draft Shield ---
  const haveSkirt = n(values, 'skirt_loops', 0) > 0;
  const draftShield = s(values, 'draft_shield', 'disabled');
  toggleField('skirt_height', haveSkirt && draftShield !== 'enabled');
  toggleLine('single_loop_draft_shield', haveSkirt);
  for (const el of [
    'skirt_type',
    'min_skirt_length',
    'skirt_distance',
    'skirt_start_angle',
    'skirt_speed',
    'draft_shield',
  ]) {
    toggleField(el, haveSkirt);
  }

  // --- Brim & Brim Ears ---
  const brimType = s(values, 'brim_type', 'no_brim');
  const haveBrim = brimType !== 'no_brim';
  const haveBrimWidth = haveBrim && brimType !== 'auto_brim' && brimType !== 'painted';
  const haveBrimEar = brimType === 'brim_ears';
  const brimWidth = n(values, 'brim_width', 5);

  toggleField('brim_object_gap', haveBrim);
  toggleField('brim_use_efc_outline', haveBrim);
  toggleField('combine_brims', haveBrim);
  toggleField('brim_width', haveBrimWidth);
  toggleField('brim_flow_ratio', haveBrim);
  toggleField('outer_wall_filament_id', havePerimeters || haveBrim);
  toggleField('inner_wall_filament_id', havePerimeters || haveBrim);
  toggleField('brim_ears_max_angle', brimWidth > 0);
  toggleField('brim_ears_detection_length', brimWidth > 0);
  toggleLine('brim_ears_max_angle', haveBrimEar);
  toggleLine('brim_ears_detection_length', haveBrimEar);

  // --- Elephant Foot Compensation ---
  toggleLine(
    'elefant_foot_compensation_layers',
    n(values, 'elefant_foot_compensation', 0) > 0 || n(values, 'elefant_foot_layers_density', 100) < 100,
  );

  // --- Support, Tree Support (Normal vs Organic), Support Ironing, Raft ---
  const haveRaft = n(values, 'raft_layers', 0) > 0;
  const enableSupport = b(values, 'enable_support', false);
  const haveSupportMaterial = enableSupport || haveRaft;
  const supportType = s(values, 'support_type', 'normal(auto)');
  const supportStyle = s(values, 'support_style', 'default');
  const isAutoSupport = supportType.includes('auto');
  const isTreeSupport = enableSupport && supportType.includes('tree');
  const isOrganicTree = isTreeSupport && (supportStyle === 'organic' || supportStyle === 'default');
  const isNormalTree = isTreeSupport && !isOrganicTree;
  const haveSupportInterface =
    n(values, 'support_interface_top_layers', 2) > 0 || n(values, 'support_interface_bottom_layers', 2) > 0;
  const haveSupportSoluble = haveSupportMaterial && n(values, 'support_top_z_distance', 0.2) === 0;

  for (const el of [
    'support_style',
    'support_base_pattern',
    'support_base_pattern_spacing',
    'support_expansion',
    'support_angle',
    'support_interface_pattern',
    'support_interface_top_layers',
    'support_interface_bottom_layers',
    'bridge_no_support',
    'max_bridge_length',
    'support_top_z_distance',
    'support_bottom_z_distance',
    'support_type',
    'support_on_build_plate_only',
    'support_critical_regions_only',
    'support_interface_not_for_body',
    'support_object_xy_distance',
    'support_object_first_layer_gap',
    'independent_support_layer_height',
  ]) {
    toggleField(el, haveSupportMaterial);
  }
  toggleField('support_threshold_angle', haveSupportMaterial && isAutoSupport);
  toggleField(
    'support_threshold_overlap',
    n(values, 'support_threshold_angle', 30) === 0 && haveSupportMaterial && isAutoSupport,
  );

  toggleLine('support_threshold_overlap', !isTreeSupport);
  for (const el of [
    'tree_support_branch_angle',
    'tree_support_branch_distance',
    'tree_support_branch_diameter',
    'tree_support_auto_brim',
    'tree_support_brim_width',
  ]) {
    toggleLine(el, isNormalTree);
  }
  for (const el of [
    'tree_support_branch_angle_organic',
    'tree_support_branch_distance_organic',
    'tree_support_branch_diameter_organic',
    'tree_support_angle_slow',
    'tree_support_tip_diameter',
    'tree_support_top_rate',
    'tree_support_branch_diameter_angle',
  ]) {
    toggleLine(el, isOrganicTree);
  }
  toggleLine('independent_support_layer_height', haveSupportMaterial && !isOrganicTree);
  toggleField('tree_support_brim_width', isTreeSupport && !b(values, 'tree_support_auto_brim', true));
  toggleLine('max_bridge_length', isTreeSupport);
  toggleLine('bridge_no_support', !isTreeSupport);
  toggleLine('support_critical_regions_only', isAutoSupport && isTreeSupport);

  for (const el of [
    'support_interface_filament',
    'support_interface_loop_pattern',
    'support_bottom_interface_spacing',
  ]) {
    toggleField(el, haveSupportMaterial && haveSupportInterface);
  }

  const canIroningSupport =
    haveRaft || (haveSupportMaterial && n(values, 'support_interface_top_layers', 2) > 0);
  toggleField('support_ironing', canIroningSupport);
  const hasSupportIroning = canIroningSupport && b(values, 'support_ironing', false);
  for (const el of ['support_ironing_pattern', 'support_ironing_flow', 'support_ironing_spacing']) {
    toggleLine(el, hasSupportIroning);
  }
  toggleField('support_interface_spacing', haveSupportMaterial && haveSupportInterface && !hasSupportIroning);
  toggleField('inner_wall_line_width', havePerimeters || haveSkirt || haveBrim);
  toggleField('support_filament', haveSupportMaterial || haveSkirt);
  toggleLine('raft_contact_distance', haveRaft && !haveSupportSoluble);
  toggleField('raft_first_layer_density', haveSupportMaterial);
  toggleField(
    'raft_first_layer_expansion',
    haveSupportMaterial && (!isNormalTree || supportStyle === 'tree_hybrid' || haveRaft),
  );

  // --- Ironing ---
  const ironingType = s(values, 'ironing_type', 'no ironing');
  const hasIroning = ironingType !== 'no ironing' && ironingType !== '0' && ironingType !== '';
  for (const el of [
    'ironing_pattern',
    'ironing_flow',
    'ironing_spacing',
    'ironing_angle',
    'ironing_inset',
    'ironing_angle_fixed',
  ]) {
    toggleLine(el, hasIroning);
  }
  const hasRectIroning = s(values, 'ironing_pattern', 'rectilinear') === 'rectilinear';
  toggleField('ironing_angle', hasIroning && hasRectIroning);
  toggleField('ironing_angle_fixed', hasIroning && hasRectIroning);
  toggleLine('ironing_speed', hasIroning || hasSupportIroning);

  // --- Z Contouring (ZAA) ---
  const hasZaa = b(values, 'zaa_enabled', false);
  for (const el of ['zaa_minimize_perimeter_height', 'zaa_min_z', 'zaa_dont_alternate_fill_direction']) {
    toggleLine(el, hasZaa);
  }

  // --- Sequential Printing & Prime Tower / Ooze Prevention ---
  const haveSequential = s(values, 'print_sequence', 'by layer') === 'by object';
  toggleField('print_order', !haveSequential);

  const haveOoze = b(values, 'ooze_prevention', false);
  toggleLine('standby_temperature_delta', haveOoze);
  toggleLine('preheat_time', haveOoze);
  toggleLine('preheat_steps', haveOoze && n(values, 'preheat_steps', 0) > 0);

  const havePrimeTower = b(values, 'enable_prime_tower', false);
  for (const el of [
    'prime_tower_width',
    'prime_tower_brim_width',
    'prime_tower_skip_points',
    'wipe_tower_wall_type',
    'prime_tower_infill_gap',
    'prime_tower_enable_framework',
    'enable_tower_interface_features',
    'prime_volume',
  ]) {
    toggleLine(el, havePrimeTower);
  }
  toggleLine(
    'enable_tower_interface_cooldown_during_tower',
    havePrimeTower && b(values, 'enable_tower_interface_features', false),
  );
  const ribWall = havePrimeTower && s(values, 'wipe_tower_wall_type', '') === 'rib';
  toggleLine('wipe_tower_extra_rib_length', ribWall);
  toggleLine('wipe_tower_rib_width', ribWall);
  toggleLine('wipe_tower_fillet_wall', ribWall);
  for (const el of ['flush_into_infill', 'flush_into_support', 'flush_into_objects']) {
    toggleField(el, havePrimeTower);
  }
  toggleLine('flush_into_objects', !isGlobalConfig);

  // --- Crossing Walls, Flow Ratios, Overhang Speed ---
  toggleLine('max_travel_detour_distance', b(values, 'reduce_crossing_wall', false));

  const hasOtherFlow = b(values, 'set_other_flow_ratios', false);
  for (const el of [
    'first_layer_flow_ratio',
    'outer_wall_flow_ratio',
    'inner_wall_flow_ratio',
    'overhang_flow_ratio',
    'sparse_infill_flow_ratio',
    'internal_solid_infill_flow_ratio',
    'gap_fill_flow_ratio',
    'support_flow_ratio',
    'support_interface_flow_ratio',
  ]) {
    toggleLine(el, hasOtherFlow);
  }

  const hasOverhangSpeed = b(values, 'enable_overhang_speed', true);
  for (const el of [
    'overhang_1_4_speed',
    'overhang_2_4_speed',
    'overhang_3_4_speed',
    'overhang_4_4_speed',
    'slowdown_for_curled_perimeters',
  ]) {
    toggleLine(el, hasOverhangSpeed);
  }

  // --- Fuzzy Skin ---
  const fuzzyType = s(values, 'fuzzy_skin', 'none');
  const hasFuzzy = fuzzyType !== 'none' && fuzzyType !== '';
  for (const el of [
    'fuzzy_skin_mode',
    'fuzzy_skin_noise_type',
    'fuzzy_skin_point_distance',
    'fuzzy_skin_thickness',
    'fuzzy_skin_first_layer',
  ]) {
    toggleLine(el, hasFuzzy);
  }
  const fuzzyNoise = s(values, 'fuzzy_skin_noise_type', 'classic');
  const isRipple = fuzzyNoise === 'ripple';
  toggleLine('fuzzy_skin_scale', hasFuzzy && fuzzyNoise !== 'classic' && !isRipple);
  toggleLine(
    'fuzzy_skin_octaves',
    hasFuzzy && fuzzyNoise !== 'classic' && fuzzyNoise !== 'voronoi' && !isRipple,
  );
  toggleLine(
    'fuzzy_skin_persistence',
    hasFuzzy && (fuzzyNoise === 'perlin' || fuzzyNoise === 'billow') && !isRipple,
  );
  toggleLine('fuzzy_skin_ripples_per_layer', hasFuzzy && isRipple);
  toggleLine('fuzzy_skin_ripple_offset', hasFuzzy && isRipple);
  toggleLine('fuzzy_skin_layers_between_ripple_offset', hasFuzzy && isRipple);

  // --- Wall Generator (Arachne vs Classic) ---
  const haveArachne = s(values, 'wall_generator', 'classic') === 'arachne';
  for (const el of [
    'wall_transition_length',
    'wall_transition_filter_deviation',
    'wall_transition_angle',
    'min_feature_size',
    'min_length_factor',
    'min_bead_width',
    'wall_distribution_count',
    'initial_layer_min_bead_width',
    'wall_maximum_resolution',
    'wall_maximum_deviation',
  ]) {
    toggleLine(el, haveArachne);
  }
  toggleField('detect_thin_wall', !haveArachne);

  // --- Wipe Speed, Klipper Accel-to-Decel, Make Overhang Printable, Polyholes ---
  toggleField('wipe_speed', !b(values, 'role_based_wipe_speed', true));
  const isKlipper = s(printerValues, 'gcode_flavor', 'klipper').toLowerCase().includes('klipper');
  toggleLine('accel_to_decel_enable', isKlipper);
  toggleLine('accel_to_decel_factor', isKlipper);
  if (isKlipper) {
    toggleField('accel_to_decel_factor', b(values, 'accel_to_decel_enable', false));
  }

  const haveMakeOverhang = b(values, 'make_overhang_printable', false);
  toggleLine('make_overhang_printable_angle', haveMakeOverhang);
  toggleLine('make_overhang_printable_hole_size', haveMakeOverhang);
  toggleLine(
    'min_width_top_surface',
    b(values, 'only_one_wall_top', false) || (n(values, 'min_length_factor', 0.5) > 0.5 && haveArachne),
  );

  const hasPolyhole = b(values, 'hole_to_polyhole', false);
  toggleLine('hole_to_polyhole_threshold', hasPolyhole);
  toggleLine('hole_to_polyhole_twisted', hasPolyhole);

  // --- Overhang Reverse & Small Area Flow Compensation ---
  const hasOverhangRev = b(values, 'overhang_reverse', false);
  toggleLine('overhang_reverse', !hasSpiralVase);
  toggleLine('overhang_reverse_internal_only', !hasSpiralVase && hasOverhangRev);
  toggleLine(
    'overhang_reverse_threshold',
    b(values, 'detect_overhang_wall', true) &&
      !hasSpiralVase &&
      hasOverhangRev &&
      !b(values, 'overhang_reverse_internal_only', false),
  );
  toggleLine(
    'small_area_infill_flow_compensation_model',
    b(values, 'small_area_infill_flow_compensation', false),
  );

  // --- Scarf Joint Seam ---
  toggleField('seam_slope_type', !hasSpiralVase);
  const seamSlope = s(values, 'seam_slope_type', 'none');
  const hasSeamSlope = !hasSpiralVase && seamSlope !== 'none' && seamSlope !== '';
  for (const el of [
    'seam_slope_conditional',
    'seam_slope_start_height',
    'seam_slope_entire_loop',
    'seam_slope_min_length',
    'seam_slope_steps',
    'seam_slope_inner_walls',
    'scarf_joint_speed',
    'scarf_joint_flow_ratio',
  ]) {
    toggleLine(el, hasSeamSlope);
  }
  toggleField('seam_slope_min_length', !b(values, 'seam_slope_entire_loop', false));
  const scarfCond = hasSeamSlope && b(values, 'seam_slope_conditional', false);
  toggleLine('scarf_angle_threshold', scarfCond);
  toggleLine('scarf_overhang_threshold', scarfCond);

  // --- Interlocking Beam ---
  const useBeam = b(values, 'interlocking_beam', false);
  toggleLine('mmu_segmented_region_interlocking_depth', !useBeam);
  for (const el of [
    'interlocking_beam_width',
    'interlocking_orientation',
    'interlocking_beam_layer_count',
    'interlocking_depth',
    'interlocking_boundary_avoidance',
  ]) {
    toggleLine(el, useBeam);
  }

  // --- Pattern-specific Infill Options ---
  const isLattice = pattern === 'lateral-lattice';
  toggleLine('lateral_lattice_angle_1', isLattice);
  toggleLine('lateral_lattice_angle_2', isLattice);

  const isLightning = pattern === 'lightning';
  toggleLine('lightning_overhang_angle', isLightning);
  toggleLine('lightning_prune_angle', isLightning);
  toggleLine('lightning_straightening_angle', isLightning);

  const isAdaptive = pattern === 'adaptivecubic' || pattern === 'supportcubic';
  toggleField('sparse_infill_rotate_template', !isAdaptive);
  toggleField('infill_direction', s(values, 'sparse_infill_rotate_template', '') === '' && !isAdaptive);
  toggleField('solid_infill_direction', s(values, 'solid_infill_rotate_template', '') === '');
  toggleLine('infill_overhang_angle', pattern === 'lateral-honeycomb');

  return { hidden, disabled };
}

export interface AutoCorrectionResult {
  nextValues: ParamMap;
  notices: string[];
}

/**
 * Direct TypeScript port of `ConfigManipulation::update_print_fff_config()`
 * (`ElegooSlicer/src/slic3r/GUI/ConfigManipulation.cpp`, lines 210-568).
 * Auto-enforces invariants when a user changes a process parameter:
 * - Spiral Vase 9-parameter invariant enforcement
 * - Support Type <-> Support Style compatibility + auto-enable `detect_overhang_wall`
 * - Fuzzy Skin Extrusion/Combined -> auto-switch `wall_generator = arachne`
 * - Safe range clamping (`layer_height`, `ironing_spacing`, `elefant_foot`, `xy_compensation`, `seam_slope_start_height`)
 */
export function applyProcessAutoCorrections(
  values: ParamMap,
  changedKey: string,
  printerValues: ParamMap = {},
): AutoCorrectionResult {
  const next: ParamMap = { ...values };
  const notices: string[] = [];
  const nozzleDia = Math.max(0.2, n(printerValues, 'nozzle_diameter', 0.4));
  const maxLayerH = Math.round(nozzleDia * 0.75 * 100) / 100;

  // 1. Numeric range clamping (ConfigManipulation.cpp:225-330)
  if (changedKey === 'layer_height') {
    const lh = n(next, 'layer_height', 0.2);
    if (lh < 0.04) {
      next.layer_height = 0.2;
      notices.push('Layer height cannot be < 0.04mm — reset to 0.2mm.');
    } else if (lh > maxLayerH + 0.001) {
      next.layer_height = maxLayerH;
      notices.push(`Layer height clamped to max ${maxLayerH}mm for ${nozzleDia}mm nozzle.`);
    }
  }
  if (changedKey === 'initial_layer_print_height' && n(next, 'initial_layer_print_height', 0.2) < 0.04) {
    next.initial_layer_print_height = 0.2;
    notices.push('First layer height cannot be < 0.04mm — reset to 0.2mm.');
  }
  if (changedKey === 'ironing_spacing' && n(next, 'ironing_spacing', 0.15) < 0.05) {
    next.ironing_spacing = 0.1;
    notices.push('Ironing spacing minimum is 0.05mm — reset to 0.1mm.');
  }
  if (changedKey === 'support_ironing_spacing' && n(next, 'support_ironing_spacing', 0.15) < 0.05) {
    next.support_ironing_spacing = 0.1;
    notices.push('Support ironing spacing minimum is 0.05mm — reset to 0.1mm.');
  }
  if (changedKey === 'xy_hole_compensation' && Math.abs(n(next, 'xy_hole_compensation', 0)) > 2) {
    next.xy_hole_compensation = 0;
    notices.push('XY hole compensation must be within ±2mm — reset to 0.');
  }
  if (changedKey === 'xy_contour_compensation' && Math.abs(n(next, 'xy_contour_compensation', 0)) > 2) {
    next.xy_contour_compensation = 0;
    notices.push('XY contour compensation must be within ±2mm — reset to 0.');
  }
  if (changedKey === 'elefant_foot_compensation' && n(next, 'elefant_foot_compensation', 0) > 1) {
    next.elefant_foot_compensation = 0;
    notices.push('Elephant foot compensation cannot exceed 1mm — reset to 0.');
  }

  // 2. Spiral Vase Mode 9-parameter invariant (ConfigManipulation.cpp:345-379)
  if (changedKey === 'spiral_mode' && b(next, 'spiral_mode', false)) {
    next.wall_loops = 1;
    next.top_shell_layers = 0;
    next.sparse_infill_density = '0%';
    next.enable_support = false;
    next.enforce_support_layers = 0;
    next.detect_thin_wall = false;
    next.overhang_reverse = false;
    notices.push(
      'Spiral Vase enabled: auto-set Wall loops=1, Top shells=0, Infill=0%, Support=OFF (ElegooSlicer rule).',
    );
  }

  // 3. Support enablement & Tree/Normal style compatibility (ConfigManipulation.cpp:477-504)
  if (changedKey === 'enable_support' && b(next, 'enable_support', false)) {
    next.detect_overhang_wall = true;
  }
  if (changedKey === 'support_type' || changedKey === 'enable_support') {
    const supType = s(next, 'support_type', 'normal(auto)');
    const supStyle = s(next, 'support_style', 'default');
    const isTree = supType.includes('tree');
    const treeStyles = new Set(['default', 'tree_slim', 'tree_strong', 'tree_hybrid', 'organic']);
    const normalStyles = new Set(['default', 'grid', 'snug']);
    if (isTree && !treeStyles.has(supStyle)) {
      next.support_style = 'default';
      notices.push('Reset support style to Default for Tree support compatibility.');
    } else if (!isTree && !normalStyles.has(supStyle)) {
      next.support_style = 'default';
      notices.push('Reset support style to Default for Normal support compatibility.');
    }
    if (isTree && b(next, 'enable_support', false) && b(next, 'adaptive_layer_height', false)) {
      next.adaptive_layer_height = false;
      notices.push('Disabled Adaptive Layer Height for Organic Tree Support compatibility.');
    }
  }

  // 4. Fuzzy Skin Extrusion/Combined requires Arachne (ConfigManipulation.cpp:551-567)
  if (changedKey === 'fuzzy_skin_mode') {
    const mode = s(next, 'fuzzy_skin_mode', 'displacement').toLowerCase();
    if (mode !== 'displacement' && s(next, 'wall_generator', 'classic') !== 'arachne') {
      next.wall_generator = 'arachne';
      notices.push('Fuzzy skin mode requires Arachne wall generator — auto-switched to Arachne.');
    }
  }

  // 5. Scarf seam start height < layer_height (ConfigManipulation.cpp:525-535)
  if (changedKey === 'seam_slope_start_height') {
    const lh = n(next, 'layer_height', 0.2);
    if (n(next, 'seam_slope_start_height', 0) >= lh) {
      next.seam_slope_start_height = 0;
      notices.push('Scarf seam start height must be less than layer height — reset to 0.');
    }
  }

  return { nextValues: next, notices };
}

export interface PreCheckDiagnostic {
  id: string;
  level: 'error' | 'warning';
  category: 'geometry' | 'parameter' | 'printer';
  message: string;
  targetKey?: string;
}

/**
 * Port of `Print::validate()` (`src/libslic3r/Print.cpp:1262-1560`) and
 * `PrePrintChecker` (`src/slic3r/GUI/PrePrintChecker.cpp`).
 * Checks geometry bounds, Elegoo CC1 `bed_exclude_area` (246..256 × 0..20mm),
 * parameter conflicts, and target printer readiness before slicing/printing.
 */
export function runPreSliceAndPrintChecks(params: {
  processValues: ParamMap;
  printerValues: ParamMap;
  buildVolume: { x: number; y: number; z: number };
  printerBrand?: 'elegoo' | 'anycubic' | 'bambu' | 'flashforge';
  plateObjectCount: number;
  maxObjectSizeMm: { x: number; y: number; z: number };
  printerOnline: boolean;
  printerBusy: boolean;
  bedStatus?: string;
}): PreCheckDiagnostic[] {
  const out: PreCheckDiagnostic[] = [];
  const { processValues, printerValues, buildVolume, plateObjectCount, maxObjectSizeMm } = params;

  const nozzleDia = Math.max(0.2, n(printerValues, 'nozzle_diameter', 0.4));
  const lh = n(processValues, 'layer_height', 0.2);
  const lineW = n(processValues, 'line_width', nozzleDia * 1.05);

  if (lh > nozzleDia * 0.78) {
    out.push({
      id: 'lh-nozzle',
      level: 'warning',
      category: 'parameter',
      message: `Layer height (${lh}mm) exceeds 75% of ${nozzleDia}mm nozzle — risk of poor layer adhesion.`,
      targetKey: 'layer_height',
    });
  }

  if (lineW > nozzleDia * 2.5 || lineW < lh) {
    out.push({
      id: 'line-width-bounds',
      level: 'warning',
      category: 'parameter',
      message: `Line width (${lineW}mm) is outside recommended bounds [${lh}mm .. ${(nozzleDia * 2.5).toFixed(2)}mm].`,
      targetKey: 'line_width',
    });
  }

  const wallSeq = s(processValues, 'wall_sequence', 'inner wall/outer wall');
  if (b(processValues, 'precise_outer_wall', false) && wallSeq.includes('outer wall/inner')) {
    out.push({
      id: 'precise-wall',
      level: 'warning',
      category: 'parameter',
      message: 'Precise outer wall is ignored for outer-inner wall sequences.',
      targetKey: 'precise_outer_wall',
    });
  }

  // Print.cpp:1334 — Spiral Vase with multiple objects in ByLayer mode
  const printSeq = s(processValues, 'print_sequence', 'by layer');
  if (b(processValues, 'spiral_mode', false) && plateObjectCount > 1 && printSeq !== 'by object') {
    out.push({
      id: 'spiral-multi-obj',
      level: 'error',
      category: 'parameter',
      message: 'Spiral Vase mode cannot print multiple objects simultaneously in "By layer" sequence.',
      targetKey: 'spiral_mode',
    });
  }

  // Print.cpp:1405 — Organic Tree support incompatible with Variable Layer Height
  const supType = s(processValues, 'support_type', 'normal(auto)');
  const supStyle = s(processValues, 'support_style', 'default');
  if (
    b(processValues, 'enable_support', false) &&
    supType.includes('tree') &&
    (supStyle === 'organic' || supStyle === 'default') &&
    b(processValues, 'adaptive_layer_height', false)
  ) {
    out.push({
      id: 'organic-vlh',
      level: 'error',
      category: 'parameter',
      message: 'Organic Tree Support is incompatible with Adaptive/Variable Layer Height.',
      targetKey: 'support_type',
    });
  }

  // Geometry vs Build Volume bounds (Print.cpp:1369)
  if (
    plateObjectCount > 0 &&
    (maxObjectSizeMm.x > buildVolume.x ||
      maxObjectSizeMm.y > buildVolume.y ||
      maxObjectSizeMm.z > buildVolume.z)
  ) {
    out.push({
      id: 'out-of-volume',
      level: 'error',
      category: 'geometry',
      message: `Model (${maxObjectSizeMm.x}×${maxObjectSizeMm.y}×${maxObjectSizeMm.z}mm) exceeds build volume (${buildVolume.x}×${buildVolume.y}×${buildVolume.z}mm).`,
    });
  }

  if (params.printerBrand === 'anycubic') {
    const machineAccelX = n(printerValues, 'machine_max_acceleration_x', 10000);
    const defaultAccel = n(processValues, 'default_acceleration', 5000);
    const travelSpd = n(processValues, 'travel_speed', 300);
    if (machineAccelX > 10000 || defaultAccel > 10000 || travelSpd > 350) {
      out.push({
        id: 'anycubic-corexy-overload',
        level: 'warning',
        category: 'printer',
        message: `Profile kinematic limits (${machineAccelX}/${defaultAccel} mm/s², travel ${travelSpd} mm/s) exceed Kobra X i3 safe spec — worker will clamp to 10000/6500 mm/s² to protect the toolhead cover.`,
        targetKey: 'default_acceleration',
      });
    }
  }

  // PrePrintChecker — Device readiness
  if (!params.printerOnline) {
    out.push({
      id: 'printer-offline',
      level: 'warning',
      category: 'printer',
      message: 'Selected printer is offline — you can still slice & export .GCODE or queue for later.',
    });
  } else if (params.printerBusy) {
    out.push({
      id: 'printer-busy',
      level: 'warning',
      category: 'printer',
      message: 'Printer is currently printing — direct Print Plate is locked until finished.',
    });
  } else if (params.bedStatus && params.bedStatus !== 'clean') {
    out.push({
      id: 'bed-not-clean',
      level: 'warning',
      category: 'printer',
      message: `Printer bed status is "${params.bedStatus}" — confirm bed clear before starting print.`,
    });
  }

  return out;
}

export interface BrandSchemaFilter {
  process: Set<string>;
  filament: Set<string>;
  printer: Set<string>;
  totalHidden: number;
}

export interface PrinterCapabilityProfile {
  brand: string;
  model: string;
  tag: string;
  kinematics: 'corexy' | 'i3';
  maxAccelMmS2: number;
  maxVolumetricMm3S: number;
  hasChamberControl: boolean;
  hasAuxFan: boolean;
  hasAirFiltration: boolean;
  hasBedExcludeArea: boolean;
  hasFirstLayerScan: boolean;
  hasFilamentCutter: boolean;
}

export function getPrinterCapabilityProfile(
  brand?: string | null,
  model?: string | null,
): PrinterCapabilityProfile {
  const b = (brand ?? 'elegoo').toLowerCase();
  const m = (model ?? 'cc1').toLowerCase();
  if (b === 'anycubic' || m.includes('kobra')) {
    return {
      brand: 'anycubic',
      model: m || 'kobra-x',
      tag: 'KOBRA-X',
      kinematics: 'i3',
      maxAccelMmS2: 10000,
      maxVolumetricMm3S: 15,
      hasChamberControl: false,
      hasAuxFan: false,
      hasAirFiltration: false,
      hasBedExcludeArea: false,
      hasFirstLayerScan: false,
      hasFilamentCutter: true,
    };
  }
  if (b === 'bambu' || m === 'a1' || m === 'a1-mini') {
    const isASeries = m === 'a1' || m === 'a1-mini' || m === 'a2l';
    const isHeatedChamber = m === 'x1e' || m === 'x2d' || m.startsWith('h2') || m.startsWith('h3');
    return {
      brand: 'bambu',
      model: m || 'a1',
      tag: `BAMBU-${(m || 'a1').toUpperCase()}`,
      kinematics: isASeries ? 'i3' : 'corexy',
      maxAccelMmS2: m === 'a1' || m === 'a2l' ? 12000 : 20000,
      maxVolumetricMm3S: m.startsWith('h') ? 32 : 22,
      hasChamberControl: isHeatedChamber,
      hasAuxFan: !isASeries && m !== 'p1p',
      hasAirFiltration: !isASeries && m !== 'p1p',
      hasBedExcludeArea: !isASeries,
      hasFirstLayerScan: m === 'x1' || m === 'x1c' || m === 'x1e',
      hasFilamentCutter: true,
    };
  }
  if (b === 'elegoo') {
    const isCc2 = m === 'cc2';
    const modelTag = isCc2 ? 'ELEGOO-CC2' : 'ELEGOO-CC1';
    return {
      brand: 'elegoo',
      model: m || 'cc1',
      tag: modelTag,
      kinematics: 'corexy',
      maxAccelMmS2: 20000,
      maxVolumetricMm3S: 28,
      hasChamberControl: isCc2,
      hasAuxFan: true,
      hasAirFiltration: true,
      hasBedExcludeArea: true,
      hasFirstLayerScan: true,
      hasFilamentCutter: false,
    };
  }
  if (b === 'flashforge' || m.includes('creator-5')) {
    const isPro = m !== 'creator-5';
    return {
      brand: 'flashforge',
      model: m || 'creator-5-pro',
      tag: isPro ? 'FLASHFORGE-CREATOR-5-PRO' : 'FLASHFORGE-CREATOR-5',
      kinematics: 'corexy',
      maxAccelMmS2: 30000,
      maxVolumetricMm3S: 32,
      hasChamberControl: isPro,
      hasAuxFan: true,
      hasAirFiltration: isPro,
      hasBedExcludeArea: false,
      hasFirstLayerScan: false,
      hasFilamentCutter: false,
    };
  }
  return {
    brand: b,
    model: m || 'generic',
    tag: `${b}-${m || 'generic'}`.toUpperCase(),
    kinematics: 'i3',
    maxAccelMmS2: 10000,
    maxVolumetricMm3S: 18,
    hasChamberControl: false,
    hasAuxFan: false,
    hasAirFiltration: false,
    hasBedExcludeArea: false,
    hasFirstLayerScan: false,
    hasFilamentCutter: false,
  };
}

/** Parses `; badee_target_brand = ...` and `; badee_target_model = ...` from the head of a G-code file. */
export function parseGcodeTargetStamp(gcodeText: string): {
  brand: string | null;
  model: string | null;
} {
  let brand: string | null = null;
  let model: string | null = null;
  const head = gcodeText.slice(0, 4096).split(/\r?\n/);
  for (const line of head) {
    if (!line.startsWith(';')) continue;
    const bMatch = /^;\s*badee_target_brand\s*=\s*([a-z0-9_-]+)/i.exec(line);
    if (bMatch) brand = bMatch[1].toLowerCase();
    const mMatch = /^;\s*badee_target_model\s*=\s*([a-z0-9_-]+)/i.exec(line);
    if (mMatch) model = mMatch[1].toLowerCase();
    if (brand && model) break;
  }
  return { brand, model };
}

/**
 * Capability-driven schema filter: hides any slicer parameter that is unsupported by the
 * active printer's hardware capabilities (extensible to any future brand C/D).
 */
export function getBrandSchemaFilter(
  isAnycubicOrBrand: boolean | PrinterCapabilityProfile,
): BrandSchemaFilter {
  const cap =
    typeof isAnycubicOrBrand === 'boolean'
      ? getPrinterCapabilityProfile(isAnycubicOrBrand ? 'anycubic' : 'elegoo')
      : isAnycubicOrBrand;

  const process = new Set<string>();
  const filament = new Set<string>();
  const printer = new Set<string>();

  if (!cap.hasChamberControl) {
    printer.add('support_chamber_temp_control');
    printer.add('extruder_clearance_height_to_lid');
    filament.add('activate_chamber_temp_control');
    filament.add('chamber_temperature');
    filament.add('chamber_minimal_temperature');
  }
  if (!cap.hasAuxFan) {
    printer.add('auxiliary_fan');
    filament.add('additional_cooling_fan_speed');
  }
  if (!cap.hasAirFiltration) {
    printer.add('support_air_filtration');
    filament.add('activate_air_filtration');
    filament.add('activate_air_filtration_during_print');
    filament.add('during_print_exhaust_fan_speed');
    filament.add('activate_air_filtration_on_completion');
    filament.add('complete_print_exhaust_fan_speed');
  }
  if (!cap.hasBedExcludeArea) {
    printer.add('bed_exclude_area');
    printer.add('bed_mesh_min');
    printer.add('bed_mesh_max');
    printer.add('bed_mesh_probe_distance');
    printer.add('adaptive_bed_mesh_margin');
    printer.add('input_shaping_emit');
    printer.add('input_shaping_type');
    printer.add('input_shaping_freq_x');
    printer.add('input_shaping_freq_y');
    printer.add('input_shaping_damp_x');
    printer.add('input_shaping_damp_y');
  }
  if (!cap.hasFirstLayerScan) {
    printer.add('scan_first_layer');
    printer.add('wrapping_detection_gcode');
    process.add('enable_wrapping_detection');
  }
  if (!cap.hasFilamentCutter) {
    printer.add('long_retractions_when_cut');
    printer.add('retraction_distances_when_cut');
    filament.add('filament_long_retractions_when_cut');
    filament.add('filament_retraction_distances_when_cut');
    filament.add('long_retractions_when_ec');
    filament.add('retraction_distances_when_ec');
  }

  return {
    process,
    filament,
    printer,
    totalHidden: process.size + filament.size + printer.size,
  };
}

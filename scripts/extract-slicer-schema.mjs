import fs from 'fs';
import path from 'path';

const ELEGOO_ROOT = process.env.ELEGOO_SLICER_DIR || 'E:\\hoctap\\Language\\Typescript\\print-farm\\ElegooSlicer';
const OUT_DIR = path.resolve(process.cwd(), 'src/data');

function readText(relPath) {
  return fs.readFileSync(path.join(ELEGOO_ROOT, relPath), 'utf8');
}

function unescapeCppString(s) {
  return s
    .replace(/\\n/g, '\n')
    .replace(/\\t/g, '\t')
    .replace(/\\"/g, '"')
    .replace(/\\\\/g, '\\');
}

// Parse concatenated C++ string literals like L("foo " "bar") or u8"°"
function parseCppStringExpr(expr) {
  const literals = [];
  const re = /(?:L|u8)?(?:\(\s*)?"((?:\\.|[^"\\])*)"(?:\s*\))?/g;
  let m;
  while ((m = re.exec(expr)) !== null) {
    literals.push(unescapeCppString(m[1]));
  }
  return literals.join('');
}

// 1. Parse PrintConfig.cpp
function parsePrintConfig() {
  const src = readText('src/libslic3r/PrintConfig.cpp');
  const options = {};

  // Split by `this->add("`
  const addRegex = /def\s*=\s*this->add\(\s*"([^"]+)"\s*,\s*(co[A-Za-z0-9_]+)\s*\)\s*;/g;
  const matches = [];
  let m;
  while ((m = addRegex.exec(src)) !== null) {
    matches.push({ key: m[1], type: m[2], start: m.index, end: m.index + m[0].length });
  }

  for (let i = 0; i < matches.length; i++) {
    const cur = matches[i];
    const nextStart = i + 1 < matches.length ? matches[i + 1].start : cur.end + 3000;
    const block = src.slice(cur.end, Math.min(nextStart, cur.end + 4000));

    const opt = {
      key: cur.key,
      type: cur.type,
      label: cur.key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
      tooltip: '',
      unit: '',
      mode: 'simple', // simple | advanced | develop
      min: undefined,
      max: undefined,
      multiline: false,
      isCode: false,
      enumValues: [],
      enumLabels: [],
      defaultValue: undefined,
    };

    const labelMatch = block.match(/def->label\s*=\s*([^;]+);/);
    if (labelMatch) {
      const parsed = parseCppStringExpr(labelMatch[1]);
      if (parsed) opt.label = parsed;
    }

    const fullLabelMatch = block.match(/def->full_label\s*=\s*([^;]+);/);
    if (fullLabelMatch && (!opt.label || opt.label.length < 2)) {
      const parsed = parseCppStringExpr(fullLabelMatch[1]);
      if (parsed) opt.label = parsed;
    }

    const tooltipMatch = block.match(/def->tooltip\s*=\s*([\s\S]*?);/);
    if (tooltipMatch) {
      opt.tooltip = parseCppStringExpr(tooltipMatch[1]);
    }

    const sideMatch = block.match(/def->sidetext\s*=\s*([^;]+);/);
    if (sideMatch) {
      opt.unit = parseCppStringExpr(sideMatch[1]);
    }

    const modeMatch = block.match(/def->mode\s*=\s*(com[A-Za-z]+)/);
    if (modeMatch) {
      if (modeMatch[1] === 'comAdvanced') opt.mode = 'advanced';
      else if (modeMatch[1] === 'comDevelop') opt.mode = 'develop';
      else opt.mode = 'simple';
    }

    const minMatch = block.match(/def->min\s*=\s*([-+]?\d+(?:\.\d+)?)/);
    if (minMatch) opt.min = Number(minMatch[1]);

    const maxMatch = block.match(/def->max\s*=\s*([-+]?\d+(?:\.\d+)?)/);
    if (maxMatch) opt.max = Number(maxMatch[1]);

    if (/def->multiline\s*=\s*true/.test(block)) opt.multiline = true;
    if (/def->is_code\s*=\s*true/.test(block)) opt.isCode = true;

    // Enum values & labels (handle strings containing parentheses like "normal(auto)" and L("Normal (auto)"))
    const evRe = /def->enum_values\.push_back\(([\s\S]*?)\)\s*;/g;
    let em;
    while ((em = evRe.exec(block)) !== null) {
      const v = parseCppStringExpr(em[1]);
      if (v !== '') opt.enumValues.push(v);
    }
    const elRe = /def->enum_labels\.push_back\(([\s\S]*?)\)\s*;/g;
    while ((em = elRe.exec(block)) !== null) {
      const v = parseCppStringExpr(em[1]);
      if (v !== '') opt.enumLabels.push(v);
    }

    // Also handle initializer list syntax: def->enum_values = { ... };
    if (opt.enumValues.length === 0) {
      const evInit = block.match(/def->enum_values\s*=\s*\{([\s\S]*?)\};/);
      if (evInit) {
        const strRe = /"((?:\\.|[^"\\])*)"/g;
        let sm;
        while ((sm = strRe.exec(evInit[1])) !== null) opt.enumValues.push(unescapeCppString(sm[1]));
      }
    }
    if (opt.enumLabels.length === 0) {
      const elInit = block.match(/def->enum_labels\s*=\s*\{([\s\S]*?)\};/);
      if (elInit) {
        const strRe = /"((?:\\.|[^"\\])*)"/g;
        let sm;
        while ((sm = strRe.exec(elInit[1])) !== null) opt.enumLabels.push(unescapeCppString(sm[1]));
      }
    }

    // Also handle set_enum<...>({ { enumVal, "str" }, ... }) or enum_def->set_enum
    if (opt.enumValues.length === 0) {
      const setEnumMatch = block.match(/set_enum(?:_map)?(?:<[^>]+>)?\s*\(\s*\{([\s\S]*?)\}\s*\)/);
      if (setEnumMatch) {
        const strRe = /"((?:\\.|[^"\\])*)"/g;
        let sm;
        while ((sm = strRe.exec(setEnumMatch[1])) !== null) opt.enumValues.push(unescapeCppString(sm[1]));
      }
    }

    // Default value (best effort)
    const defValMatch = block.match(/def->set_default_value\(\s*new\s+ConfigOption([A-Za-z0-9_<>]+)\s*[({]([^)}]*)[)}]\s*\)/);
    if (defValMatch) {
      const cType = defValMatch[1];
      const raw = defValMatch[2].trim();
      if (cType.startsWith('Bool')) {
        opt.defaultValue = raw === 'true' || raw === '1';
      } else if (cType.startsWith('Int') || cType.startsWith('Float') || cType.startsWith('Percent')) {
        const num = Number(raw.replace(/f$/i, ''));
        if (!Number.isNaN(num)) opt.defaultValue = num;
      } else if (cType.startsWith('String')) {
        opt.defaultValue = parseCppStringExpr(raw);
      } else if (cType.startsWith('Enum') && opt.enumValues.length > 0) {
        opt.defaultValue = opt.enumValues[0];
      }
    }

    // Clean empty arrays to keep JSON compact
    if (opt.enumValues.length === 0) delete opt.enumValues;
    if (opt.enumLabels.length === 0) delete opt.enumLabels;
    if (opt.min === undefined) delete opt.min;
    if (opt.max === undefined) delete opt.max;
    if (!opt.multiline) delete opt.multiline;
    if (!opt.isCode) delete opt.isCode;
    if (!opt.unit) delete opt.unit;

    options[cur.key] = opt;
  }

  return options;
}

// 2. Parse Tab.cpp sections for TabPrint::build, TabFilament::build, TabPrinter::build_fff + build_unregular_pages
function extractFunctionBody(src, signature) {
  const idx = src.indexOf(signature);
  if (idx === -1) return '';
  const braceStart = src.indexOf('{', idx);
  if (braceStart === -1) return '';
  let depth = 0;
  for (let i = braceStart; i < src.length; i++) {
    const ch = src[i];
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) return src.slice(braceStart, i + 1);
    }
  }
  return src.slice(braceStart);
}

function parseTabPages(body, optionsMap, allowedPages = null) {
  const pages = [];
  let currentPage = null;
  let currentGroup = null;

  const lines = body.split(/\r?\n/);
  for (let rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('//')) continue;

    // New page
    const pageMatch = line.match(/add_options_page\(\s*L\("([^"]+)"\)/);
    if (pageMatch) {
      const title = pageMatch[1];
      if (allowedPages && !allowedPages.includes(title)) {
        currentPage = null;
        currentGroup = null;
        continue;
      }
      currentPage = { id: title.toLowerCase().replace(/[^a-z0-9]+/g, '_'), title, groups: [] };
      pages.push(currentPage);
      currentGroup = null;
      continue;
    }

    if (!currentPage) continue;

    // New optgroup
    const groupMatch = line.match(/new_optgroup\(\s*L\("([^"]+)"\)/);
    if (groupMatch) {
      const title = groupMatch[1];
      currentGroup = { id: title.toLowerCase().replace(/[^a-z0-9]+/g, '_'), title, options: [] };
      currentPage.groups.push(currentGroup);
      continue;
    }

    if (!currentGroup) {
      // Some pages (e.g. Notes or Machine G-code) append directly to a group created with empty title or page_name
      const emptyGroup = line.match(/new_optgroup\(\s*""/);
      if (emptyGroup) {
        currentGroup = { id: 'general', title: currentPage.title, options: [] };
        currentPage.groups.push(currentGroup);
        continue;
      }
    }

    if (!currentGroup) continue;

    // Option references in Tab.cpp:
    // 1. append_single_option_line("key" ...)
    // 2. get_option("key")
    // 3. line.append_option(optgroup->get_option("key"))
    // 4. append_option_line("key")
    const keyMatches = [
      ...line.matchAll(/append_single_option_line\(\s*"([a-z0-9_]+)"/g),
      ...line.matchAll(/get_option\(\s*"([a-z0-9_]+)"/g),
      ...line.matchAll(/append_option_line\(\s*"([a-z0-9_]+)"/g),
    ];

    for (const km of keyMatches) {
      const key = km[1];
      if (!optionsMap[key]) continue;
      if (!currentGroup.options.includes(key)) {
        currentGroup.options.push(key);
      }
    }
  }

  // Filter out empty groups
  for (const p of pages) {
    p.groups = p.groups.filter((g) => g.options.length > 0);
  }
  return pages.filter((p) => p.groups.length > 0);
}

// 3. Parse ElegooSlicer JSON Profiles with `inherits` resolution
function loadJsonProfiles(dir) {
  const all = new Map();
  function walk(d) {
    if (!fs.existsSync(d)) return;
    for (const entry of fs.readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith('.json')) {
        try {
          const data = JSON.parse(fs.readFileSync(full, 'utf8'));
          if (data && data.name) {
            all.set(data.name, { ...data, _file: path.relative(dir, full) });
          }
        } catch {
          // ignore malformed
        }
      }
    }
  }
  walk(dir);

  function resolve(name, visited = new Set()) {
    const raw = all.get(name);
    if (!raw || visited.has(name)) return {};
    visited.add(name);
    let base = {};
    if (raw.inherits) {
      base = resolve(raw.inherits, visited);
    }
    const merged = { ...base };
    for (const [k, v] of Object.entries(raw)) {
      if (k === '_file' || k === 'inherits') continue;
      merged[k] = v;
    }
    return merged;
  }

  return { all, resolve };
}

function normalizeProfileValues(resolved, optionsMap) {
  const out = {};
  for (const [k, v] of Object.entries(resolved)) {
    const meta = optionsMap[k];
    if (!meta) continue;
    let val = Array.isArray(v) ? v[0] : v;
    if (val === undefined || val === null) continue;
    if (meta.type === 'coBool' || meta.type === 'coBools') {
      out[k] = val === '1' || val === 1 || val === true || val === 'true';
    } else if (
      meta.type === 'coFloat' ||
      meta.type === 'coFloats' ||
      meta.type === 'coInt' ||
      meta.type === 'coInts'
    ) {
      const n = Number(String(val).replace(/%$/, ''));
      out[k] = Number.isNaN(n) ? val : n;
    } else {
      out[k] = String(val);
    }
  }
  return out;
}

function main() {
  console.log(`Reading ElegooSlicer from: ${ELEGOO_ROOT}`);
  const allOptions = parsePrintConfig();
  console.log(`Parsed ${Object.keys(allOptions).length} total option definitions from PrintConfig.cpp`);

  const tabSrc = readText('src/slic3r/GUI/Tab.cpp');

  const processPages = parseTabPages(
    extractFunctionBody(tabSrc, 'void TabPrint::build()'),
    allOptions,
    ['Quality', 'Strength', 'Speed', 'Support', 'Multimaterial', 'Others'],
  );

  const filamentPages = parseTabPages(
    extractFunctionBody(tabSrc, 'void TabFilament::build()'),
    allOptions,
    ['Filament', 'Cooling', 'Advanced', 'Multimaterial', 'Notes'],
  );

  const printerFffBody = extractFunctionBody(tabSrc, 'void TabPrinter::build_fff()');
  const printerMotionBody = extractFunctionBody(tabSrc, 'void TabPrinter::build_motion_ability()') ||
    tabSrc.slice(tabSrc.indexOf('add_options_page(L("Motion ability")') - 100, tabSrc.indexOf('void TabPrinter::build_unregular_pages'));
  const printerUnregBody = extractFunctionBody(tabSrc, 'void TabPrinter::build_unregular_pages');

  const printerPages = [
    ...parseTabPages(printerFffBody, allOptions, ['Basic information', 'Machine G-code', 'Notes']),
    ...parseTabPages(printerMotionBody, allOptions, ['Motion ability']),
    ...parseTabPages(
      printerUnregBody.replace(/add_options_page\(\s*page_name/g, 'add_options_page(L("Extruder")'),
      allOptions,
      ['Multimaterial', 'Extruder'],
    ),
  ];

  // Keep only options actually referenced in process / filament / printer pages to keep bundle lean
  const referencedKeys = new Set();
  for (const pages of [processPages, filamentPages, printerPages]) {
    for (const p of pages) {
      for (const g of p.groups) {
        for (const k of g.options) referencedKeys.add(k);
      }
    }
  }

  const usedOptions = {};
  for (const k of referencedKeys) {
    usedOptions[k] = allOptions[k];
  }

  const countOpts = (pages) => pages.reduce((s, p) => s + p.groups.reduce((gs, g) => gs + g.options.length, 0), 0);
  console.log(`Process: ${processPages.length} tabs, ${countOpts(processPages)} parameters`);
  console.log(`Filament: ${filamentPages.length} tabs, ${countOpts(filamentPages)} parameters`);
  console.log(`Printer: ${printerPages.length} tabs, ${countOpts(printerPages)} parameters`);

  // Load real Elegoo Centauri Carbon presets
  const elegooDir = path.join(ELEGOO_ROOT, 'resources/profiles/Elegoo');
  const procLoader = loadJsonProfiles(path.join(elegooDir, 'process'));
  const filLoader = loadJsonProfiles(path.join(elegooDir, 'filament'));
  const machLoader = loadJsonProfiles(path.join(elegooDir, 'machine'));

  const processPresets = [];
  for (const [name, raw] of procLoader.all.entries()) {
    if (raw._file.startsWith('ECC' + path.sep) && name.includes('0.4 nozzle')) {
      processPresets.push({
        name,
        nozzle: '0.4',
        values: normalizeProfileValues(procLoader.resolve(name), usedOptions),
      });
    }
  }
  processPresets.sort((a, b) => a.name.localeCompare(b.name));

  const wantedFilaments = [
    'Elegoo PLA @ECC',
    'Elegoo PLA+ @ECC',
    'Elegoo PLA Matte @ECC',
    'Elegoo PLA Silk @ECC',
    'Elegoo PLA PRO @ECC',
    'Elegoo PETG @ECC',
    'Elegoo PETG PRO @ECC',
    'Elegoo ABS @ECC',
    'Elegoo ASA @ECC',
    'Elegoo PC @ECC',
    'Elegoo PAHT-CF @ECC',
    'Generic TPU',
  ];
  const filamentPresets = [];
  for (const name of wantedFilaments) {
    if (filLoader.all.has(name)) {
      const resolved = filLoader.resolve(name);
      filamentPresets.push({
        name,
        filamentType: Array.isArray(resolved.filament_type) ? resolved.filament_type[0] : (resolved.filament_type || 'PLA'),
        values: normalizeProfileValues(resolved, usedOptions),
      });
    }
  }

  const machinePresets = [];
  for (const [name, raw] of machLoader.all.entries()) {
    if (raw._file.startsWith('ECC' + path.sep) && name.includes('nozzle')) {
      machinePresets.push({
        name,
        values: normalizeProfileValues(machLoader.resolve(name), usedOptions),
      });
    }
  }
  machinePresets.sort((a, b) => a.name.localeCompare(b.name));

  const PRESETS_DIR = path.join(OUT_DIR, 'presets');
  fs.mkdirSync(PRESETS_DIR, { recursive: true });
  fs.writeFileSync(
    path.join(OUT_DIR, 'slicer-schema.json'),
    JSON.stringify({ processPages, filamentPages, printerPages, options: usedOptions }, null, 2),
  );
  fs.writeFileSync(
    path.join(PRESETS_DIR, 'elegoo.presets.json'),
    JSON.stringify({ processPresets, filamentPresets, machinePresets }, null, 2),
  );

  console.log(`Exported ${processPresets.length} ECC process presets, ${filamentPresets.length} filament presets, ${machinePresets.length} machine presets.`);
}

main();

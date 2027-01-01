import { PLATES, CATEGORIES, getPlateById, getPlateIndex } from './plates.js';
import {
  LEVELS,
  getLevelById,
  getEffectiveOps,
  generatePuzzleAssignment,
  describeEquationDutch,
  buildTelhulpModel,
  getDotPattern,
} from './levels.js';
import { sound } from './audio.js';
import {
  loadPrefs,
  savePrefs,
  loadPlateProgress,
  savePlateProgress,
  clearPlateProgress,
  markPlateCompleted,
  loadCompletedMap,
  getTotalStars,
  loadAllProgress,
} from './storage.js';
import { launchConfetti, spawnSvgSparkles } from './confetti.js';
import { downloadPlatePng, printPlate } from './export.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

// ============ App State ============
const state = {
  prefs: loadPrefs(),
  completedMap: loadCompletedMap(),
  plate: null,
  levelId: 'plus10',
  assignment: null, // { plateId, levelId, ops, seed, targetAnswers, equations }
  filled: {}, // { [regionId]: colorIdx }
  selectedColorIdx: 0,
  history: [], // stack of { regionId, prevColorIdx }
  lastEquation: null,
  lastRegionId: null,
  wrongRegionIds: new Set(),
  checkedOnce: false,
  streak: 0,
  zoom: 1,
  galleryCategory: 'Alles',
  telhulpOpen: false,
  victoryShownForKey: null,
  confirmAction: null,
  nativeFullscreenActive: false,
  toastTimer: null,
  hintTimer: null,
  speakTimer: null,
};

// ============ DOM Refs ============
const dom = {
  starsBtn: document.getElementById('stars-btn'),
  totalStars: document.getElementById('total-stars'),
  prevPlateBtn: document.getElementById('prev-plate-btn'),
  nextPlateBtn: document.getElementById('next-plate-btn'),
  galleryBtn: document.getElementById('gallery-btn'),
  plateEmoji: document.getElementById('current-plate-emoji'),
  plateTitle: document.getElementById('current-plate-title'),
  plateCounter: document.getElementById('current-plate-counter'),
  levelBtn: document.getElementById('level-btn'),
  levelBadge: document.getElementById('current-level-badge'),
  levelLabel: document.getElementById('current-level-label'),
  levelDropdown: document.getElementById('level-dropdown'),
  fullscreenBtn: document.getElementById('fullscreen-btn'),
  soundBtn: document.getElementById('sound-btn'),
  settingsBtn: document.getElementById('settings-btn'),
  helpBtn: document.getElementById('help-btn'),
  printTitle: document.getElementById('print-title'),
  printSubtitle: document.getElementById('print-subtitle'),
  somBar: document.querySelector('.som-bar'),
  somEmoji: document.getElementById('som-emoji'),
  somEquation: document.getElementById('som-equation'),
  somHintText: document.getElementById('som-hint-text'),
  speakBtn: document.getElementById('speak-btn'),
  telhulpBtn: document.getElementById('telhulp-btn'),
  telhulpPanel: document.getElementById('telhulp-panel'),
  telhulpTitle: document.getElementById('telhulp-title'),
  telhulpCaption: document.getElementById('telhulp-caption'),
  telhulpVisual: document.getElementById('telhulp-visual'),
  telhulpClose: document.getElementById('telhulp-close'),
  progressFill: document.getElementById('progress-fill'),
  progressText: document.getElementById('progress-text'),
  canvasViewport: document.getElementById('canvas-viewport'),
  svgMount: document.getElementById('svg-mount'),
  plateSvg: document.getElementById('plate-svg'),
  undoBtn: document.getElementById('undo-btn'),
  newSumsBtn: document.getElementById('new-sums-btn'),
  resetBtn: document.getElementById('reset-btn'),
  zoomOutBtn: document.getElementById('zoom-out-btn'),
  zoomResetBtn: document.getElementById('zoom-reset-btn'),
  zoomInBtn: document.getElementById('zoom-in-btn'),
  downloadBtn: document.getElementById('download-btn'),
  printBtn: document.getElementById('print-btn'),
  paletteList: document.getElementById('palette-list'),
  modeBadge: document.getElementById('mode-badge'),
  checkControls: document.getElementById('check-controls'),
  checkBtn: document.getElementById('check-btn'),
  checkStatus: document.getElementById('check-status'),
  paletteTip: document.getElementById('palette-tip'),
  galleryModal: document.getElementById('gallery-modal'),
  galleryFilters: document.getElementById('gallery-filters'),
  galleryGrid: document.getElementById('gallery-grid'),
  settingsModal: document.getElementById('settings-modal'),
  settingsLevels: document.getElementById('settings-levels'),
  settingsOpsSection: document.getElementById('settings-ops-section'),
  settingsOps: document.getElementById('settings-ops'),
  modeDirectBtn: document.getElementById('mode-direct-btn'),
  modeCheckBtn: document.getElementById('mode-check-btn'),
  settingSound: document.getElementById('setting-sound'),
  settingSpeech: document.getElementById('setting-speech'),
  settingFullscreenBtn: document.getElementById('setting-fullscreen-btn'),
  printWorksheetBtn: document.getElementById('print-worksheet-btn'),
  printArtworkBtn: document.getElementById('print-artwork-btn'),
  helpModal: document.getElementById('help-modal'),
  victoryModal: document.getElementById('victory-modal'),
  victoryHeading: document.getElementById('victory-heading'),
  victorySubtitle: document.getElementById('victory-subtitle'),
  victoryPreview: document.getElementById('victory-preview'),
  victoryDownloadBtn: document.getElementById('victory-download-btn'),
  victoryPrintBtn: document.getElementById('victory-print-btn'),
  victoryReplayBtn: document.getElementById('victory-replay-btn'),
  victoryNextBtn: document.getElementById('victory-next-btn'),
  confirmModal: document.getElementById('confirm-modal'),
  confirmHeading: document.getElementById('confirm-heading'),
  confirmText: document.getElementById('confirm-text'),
  confirmYesBtn: document.getElementById('confirm-yes-btn'),
  toast: document.getElementById('toast'),
};

// ============ Helpers ============
function svgEl(tag, attrs = {}) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, String(v));
  }
  return el;
}

function showToast(msg) {
  dom.toast.textContent = msg;
  dom.toast.classList.remove('hidden');
  window.clearTimeout(state.toastTimer);
  state.toastTimer = window.setTimeout(() => {
    dom.toast.classList.add('hidden');
  }, 2400);
}

function getOpsForCurrentLevel() {
  const stored = state.prefs.opsByLevel[state.levelId];
  return getEffectiveOps(state.levelId, stored);
}

function getActiveMode() {
  return state.prefs.mode === 'check' ? 'check' : 'direct';
}

function currentKey() {
  return `${state.plate.id}__${state.levelId}`;
}

function isRegionSolvedCorrectly(region) {
  const chosen = state.filled[region.id];
  if (chosen === undefined) return false;
  return chosen === region.colorIdx;
}

function computeColorCounts() {
  const totalByColor = new Array(state.plate.palette.length).fill(0);
  const doneByColor = new Array(state.plate.palette.length).fill(0);

  state.plate.regions.forEach((r) => {
    totalByColor[r.colorIdx] += 1;
    if (getActiveMode() === 'direct') {
      if (state.filled[r.id] === r.colorIdx) doneByColor[r.colorIdx] += 1;
    } else if (state.filled[r.id] !== undefined) {
      doneByColor[r.colorIdx] += 1;
    }
  });

  return { totalByColor, doneByColor };
}

function updateSomBar({ emoji = '🖌️', eq = '', sub = '', tone = 'default', nudgeTelhulp = false } = {}) {
  dom.somEmoji.textContent = emoji;
  dom.somEquation.textContent = eq;
  dom.somHintText.textContent = sub;
  dom.somBar.classList.remove('is-nudge', 'is-good');
  if (tone === 'nudge') dom.somBar.classList.add('is-nudge');
  if (tone === 'good') dom.somBar.classList.add('is-good');

  dom.telhulpBtn.classList.remove('pulse-attention');
  if (nudgeTelhulp) {
    // Re-trigger animation cleanly
    void dom.telhulpBtn.offsetWidth;
    dom.telhulpBtn.classList.add('pulse-attention');
  }
}

function syncAudioPrefs() {
  sound.enabled = state.prefs.soundEnabled !== false;
  sound.speechEnabled = Boolean(state.prefs.speechEnabled);
  dom.soundBtn.textContent = sound.enabled ? '🔊' : '🔇';
  dom.soundBtn.setAttribute('aria-pressed', String(sound.enabled));
  dom.soundBtn.title = sound.enabled ? 'Geluid staat aan (klik om uit te zetten)' : 'Geluid staat uit (klik om aan te zetten)';
  dom.settingSound.checked = sound.enabled;
  dom.settingSpeech.checked = sound.speechEnabled;
}

// ============ Plate & Puzzle Loading ============
function loadPlate(plateId, levelId = state.levelId, { forceNewSeed = false } = {}) {
  state.plate = getPlateById(plateId);
  state.levelId = getLevelById(levelId).id;
  state.prefs = savePrefs({ lastPlateId: state.plate.id, levelId: state.levelId });

  const desiredOps = getOpsForCurrentLevel();
  const saved = !forceNewSeed ? loadPlateProgress(state.plate.id, state.levelId) : null;

  const opsMatch =
    saved &&
    Array.isArray(saved.ops) &&
    saved.ops.length === desiredOps.length &&
    desiredOps.every((op) => saved.ops.includes(op));

  if (saved && opsMatch) {
    state.assignment = generatePuzzleAssignment(state.plate, state.levelId, desiredOps, saved.seed);
    state.filled = { ...(saved.filled || {}) };
    // Filter out any stale region ids
    const validIds = new Set(state.plate.regions.map((r) => r.id));
    Object.keys(state.filled).forEach((rid) => {
      if (!validIds.has(rid)) delete state.filled[rid];
    });
  } else {
    const newSeed = Math.floor(Math.random() * 2147483647) + 1;
    state.assignment = generatePuzzleAssignment(state.plate, state.levelId, desiredOps, newSeed);
    state.filled = {};
    savePlateProgress(state.plate.id, state.levelId, {
      filled: state.filled,
      seed: state.assignment.seed,
      ops: state.assignment.ops,
    });
  }

  state.history = [];
  state.wrongRegionIds.clear();
  state.checkedOnce = false;
  state.streak = 0;
  state.lastEquation = null;
  state.lastRegionId = null;
  state.telhulpOpen = false;
  dom.telhulpPanel.classList.add('hidden');
  state.victoryShownForKey = null;

  // Pick first incomplete color
  const { totalByColor, doneByColor } = computeColorCounts();
  const firstOpen = state.plate.palette.findIndex((_, idx) => doneByColor[idx] < totalByColor[idx]);
  state.selectedColorIdx = firstOpen >= 0 ? firstOpen : 0;

  renderHeader();
  renderPlateSvg();
  renderPalette();
  updateProgress();
  updateCheckUI();
  updateDefaultSomPrompt();
  dom.undoBtn.disabled = true;
}

function updateDefaultSomPrompt() {
  const level = getLevelById(state.levelId);
  const ans = state.assignment.targetAnswers[state.selectedColorIdx];
  const colorName = state.plate.palette[state.selectedColorIdx]?.name || '';
  if (getActiveMode() === 'check') {
    updateSomBar({
      emoji: '🎨',
      eq: `Kleur ${colorName.toLowerCase()} = ${ans}`,
      sub: 'Kleur alle vakjes in en klik daarna op Controleren!',
    });
  } else if (level.id === 'cijfers') {
    updateSomBar({
      emoji: '🔢',
      eq: `Zoek het cijfer ${ans}!`,
      sub: `Tik op alle witte vakjes met een ${ans} (${colorName.toLowerCase()}).`,
    });
  } else if (level.id === 'tellen') {
    const stipWord = ans === 1 ? '1 stip' : `${ans} stippen`;
    updateSomBar({
      emoji: '🎲',
      eq: `Tel ${stipWord}!`,
      sub: `Tik op vakjes met ${stipWord} om ze ${colorName.toLowerCase()} te maken.`,
    });
  } else {
    updateSomBar({
      emoji: '🖌️',
      eq: `Kleur ${ans} (${colorName.toLowerCase()})`,
      sub: `Zoek een som met antwoord ${ans}!`,
    });
  }
}

// ============ Rendering ============
function renderHeader() {
  const idx = getPlateIndex(state.plate.id);
  const level = getLevelById(state.levelId);

  dom.plateEmoji.textContent = state.plate.emoji;
  dom.plateTitle.textContent = state.plate.title;
  dom.plateCounter.textContent = `${idx + 1}/${PLATES.length}`;
  dom.levelBadge.textContent = level.badge;
  dom.levelLabel.textContent = level.shortTitle;
  dom.totalStars.textContent = String(getTotalStars(state.completedMap));

  dom.printTitle.textContent = `${state.plate.emoji} ${state.plate.title}`;
  dom.printSubtitle.textContent = `Reken Kleurplaten · Niveau: ${level.title} (${level.ageRange})`;

  const mode = getActiveMode();
  dom.modeBadge.textContent = mode === 'direct' ? 'Direct helpen' : 'Zelf controleren';
  dom.checkControls.classList.toggle('hidden', mode !== 'check');
  dom.paletteTip.textContent =
    mode === 'direct'
      ? 'Tik eerst op een kleur en dan op de som met dat antwoord.'
      : 'Verf alle vakjes eerst in en druk dan op Controleren!';
}

function buildLabelNode(region, eq, { forceShow = false, wrong = false } = {}) {
  const scale = region.labelScale || 1;
  const isSolved = !forceShow && getActiveMode() === 'direct' && state.filled[region.id] === region.colorIdx;
  const g = svgEl('g', {
    class: `label-group${isSolved ? ' solved' : ''}`,
    'data-label-for': region.id,
    transform: `translate(${region.lx}, ${region.ly}) scale(${scale})`,
  });

  if (eq.kind === 'dots') {
    const pillW = eq.answer >= 7 ? 60 : eq.answer >= 6 ? 52 : 48;
    const pillH = eq.answer >= 6 ? 38 : eq.answer >= 4 ? 34 : 30;
    g.appendChild(
      svgEl('rect', {
        class: `label-pill${wrong ? ' wrong-bg' : ''}`,
        x: -pillW / 2,
        y: -pillH / 2,
        width: pillW,
        height: pillH,
        rx: 10,
      })
    );
    const pts = getDotPattern(eq.answer);
    const rx = eq.answer >= 7 ? 19 : 14;
    const ry = eq.answer >= 6 ? 11.5 : 9.5;
    const rDot = eq.answer >= 7 ? 3.8 : 4.0;
    pts.forEach(([px, py]) => {
      g.appendChild(
        svgEl('circle', {
          class: 'label-dot',
          cx: (px * rx).toFixed(1),
          cy: (py * ry).toFixed(1),
          r: rDot,
        })
      );
    });
  } else {
    const text = eq.display;
    const charLen = text.length;
    const pillW = charLen <= 2 ? 36 : Math.max(50, Math.min(72, charLen * 9.5 + 14));
    const pillH = 28;

    g.appendChild(
      svgEl('rect', {
        class: `label-pill${wrong ? ' wrong-bg' : ''}`,
        x: -pillW / 2,
        y: -pillH / 2,
        width: pillW,
        height: pillH,
        rx: pillH / 2,
      })
    );

    const fontSize = charLen >= 7 ? 13 : charLen >= 5 ? 14.5 : eq.kind === 'number' ? 18 : 15.5;
    const txt = svgEl('text', {
      class: 'label-text',
      x: 0,
      y: 0.5,
      'font-size': fontSize,
    });
    txt.textContent = text;
    g.appendChild(txt);
  }

  if (wrong) {
    const badge = svgEl('g', { transform: 'translate(22, -14)' });
    badge.appendChild(
      svgEl('circle', { cx: 0, cy: 0, r: 9, fill: '#FFFFFF', stroke: '#E11D48', 'stroke-width': 2 })
    );
    const q = svgEl('text', { class: 'label-question', x: 0, y: 0.5 });
    q.textContent = '?';
    badge.appendChild(q);
    g.appendChild(badge);
  }

  return g;
}

function renderPlateSvg() {
  const svg = dom.plateSvg;
  svg.setAttribute('viewBox', state.plate.viewBox || '0 0 600 480');
  svg.setAttribute('aria-label', `Rekenkleurplaat ${state.plate.title}`);
  svg.innerHTML = '';

  // Paper base
  svg.appendChild(svgEl('rect', { x: 0, y: 0, width: 600, height: 480, fill: '#FFFDF7' }));

  const regionsLayer = svgEl('g', { id: 'regions-layer' });
  const decorLayer = svgEl('g', { id: 'decor-layer', 'pointer-events': 'none' });
  const labelsLayer = svgEl('g', { id: 'labels-layer', 'pointer-events': 'none' });
  const fxLayer = svgEl('g', { id: 'fx-layer', 'pointer-events': 'none' });

  state.plate.regions.forEach((region) => {
    const el = svgEl(region.tag, region.attrs);
    el.setAttribute('class', 'region-shape');
    el.setAttribute('data-region-id', region.id);
    const filledIdx = state.filled[region.id];
    const fillHex = filledIdx !== undefined ? state.plate.palette[filledIdx]?.hex || '#FFFFFF' : '#FFFFFF';
    el.setAttribute('fill', fillHex);
    if (state.wrongRegionIds.has(region.id)) {
      el.classList.add('wrong-pulse');
    }
    el.addEventListener('click', () => handleRegionClick(region, el));
    regionsLayer.appendChild(el);
  });

  (state.plate.decor || []).forEach((item) => {
    const el = svgEl(item.tag, item.attrs);
    el.setAttribute('pointer-events', 'none');
    decorLayer.appendChild(el);
  });

  state.plate.regions.forEach((region) => {
    const eq = state.assignment.equations[region.id];
    if (!eq) return;
    labelsLayer.appendChild(
      buildLabelNode(region, eq, { wrong: state.wrongRegionIds.has(region.id) })
    );
  });

  svg.append(regionsLayer, decorLayer, labelsLayer, fxLayer);
}

function renderPalette() {
  dom.paletteList.innerHTML = '';
  const { totalByColor, doneByColor } = computeColorCounts();

  state.plate.palette.forEach((swatch, idx) => {
    const answer = state.assignment.targetAnswers[idx];
    const done = doneByColor[idx];
    const total = totalByColor[idx];
    const isComplete = getActiveMode() === 'direct' && total > 0 && done >= total;
    const isActive = idx === state.selectedColorIdx;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `swatch-btn${isActive ? ' active' : ''}${isComplete ? ' done' : ''}`;
    btn.setAttribute('aria-pressed', String(isActive));
    btn.setAttribute('data-color-idx', String(idx));
    btn.setAttribute('aria-label', `${swatch.name}, antwoord ${answer}${isComplete ? ', klaar' : ''}`);

    const paint = document.createElement('span');
    paint.className = 'swatch-paint';
    paint.style.backgroundColor = swatch.hex;

    const info = document.createElement('span');
    info.className = 'swatch-info';
    const num = document.createElement('span');
    num.className = 'swatch-number';
    num.textContent = String(answer);
    const name = document.createElement('span');
    name.className = 'swatch-name';
    name.textContent = swatch.name;
    info.append(num, name);

    const status = document.createElement('span');
    status.className = 'swatch-status';
    if (isComplete) {
      const check = document.createElement('span');
      check.className = 'swatch-check';
      check.textContent = '✓';
      status.appendChild(check);
    } else {
      const cnt = document.createElement('span');
      cnt.className = 'swatch-count';
      cnt.textContent = `${done}/${total}`;
      status.appendChild(cnt);
    }

    btn.append(paint, info, status);
    btn.addEventListener('click', () => selectColor(idx));
    dom.paletteList.appendChild(btn);
  });
}

function closeTelhulp() {
  state.telhulpOpen = false;
  dom.telhulpPanel.classList.add('hidden');
  window.clearTimeout(state.hintTimer);
  dom.plateSvg.querySelectorAll('.hint-pulse').forEach((n) => n.classList.remove('hint-pulse'));
}

function clearSpeakHighlights() {
  window.clearTimeout(state.speakTimer);
  dom.somBar.classList.remove('speak-highlight');
  dom.paletteList.querySelectorAll('.speak-highlight').forEach((n) => n.classList.remove('speak-highlight'));
  dom.plateSvg.querySelectorAll('.speak-highlight').forEach((n) => n.classList.remove('speak-highlight'));
}

function highlightSpeakingTarget(regionId = null) {
  clearSpeakHighlights();
  dom.somBar.classList.add('speak-highlight');
  if (regionId) {
    const shape = dom.plateSvg.querySelector(`[data-region-id="${regionId}"]`);
    if (shape) shape.classList.add('speak-highlight');
  } else {
    const activeSwatch = dom.paletteList.querySelector(`[data-color-idx="${state.selectedColorIdx}"]`);
    if (activeSwatch) activeSwatch.classList.add('speak-highlight');
  }
  state.speakTimer = window.setTimeout(() => {
    clearSpeakHighlights();
  }, 1900);
}

function buildCurrentPromptSpeech() {
  const level = getLevelById(state.levelId);
  const ans = state.assignment.targetAnswers[state.selectedColorIdx];
  const colorName = (state.plate.palette[state.selectedColorIdx]?.name || '').toLowerCase();
  if (getActiveMode() === 'check') {
    return `Kleur ${colorName} is ${ans}. Kleur alle vakjes met antwoord ${ans} in.`;
  }
  if (level.id === 'cijfers') {
    return `Zoek het cijfer ${ans} voor ${colorName}.`;
  }
  if (level.id === 'tellen') {
    const stipWord = ans === 1 ? '1 stip' : `${ans} stippen`;
    return `Tel ${stipWord} voor ${colorName}.`;
  }
  return `Kleur ${colorName} is ${ans}. Zoek een som met antwoord ${ans}!`;
}

function getActiveUnsolvedEquation() {
  if (!state.lastRegionId || !state.lastEquation) return null;
  const r = state.plate.regions.find((item) => item.id === state.lastRegionId);
  if (!r) return null;
  if (getActiveMode() === 'direct' && state.filled[r.id] === r.colorIdx) return null;
  if (getActiveMode() === 'check' && state.filled[r.id] !== undefined) return null;
  return { region: r, eq: state.lastEquation };
}

function selectColor(idx) {
  if (idx < 0 || idx >= state.plate.palette.length) return;
  state.selectedColorIdx = idx;
  sound.playSelectColor(idx);
  renderPalette();
  // Keep Telhulp open & active equation intact so the child can pick the right paint pot to solve it!
  if (!state.telhulpOpen) {
    state.lastEquation = null;
    state.lastRegionId = null;
    updateDefaultSomPrompt();
  }
}

function updateProgress() {
  const total = state.plate.regions.length;
  let solved = 0;
  if (getActiveMode() === 'direct') {
    solved = state.plate.regions.filter((r) => isRegionSolvedCorrectly(r)).length;
  } else {
    solved = state.plate.regions.filter((r) => state.filled[r.id] !== undefined).length;
  }
  const pct = total > 0 ? Math.round((solved / total) * 100) : 0;
  dom.progressFill.style.width = `${pct}%`;
  dom.progressText.textContent = `${solved}/${total}`;
}

function updateCheckUI() {
  if (getActiveMode() !== 'check') return;
  if (!state.checkedOnce) {
    dom.checkStatus.classList.add('hidden');
    return;
  }
  const filledRegions = state.plate.regions.filter((r) => state.filled[r.id] !== undefined);
  const wrongCount = state.wrongRegionIds.size;
  const rightCount = filledRegions.length - wrongCount;
  const remaining = state.plate.regions.length - filledRegions.length;

  dom.checkStatus.classList.remove('hidden', 'has-errors', 'all-good');
  if (wrongCount > 0) {
    dom.checkStatus.classList.add('has-errors');
    dom.checkStatus.textContent = `${rightCount} goed · ${wrongCount} nog even nakijken`;
  } else if (remaining === 0 && filledRegions.length > 0) {
    dom.checkStatus.classList.add('all-good');
    dom.checkStatus.textContent = `Alles goed! Geweldig gedaan!`;
  } else {
    dom.checkStatus.classList.add('all-good');
    dom.checkStatus.textContent = `Alle ${rightCount} gekleurde vakjes zijn goed! Nog ${remaining} te gaan.`;
  }
}

function refreshRegionVisual(regionId) {
  const region = state.plate.regions.find((r) => r.id === regionId);
  if (!region) return;
  const el = dom.plateSvg.querySelector(`[data-region-id="${regionId}"]`);
  if (el) {
    const filledIdx = state.filled[regionId];
    el.setAttribute('fill', filledIdx !== undefined ? state.plate.palette[filledIdx]?.hex || '#FFFFFF' : '#FFFFFF');
    el.classList.toggle('wrong-pulse', state.wrongRegionIds.has(regionId));
  }
  const oldLabel = dom.plateSvg.querySelector(`[data-label-for="${regionId}"]`);
  const eq = state.assignment.equations[regionId];
  if (oldLabel && eq) {
    const newLabel = buildLabelNode(region, eq, { wrong: state.wrongRegionIds.has(regionId) });
    oldLabel.replaceWith(newLabel);
  }
}

// ============ Gameplay Interaction ============
function persistProgress() {
  savePlateProgress(state.plate.id, state.levelId, {
    filled: state.filled,
    seed: state.assignment.seed,
    ops: state.assignment.ops,
  });
}

function handleRegionClick(region, shapeEl) {
  const eq = state.assignment.equations[region.id];
  if (!eq) return;

  // Clear active hint highlight on click (re-applied below only if wrong while Telhulp stays open)
  dom.plateSvg.querySelectorAll('.hint-pulse').forEach((n) => n.classList.remove('hint-pulse'));
  clearSpeakHighlights();

  const mode = getActiveMode();

  if (mode === 'check') {
    const prev = state.filled[region.id];
    if (prev === state.selectedColorIdx) return;
    state.history.push({ regionId: region.id, prevColorIdx: prev });
    state.filled[region.id] = state.selectedColorIdx;
    state.wrongRegionIds.delete(region.id);
    // Invalidate stale check summary so newly painted regions aren't falsely counted as correct
    state.checkedOnce = false;
    state.lastEquation = null;
    state.lastRegionId = null;
    closeTelhulp();
    dom.undoBtn.disabled = false;

    sound.playPaintNeutral();
    refreshRegionVisual(region.id);
    shapeEl.classList.remove('filled-pop');
    void shapeEl.offsetWidth;
    shapeEl.classList.add('filled-pop');
    renderPalette();
    updateProgress();
    updateCheckUI();
    persistProgress();

    const ans = state.assignment.targetAnswers[state.selectedColorIdx];
    updateSomBar({
      emoji: '🎨',
      eq: eq.kind === 'dots' ? `Stippen geteld?` : `${eq.display} = ?`,
      sub: `Gekleurd met ${state.plate.palette[state.selectedColorIdx].name.toLowerCase()} (${ans}).`,
    });
    return;
  }

  // Direct feedback mode
  if (state.filled[region.id] === region.colorIdx) {
    // Already correctly solved
    sound.playSelectColor(region.colorIdx);
    return;
  }

  if (state.selectedColorIdx === region.colorIdx) {
    const prev = state.filled[region.id];
    state.history.push({ regionId: region.id, prevColorIdx: prev });
    state.filled[region.id] = region.colorIdx;
    dom.undoBtn.disabled = false;
    state.streak += 1;
    // Automatically close Telhulp and clear active equation once answered correctly
    state.lastEquation = null;
    state.lastRegionId = null;
    closeTelhulp();

    refreshRegionVisual(region.id);
    shapeEl.classList.remove('filled-pop');
    void shapeEl.offsetWidth;
    shapeEl.classList.add('filled-pop');
    spawnSvgSparkles(dom.plateSvg, region.lx, region.ly, state.plate.palette[region.colorIdx].hex);
    persistProgress();

    const { totalByColor, doneByColor } = computeColorCounts();
    const colorJustFinished = doneByColor[region.colorIdx] >= totalByColor[region.colorIdx];
    const allFinished = state.plate.regions.every((r) => state.filled[r.id] === r.colorIdx);

    if (allFinished) {
      handlePlateVictory();
    } else if (colorJustFinished) {
      sound.playColorComplete();
      const cName = state.plate.palette[region.colorIdx].name;
      showToast(`Super! Alle vakjes van kleur ${cName.toLowerCase()} zijn klaar! ✨`);
      const doneEq =
        eq.kind === 'number'
          ? `Goed zo, een ${eq.answer}!`
          : eq.kind === 'dots'
            ? `Goed geteld: ${eq.answer}!`
            : `${eq.display} = ${eq.answer}!`;
      updateSomBar({
        emoji: '🌟',
        eq: doneEq,
        sub: `${cName} is helemaal klaar!`,
        tone: 'good',
      });
      // Gently advance to next incomplete color
      const nextOpen = state.plate.palette.findIndex((_, i) => doneByColor[i] < totalByColor[i]);
      if (nextOpen >= 0) {
        state.selectedColorIdx = nextOpen;
      }
    } else {
      sound.playCorrect(state.streak - 1);
      const doneEq =
        eq.kind === 'number'
          ? `Goed zo, een ${eq.answer}!`
          : eq.kind === 'dots'
            ? `Goed geteld: ${eq.answer}!`
            : `${eq.display} = ${eq.answer}!`;
      updateSomBar({
        emoji: '✨',
        eq: doneEq,
        sub: 'Goed gedaan! Zoek het volgende vakje.',
        tone: 'good',
      });
    }

    renderPalette();
    updateProgress();
  } else {
    // Gentle wrong-color nudge (no harsh buzzer, no red screen!)
    state.streak = 0;
    state.lastEquation = eq;
    state.lastRegionId = region.id;
    if (state.telhulpOpen) {
      renderTelhulp(eq);
    }
    sound.playWrong();
    shapeEl.classList.remove('wobble');
    void shapeEl.offsetWidth;
    shapeEl.classList.add('wobble');

    const promptText =
      eq.kind === 'number'
        ? `Welk verfpotje heeft ${eq.answer}?`
        : eq.kind === 'dots'
          ? 'Tel de stippen nog een keer!'
          : `${eq.display} = ?`;
    updateSomBar({
      emoji: '🤔',
      eq: promptText,
      sub: 'Probeer een ander verfpotje — of klik op Telhulp!',
      tone: 'nudge',
      nudgeTelhulp: true,
    });

    if (state.prefs.speechEnabled) {
      sound.speakDutch(describeEquationDutch(eq));
    }
  }
}

function handleCheckAll() {
  state.checkedOnce = true;
  state.wrongRegionIds.clear();

  const filledRegions = state.plate.regions.filter((r) => state.filled[r.id] !== undefined);
  if (filledRegions.length === 0) {
    showToast('Kleur eerst een paar vakjes in!');
    updateCheckUI();
    return;
  }

  // CRITICAL UX improvement over Digipuzzle: uncolored regions are NEVER marked wrong!
  filledRegions.forEach((r) => {
    if (state.filled[r.id] !== r.colorIdx) {
      state.wrongRegionIds.add(r.id);
    }
  });

  state.plate.regions.forEach((r) => refreshRegionVisual(r.id));
  updateCheckUI();

  const allCorrectAndFilled =
    state.wrongRegionIds.size === 0 && filledRegions.length === state.plate.regions.length;

  if (allCorrectAndFilled) {
    handlePlateVictory();
  } else if (state.wrongRegionIds.size > 0) {
    sound.playWrong();
    const wCount = state.wrongRegionIds.size;
    updateSomBar({
      emoji: '🔍',
      eq: wCount === 1 ? '1 vakje met een ?' : `${wCount} vakjes met een ?`,
      sub: 'Kijk alleen naar de vakjes met een vraagteken — de lege vakjes mag je nog kleuren!',
      tone: 'nudge',
    });
  } else {
    sound.playCheckGood();
    updateSomBar({
      emoji: '🌟',
      eq: `Tot nu toe alles goed!`,
      sub: `Ga lekker door met de rest van de kleurplaat!`,
      tone: 'good',
    });
  }
}

function handlePlateVictory() {
  const key = currentKey();
  if (state.victoryShownForKey === key) return;
  state.victoryShownForKey = key;

  state.completedMap = markPlateCompleted(state.plate.id, state.levelId);
  dom.totalStars.textContent = String(getTotalStars(state.completedMap));

  sound.playVictory();
  launchConfetti(3600);

  // Build clean label-free preview clone without duplicate DOM ids
  const clone = dom.plateSvg.cloneNode(true);
  clone.removeAttribute('id');
  const fx = clone.querySelector('#fx-layer');
  if (fx) fx.remove();
  clone.querySelectorAll('[id]').forEach((n) => n.removeAttribute('id'));
  clone.querySelectorAll('.label-group').forEach((n) => n.remove());
  clone.querySelectorAll('.region-shape').forEach((n) => {
    n.classList.remove('hint-pulse', 'wrong-pulse', 'wobble', 'filled-pop');
  });

  const level = getLevelById(state.levelId);
  dom.victoryHeading.textContent = `Hoera! ${state.plate.title} is af!`;
  dom.victorySubtitle.textContent = `Niveau "${level.title}" helemaal gehaald — je hebt een ⭐ verdiend!`;
  dom.victoryPreview.innerHTML = '';
  dom.victoryPreview.appendChild(clone);

  window.setTimeout(() => {
    if (currentKey() !== key) return;
    openModal(dom.victoryModal);
  }, 420);
}

function handleUndo() {
  const last = state.history.pop();
  if (!last) return;
  if (last.prevColorIdx === undefined) {
    delete state.filled[last.regionId];
  } else {
    state.filled[last.regionId] = last.prevColorIdx;
  }
  state.wrongRegionIds.delete(last.regionId);
  state.victoryShownForKey = null;
  refreshRegionVisual(last.regionId);
  renderPalette();
  updateProgress();
  updateCheckUI();
  updateDefaultSomPrompt();
  persistProgress();
  dom.undoBtn.disabled = state.history.length === 0;
}

// ============ Telhulp (Dutch Rekenrekje) ============
function makeBeadRow(label, beads) {
  const row = document.createElement('div');
  row.className = 'bead-row';

  if (label) {
    const lbl = document.createElement('span');
    lbl.className = 'bead-row-label';
    lbl.textContent = label;
    row.appendChild(lbl);
  }

  const wire = document.createElement('div');
  wire.className = 'bead-wire';

  beads.forEach((b, i) => {
    if (i > 0 && i % 5 === 0) {
      const gap = document.createElement('span');
      gap.className = 'bead-gap';
      wire.appendChild(gap);
    }
    const dot = document.createElement('span');
    dot.className = `bead ${b.cls}`;
    if (b.text) dot.textContent = b.text;
    wire.appendChild(dot);
  });

  row.appendChild(wire);
  return row;
}

function renderTelhulp(eq) {
  const model = buildTelhulpModel(eq);
  if (!model) return;
  dom.telhulpTitle.textContent = model.title;
  dom.telhulpCaption.textContent = model.caption;
  dom.telhulpVisual.innerHTML = '';

  if (model.type === 'number' || model.type === 'dots') {
    const beads = Array.from({ length: model.answer }, (_, i) => ({
      cls: i < 5 ? 'blue' : 'orange',
      text: i + 1 === model.answer ? String(model.answer) : '',
    }));
    dom.telhulpVisual.appendChild(makeBeadRow('Tel mee:', beads));
  } else if (model.type === 'add') {
    const totalBeads = [
      ...Array.from({ length: model.a }, () => ({ cls: 'blue' })),
      ...Array.from({ length: model.b }, () => ({ cls: 'orange' })),
    ];
    dom.telhulpVisual.appendChild(makeBeadRow(`${model.a} + ${model.b}:`, totalBeads));
  } else if (model.type === 'sub') {
    const remain = model.a - model.b;
    const beads = Array.from({ length: model.a }, (_, i) => ({
      cls: i < remain ? 'blue' : 'crossed',
    }));
    dom.telhulpVisual.appendChild(makeBeadRow(`${model.a} − ${model.b}:`, beads));
  } else if (model.type === 'mul') {
    const paletteCls = ['blue', 'orange', 'green', 'purple'];
    const maxRows = Math.min(model.rows, 10);
    for (let r = 0; r < maxRows; r += 1) {
      const beads = Array.from({ length: model.cols }, () => ({
        cls: paletteCls[r % paletteCls.length],
      }));
      dom.telhulpVisual.appendChild(makeBeadRow(`Groep ${r + 1}:`, beads));
    }
  }
}

function triggerTelhulp() {
  // Prefer the currently active unsolved region (e.g. from a wrong tap) so everything stays in sync
  const active = getActiveUnsolvedEquation();
  const targetRegion =
    active?.region ||
    state.plate.regions.find((r) => r.colorIdx === state.selectedColorIdx && state.filled[r.id] !== r.colorIdx) ||
    state.plate.regions.find((r) => state.filled[r.id] === undefined);

  if (!targetRegion) return;
  const eq = state.assignment.equations[targetRegion.id];
  if (!eq) return;

  state.lastRegionId = targetRegion.id;
  state.lastEquation = eq;

  // Synchronize Som-balk so the glowing region, Som-balk, Telhulp, and Lees voor all match
  const promptText =
    eq.kind === 'number'
      ? `Zoek verfpotje ${eq.answer}!`
      : eq.kind === 'dots'
        ? 'Tel de stippen!'
        : `${eq.display} = ?`;
  updateSomBar({
    emoji: '💡',
    eq: promptText,
    sub: 'Tel de kralen op het rekenrekje en kies het goede verfpotje!',
    tone: 'nudge',
  });

  if (getActiveMode() === 'direct') {
    dom.plateSvg.querySelectorAll('.hint-pulse').forEach((n) => n.classList.remove('hint-pulse'));
    const shape = dom.plateSvg.querySelector(`[data-region-id="${targetRegion.id}"]`);
    if (shape) {
      shape.classList.add('hint-pulse');
      window.clearTimeout(state.hintTimer);
      state.hintTimer = window.setTimeout(() => {
        shape.classList.remove('hint-pulse');
      }, 3600);
    }
  }

  state.telhulpOpen = true;
  renderTelhulp(eq);
  dom.telhulpPanel.classList.remove('hidden');
}

// ============ Gallery, Level Dropdown & Settings ============
function buildMiniPlateSvg(plate, filledMap = {}) {
  const svg = svgEl('svg', { viewBox: plate.viewBox || '0 0 600 480' });
  svg.appendChild(svgEl('rect', { x: 0, y: 0, width: 600, height: 480, fill: '#FFFDF7' }));
  const showFullPreview = Object.keys(filledMap).length === 0;

  plate.regions.forEach((r) => {
    const el = svgEl(r.tag, r.attrs);
    const fillIdx = showFullPreview ? r.colorIdx : filledMap[r.id];
    const fillHex = fillIdx !== undefined ? plate.palette[fillIdx]?.hex || '#FFFFFF' : '#FFFFFF';
    el.setAttribute('fill', fillHex);
    el.setAttribute('stroke', '#2B2D42');
    el.setAttribute('stroke-width', '4');
    el.setAttribute('stroke-linejoin', 'round');
    svg.appendChild(el);
  });

  (plate.decor || []).forEach((d) => {
    svg.appendChild(svgEl(d.tag, d.attrs));
  });

  return svg;
}

function renderGallery() {
  dom.galleryFilters.innerHTML = '';
  CATEGORIES.forEach((cat) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `filter-pill${state.galleryCategory === cat ? ' active' : ''}`;
    btn.textContent = cat;
    btn.addEventListener('click', () => {
      state.galleryCategory = cat;
      renderGallery();
    });
    dom.galleryFilters.appendChild(btn);
  });

  const allProgress = loadAllProgress();
  dom.galleryGrid.innerHTML = '';

  const filtered =
    state.galleryCategory === 'Alles'
      ? PLATES
      : PLATES.filter((p) => p.category === state.galleryCategory);

  filtered.forEach((plate) => {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = `gallery-card${plate.id === state.plate.id ? ' current' : ''}`;

    const completedLevels = state.completedMap[plate.id]?.levels || [];
    const saved = allProgress[`${plate.id}__${state.levelId}`];
    const inProgressCount = saved && saved.filled ? Object.keys(saved.filled).length : 0;

    if (completedLevels.length > 0) {
      const badge = document.createElement('span');
      badge.className = 'gallery-badge';
      badge.textContent = completedLevels.length > 1 ? `⭐ ${completedLevels.length}` : '⭐';
      card.appendChild(badge);
    } else if (inProgressCount > 0) {
      const badge = document.createElement('span');
      badge.className = 'gallery-badge in-progress';
      badge.textContent = `${inProgressCount}/${plate.regions.length}`;
      card.appendChild(badge);
    }

    const thumb = document.createElement('div');
    thumb.className = 'gallery-thumb';
    thumb.appendChild(buildMiniPlateSvg(plate, saved?.filled || {}));

    const meta = document.createElement('div');
    meta.className = 'gallery-card-meta';
    const title = document.createElement('span');
    title.className = 'gallery-card-title';
    title.textContent = `${plate.emoji} ${plate.title}`;
    const cat = document.createElement('span');
    cat.className = 'gallery-card-cat';
    cat.textContent = plate.category;
    meta.append(title, cat);

    card.append(thumb, meta);
    card.addEventListener('click', () => {
      closeModal(dom.galleryModal);
      if (plate.id !== state.plate.id) {
        loadPlate(plate.id);
      }
    });
    dom.galleryGrid.appendChild(card);
  });
}

function renderLevelDropdown() {
  dom.levelDropdown.innerHTML = '';
  LEVELS.forEach((lvl) => {
    const item = document.createElement('button');
    item.type = 'button';
    item.className = `level-dd-item${lvl.id === state.levelId ? ' active' : ''}`;
    item.setAttribute('role', 'menuitem');
    item.innerHTML = `
      <span class="level-dd-badge" aria-hidden="true">${lvl.badge}</span>
      <span class="level-dd-info">
        <span class="level-dd-title">${lvl.shortTitle}</span>
        <span class="level-dd-age">${lvl.ageRange}</span>
      </span>
    `;
    item.addEventListener('click', () => {
      dom.levelDropdown.classList.add('hidden');
      dom.levelBtn.setAttribute('aria-expanded', 'false');
      if (lvl.id !== state.levelId) {
        loadPlate(state.plate.id, lvl.id);
        showToast(`Niveau: ${lvl.shortTitle} (${lvl.ageRange})`);
      }
    });
    dom.levelDropdown.appendChild(item);
  });
}

function renderSettingsModal() {
  dom.settingsLevels.innerHTML = '';
  LEVELS.forEach((lvl) => {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = `settings-level-card${lvl.id === state.levelId ? ' active' : ''}`;
    card.innerHTML = `
      <div class="settings-level-top">
        <span>${lvl.badge} ${lvl.shortTitle}</span>
        <span class="age-tag">${lvl.ageRange}</span>
      </div>
      <div class="settings-level-desc">${lvl.description}</div>
    `;
    card.addEventListener('click', () => {
      if (lvl.id !== state.levelId) {
        loadPlate(state.plate.id, lvl.id);
      }
      renderSettingsModal();
    });
    dom.settingsLevels.appendChild(card);
  });

  const activeLevel = getLevelById(state.levelId);
  dom.settingsOpsSection.classList.toggle('hidden', !activeLevel.supportsOpsToggle);

  if (activeLevel.supportsOpsToggle) {
    const currentOps = getOpsForCurrentLevel();
    dom.settingsOps.innerHTML = '';
    const labels = { '+': '➕ Plus', '-': '➖ Min', '×': '✖️ Keer' };
    activeLevel.allowedOps.forEach((op) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      const isOn = currentOps.includes(op);
      btn.className = `op-toggle${isOn ? ' active' : ''}`;
      btn.textContent = labels[op] || op;
      btn.setAttribute('aria-pressed', String(isOn));
      btn.addEventListener('click', () => {
        let nextOps = isOn ? currentOps.filter((x) => x !== op) : [...currentOps, op];
        if (nextOps.length === 0) {
          showToast('Minimaal één soort som moet aan staan!');
          return;
        }
        const applyOps = () => {
          state.prefs = savePrefs({ opsByLevel: { [state.levelId]: nextOps } });
          loadPlate(state.plate.id, state.levelId, { forceNewSeed: true });
          renderSettingsModal();
        };
        if (Object.keys(state.filled).length > 0) {
          openConfirm({
            heading: '🔄 Sommen veranderen?',
            text: 'Als je het soort sommen verandert, begint deze kleurplaat opnieuw.',
            onConfirm: applyOps,
          });
        } else {
          applyOps();
        }
      });
      dom.settingsOps.appendChild(btn);
    });
  }

  const mode = getActiveMode();
  dom.modeDirectBtn.classList.toggle('active', mode === 'direct');
  dom.modeCheckBtn.classList.toggle('active', mode === 'check');
  dom.settingSound.checked = state.prefs.soundEnabled !== false;
  dom.settingSpeech.checked = Boolean(state.prefs.speechEnabled);
}

// ============ Modal & Zoom Utilities ============
function openModal(modalEl) {
  dom.levelDropdown.classList.add('hidden');
  dom.levelBtn.setAttribute('aria-expanded', 'false');
  modalEl.classList.remove('hidden');
}

function closeModal(modalEl) {
  modalEl.classList.add('hidden');
}

function setZoom(next) {
  state.zoom = Math.max(0.85, Math.min(2.0, Number(next.toFixed(2))));
  dom.svgMount.style.setProperty('--zoom', String(state.zoom));
  dom.canvasViewport.classList.toggle('is-zoomed', state.zoom > 1.001);
  dom.zoomResetBtn.textContent = `${Math.round(state.zoom * 100)}%`;
}

function getNativeFullscreenEl() {
  return document.fullscreenElement || document.webkitFullscreenElement || null;
}

function syncFullscreenUI() {
  const active = Boolean(getNativeFullscreenEl()) || document.body.classList.contains('is-fullscreen');
  if (dom.fullscreenBtn) {
    dom.fullscreenBtn.setAttribute('aria-pressed', String(active));
    dom.fullscreenBtn.title = active ? 'Volledig scherm sluiten (Esc / F)' : 'Volledig scherm (F)';
  }
  if (dom.settingFullscreenBtn) {
    dom.settingFullscreenBtn.textContent = active ? '⛶ Normaal scherm' : '⛶ Volledig scherm';
  }
}

async function toggleFullscreen() {
  const currentlyFullscreen =
    Boolean(getNativeFullscreenEl()) || document.body.classList.contains('is-fullscreen');

  if (currentlyFullscreen) {
    document.body.classList.remove('is-fullscreen');
    syncFullscreenUI();
    if (getNativeFullscreenEl()) {
      const exitFn = document.exitFullscreen || document.webkitExitFullscreen;
      if (exitFn) {
        try {
          await exitFn.call(document);
        } catch {
          // Ignore exit errors gracefully
        }
      }
    }
    state.nativeFullscreenActive = false;
    syncFullscreenUI();
    return;
  }

  // Enter CSS fullscreen immediately so button state & layout always update reliably
  document.body.classList.add('is-fullscreen');
  syncFullscreenUI();

  const root = document.documentElement;
  const reqFn = root.requestFullscreen || root.webkitRequestFullscreen;
  if (reqFn) {
    try {
      await reqFn.call(root);
      state.nativeFullscreenActive = Boolean(getNativeFullscreenEl());
    } catch {
      // Fall back silently to CSS-only fullscreen mode (e.g. iPad Safari / restricted webviews)
      state.nativeFullscreenActive = false;
    }
  }
  syncFullscreenUI();
}

function switchPlateByDelta(delta) {
  const idx = getPlateIndex(state.plate.id);
  const nextIdx = (idx + delta + PLATES.length) % PLATES.length;
  loadPlate(PLATES[nextIdx].id);
}

function openConfirm({ heading, text, onConfirm }) {
  dom.confirmHeading.textContent = heading;
  dom.confirmText.textContent = text;
  state.confirmAction = onConfirm;
  openModal(dom.confirmModal);
}

// ============ Event Wiring ============
function wireEvents() {
  dom.prevPlateBtn.addEventListener('click', () => switchPlateByDelta(-1));
  dom.nextPlateBtn.addEventListener('click', () => switchPlateByDelta(1));

  const openGallery = () => {
    renderGallery();
    openModal(dom.galleryModal);
  };
  dom.galleryBtn.addEventListener('click', openGallery);
  dom.starsBtn.addEventListener('click', openGallery);

  dom.levelBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const open = dom.levelDropdown.classList.contains('hidden');
    if (open) {
      renderLevelDropdown();
      dom.levelDropdown.classList.remove('hidden');
      dom.levelBtn.setAttribute('aria-expanded', 'true');
    } else {
      dom.levelDropdown.classList.add('hidden');
      dom.levelBtn.setAttribute('aria-expanded', 'false');
    }
  });

  document.addEventListener('click', (e) => {
    if (!e.target.closest('.level-menu-wrap')) {
      dom.levelDropdown.classList.add('hidden');
      dom.levelBtn.setAttribute('aria-expanded', 'false');
    }
  });

  if (dom.fullscreenBtn) {
    dom.fullscreenBtn.addEventListener('click', () => {
      toggleFullscreen();
    });
  }

  const onFsChange = () => {
    const activeNative = Boolean(getNativeFullscreenEl());
    if (activeNative) {
      state.nativeFullscreenActive = true;
      document.body.classList.add('is-fullscreen');
    } else if (state.nativeFullscreenActive) {
      state.nativeFullscreenActive = false;
      document.body.classList.remove('is-fullscreen');
    }
    syncFullscreenUI();
  };
  document.addEventListener('fullscreenchange', onFsChange);
  document.addEventListener('webkitfullscreenchange', onFsChange);

  dom.soundBtn.addEventListener('click', () => {
    state.prefs = savePrefs({ soundEnabled: !state.prefs.soundEnabled });
    syncAudioPrefs();
    if (sound.enabled) sound.playSelectColor(3);
  });

  dom.settingsBtn.addEventListener('click', () => {
    renderSettingsModal();
    openModal(dom.settingsModal);
  });

  dom.helpBtn.addEventListener('click', () => openModal(dom.helpModal));

  dom.speakBtn.addEventListener('click', () => {
    const active = getActiveUnsolvedEquation();
    if (active) {
      highlightSpeakingTarget(active.region.id);
      sound.speakDutch(describeEquationDutch(active.eq), { force: true });
    } else {
      highlightSpeakingTarget(null);
      sound.speakDutch(buildCurrentPromptSpeech(), { force: true });
    }
  });

  dom.telhulpBtn.addEventListener('click', () => triggerTelhulp());
  dom.telhulpClose.addEventListener('click', () => closeTelhulp());

  dom.undoBtn.addEventListener('click', handleUndo);

  dom.newSumsBtn.addEventListener('click', () => {
    const applyNewSums = () => {
      loadPlate(state.plate.id, state.levelId, { forceNewSeed: true });
      showToast('Nieuwe sommen gemaakt! 🎲');
    };
    if (Object.keys(state.filled).length > 0) {
      openConfirm({
        heading: '🎲 Nieuwe sommen?',
        text: 'Je hebt al een stukje gekleurd. Wil je nieuwe sommen en opnieuw beginnen?',
        onConfirm: applyNewSums,
      });
    } else {
      applyNewSums();
    }
  });

  dom.resetBtn.addEventListener('click', () => {
    if (Object.keys(state.filled).length === 0) return;
    openConfirm({
      heading: '🔄 Opnieuw beginnen?',
      text: 'Wil je alle kleuren van deze plaat weer weghalen?',
      onConfirm: () => {
        clearPlateProgress(state.plate.id, state.levelId);
        loadPlate(state.plate.id, state.levelId, { forceNewSeed: true });
        showToast('Kleurplaat is weer schoon!');
      },
    });
  });

  dom.confirmYesBtn.addEventListener('click', () => {
    const fn = state.confirmAction;
    state.confirmAction = null;
    closeModal(dom.confirmModal);
    if (typeof fn === 'function') fn();
  });

  dom.zoomOutBtn.addEventListener('click', () => setZoom(state.zoom - 0.15));
  dom.zoomResetBtn.addEventListener('click', () => setZoom(1));
  dom.zoomInBtn.addEventListener('click', () => setZoom(state.zoom + 0.15));

  dom.downloadBtn.addEventListener('click', () => {
    const level = getLevelById(state.levelId);
    const allDone = state.plate.regions.every((r) => state.filled[r.id] === r.colorIdx);
    downloadPlatePng(dom.plateSvg, state.plate, level.shortTitle, { cleanArtwork: allDone });
  });

  dom.printBtn.addEventListener('click', () => {
    const hasProgress = Object.keys(state.filled).length > 0;
    printPlate(hasProgress ? 'artwork' : 'worksheet');
  });

  dom.checkBtn.addEventListener('click', handleCheckAll);

  // Settings modal handlers
  dom.modeDirectBtn.addEventListener('click', () => {
    state.prefs = savePrefs({ mode: 'direct' });
    state.wrongRegionIds.clear();
    state.checkedOnce = false;
    state.history = [];
    dom.undoBtn.disabled = true;
    // Drop incorrectly filled cells when switching back to Direct mode
    let cleared = 0;
    state.plate.regions.forEach((r) => {
      if (state.filled[r.id] !== undefined && state.filled[r.id] !== r.colorIdx) {
        delete state.filled[r.id];
        cleared += 1;
      }
    });
    if (cleared > 0) {
      showToast(`${cleared} fout vakje${cleared === 1 ? '' : 's'} weer wit gemaakt.`);
    }
    persistProgress();
    renderHeader();
    renderPlateSvg();
    renderPalette();
    updateProgress();
    updateDefaultSomPrompt();
    renderSettingsModal();
    if (state.plate.regions.every((r) => state.filled[r.id] === r.colorIdx)) {
      closeModal(dom.settingsModal);
      handlePlateVictory();
    }
  });

  dom.modeCheckBtn.addEventListener('click', () => {
    state.prefs = savePrefs({ mode: 'check' });
    state.wrongRegionIds.clear();
    state.checkedOnce = false;
    renderHeader();
    renderPlateSvg();
    renderPalette();
    updateProgress();
    updateCheckUI();
    updateDefaultSomPrompt();
    renderSettingsModal();
  });

  dom.settingSound.addEventListener('change', (e) => {
    state.prefs = savePrefs({ soundEnabled: e.target.checked });
    syncAudioPrefs();
  });

  dom.settingSpeech.addEventListener('change', (e) => {
    state.prefs = savePrefs({ speechEnabled: e.target.checked });
    syncAudioPrefs();
  });

  if (dom.settingFullscreenBtn) {
    dom.settingFullscreenBtn.addEventListener('click', () => {
      closeModal(dom.settingsModal);
      toggleFullscreen();
    });
  }

  dom.printWorksheetBtn.addEventListener('click', () => {
    closeModal(dom.settingsModal);
    printPlate('worksheet');
  });

  dom.printArtworkBtn.addEventListener('click', () => {
    closeModal(dom.settingsModal);
    printPlate('artwork');
  });

  // Victory modal actions
  dom.victoryDownloadBtn.addEventListener('click', () => {
    const level = getLevelById(state.levelId);
    downloadPlatePng(dom.plateSvg, state.plate, level.shortTitle, { cleanArtwork: true });
  });
  dom.victoryPrintBtn.addEventListener('click', () => {
    closeModal(dom.victoryModal);
    printPlate('artwork');
  });
  dom.victoryReplayBtn.addEventListener('click', () => {
    closeModal(dom.victoryModal);
    clearPlateProgress(state.plate.id, state.levelId);
    loadPlate(state.plate.id, state.levelId, { forceNewSeed: true });
  });
  dom.victoryNextBtn.addEventListener('click', () => {
    closeModal(dom.victoryModal);
    switchPlateByDelta(1);
  });

  // Generic modal close buttons & backdrops
  document.querySelectorAll('[data-close]').forEach((el) => {
    el.addEventListener('click', () => {
      const id = el.getAttribute('data-close');
      const modal = document.getElementById(id);
      if (modal) closeModal(modal);
    });
  });

  // Keyboard shortcuts
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      const openModals = document.querySelectorAll('.modal:not(.hidden)');
      const ddOpen = !dom.levelDropdown.classList.contains('hidden');
      openModals.forEach((m) => closeModal(m));
      dom.levelDropdown.classList.add('hidden');
      dom.levelBtn.setAttribute('aria-expanded', 'false');
      if (openModals.length === 0 && !ddOpen && document.body.classList.contains('is-fullscreen')) {
        toggleFullscreen();
      }
      return;
    }

    const modalOpen = Boolean(document.querySelector('.modal:not(.hidden)'));
    if (modalOpen) return;

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      handleUndo();
      return;
    }
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (!dom.levelDropdown.classList.contains('hidden')) return;
    if (e.key.toLowerCase() === 'f') {
      toggleFullscreen();
    } else if (e.key === 'ArrowLeft') {
      switchPlateByDelta(-1);
    } else if (e.key === 'ArrowRight') {
      switchPlateByDelta(1);
    } else if (/^[1-8]$/.test(e.key)) {
      const idx = Number(e.key) - 1;
      if (idx < state.plate.palette.length) {
        selectColor(idx);
      }
    }
  });
}

// ============ Boot ============
function init() {
  syncAudioPrefs();
  wireEvents();
  const startPlateId = state.prefs.lastPlateId || PLATES[0].id;
  const startLevelId = state.prefs.levelId || 'plus10';
  loadPlate(startPlateId, startLevelId);
}

init();

// Safe localStorage persistence for preferences, in-progress plates, and earned stars

const STORAGE_KEY = 'reken_kleurplaten_v1';

const DEFAULT_STATE = {
  prefs: {
    levelId: 'plus10',
    mode: 'direct', // 'direct' | 'check'
    soundEnabled: true,
    speechEnabled: false,
    opsByLevel: {
      plusmin10: ['+', '-'],
      rekenen20: ['+', '-'],
      tafels: ['×'],
    },
    lastPlateId: 'beer-strikje',
  },
  progress: {}, // key: `${plateId}__${levelId}` -> { filled: {}, seed, ops, updatedAt }
  completed: {}, // key: plateId -> { levels: [levelId, ...] }
};

function cloneDefaultState() {
  return JSON.parse(JSON.stringify(DEFAULT_STATE));
}

function readRaw() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return cloneDefaultState();
    const parsed = JSON.parse(raw);
    return {
      prefs: {
        ...DEFAULT_STATE.prefs,
        ...(parsed.prefs || {}),
        opsByLevel: {
          ...DEFAULT_STATE.prefs.opsByLevel,
          ...((parsed.prefs && parsed.prefs.opsByLevel) || {}),
        },
      },
      progress: parsed.progress && typeof parsed.progress === 'object' ? parsed.progress : {},
      completed: parsed.completed && typeof parsed.completed === 'object' ? parsed.completed : {},
    };
  } catch {
    return cloneDefaultState();
  }
}

function writeRaw(data) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore quota/privacy-mode errors gracefully
  }
}

function progressKey(plateId, levelId) {
  return `${plateId}__${levelId}`;
}

export function loadPrefs() {
  return readRaw().prefs;
}

export function savePrefs(partial) {
  const data = readRaw();
  data.prefs = {
    ...data.prefs,
    ...partial,
    opsByLevel: {
      ...data.prefs.opsByLevel,
      ...(partial.opsByLevel || {}),
    },
  };
  writeRaw(data);
  return data.prefs;
}

export function loadPlateProgress(plateId, levelId) {
  const data = readRaw();
  return data.progress[progressKey(plateId, levelId)] || null;
}

export function savePlateProgress(plateId, levelId, { filled, seed, ops }) {
  const data = readRaw();
  data.progress[progressKey(plateId, levelId)] = {
    filled: { ...filled },
    seed,
    ops: [...ops],
    updatedAt: Date.now(),
  };
  writeRaw(data);
}

export function clearPlateProgress(plateId, levelId) {
  const data = readRaw();
  delete data.progress[progressKey(plateId, levelId)];
  writeRaw(data);
}

export function markPlateCompleted(plateId, levelId) {
  const data = readRaw();
  const entry = data.completed[plateId] || { levels: [] };
  if (!entry.levels.includes(levelId)) {
    entry.levels.push(levelId);
  }
  data.completed[plateId] = entry;
  writeRaw(data);
  return data.completed;
}

export function loadCompletedMap() {
  return readRaw().completed;
}

export function getTotalStars(completedMap) {
  const map = completedMap || loadCompletedMap();
  return Object.values(map).reduce(
    (sum, entry) => sum + (Array.isArray(entry.levels) ? entry.levels.length : 0),
    0
  );
}

export function loadAllProgress() {
  return readRaw().progress;
}

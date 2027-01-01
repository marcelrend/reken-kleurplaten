// 6 progressive math levels tailored for Dutch kids aged 4-8 (Groep 1 t/m 4/5)

export const LEVELS = [
  {
    id: 'cijfers',
    shortTitle: 'Cijfers',
    title: 'Cijfers herkennen',
    ageRange: '4–5 jaar',
    badge: '🔢',
    description: 'Zoek hetzelfde cijfer (1 t/m 8) op het verfpotje.',
    defaultOps: [],
    allowedOps: [],
    supportsOpsToggle: false,
  },
  {
    id: 'tellen',
    shortTitle: 'Tellen',
    title: 'Stippen tellen',
    ageRange: '4–6 jaar',
    badge: '🎲',
    description: 'Tel de stippen en kies het goede getal (1 t/m 8).',
    defaultOps: [],
    allowedOps: [],
    supportsOpsToggle: false,
  },
  {
    id: 'plus10',
    shortTitle: 'Plus tot 10',
    title: 'Plus-sommen tot 10',
    ageRange: '5–6 jaar',
    badge: '➕',
    description: 'Makkelijke plussommen met antwoorden tot en met 10.',
    defaultOps: ['+'],
    allowedOps: ['+'],
    supportsOpsToggle: false,
  },
  {
    id: 'plusmin10',
    shortTitle: 'Rekenen tot 10',
    title: 'Plus & Min tot 10',
    ageRange: '6–7 jaar',
    badge: '⚖️',
    description: 'Plussommen en minsommen met antwoorden van 1 t/m 10.',
    defaultOps: ['+', '-'],
    allowedOps: ['+', '-'],
    supportsOpsToggle: true,
  },
  {
    id: 'rekenen20',
    shortTitle: 'Rekenen tot 20',
    title: 'Plus & Min tot 20',
    ageRange: '7–8 jaar',
    badge: '🚀',
    description: 'Sommen tot en met 20, ook over het tiental heen.',
    defaultOps: ['+', '-'],
    allowedOps: ['+', '-'],
    supportsOpsToggle: true,
  },
  {
    id: 'tafels',
    shortTitle: 'Tafels & Mix',
    title: 'Tafels van 1, 2, 3, 4, 5 en 10',
    ageRange: '7–8+ jaar',
    badge: '✖️',
    description: 'Keersommen van de tafels (en eventueel mix met + of −).',
    defaultOps: ['×'],
    allowedOps: ['×', '+', '-'],
    supportsOpsToggle: true,
  },
];

export const TABLE_FACTORS = [1, 2, 3, 4, 5, 10];

export function getLevelById(id) {
  return LEVELS.find((lvl) => lvl.id === id) || LEVELS[2];
}

export function getEffectiveOps(levelId, userOps) {
  const level = getLevelById(levelId);
  if (!level.supportsOpsToggle) {
    return [...level.defaultOps];
  }
  const filtered = (Array.isArray(userOps) ? userOps : []).filter((op) =>
    level.allowedOps.includes(op)
  );
  if (filtered.length > 0) return filtered;
  return [...level.defaultOps];
}

// Deterministic PRNG (Mulberry32) so reloading a saved puzzle reproduces exact sums
function createRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(arr, rng) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function pickUniqueNumbers(pool, count, rng) {
  const unique = [...new Set(pool)];
  if (unique.length <= count) {
    return unique.sort((a, b) => a - b);
  }
  const chosen = shuffle(unique, rng).slice(0, count);
  return chosen.sort((a, b) => a - b);
}

// Build candidate expressions for a given target answer & level/ops
function getCandidateItems(answer, levelId, ops) {
  const candidates = [];

  if (levelId === 'cijfers') {
    return [{ answer, display: String(answer), kind: 'number', a: answer, b: 0, op: 'num' }];
  }

  if (levelId === 'tellen') {
    return [{ answer, display: String(answer), kind: 'dots', a: answer, b: 0, op: 'dots' }];
  }

  if (levelId === 'plus10') {
    for (let a = 1; a < answer; a += 1) {
      const b = answer - a;
      if (b >= 1) {
        candidates.push({ answer, display: `${a} + ${b}`, kind: 'expr', a, b, op: '+' });
      }
    }
    if (candidates.length === 0) {
      candidates.push({ answer, display: `${answer} + 0`, kind: 'expr', a: answer, b: 0, op: '+' });
    }
    return candidates;
  }

  if (levelId === 'plusmin10') {
    if (ops.includes('+')) {
      for (let a = 1; a < answer; a += 1) {
        const b = answer - a;
        if (b >= 1) {
          candidates.push({ answer, display: `${a} + ${b}`, kind: 'expr', a, b, op: '+' });
        }
      }
      if (answer === 1 && !ops.includes('-')) {
        candidates.push({ answer: 1, display: '1 + 0', kind: 'expr', a: 1, b: 0, op: '+' });
      }
    }
    if (ops.includes('-')) {
      for (let b = 1; b <= 10 - answer; b += 1) {
        const a = answer + b;
        if (a <= 10) {
          candidates.push({ answer, display: `${a} − ${b}`, kind: 'expr', a, b, op: '-' });
        }
      }
      if (answer === 10 && !ops.includes('+')) {
        candidates.push({ answer: 10, display: '10 − 0', kind: 'expr', a: 10, b: 0, op: '-' });
      }
    }
    return candidates;
  }

  if (levelId === 'rekenen20') {
    if (ops.includes('+')) {
      const minA = Math.max(1, answer - 10);
      const maxA = Math.min(answer - 1, 14);
      for (let a = minA; a <= maxA; a += 1) {
        const b = answer - a;
        if (b >= 1 && b <= 12) {
          candidates.push({ answer, display: `${a} + ${b}`, kind: 'expr', a, b, op: '+' });
        }
      }
      if (candidates.length === 0 && answer >= 2) {
        for (let a = 1; a < answer; a += 1) {
          candidates.push({ answer, display: `${a} + ${answer - a}`, kind: 'expr', a, b: answer - a, op: '+' });
        }
      }
    }
    if (ops.includes('-')) {
      for (let b = 2; b <= 20 - answer; b += 1) {
        const a = answer + b;
        if (a <= 20 && b <= 10) {
          candidates.push({ answer, display: `${a} − ${b}`, kind: 'expr', a, b, op: '-' });
        }
      }
      if (candidates.filter((c) => c.op === '-').length === 0 && answer < 20) {
        const a = answer + 1;
        candidates.push({ answer, display: `${a} − 1`, kind: 'expr', a, b: 1, op: '-' });
      }
    }
    return candidates;
  }

  if (levelId === 'tafels') {
    if (ops.includes('×')) {
      for (const f of TABLE_FACTORS) {
        if (answer % f === 0) {
          const other = answer / f;
          if (other >= 1 && other <= 10) {
            // Avoid only trivial 1×answer when richer facts exist
            candidates.push({ answer, display: `${other} × ${f}`, kind: 'expr', a: other, b: f, op: '×' });
            if (other !== f && TABLE_FACTORS.includes(other)) {
              candidates.push({ answer, display: `${f} × ${other}`, kind: 'expr', a: f, b: other, op: '×' });
            }
          }
        }
      }
    }
    if (ops.includes('+')) {
      const start = Math.max(2, Math.floor(answer * 0.25));
      for (let a = start; a <= Math.min(answer - 2, 20); a += 1) {
        const b = answer - a;
        if (b >= 2 && b <= 20) {
          candidates.push({ answer, display: `${a} + ${b}`, kind: 'expr', a, b, op: '+' });
        }
      }
    }
    if (ops.includes('-')) {
      for (let b = 2; b <= 10; b += 1) {
        const a = answer + b;
        if (a <= 50) {
          candidates.push({ answer, display: `${a} − ${b}`, kind: 'expr', a, b, op: '-' });
        }
      }
    }
    // Deduplicate display strings
    const seen = new Set();
    return candidates.filter((c) => {
      if (seen.has(c.display)) return false;
      seen.add(c.display);
      return true;
    });
  }

  return [{ answer, display: String(answer), kind: 'number', a: answer, b: 0, op: 'num' }];
}

function getAnswerPool(levelId, ops, count) {
  if (levelId === 'cijfers' || levelId === 'tellen') {
    const pool = [];
    for (let n = 1; n <= Math.max(8, count); n += 1) pool.push(n);
    return pool;
  }

  if (levelId === 'plus10') {
    return [2, 3, 4, 5, 6, 7, 8, 9, 10];
  }

  if (levelId === 'plusmin10') {
    if (ops.length === 1 && ops[0] === '+') {
      return [2, 3, 4, 5, 6, 7, 8, 9, 10];
    }
    if (ops.length === 1 && ops[0] === '-') {
      return [1, 2, 3, 4, 5, 6, 7, 8, 9];
    }
    return [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  }

  if (levelId === 'rekenen20') {
    // Rich mix around and over 10
    if (ops.length === 1 && ops[0] === '+') {
      return [6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20];
    }
    if (ops.length === 1 && ops[0] === '-') {
      return [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16];
    }
    return [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18];
  }

  if (levelId === 'tafels') {
    // Curated answers that have multiple nice factorizations across tables 1,2,3,4,5,10
    if (ops.includes('×')) {
      return [4, 6, 8, 9, 10, 12, 15, 16, 18, 20, 24, 25, 30, 40];
    }
    return [6, 8, 10, 12, 14, 15, 16, 18, 20, 24, 25, 30];
  }

  return [1, 2, 3, 4, 5, 6, 7, 8];
}

export function generatePuzzleAssignment(plate, levelId, userOps, seed = Date.now()) {
  const rng = createRng(seed);
  const ops = getEffectiveOps(levelId, userOps);
  const count = plate.palette.length;
  const pool = getAnswerPool(levelId, ops, count);

  let targetAnswers;
  if (levelId === 'cijfers' || levelId === 'tellen') {
    // Always 1..N sequentially for youngest learners
    targetAnswers = Array.from({ length: count }, (_, i) => i + 1);
  } else {
    // Pick N unique numbers sorted ascending so kids scan the palette smoothly
    targetAnswers = pickUniqueNumbers(pool, count, rng);
  }

  // Group regions by colorIdx so we can distribute varied equations & mixed ops evenly
  const regionsByColor = Array.from({ length: count }, () => []);
  plate.regions.forEach((region) => {
    regionsByColor[region.colorIdx].push(region);
  });

  const equations = {};

  regionsByColor.forEach((group, colorIdx) => {
    const answer = targetAnswers[colorIdx] !== undefined ? targetAnswers[colorIdx] : colorIdx + 1;
    const allCandidates = getCandidateItems(answer, levelId, ops);

    // Balance operations if multiple ops are active (e.g., '+' and '-')
    let orderedCandidates;
    if (ops.length > 1 && levelId !== 'cijfers' && levelId !== 'tellen') {
      const buckets = ops.map((op) => shuffle(allCandidates.filter((c) => c.op === op), rng));
      // Prefer non-trivial (b !== 0 and not ×1) first within each bucket
      buckets.forEach((bkt) => {
        bkt.sort((x, y) => {
          const xTriv = x.b === 0 || (x.op === '×' && (x.a === 1 || x.b === 1)) ? 1 : 0;
          const yTriv = y.b === 0 || (y.op === '×' && (y.a === 1 || y.b === 1)) ? 1 : 0;
          return xTriv - yTriv;
        });
      });
      orderedCandidates = [];
      let placed = true;
      while (placed) {
        placed = false;
        for (const bkt of buckets) {
          if (bkt.length > 0) {
            orderedCandidates.push(bkt.shift());
            placed = true;
          }
        }
      }
      // Rotate starting op per colorIdx so colors don't all start with the same op
      if (orderedCandidates.length > 1) {
        const shift = colorIdx % ops.length;
        orderedCandidates = [
          ...orderedCandidates.slice(shift),
          ...orderedCandidates.slice(0, shift),
        ];
      }
    } else {
      orderedCandidates = shuffle(allCandidates, rng);
      if (levelId === 'tafels') {
        orderedCandidates.sort((x, y) => {
          const xTriv = x.op === '×' && (x.a === 1 || x.b === 1) ? 1 : 0;
          const yTriv = y.op === '×' && (y.a === 1 || y.b === 1) ? 1 : 0;
          return xTriv - yTriv;
        });
      }
    }

    if (orderedCandidates.length === 0) {
      orderedCandidates = [{ answer, display: String(answer), kind: 'number', a: answer, b: 0, op: 'num' }];
    }

    group.forEach((region, idx) => {
      const picked = orderedCandidates[idx % orderedCandidates.length];
      equations[region.id] = { ...picked, colorIdx };
    });
  });

  return {
    plateId: plate.id,
    levelId,
    ops,
    seed: seed >>> 0,
    targetAnswers, // array length == plate.palette.length, ascending
    equations, // { [regionId]: { answer, display, kind, a, b, op, colorIdx } }
  };
}

export function evaluateEquation(item) {
  if (!item) return NaN;
  switch (item.op) {
    case 'num':
    case 'dots':
      return item.a;
    case '+':
      return item.a + item.b;
    case '-':
      return item.a - item.b;
    case '×':
      return item.a * item.b;
    default:
      return NaN;
  }
}

export function describeEquationDutch(item) {
  if (!item) return '';
  if (item.kind === 'number') {
    return `Zoek het cijfer ${item.answer}.`;
  }
  if (item.kind === 'dots') {
    return `Tel de stippen. Hoeveel zijn het er?`;
  }
  if (item.op === '+') {
    return `Hoeveel is ${item.a} plus ${item.b}?`;
  }
  if (item.op === '-') {
    return `Hoeveel is ${item.a} min ${item.b}?`;
  }
  if (item.op === '×') {
    return `Hoeveel is ${item.a} keer ${item.b}?`;
  }
  return `Hoeveel is ${item.display}?`;
}

// Structured Dutch "rekenrekje" model for the Telhulp hint drawer
export function buildTelhulpModel(item) {
  if (!item) return null;

  if (item.kind === 'number') {
    return {
      type: 'number',
      title: `Cijfer ${item.answer}`,
      caption: `Tel de kralen en zoek het verfpotje met nummer ${item.answer}!`,
      groups: [{ count: item.answer, style: 'primary', label: `${item.answer}` }],
      answer: item.answer,
    };
  }

  if (item.kind === 'dots') {
    return {
      type: 'dots',
      title: 'Tel de stippen',
      caption: `Groepjes van 5 helpen je snel tellen!`,
      groups: [{ count: item.answer, style: 'primary', label: 'stippen' }],
      answer: item.answer,
    };
  }

  if (item.op === '+') {
    const aWord = item.a === 1 ? '1 blauwe kraal' : `${item.a} blauwe kralen`;
    const bWord = item.b === 1 ? '1 oranje kraal' : `${item.b} oranje kralen`;
    return {
      type: 'add',
      title: `${item.a} + ${item.b} = ?`,
      caption: `Begin met ${aWord} en doe er ${bWord} bij.`,
      a: item.a,
      b: item.b,
      answer: item.answer,
    };
  }

  if (item.op === '-') {
    const aWord = item.a === 1 ? '1 kraal' : `${item.a} kralen`;
    return {
      type: 'sub',
      title: `${item.a} − ${item.b} = ?`,
      caption: `Start met ${aWord} en streep er ${item.b} weg. Hoeveel blijven er over?`,
      a: item.a,
      b: item.b,
      answer: item.answer,
    };
  }

  if (item.op === '×') {
    return {
      type: 'mul',
      title: `${item.a} × ${item.b} = ?`,
      caption: `Dat zijn ${item.a} groepjes van ${item.b}. Tel ze bij elkaar!`,
      rows: item.a,
      cols: item.b,
      answer: item.answer,
    };
  }

  return null;
}

// Standard die / subitizing dot coordinates normalized inside a [-1..1] square
export function getDotPattern(n) {
  switch (n) {
    case 1:
      return [[0, 0]];
    case 2:
      return [[-0.5, -0.45], [0.5, 0.45]];
    case 3:
      return [[-0.55, -0.48], [0, 0], [0.55, 0.48]];
    case 4:
      return [[-0.5, -0.48], [0.5, -0.48], [-0.5, 0.48], [0.5, 0.48]];
    case 5:
      return [[-0.55, -0.5], [0.55, -0.5], [0, 0], [-0.55, 0.5], [0.55, 0.5]];
    case 6:
      return [
        [-0.55, -0.52], [0.55, -0.52],
        [-0.55, 0], [0.55, 0],
        [-0.55, 0.52], [0.55, 0.52],
      ];
    case 7:
      return [
        [-0.65, -0.5], [0, -0.5], [0.65, -0.5],
        [0, 0],
        [-0.65, 0.5], [0, 0.5], [0.65, 0.5],
      ];
    case 8:
      return [
        [-0.72, -0.46], [-0.24, -0.46], [0.24, -0.46], [0.72, -0.46],
        [-0.72, 0.46], [-0.24, 0.46], [0.24, 0.46], [0.72, 0.46],
      ];
    default: {
      // Fallback 2-row grid for numbers > 8
      const cols = Math.ceil(n / 2);
      const pts = [];
      for (let i = 0; i < n; i += 1) {
        const row = i < cols ? 0 : 1;
        const col = row === 0 ? i : i - cols;
        const rowCount = row === 0 ? cols : n - cols;
        const x = rowCount === 1 ? 0 : -0.75 + (1.5 * col) / (rowCount - 1);
        const y = row === 0 ? -0.44 : 0.44;
        pts.push([x, y]);
      }
      return pts;
    }
  }
}

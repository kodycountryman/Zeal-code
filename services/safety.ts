// One safety filter for every path that suggests a movement: workout, warm-up, cool-down,
// core finisher, cardio add-on, race simulation and swaps. Pure (no React Native imports)
// so scripts/audit/safety-check.js can run it.

export const BODY_AREAS = [
  { id: 'shoulder', label: 'Shoulder' },
  { id: 'elbow', label: 'Elbow' },
  { id: 'wrist', label: 'Wrist' },
  { id: 'neck', label: 'Neck' },
  { id: 'lower_back', label: 'Lower back' },
  { id: 'hip', label: 'Hip' },
  { id: 'knee', label: 'Knee' },
  { id: 'ankle', label: 'Ankle' },
] as const;

export type BodyArea = (typeof BODY_AREAS)[number]['id'];

export interface SafetyProfile {
  specialLifeCase?: string;
  specialLifeCaseDetail?: string;
  fitnessLevel?: string;
  /** For tests. Defaults to now. */
  today?: Date;
}

/** The parts of a database exercise the rules look at. */
export interface SafetyExercise {
  name: string;
  movement_pattern?: string;
  difficulty_tier?: string;
  position?: string;
  spinal_load?: string;
  contraindication_tags?: readonly string[];
}

export interface HealthDetail {
  areas: BodyArea[];
  /** Areas set to Avoid; every other ticked area is Be careful. */
  avoid: BodyArea[];
  /** What a Be careful area does to a move that still loads it: swap for a safer one first (default), or keep it lighter. */
  mode: 'safer' | 'lighter';
  /** Disability only: seated and lying movements. */
  seatedOnly: boolean;
  note: string;
}

const AREA_CASES = new Set(['injury', 'disability', 'chronic_pain']);

export function usesBodyAreas(specialLifeCase: string): boolean {
  return AREA_CASES.has(specialLifeCase);
}

// Older profiles hold free text such as "torn ACL" or "back pain".
const AREA_WORDS: [BodyArea, RegExp][] = [
  ['shoulder', /shoulder|rotator|labrum|ac joint/],
  ['elbow', /elbow/],
  ['wrist', /wrist|carpal|hand\b/],
  ['neck', /neck|cervical/],
  ['lower_back', /back|lumbar|dis[ck]\b|herniat|sciatic|spine|spinal/],
  ['hip', /\bhips?\b|groin/],
  ['knee', /knee|\bacl\b|\bmcl\b|meniscus|patell/],
  ['ankle', /ankle|achilles|\bfoot\b|feet|plantar|shin/],
];

export function parseHealthDetail(detail: string | undefined): HealthDetail {
  // Not trimmed here: the note is typed into a field, spaces and all.
  const text = detail ?? '';
  if (text.startsWith('areas:')) {
    const noteAt = text.indexOf(';note:');
    const note = noteAt >= 0 ? text.slice(noteAt + 6) : '';
    const [areaPart, ...flags] = (noteAt >= 0 ? text.slice(0, noteAt) : text).split(';');
    const picked = areaPart.slice(6).split(',');
    const avoidFlag = flags.find(f => f.startsWith('avoid:'));
    const avoided = avoidFlag ? avoidFlag.slice(6).split(',') : [];
    const areas = BODY_AREAS.map(a => a.id).filter(id => picked.includes(id));
    return {
      areas,
      avoid: areas.filter(id => avoided.includes(id)),
      mode: flags.includes('mode:lighter') ? 'lighter' : 'safer',
      seatedOnly: flags.includes('seated:1'),
      note,
    };
  }
  const lower = text.toLowerCase();
  return {
    areas: AREA_WORDS.filter(([, words]) => words.test(lower)).map(([area]) => area),
    // Older typed notes were always handled strictly, so they stay that way.
    avoid: AREA_WORDS.filter(([, words]) => words.test(lower)).map(([area]) => area),
    mode: 'safer',
    seatedOnly: false,
    note: text.trim(),
  };
}

export function formatHealthDetail({ areas, avoid, mode, seatedOnly, note }: HealthDetail): string {
  const ordered = BODY_AREAS.map(a => a.id).filter(id => areas.includes(id));
  const avoided = ordered.filter(id => avoid.includes(id));
  return `areas:${ordered.join(',')}${avoided.length ? `;avoid:${avoided.join(',')}` : ''}${mode === 'lighter' ? ';mode:lighter' : ''}${seatedOnly ? ';seated:1' : ''}${note ? `;note:${note}` : ''}`;
}

/** Weeks pregnant from a mm/dd/yyyy due date, or null when it can't be worked out. */
function weeksPregnant(dueDate: string, today: Date): number | null {
  const match = dueDate.trim().match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (!match) return null;
  const due = new Date(Number(match[3]), Number(match[1]) - 1, Number(match[2]));
  const weeks = 40 - (due.getTime() - today.getTime()) / (7 * 86400000);
  // A due date more than 40 weeks away, or long past, is probably a typo.
  return weeks >= 0 && weeks <= 44 ? weeks : null;
}

/** 1, 2 or 3; null means unknown, which gets the strictest rules. */
export function pregnancyTrimester(dueDate: string | undefined, today = new Date()): 1 | 2 | 3 | null {
  const weeks = weeksPregnant(dueDate ?? '', today);
  if (weeks === null) return null;
  return weeks < 14 ? 1 : weeks < 28 ? 2 : 3;
}

const AREA_TAGS: Record<BodyArea, string[]> = {
  shoulder: ['shoulder_injury', 'shoulder_impingement', 'overhead_restricted'],
  elbow: ['elbow_injury'],
  wrist: ['wrist_injury', 'carpal_tunnel'],
  neck: ['neck_injury'],
  lower_back: ['lower_back_injury', 'herniated_disc'],
  hip: ['hip_injury', 'hip_replacement'],
  knee: ['knee_injury', 'acl_tear'],
  ankle: ['ankle_injury'],
};

// Movements the database tags miss for an area.
const AREA_NAMES: Partial<Record<BodyArea, RegExp>> = {
  shoulder: /snow angel|prone lat pulldown/i,
  elbow: /\bdips?\b|diamond push|close-grip|barbell curl|pull-up|handstand/i,
  knee: /clean|snatch/i,
  hip: /lunge|split squat|clean|snatch/i,
};

/** A plain "<area>_injury" tag means the movement loads the area; any other tag names a specific condition. */
const isSevereTag = (tag: string) => !tag.endsWith('_injury');

const OLYMPIC = /\b(clean|snatch|jerk)\b/i;
const IMPACT = /jump|\bhop|\brun\b|running|sprint|skip|burpee|double under|high knees|butt kicks|skater|star jump|plyo|battle rope/i;
const RUNNING = /\brun\b|running|sprint|shuttle/i;
const FALL_RISK = /box|pistol|handstand|rope climb|muscle-up/i;
const TRUNK_FLEXION = /crunch|sit-up|leg raise|toes-to-bar|knees-to-elbow|russian twist|v-up|teaser|hundred|roll-up|criss-cross|hollow|rollout|leg stretch/i;
const FACE_DOWN = /lying leg curl|superman|^prone |snow angel|swimming|back extension|foam roll quads/i;

const isImpact = (ex: SafetyExercise) => ex.movement_pattern === 'plyometric' || IMPACT.test(ex.name);

/** Careful areas an allowed movement still loads: the engine ranks these lower and later lightens them. */
export function areasToWatch(ex: SafetyExercise, profile: SafetyProfile): BodyArea[] {
  const { specialLifeCase = 'none', specialLifeCaseDetail = '' } = profile;
  if (!usesBodyAreas(specialLifeCase)) return [];
  const { areas, avoid } = parseHealthDetail(specialLifeCaseDetail);
  const tags = ex.contraindication_tags ?? [];
  return areas.filter(a => !avoid.includes(a) && tags.some(t => AREA_TAGS[a].includes(t)));
}

/** Lighter weight keeps loading moves in rotation and lightens them; Safer exercise ranks them last. */
export function healthMode(profile: SafetyProfile): 'safer' | 'lighter' {
  return usesBodyAreas(profile.specialLifeCase ?? 'none') ? parseHealthDetail(profile.specialLifeCaseDetail).mode : 'safer';
}

/** One line shown with a move that was lightened. */
export function lighterTip(areas: BodyArea[]): string {
  const names = areas.map(a => BODY_AREAS.find(b => b.id === a)?.label.toLowerCase() ?? a);
  return `Lighter and slower for your ${names.join(' and ')}. Stop if it hurts.`;
}

/** True when nothing about the profile restricts movements. */
export function hasSafetyRules({ specialLifeCase, specialLifeCaseDetail, fitnessLevel }: SafetyProfile): boolean {
  if (fitnessLevel === 'beginner') return true;
  if (specialLifeCase === 'pregnant' || specialLifeCase === 'postpartum' || specialLifeCase === 'chronic_pain') return true;
  if (specialLifeCase === 'injury' || specialLifeCase === 'disability') {
    const { areas, seatedOnly } = parseHealthDetail(specialLifeCaseDetail);
    return areas.length > 0 || (specialLifeCase === 'disability' && seatedOnly);
  }
  return false;
}

export function isExerciseSafe(ex: SafetyExercise, profile: SafetyProfile): boolean {
  const { specialLifeCase = 'none', specialLifeCaseDetail = '', fitnessLevel, today } = profile;
  const tags = ex.contraindication_tags ?? [];
  const advanced = ex.difficulty_tier === 'advanced';
  const heavySpine = ex.spinal_load === 'heavy';

  if (fitnessLevel === 'beginner' && (advanced || OLYMPIC.test(ex.name))) return false;

  if (specialLifeCase === 'pregnant') {
    const trimester = pregnancyTrimester(specialLifeCaseDetail, today);
    const stage = trimester ?? 3;
    // Unknown date: every pregnancy tag applies.
    const blocked = ['pregnancy_t1', 'pregnancy_t2', 'pregnancy_t3'].slice(0, stage);
    if (tags.some(t => blocked.includes(t))) return false;
    if (advanced || heavySpine || OLYMPIC.test(ex.name)) return false;
    const running = RUNNING.test(ex.name);
    if (isImpact(ex) && !(running && stage < 3)) return false;
    if (running && stage >= 3) return false;
    if (stage >= 2) {
      if (ex.position === 'supine' || FACE_DOWN.test(ex.name)) return false;
      if (TRUNK_FLEXION.test(ex.name) || FALL_RISK.test(ex.name)) return false;
    }
    // Late on, floor planks and push-ups give way to incline versions.
    if (stage >= 3 && (ex.position === 'prone' || /inchworm|bear crawl/i.test(ex.name))) return false;
    return true;
  }

  if (specialLifeCase === 'postpartum') {
    if (advanced || heavySpine || OLYMPIC.test(ex.name) || isImpact(ex)) return false;
    if (tags.includes('diastasis_recti') || TRUNK_FLEXION.test(ex.name)) return false;
    return true;
  }

  if (!usesBodyAreas(specialLifeCase)) return true;

  const { areas, avoid, seatedOnly } = parseHealthDetail(specialLifeCaseDetail);

  if (specialLifeCase === 'chronic_pain') {
    if (advanced || heavySpine || OLYMPIC.test(ex.name) || isImpact(ex)) return false;
  }

  if (specialLifeCase === 'disability' && seatedOnly) {
    const lyingOnBench = ex.position === 'incline' && /bench/i.test(ex.name);
    const seatedOrLying = ex.position === 'seated' || ex.position === 'supine' || ex.position === 'side_lying' || lyingOnBench;
    // An inverted row is listed as lying but means holding your own weight under a bar.
    if (!seatedOrLying || isImpact(ex) || /inverted row/i.test(ex.name)) return false;
  }

  if (areas.length === 0) return true;

  if (OLYMPIC.test(ex.name)) return false;
  for (const area of areas) {
    const careful = !avoid.includes(area);
    const areaTags = tags.filter(t => AREA_TAGS[area].includes(t));
    // Avoid drops anything that loads the area. Be careful keeps plain loading moves (the lighter
    // ones, picked later) and drops specific-condition tags, advanced lifts and the risky patterns.
    if (areaTags.length > 0 && (!careful || advanced || areaTags.some(isSevereTag))) return false;
    if (AREA_NAMES[area]?.test(ex.name)) return false;
    if ((area === 'knee' || area === 'ankle' || area === 'hip' || area === 'lower_back') && isImpact(ex)) return false;
    if ((area === 'neck' || area === 'lower_back') && heavySpine) return false;
  }
  return true;
}

// Warm-up and cool-down fallbacks and cardio labels that aren't database names.
const EXTRA_MOVES: SafetyExercise[] = [
  { name: 'Dynamic Leg Swing', position: 'standing', contraindication_tags: ['hip_injury'] },
  { name: 'Seated Forward Fold', position: 'seated', contraindication_tags: ['lower_back_injury', 'herniated_disc'] },
  { name: 'Lying Spinal Twist', position: 'supine', contraindication_tags: ['lower_back_injury', 'herniated_disc', 'pregnancy_t2', 'pregnancy_t3'] },
];

const SAME_MOVE: Record<string, string> = {
  'Doorway Chest Stretch': 'Chest Doorway Stretch',
  'Battle Ropes': 'Battle Rope Slams',
  'Rowing Machine': 'Rowing Machine Intervals',
  'Assault Bike': 'Assault Bike Intervals',
  'Stationary Bike': 'Stationary Bike Intervals',
  'Elliptical': 'Elliptical Intervals',
};

/** For items known only by name. Names we can't identify are left alone. */
export function isMoveNameSafe(name: string, database: readonly SafetyExercise[], profile: SafetyProfile): boolean {
  const lookup = SAME_MOVE[name] ?? name;
  const ex = database.find(e => e.name === lookup) ?? EXTRA_MOVES.find(e => e.name === lookup);
  return ex ? isExerciseSafe(ex, profile) : true;
}

/** Short caution for a movement the user can still search for and pick. */
export function safetyCaution(ex: SafetyExercise, profile: SafetyProfile): string | null {
  if (isExerciseSafe(ex, profile)) return null;
  switch (profile.specialLifeCase) {
    case 'pregnant': return 'Not advised while pregnant';
    case 'postpartum': return 'Not advised postpartum';
    case 'injury': return 'Caution with your injury';
    case 'disability': return 'Outside your movement settings';
    case 'chronic_pain': return 'May aggravate pain';
    default: return 'Advanced movement';
  }
}

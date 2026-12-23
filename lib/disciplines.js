// Multidisiplin-støtte for SkiPark Pro: Langrenn (standard), Alpint og Topptur
// Eksisterende ski uten discipline tolkes alltid som 'langrenn'.

export const DISCIPLINES = [
  { id: 'langrenn', label: 'Langrenn' },
  { id: 'alpint', label: 'Alpint' },
  { id: 'topptur', label: 'Topptur' },
];

export const DISCIPLINE_LABELS = {
  langrenn: 'Langrenn',
  alpint: 'Alpint',
  topptur: 'Topptur',
};

export const ALPINE_CATEGORIES = [
  'SL',
  'GS',
  'SG',
  'DH',
  'Allmountain',
  'Freeride',
  'Park',
  'Barn',
  'Topptur',
];

export const ALPINE_SURFACES = [
  'Preparert hard',
  'Preparert myk',
  'Kunstsnø',
  'Pudder / Løs',
  'Slush / Våt',
  'Allround',
];

export const ALPINE_LOG_TYPES = [
  'Kantarbeid',
  'Slip',
  'Gliding',
  'Skidag / Notat',
];

export function getSkiDiscipline(ski) {
  const raw = String(ski?.discipline || '').trim().toLowerCase();
  if (raw === 'alpint') return 'alpint';
  if (raw === 'topptur') return 'topptur';
  return 'langrenn';
}

export function isCrossCountrySki(ski) {
  return getSkiDiscipline(ski) === 'langrenn';
}

export function getDisciplineLabel(skiOrId) {
  const id = typeof skiOrId === 'string' ? getSkiDiscipline({ discipline: skiOrId }) : getSkiDiscipline(skiOrId);
  return DISCIPLINE_LABELS[id] || 'Langrenn';
}

export function parseNumOrNull(val) {
  if (val === '' || val === null || val === undefined) return null;
  const n = Number(String(val).trim().replace(',', '.'));
  return Number.isFinite(n) ? n : NaN;
}

export function validateAlpineOrTouringInput(input, allSkis, memberId, excludeId = null) {
  const brand = String(input?.brand || '').trim();
  const model = String(input?.model || '').trim();
  if (!brand) return 'Merke må fylles ut.';
  if (!model) return 'Modell må fylles ut.';

  const numRaw = String(input?.skiNumber || '').trim();
  if (numRaw) {
    const cleanNum = numRaw.startsWith('#') ? numRaw.toLowerCase() : `#${numRaw.toLowerCase()}`;
    const dup = (allSkis || []).some(
      (s) =>
        s.id !== excludeId &&
        s.memberId === memberId &&
        String(s.skiNumber || '').trim().toLowerCase() === cleanNum
    );
    if (dup) return `Parnummer ${numRaw} er allerede i bruk for denne løperen.`;
  }

  const lengthCm = parseNumOrNull(input?.lengthCm);
  if (lengthCm !== null && (Number.isNaN(lengthCm) || lengthCm < 50 || lengthCm > 260)) {
    return 'Lengde må være mellom 50 og 260 cm.';
  }

  const waistMm = parseNumOrNull(input?.waistMm);
  if (waistMm !== null && (Number.isNaN(waistMm) || waistMm < 40 || waistMm > 180)) {
    return 'Midtbredde må være mellom 40 og 180 mm.';
  }

  const radiusM = parseNumOrNull(input?.radiusM);
  if (radiusM !== null && (Number.isNaN(radiusM) || radiusM < 3 || radiusM > 80)) {
    return 'Radius må være mellom 3 og 80 m.';
  }

  const edgeAngleDeg = parseNumOrNull(input?.edgeAngleDeg);
  if (edgeAngleDeg !== null && (Number.isNaN(edgeAngleDeg) || edgeAngleDeg < 80 || edgeAngleDeg > 90)) {
    return 'Kantvinkel må være mellom 80° og 90° (f.eks. 87 eller 88).';
  }

  const baseAngleDeg = parseNumOrNull(input?.baseAngleDeg);
  if (baseAngleDeg !== null && (Number.isNaN(baseAngleDeg) || baseAngleDeg < 0 || baseAngleDeg > 5)) {
    return 'Sålevinkel må være mellom 0° og 5° (f.eks. 0.5 eller 1).';
  }

  const skiDays = parseNumOrNull(input?.skiDays);
  if (skiDays !== null && (Number.isNaN(skiDays) || skiDays < 0 || skiDays > 2000)) {
    return 'Skidager må være et tall fra 0 og oppover.';
  }

  return '';
}

export function getLatestAlpinePrep(ski) {
  const logs = Array.isArray(ski?.maintenanceLog) ? ski.maintenanceLog : [];
  const prepTypes = new Set(['Kantarbeid', 'Slip', 'Gliding']);
  const hits = logs.filter((l) => l && prepTypes.has(l.type));
  if (hits.length === 0) return null;
  return hits.slice().sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))[0];
}

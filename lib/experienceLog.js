// Strukturert erfaringslogg for SkiPark Pro (Trinn 1)
// Ren domene- og hjelpelogikk uten sideeffekter.
// Ingen rangering eller chat i dette trinnet.

import { deterministicUuid, makeUuid } from './supabaseSync.js';
import { getSkiDiscipline } from './disciplines.js';

export const OSLO_TZ = 'Europe/Oslo';

export const EXPERIENCE_TYPE = 'Erfaring per tur';

export const SNOW_OPTIONS = [
  { id: 'nysno', label: 'Nysnø' },
  { id: 'finkornet', label: 'Finkornet / tørr' },
  { id: 'omdannet', label: 'Omdannet / kornet' },
  { id: 'kunstsno', label: 'Kunstsnø' },
  { id: 'vat', label: 'Våt / slaps' },
  { id: 'is', label: 'Is / skare' }
];

export const HUMIDITY_OPTIONS = [
  { id: 'torr', label: 'Tørr (<65%)' },
  { id: 'normal', label: 'Normal (65–85%)' },
  { id: 'fuktig', label: 'Fuktig (>85%)' }
];

export const XC_TRACK_OPTIONS = [
  { id: 'hardt', label: 'Hardt / fast' },
  { id: 'los', label: 'Løst / mykt' },
  { id: 'trikkeskinner', label: 'Faste trikkeskinner' },
  { id: 'oppkjort', label: 'Oppkjørt / sukkersnø' }
];

export const MOUNTAIN_SURFACE_OPTIONS = [
  { id: 'preparert', label: 'Preparert' },
  { id: 'hardt', label: 'Hardt' },
  { id: 'isete', label: 'Isete' },
  { id: 'lost', label: 'Løst' }
];

export const SYSTEM_LOG_TYPES = new Set([
  'Transfer',
  'Overført',
  'Eierskifte',
  'Kopi',
  'Dokument'
]);

export const MANUAL_EDITABLE_LOG_TYPES = new Set([
  'Erfaring per tur',
  'Erfaring',
  'Glider / Feste',
  'Håndstruktur',
  'Slip',
  'Kantarbeid',
  'Gliding',
  'Skidag / Notat',
  'Glider',
  'Feste',
  'Klister',
  'Struktur',
  'Notat',
  'Måling'
]);

export const LEGACY_EXPERIENCE_TYPES = new Set([
  'Erfaring per tur',
  'Erfaring'
]);

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function getOsloTodayIso(now = new Date()) {
  const dateObj = now instanceof Date ? now : new Date(now);
  if (Number.isNaN(dateObj.getTime())) {
    return new Date().toLocaleDateString('sv-SE', { timeZone: OSLO_TZ });
  }
  return dateObj.toLocaleDateString('sv-SE', { timeZone: OSLO_TZ });
}

export function isValidIsoDate(val) {
  if (typeof val !== 'string') return false;
  const s = val.trim();
  if (!ISO_DATE_RE.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  if (y < 1980 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function normalizeEntryDate(val) {
  if (typeof val !== 'string') return '';
  const trimmed = val.trim();
  if (ISO_DATE_RE.test(trimmed)) return trimmed;
  if (/^\d{4}-\d{2}-\d{2}T/.test(trimmed)) return trimmed.slice(0, 10);
  return trimmed;
}

export function getHumidityBucketValue(humidity) {
  if (typeof humidity !== 'number' || !Number.isFinite(humidity)) return '';
  if (humidity < 65) return 'torr';
  if (humidity <= 85) return 'normal';
  return 'fuktig';
}

export function getSurfaceOptionsForDiscipline(discipline) {
  const d = getSkiDiscipline({ discipline });
  return d === 'langrenn' ? XC_TRACK_OPTIONS : MOUNTAIN_SURFACE_OPTIONS;
}

export function getConditionOptionLabel(group, id) {
  if (!id) return '';
  const clean = String(id).trim();
  const pools =
    group === 'snow' ? [SNOW_OPTIONS]
      : group === 'humidity' ? [HUMIDITY_OPTIONS]
        : group === 'track' ? [XC_TRACK_OPTIONS, MOUNTAIN_SURFACE_OPTIONS]
          : [SNOW_OPTIONS, HUMIDITY_OPTIONS, XC_TRACK_OPTIONS, MOUNTAIN_SURFACE_OPTIONS];
  for (const list of pools) {
    const found = list.find((o) => o.id === clean || o.label.toLowerCase() === clean.toLowerCase());
    if (found) return found.label;
  }
  return clean;
}

export function normalizeMountainSurfaceId(raw) {
  if (!raw) return '';
  const s = String(raw).trim().toLowerCase();
  if (s === 'preparert') return 'preparert';
  if (s === 'hardt' || s === 'hard') return 'hardt';
  if (s === 'isete' || s === 'is') return 'isete';
  if (s === 'løst' || s === 'lost' || s === 'løs' || s === 'pudder') return 'lost';
  return '';
}

export function parseOptionalTemp(val) {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'number') return Number.isFinite(val) ? Math.round(val * 10) / 10 : NaN;
  const s = String(val).trim().replace(',', '.');
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? Math.round(n * 10) / 10 : NaN;
}

export function parseRating(val) {
  if (val === null || val === undefined || val === '') return null;
  const n = Number(val);
  if (!Number.isInteger(n) || n < 1 || n > 5) return null;
  return n;
}

export function getDisciplineRatingFields(skiOrDiscipline, skiType) {
  const disc = typeof skiOrDiscipline === 'string'
    ? getSkiDiscipline({ discipline: skiOrDiscipline })
    : getSkiDiscipline(skiOrDiscipline);
  const resolvedType = String(
    skiType ?? (typeof skiOrDiscipline === 'object' ? skiOrDiscipline?.type : '') ?? ''
  ).trim().toLowerCase();

  if (disc === 'topptur') {
    return [
      { key: 'overall', label: 'Helhet' },
      { key: 'glide', label: 'Glid' },
      { key: 'up', label: 'Opp (feller/gå)' },
      { key: 'down', label: 'Ned (kjøring)' }
    ];
  }

  if (disc === 'alpint') {
    return [
      { key: 'overall', label: 'Helhet' },
      { key: 'glide', label: 'Glid' }
    ];
  }

  // Langrenn: feste er relevant for klassisk/felleski/marka (alt annet enn ren skate/skøyting)
  const isPureSkate = resolvedType.includes('skate') || resolvedType.includes('skøyt');
  const fields = [
    { key: 'overall', label: 'Helhet' },
    { key: 'glide', label: 'Glid' }
  ];
  if (!isPureSkate) {
    fields.push({ key: 'grip', label: 'Feste' });
  }
  return fields;
}

export function isStravaSourceEntry(entry) {
  if (!entry || typeof entry !== 'object') return false;
  if (entry.source === 'strava') return true;
  if (entry.stravaActivityId !== undefined && entry.stravaActivityId !== null && String(entry.stravaActivityId).trim() !== '') {
    return true;
  }
  if (typeof entry.title === 'string' && /^Strava:\s*/i.test(entry.title.trim()) && !entry.linkedStravaActivityId && entry.type === 'Økt') {
    return true;
  }
  return false;
}

export function isSystemEntry(entry) {
  if (!entry || typeof entry !== 'object') return false;
  if (entry.source === 'system') return true;
  const type = String(entry.type || '').trim();
  if (SYSTEM_LOG_TYPES.has(type)) return true;
  const title = String(entry.title || '').trim();
  if (/^Importert kopi av skikort/i.test(title)) return true;
  if (/^Overført (til|fra)\s+/i.test(title)) return true;
  if (/^Eierskifte/i.test(title)) return true;
  return false;
}

export function isProtectedEntry(entry) {
  return isSystemEntry(entry) || isStravaSourceEntry(entry);
}

export function isExperienceEntry(entry) {
  if (!entry || typeof entry !== 'object') return false;
  const type = String(entry.type || '').trim();
  if (LEGACY_EXPERIENCE_TYPES.has(type)) return true;
  if (entry.source === 'experience') return true;
  if (entry.isExperience === true) return true;
  return false;
}

export function isEditableLogEntry(entry) {
  if (!entry || typeof entry !== 'object') return false;
  if (isProtectedEntry(entry)) return false;
  if (entry.type === 'Økt' && !entry.isExperience && entry.source !== 'manual') return false;
  return true;
}

export function getLegacyEntrySignature(entry) {
  if (!entry || typeof entry !== 'object') return '';
  return [
    String(entry.date || '').trim(),
    String(entry.type || '').trim(),
    String(entry.title || '').trim(),
    entry.airTempC ?? '',
    entry.snowTempC ?? '',
    entry.stravaActivityId ?? ''
  ].join('|');
}

export function ensureStableLogEntryId(entry, skiId = '', occurrence = 0) {
  if (!entry || typeof entry !== 'object') return '';
  if (typeof entry.id === 'string' && entry.id.trim()) return entry.id.trim();
  if (entry.stravaActivityId) {
    return deterministicUuid('skipark-log-strava', `${skiId}|${entry.stravaActivityId}`);
  }
  return deterministicUuid('skipark-log-legacy', `${skiId}|${getLegacyEntrySignature(entry)}|${occurrence}`);
}

// Returnerer en ren visningskopi med stabil _entryId uten å mutere lagret objekt.
export function decorateLogEntriesWithIds(ski) {
  const skiId = String(ski?.id || '');
  const list = Array.isArray(ski?.maintenanceLog) ? ski.maintenanceLog : [];
  const sigCounts = new Map();
  return list.map((entry, idx) => {
    if (!entry || typeof entry !== 'object') return null;
    const sig = getLegacyEntrySignature(entry);
    const occ = sigCounts.get(sig) || 0;
    sigCounts.set(sig, occ + 1);
    const stableId = ensureStableLogEntryId(entry, skiId, occ);
    return {
      ...entry,
      _entryId: stableId,
      _index: idx,
      _isProtected: isProtectedEntry(entry),
      _isStrava: isStravaSourceEntry(entry),
      _isSystem: isSystemEntry(entry),
      _isExperience: isExperienceEntry(entry),
      _isEditable: isEditableLogEntry(entry)
    };
  }).filter(Boolean);
}

// Finn eksisterende indeks i rå maintenanceLog via stabil ID (støtter både nye poster med .id og eldre uten .id).
export function findLogEntryIndex(ski, entryId) {
  if (!entryId) return -1;
  const skiId = String(ski?.id || '');
  const list = Array.isArray(ski?.maintenanceLog) ? ski.maintenanceLog : [];
  const exact = list.findIndex((entry) => entry && typeof entry.id === 'string' && entry.id.trim() === entryId);
  if (exact !== -1) return exact;
  const sigCounts = new Map();
  for (let idx = 0; idx < list.length; idx++) {
    const entry = list[idx];
    if (!entry || typeof entry !== 'object') continue;
    const sig = getLegacyEntrySignature(entry);
    const occ = sigCounts.get(sig) || 0;
    sigCounts.set(sig, occ + 1);
    if (ensureStableLogEntryId(entry, skiId, occ) === entryId) return idx;
  }
  return -1;
}

// Foreslår kun kjente føre- og værverdier når valgt dato er lik dagens Oslo-dato.
// Historiske datoer får aldri automatisk dagens værdata.
export function getSuggestedConditionsForDate(dateIso, todayIso = getOsloTodayIso(), todayConditions = null) {
  const cleanDate = normalizeEntryDate(dateIso);
  const cleanToday = normalizeEntryDate(todayIso);
  if (!cleanDate || !cleanToday || cleanDate !== cleanToday || !todayConditions) {
    return { matched: false, suggestions: {} };
  }

  const suggestions = {};
  if (typeof todayConditions.location === 'string' && todayConditions.location.trim()) {
    suggestions.location = todayConditions.location.trim().slice(0, 80);
  }
  if (typeof todayConditions.airTempC === 'number' && Number.isFinite(todayConditions.airTempC)) {
    suggestions.airTempC = Math.round(todayConditions.airTempC * 10) / 10;
  }
  if (typeof todayConditions.snowTempC === 'number' && Number.isFinite(todayConditions.snowTempC)) {
    suggestions.snowTempC = Math.round(todayConditions.snowTempC * 10) / 10;
  }
  if (typeof todayConditions.snowType === 'string' && todayConditions.snowType.trim()) {
    suggestions.snowType = todayConditions.snowType.trim();
  }
  if (typeof todayConditions.humidity === 'string' && todayConditions.humidity.trim()) {
    suggestions.humidity = todayConditions.humidity.trim();
  } else if (typeof todayConditions.humidityPct === 'number' && Number.isFinite(todayConditions.humidityPct)) {
    suggestions.humidity = getHumidityBucketValue(todayConditions.humidityPct);
  }
  if (typeof todayConditions.track === 'string' && todayConditions.track.trim()) {
    suggestions.track = todayConditions.track.trim();
  }
  if (typeof todayConditions.surface === 'string' && todayConditions.surface.trim()) {
    const normSurf = normalizeMountainSurfaceId(todayConditions.surface);
    if (normSurf) suggestions.track = normSurf;
  }

  return {
    matched: Object.keys(suggestions).length > 0,
    suggestions
  };
}

export function cleanRatingsObject(rawRatings, allowedKeys = ['overall', 'glide', 'grip', 'up', 'down']) {
  if (!rawRatings || typeof rawRatings !== 'object') return undefined;
  const out = {};
  for (const key of allowedKeys) {
    const r = parseRating(rawRatings[key]);
    if (r !== null) out[key] = r;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

export function buildExperienceEntry(input, ski, { now = new Date(), existingEntry = null, id = null } = {}) {
  const date = normalizeEntryDate(input?.date || getOsloTodayIso(now));
  if (!isValidIsoDate(date)) {
    return { ok: false, error: 'Ugyldig dato. Bruk formatet ÅÅÅÅ-MM-DD.' };
  }

  const comment = String(input?.comment ?? '').trim().slice(0, 1500);
  const location = String(input?.location ?? '').trim().slice(0, 100);
  const prep = String(input?.prep ?? '').trim().slice(0, 300);

  const airTempC = parseOptionalTemp(input?.airTempC);
  if (Number.isNaN(airTempC) || (airTempC !== null && (airTempC < -50 || airTempC > 40))) {
    return { ok: false, error: 'Lufttemperatur må være mellom -50 og +40 °C.' };
  }

  const snowTempC = parseOptionalTemp(input?.snowTempC);
  if (Number.isNaN(snowTempC) || (snowTempC !== null && (snowTempC < -50 || snowTempC > 20))) {
    return { ok: false, error: 'Snøtemperatur må være mellom -50 og +20 °C.' };
  }

  const allowedKeys = getDisciplineRatingFields(ski).map((f) => f.key);
  const ratings = cleanRatingsObject(input?.ratings, allowedKeys);

  if (!comment && !ratings) {
    return { ok: false, error: 'Skriv en kort kommentar eller velg minst én vurdering (1–5).' };
  }

  const snowType = String(input?.snowType || '').trim().slice(0, 40);
  const humidity = String(input?.humidity || '').trim().slice(0, 40);
  const track = String(input?.track || '').trim().slice(0, 40);

  const linkedLogId = String(input?.linkedLogId ?? existingEntry?.linkedLogId ?? '').trim() || undefined;
  const linkedStravaActivityId =
    input?.linkedStravaActivityId !== undefined && input?.linkedStravaActivityId !== null && String(input.linkedStravaActivityId).trim() !== ''
      ? input.linkedStravaActivityId
      : (existingEntry?.linkedStravaActivityId ?? undefined);
  const linkedTripLabel = String(input?.linkedTripLabel ?? existingEntry?.linkedTripLabel ?? '').trim().slice(0, 140) || undefined;

  const entryId = existingEntry?.id || id || makeUuid();
  const timestamp = now instanceof Date ? now.toISOString() : new Date(now).toISOString();

  // title beholdes kort og lesbar for bakoverkompatibilitet med eldre visninger
  const summaryTitle = comment || (ratings?.overall ? `Vurdering ${ratings.overall}/5` : 'Erfaring');

  const entry = {
    id: entryId,
    date,
    type: EXPERIENCE_TYPE,
    source: 'experience',
    isExperience: true,
    title: summaryTitle,
    comment,
    ...(location ? { location } : {}),
    ...(airTempC !== null ? { airTempC } : {}),
    ...(snowTempC !== null ? { snowTempC } : {}),
    ...(snowType ? { snowType } : {}),
    ...(humidity ? { humidity } : {}),
    ...(track ? { track } : {}),
    ...(prep ? { prep } : {}),
    ...(ratings ? { ratings } : {}),
    ...(linkedLogId ? { linkedLogId } : {}),
    ...(linkedStravaActivityId !== undefined ? { linkedStravaActivityId } : {}),
    ...(linkedTripLabel ? { linkedTripLabel } : {}),
    createdAt: existingEntry?.createdAt || timestamp,
    updatedAt: timestamp
  };

  return { ok: true, entry };
}

export function buildManualLogEntry(input, { now = new Date(), existingEntry = null, id = null } = {}) {
  const type = String(input?.type || existingEntry?.type || 'Glider / Feste').trim();
  if (SYSTEM_LOG_TYPES.has(type)) {
    return { ok: false, error: 'Systemposter kan ikke opprettes eller endres her.' };
  }
  const date = normalizeEntryDate(input?.date || existingEntry?.date || getOsloTodayIso(now));
  if (!isValidIsoDate(date)) {
    return { ok: false, error: 'Ugyldig dato. Bruk formatet ÅÅÅÅ-MM-DD.' };
  }

  const grindCode = type === 'Slip' ? String(input?.grindCode ?? existingEntry?.grindCode ?? '').trim().slice(0, 60) : '';
  const grindNote = type === 'Slip' ? String(input?.grindNote ?? existingEntry?.grindNote ?? '').trim().slice(0, 300) : '';

  const rawTitle = String(input?.title ?? '').trim().slice(0, 500);
  const resolvedTitle = type === 'Slip' && grindCode
    ? `${grindCode}${grindNote ? ' – ' + grindNote : ''}`
    : rawTitle;
  if (!resolvedTitle) {
    return { ok: false, error: type === 'Slip' ? 'Slipkode kan ikke være tom.' : 'Beskrivelse kan ikke være tom.' };
  }

  const airTempC = parseOptionalTemp(input?.airTempC);
  if (Number.isNaN(airTempC) || (airTempC !== null && (airTempC < -50 || airTempC > 40))) {
    return { ok: false, error: 'Lufttemperatur må være mellom -50 og +40 °C.' };
  }

  const snowTempC = parseOptionalTemp(input?.snowTempC);
  if (Number.isNaN(snowTempC) || (snowTempC !== null && (snowTempC < -50 || snowTempC > 20))) {
    return { ok: false, error: 'Snøtemperatur må være mellom -50 og +20 °C.' };
  }

  const entryId = existingEntry?.id || id || makeUuid();
  const timestamp = now instanceof Date ? now.toISOString() : new Date(now).toISOString();

  const entry = {
    ...(existingEntry && typeof existingEntry === 'object' ? existingEntry : {}),
    id: entryId,
    date,
    type,
    source: existingEntry?.source === 'experience' ? 'experience' : 'manual',
    title: resolvedTitle,
    ...(airTempC !== null ? { airTempC } : {}),
    ...(snowTempC !== null ? { snowTempC } : {}),
    ...(grindCode ? { grindCode } : {}),
    ...(grindNote ? { grindNote } : {}),
    createdAt: existingEntry?.createdAt || timestamp,
    updatedAt: timestamp
  };

  if (airTempC === null) delete entry.airTempC;
  if (snowTempC === null) delete entry.snowTempC;
  if (type === 'Slip' && !grindNote) delete entry.grindNote;

  return { ok: true, entry };
}

function parseGrindTitleParts(entry) {
  if (entry?.grindCode) {
    return {
      code: String(entry.grindCode).trim(),
      note: String(entry.grindNote || '').trim()
    };
  }
  const title = String(entry?.title || '').trim();
  const sepIdx = title.indexOf(' – ');
  if (sepIdx > 0) {
    return {
      code: title.slice(0, sepIdx).trim(),
      note: title.slice(sepIdx + 3).trim()
    };
  }
  return { code: title, note: '' };
}

function matchesGrindRecord(g, entry) {
  if (!g || !entry) return false;
  if (g.logId && entry.id && g.logId === entry.id) return true;
  const gTitle = `${g.code || ''}${g.note ? ' – ' + g.note : ''}`.trim().toLowerCase();
  const eTitle = String(entry.title || '').trim().toLowerCase();
  return String(g.date || '').trim() === String(entry.date || '').trim() && gTitle === eTitle;
}

function syncGrindHistoryAfterChange(ski, { prevEntry = null, nextEntry = null, deletedEntry = null } = {}) {
  const current = Array.isArray(ski?.grindHistory) ? [...ski.grindHistory] : [];
  let updated = current;
  let changed = false;

  if (deletedEntry && deletedEntry.type === 'Slip') {
    const idx = updated.findIndex((g) => matchesGrindRecord(g, deletedEntry));
    if (idx !== -1) {
      updated.splice(idx, 1);
      changed = true;
    }
  } else if (prevEntry && nextEntry) {
    if (prevEntry.type === 'Slip' && nextEntry.type === 'Slip') {
      const idx = updated.findIndex((g) => matchesGrindRecord(g, prevEntry));
      const parts = parseGrindTitleParts(nextEntry);
      const nextGrind = {
        date: nextEntry.date,
        code: parts.code,
        ...(parts.note ? { note: parts.note } : {}),
        ...(nextEntry.id ? { logId: nextEntry.id } : {})
      };
      if (idx !== -1) {
        updated[idx] = nextGrind;
        changed = true;
      } else if (parts.code) {
        updated.unshift(nextGrind);
        changed = true;
      }
    } else if (prevEntry.type === 'Slip' && nextEntry.type !== 'Slip') {
      const idx = updated.findIndex((g) => matchesGrindRecord(g, prevEntry));
      if (idx !== -1) {
        updated.splice(idx, 1);
        changed = true;
      }
    } else if (prevEntry.type !== 'Slip' && nextEntry.type === 'Slip') {
      const parts = parseGrindTitleParts(nextEntry);
      if (parts.code) {
        updated.unshift({
          date: nextEntry.date,
          code: parts.code,
          ...(parts.note ? { note: parts.note } : {}),
          ...(nextEntry.id ? { logId: nextEntry.id } : {})
        });
        changed = true;
      }
    }
  } else if (!prevEntry && nextEntry && nextEntry.type === 'Slip') {
    const parts = parseGrindTitleParts(nextEntry);
    if (parts.code) {
      updated.unshift({
        date: nextEntry.date,
        code: parts.code,
        ...(parts.note ? { note: parts.note } : {}),
        ...(nextEntry.id ? { logId: nextEntry.id } : {})
      });
      changed = true;
    }
  }

  if (!changed) {
    return { grindHistory: ski?.grindHistory, grind: ski?.grind };
  }

  // Sorter nyeste først for konsistent visning og oppdater aktiv slipkode for langrenn
  updated.sort((a, b) => String(b?.date || '').localeCompare(String(a?.date || '')));
  const isXC = getSkiDiscipline(ski) === 'langrenn';
  const nextGrind = isXC ? (updated[0]?.code || '') : ski?.grind;
  return { grindHistory: updated, grind: nextGrind };
}

function reconcileSkiDays(ski, { prevEntry = null, nextEntry = null, deletedEntry = null } = {}) {
  const currentDays = Number(ski?.skiDays);
  const safeBase = Number.isFinite(currentDays) && currentDays >= 0 ? currentDays : 0;

  if (deletedEntry && deletedEntry.type === 'Skidag / Notat') {
    return Math.max(0, safeBase - 1);
  }
  if (prevEntry && nextEntry) {
    const wasDay = prevEntry.type === 'Skidag / Notat';
    const isDay = nextEntry.type === 'Skidag / Notat';
    if (wasDay && !isDay) return Math.max(0, safeBase - 1);
    if (!wasDay && isDay) return safeBase + 1;
  }
  if (!prevEntry && nextEntry && nextEntry.type === 'Skidag / Notat') {
    return safeBase + 1;
  }
  return ski?.skiDays;
}

export function addExperienceEntryToSki(ski, input, options = {}) {
  if (!ski || typeof ski !== 'object') return { ok: false, error: 'Fant ikke skiparet.' };
  const built = buildExperienceEntry(input, ski, options);
  if (!built.ok) return built;

  const existing = Array.isArray(ski.maintenanceLog) ? ski.maintenanceLog : [];
  // Unngå duplikat ved dobbeltklikk med eksakt samme ID
  if (existing.some((x) => x && x.id === built.entry.id)) {
    return { ok: true, ski, entry: built.entry, duplicate: true };
  }

  const nextLog = [built.entry, ...existing];
  return {
    ok: true,
    entry: built.entry,
    ski: {
      ...ski,
      maintenanceLog: nextLog
    }
  };
}

export function updateLogEntryOnSki(ski, entryId, input, options = {}) {
  if (!ski || typeof ski !== 'object') return { ok: false, error: 'Fant ikke skiparet.' };
  const list = Array.isArray(ski.maintenanceLog) ? ski.maintenanceLog : [];
  const idx = findLogEntryIndex(ski, entryId);
  if (idx === -1) {
    return { ok: false, error: 'Fant ikke loggposten som skulle oppdateres.' };
  }

  const prevEntry = list[idx];
  if (isProtectedEntry(prevEntry)) {
    return {
      ok: false,
      error: isStravaSourceEntry(prevEntry)
        ? 'Strava-kildedata kan ikke endres. Legg heller til en egen erfaring koblet til turen.'
        : 'Systemposter kan ikke endres.'
    };
  }
  if (!isEditableLogEntry(prevEntry)) {
    return { ok: false, error: 'Denne loggposten er beskyttet og kan ikke endres.' };
  }

  // Sikre stabil ID ved første redigering av en eldre post uten id
  const stableId = prevEntry.id || entryId;
  const existingWithId = { ...prevEntry, id: stableId };

  const shouldUseExperience =
    options.mode === 'experience' ||
    (options.mode !== 'manual' && isExperienceEntry(prevEntry));

  const built = shouldUseExperience
    ? buildExperienceEntry(input, ski, { ...options, existingEntry: existingWithId, id: stableId })
    : buildManualLogEntry(input, { ...options, existingEntry: existingWithId, id: stableId });

  if (!built.ok) return built;

  const nextLog = list.map((item, i) => (i === idx ? built.entry : item));
  const { grindHistory, grind } = syncGrindHistoryAfterChange(ski, {
    prevEntry: existingWithId,
    nextEntry: built.entry
  });
  const nextSkiDays = reconcileSkiDays(ski, {
    prevEntry: existingWithId,
    nextEntry: built.entry
  });

  const nextSki = {
    ...ski,
    maintenanceLog: nextLog,
    ...(grindHistory !== undefined ? { grindHistory } : {}),
    ...(grind !== undefined ? { grind } : {}),
    ...(nextSkiDays !== undefined ? { skiDays: nextSkiDays } : {})
  };

  return { ok: true, ski: nextSki, entry: built.entry };
}

export function deleteLogEntryFromSki(ski, entryId) {
  if (!ski || typeof ski !== 'object') return { ok: false, error: 'Fant ikke skiparet.' };
  const list = Array.isArray(ski.maintenanceLog) ? ski.maintenanceLog : [];
  const idx = findLogEntryIndex(ski, entryId);
  if (idx === -1) {
    return { ok: false, error: 'Fant ikke loggposten som skulle slettes.' };
  }

  const target = list[idx];
  if (isProtectedEntry(target)) {
    return {
      ok: false,
      error: isStravaSourceEntry(target)
        ? 'Strava-kildedata kan ikke slettes.'
        : 'Systemposter kan ikke slettes.'
    };
  }
  if (!isEditableLogEntry(target)) {
    return { ok: false, error: 'Denne loggposten er beskyttet og kan ikke slettes.' };
  }

  const stableTarget = { ...target, id: target.id || entryId };
  const nextLog = list.filter((_, i) => i !== idx);

  // Fjern ikke koblede erfaringer automatisk, men behold trygge referanser uten å ødelegge data
  const { grindHistory, grind } = syncGrindHistoryAfterChange(ski, { deletedEntry: stableTarget });
  const nextSkiDays = reconcileSkiDays(ski, { deletedEntry: stableTarget });

  const nextSki = {
    ...ski,
    maintenanceLog: nextLog,
    ...(grindHistory !== undefined ? { grindHistory } : {}),
    ...(grind !== undefined ? { grind } : {}),
    ...(nextSkiDays !== undefined ? { skiDays: nextSkiDays } : {})
  };

  return { ok: true, ski: nextSki, deleted: stableTarget };
}

// Slett en rad i grindHistory (f.eks. eldre slip uten koblet loggpost) og hold maintenanceLog konsistent
export function deleteGrindHistoryEntry(ski, grindIndex) {
  if (!ski || typeof ski !== 'object') return { ok: false, error: 'Fant ikke skiparet.' };
  const grinds = Array.isArray(ski.grindHistory) ? ski.grindHistory : [];
  if (grindIndex < 0 || grindIndex >= grinds.length) {
    return { ok: false, error: 'Fant ikke slipposten.' };
  }
  const target = grinds[grindIndex];
  const nextGrinds = grinds.filter((_, i) => i !== grindIndex);

  const logs = Array.isArray(ski.maintenanceLog) ? ski.maintenanceLog : [];
  const nextLogs = logs.filter((l) => {
    if (!l || l.type !== 'Slip') return true;
    if (isProtectedEntry(l)) return true;
    if (target.logId && l.id && target.logId === l.id) return false;
    const gTitle = `${target.code || ''}${target.note ? ' – ' + target.note : ''}`.trim().toLowerCase();
    return !(String(l.date || '').trim() === String(target.date || '').trim() && String(l.title || '').trim().toLowerCase() === gTitle);
  });

  const sortedGrinds = [...nextGrinds].sort((a, b) => String(b?.date || '').localeCompare(String(a?.date || '')));
  const isXC = getSkiDiscipline(ski) === 'langrenn';

  return {
    ok: true,
    ski: {
      ...ski,
      grindHistory: sortedGrinds,
      grind: isXC ? (sortedGrinds[0]?.code || '') : ski.grind,
      maintenanceLog: nextLogs
    }
  };
}

export function sortEntriesNewestFirst(entries) {
  if (!Array.isArray(entries)) return [];
  return [...entries].sort((a, b) => {
    const da = String(a?.date || '');
    const db = String(b?.date || '');
    if (da !== db) return db.localeCompare(da);
    const ca = String(a?.createdAt || a?.updatedAt || '');
    const cb = String(b?.createdAt || b?.updatedAt || '');
    if (ca !== cb) return cb.localeCompare(ca);
    return (b?._index ?? 0) - (a?._index ?? 0);
  });
}

export function getExperienceEntriesForSki(ski, { snowType = '', track = '', humidity = '' } = {}) {
  const decorated = decorateLogEntriesWithIds(ski).filter((e) => e._isExperience);
  const filtered = decorated.filter((e) => {
    if (snowType && String(e.snowType || '') !== snowType) return false;
    if (track && String(e.track || '') !== track) return false;
    if (humidity && String(e.humidity || '') !== humidity) return false;
    return true;
  });
  return sortEntriesNewestFirst(filtered);
}

export function sanitizeLogEntryForShare(entry) {
  if (!entry || typeof entry !== 'object') return null;
  if (isExperienceEntry(entry)) return null;
  if (isSystemEntry(entry)) return null;
  if (isStravaSourceEntry(entry)) return null;
  const type = String(entry.type || '').trim();
  const title = String(entry.title || '').trim();
  if (/overført til\s+/i.test(title) || /kvittering/i.test(title)) return null;

  const date = normalizeEntryDate(entry.date || '');
  const air = typeof entry.airTempC === 'number' && Number.isFinite(entry.airTempC) ? entry.airTempC : undefined;
  const snow = typeof entry.snowTempC === 'number' && Number.isFinite(entry.snowTempC) ? entry.snowTempC : undefined;

  return {
    date,
    title,
    ...(type ? { type } : {}),
    ...(air !== undefined ? { airTempC: air } : {}),
    ...(snow !== undefined ? { snowTempC: snow } : {})
  };
}

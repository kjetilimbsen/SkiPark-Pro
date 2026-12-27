// Erfaringsbaserte anbefalinger for «I dag» i SkiPark Pro (Steg 2)
// Ren, lokal og deterministisk beregning — ingen eksterne AI-kall, ingen sideeffekter.
// Skiller tydelig mellom likhet og datadekning (viser aldri % ved ufullstendig sammenligning).
// Skal ALDRI eksponeres ved deling, eksport eller eierskifte.

import {
  decorateLogEntriesWithIds,
  getOsloTodayIso,
  isValidIsoDate,
  getHumidityBucketValue,
  normalizeMountainSurfaceId,
  getConditionOptionLabel,
  getDisciplineRatingFields,
  parseRating
} from './experienceLog.js';
import { getSkiDiscipline } from './disciplines.js';

export const MAX_XC_DELTA = 10;
export const MAX_MOUNTAIN_DELTA = 0.9;

// Gjensidig motstridende snøtyper — brukes aldri sammen i beregningen.
const CONFLICTING_SNOW_PAIRS = new Set([
  'vat|nysno', 'nysno|vat',
  'vat|finkornet', 'finkornet|vat',
  'vat|is', 'is|vat',
  'is|nysno', 'nysno|is',
  'is|finkornet', 'finkornet|is',
  'nysno|omdannet', 'omdannet|nysno'
]);

// Nærliggende, ikke-motstridende snøtyper (lavere likhet enn eksakt treff).
const COMPATIBLE_SNOW_SIM = {
  'finkornet|kunstsno': 0.45,
  'kunstsno|finkornet': 0.45,
  'omdannet|kunstsno': 0.40,
  'kunstsno|omdannet': 0.40,
  'omdannet|vat': 0.35,
  'vat|omdannet': 0.35,
  'nysno|finkornet': 0.55,
  'finkornet|nysno': 0.55,
  'omdannet|is': 0.30,
  'is|omdannet': 0.30
};

// Nærliggende spor/underlag (eksakt = 1.0).
const COMPATIBLE_TRACK_SIM = {
  // Langrenn
  'hardt|trikkeskinner': 0.65,
  'trikkeskinner|hardt': 0.65,
  'los|oppkjort': 0.50,
  'oppkjort|los': 0.50,
  // Alpint / Topptur
  'preparert|hardt': 0.45,
  'hardt|preparert': 0.45,
  'hardt|isete': 0.45,
  'isete|hardt': 0.45
};

const WEIGHT_XC_CLASSIC = { overall: 0.40, glide: 0.30, grip: 0.30 };
const WEIGHT_XC_SKATE = { overall: 0.45, glide: 0.55 };
const WEIGHT_TOPPTUR = { overall: 0.30, glide: 0.15, up: 0.25, down: 0.30 };
const WEIGHT_ALPINT = { overall: 0.50, glide: 0.50 };

function getRatingWeights(ski) {
  const disc = getSkiDiscipline(ski);
  if (disc === 'topptur') return WEIGHT_TOPPTUR;
  if (disc === 'alpint') return WEIGHT_ALPINT;
  const typeLower = String(ski?.type || '').trim().toLowerCase();
  if (typeLower.includes('skate') || typeLower.includes('skøyt')) return WEIGHT_XC_SKATE;
  return WEIGHT_XC_CLASSIC;
}

export function getRelevantFieldDefs(discipline) {
  const isXC = discipline === 'langrenn';
  return [
    { key: 'snowType', label: 'snøtype', isPrimary: true, weight: 0.36 },
    { key: 'track', label: isXC ? 'spor' : 'underlag', isPrimary: true, weight: 0.28 },
    { key: 'airTempC', label: 'lufttemp', isPrimary: false, weight: 0.24 },
    { key: 'humidity', label: 'fuktighet', isPrimary: false, weight: 0.12 }
  ];
}

export function isSnowTypeConflicting(a, b) {
  if (!a || !b) return false;
  if (a === b) return false;
  return CONFLICTING_SNOW_PAIRS.has(`${a}|${b}`);
}

export function computeSnowSimilarity(todaySnow, entrySnow) {
  if (!todaySnow || !entrySnow) return { known: false, sim: 0, conflict: false };
  if (todaySnow === entrySnow) return { known: true, sim: 1.0, conflict: false };
  if (isSnowTypeConflicting(todaySnow, entrySnow)) return { known: true, sim: 0, conflict: true };
  const compat = COMPATIBLE_SNOW_SIM[`${todaySnow}|${entrySnow}`];
  return { known: true, sim: compat ?? 0, conflict: false };
}

export function computeTrackSimilarity(todayTrack, entryTrack, discipline) {
  if (!todayTrack || !entryTrack) return { known: false, sim: 0 };
  const a = discipline === 'langrenn' ? todayTrack : normalizeMountainSurfaceId(todayTrack) || todayTrack;
  const b = discipline === 'langrenn' ? entryTrack : normalizeMountainSurfaceId(entryTrack) || entryTrack;
  if (a === b) return { known: true, sim: 1.0 };
  const compat = COMPATIBLE_TRACK_SIM[`${a}|${b}`];
  return { known: true, sim: compat ?? 0 };
}

// Sammenligner KUN lufttemperatur mot lufttemperatur (aldri mot snøtemp!).
export function computeAirTempSimilarity(todayAirTempC, entryAirTempC) {
  if (typeof todayAirTempC !== 'number' || !Number.isFinite(todayAirTempC)) {
    return { known: false, sim: 0 };
  }
  if (typeof entryAirTempC !== 'number' || !Number.isFinite(entryAirTempC)) {
    return { known: false, sim: 0 };
  }
  const diff = Math.abs(todayAirTempC - entryAirTempC);
  if (diff <= 1.0) return { known: true, sim: 1.0 };
  if (diff <= 3.0) return { known: true, sim: 0.78 };
  if (diff <= 5.0) return { known: true, sim: 0.50 };
  if (diff <= 7.0) return { known: true, sim: 0.25 };
  return { known: true, sim: 0 };
}

export function computeHumiditySimilarity(todayHumidityBucket, entryHumidityBucket) {
  if (!todayHumidityBucket || !entryHumidityBucket) return { known: false, sim: 0 };
  if (todayHumidityBucket === entryHumidityBucket) return { known: true, sim: 1.0 };
  const order = { torr: 0, normal: 1, fuktig: 2 };
  if (todayHumidityBucket in order && entryHumidityBucket in order) {
    const diff = Math.abs(order[todayHumidityBucket] - order[entryHumidityBucket]);
    return { known: true, sim: diff === 1 ? 0.35 : 0 };
  }
  return { known: true, sim: 0 };
}

// Konservativ prepp-sammenligning: demper kun når begge sider har kjent prepp som tydelig avviker.
const PREP_STOPWORDS = new Set([
  'og', 'med', 'på', 'til', 'for', 'av', 'lag', 'tynt', 'topp', 'under', 'over',
  'mm', 'cm', 'rett', 'grov', 'fin', 'struktur', 'glider', 'feste', 'voks', 'smøring',
  'prøv', 'velg', 'vurder', 'tilpasset', 'temperaturen', 'test', 'først', 'ved', 'grove',
  'korn', 'dersom', 'snøen', 'er', 'tørr', 'våt', 'skare', 'nysnø', 'omdannet', 'finkornet',
  'drenering', 'slitesterk', 'fuktighet', 'swix', 'toko', 'rode', 'vauhti', 'rex', 'start',
  'skigo', 'guru', 'hvit', 'blå', 'rød', 'gul', 'grønn', 'lilla', 'ekstra', 'pro', 'hs', 'ps', 'ch'
]);

function detectWaxFamily(text) {
  const s = String(text || '').toLowerCase();
  const hasKlister = /\b(klister|isklister|våtklister|universal\s*klister|kr\d+|kx\d+|k22|k60)\b/.test(s);
  const hasHardWax = /\b(tørrvoks|burkvoks|feste\s*voks|vp\d+|vr\d+|v\d{2}|blå\s*ekstra|violett|b\d{2}|p\d{2})\b/.test(s);
  if (hasKlister && !hasHardWax) return 'klister';
  if (hasHardWax && !hasKlister) return 'hardwax';
  return '';
}

function extractPrepCodes(text) {
  const raw = String(text || '').toLowerCase();
  const matches = raw.match(/\b[a-zæøå]{1,8}\d+[a-z0-9]*\b|\bmarathon\b|\bfeller\b|\buniversal\b|\bklister\b|\bisklister\b/gi) || [];
  return new Set(matches.map((m) => m.toLowerCase()).filter((m) => !PREP_STOPWORDS.has(m)));
}

export function isPrepMismatch(todayPrep, entryPrep, { strict = false } = {}) {
  const a = String(todayPrep || '').trim();
  const b = String(entryPrep || '').trim();
  if (!a || !b) return false;

  const famA = detectWaxFamily(a);
  const famB = detectWaxFamily(b);
  if (famA && famB && famA !== famB) return true;

  if (!strict) return false;

  const codesA = extractPrepCodes(a);
  const codesB = extractPrepCodes(b);
  if (codesA.size > 0 && codesB.size > 0) {
    let overlap = false;
    for (const c of codesA) {
      if (codesB.has(c)) { overlap = true; break; }
    }
    return !overlap;
  }
  return a.toLowerCase() !== b.toLowerCase();
}

export function computeTripCompositeRating(entry, ski) {
  const allowedFields = getDisciplineRatingFields(ski);
  const weights = getRatingWeights(ski);
  const rawRatings = entry?.ratings;
  if (!rawRatings || typeof rawRatings !== 'object') return null;

  let weightedSum = 0;
  let totalWeight = 0;
  const usedRatings = {};

  for (const field of allowedFields) {
    const val = parseRating(rawRatings[field.key]);
    if (val === null) continue;
    const w = weights[field.key] ?? 0.25;
    weightedSum += val * w;
    totalWeight += w;
    usedRatings[field.key] = val;
  }

  if (totalWeight <= 0) return null;
  const composite = Math.round((weightedSum / totalWeight) * 100) / 100;
  return { composite, usedRatings };
}

function getSampleFactor(matchCount) {
  if (matchCount <= 0) return 0;
  if (matchCount === 1) return 0.35;
  if (matchCount === 2) return 0.60;
  if (matchCount === 3) return 0.80;
  return 1.0;
}

function getCoverageFactor(coverageKind, comparableCount) {
  if (coverageKind === 'full') return 1.0;
  if (coverageKind === 'weather_only') {
    return comparableCount >= 2 ? 0.40 : 0.25;
  }
  // partial (minst én primær førefaktor er sammenlignet, men ikke alle 4 felt)
  if (comparableCount >= 3) return 0.85;
  if (comparableCount === 2) return 0.70;
  return 0.55;
}

function getDedupeKey(entry) {
  if (entry.linkedStravaActivityId !== undefined && entry.linkedStravaActivityId !== null && String(entry.linkedStravaActivityId).trim() !== '') {
    return `strava:${String(entry.linkedStravaActivityId).trim()}`;
  }
  if (entry.linkedLogId && String(entry.linkedLogId).trim()) {
    return `log:${String(entry.linkedLogId).trim()}`;
  }
  const date = String(entry.date || '').trim();
  const loc = String(entry.location || '').trim().toLowerCase();
  const comment = String(entry.comment || entry.title || '').trim().toLowerCase();
  return `trip:${date}|${loc}|${comment}`;
}

export function getSampleTimestamp(entry) {
  const ts = Date.parse(entry?.updatedAt || entry?.createdAt || '');
  return Number.isFinite(ts) ? ts : 0;
}

function formatNumberNo(val, decimals = 1) {
  return Number(val).toFixed(decimals).replace('.', ',');
}

function buildEmptyInsight(baseScore = null) {
  return {
    baseScore,
    delta: 0,
    finalScore: baseScore,
    matchCount: 0,
    avgRating: null,
    avgSimilarityPct: null,
    showSimilarityPct: false,
    overallCoverage: 'none',
    coverageLabel: '',
    limitedBasis: false,
    prepDamped: false,
    weightSafetyCapped: false,
    summary: '',
    matches: []
  };
}

export function evaluateSkiExperience(
  ski,
  conditions = {},
  {
    baseScore = null,
    todayIso = getOsloTodayIso(),
    activeMemberId = null,
    expectedDiscipline = null,
    isWeightMatch = null,
    safetyBlocked = false,
    maxShown = 5
  } = {}
) {
  if (!ski || typeof ski !== 'object') return buildEmptyInsight(baseScore);

  // Streng isolasjon per løper og disiplin
  if (activeMemberId && ski.memberId && ski.memberId !== activeMemberId && ski.memberId !== 'all') {
    return buildEmptyInsight(baseScore);
  }
  const discipline = getSkiDiscipline(ski);
  if (expectedDiscipline && discipline !== expectedDiscipline) {
    return buildEmptyInsight(baseScore);
  }

  const fieldDefs = getRelevantFieldDefs(discipline);

  // Normaliser dagens kjente forhold (aldri gjett!)
  const todaySnow = String(conditions?.snowType || '').trim();
  const todayTrackRaw = String(
    discipline === 'langrenn'
      ? (conditions?.track || '')
      : (conditions?.surface || conditions?.track || '')
  ).trim();
  const todayTrack = discipline === 'langrenn'
    ? todayTrackRaw
    : (normalizeMountainSurfaceId(todayTrackRaw) || todayTrackRaw);
  const todayAirTempC =
    typeof conditions?.airTempC === 'number' && Number.isFinite(conditions.airTempC)
      ? conditions.airTempC
      : null;
  const todayHumidity = String(conditions?.humidity || '').trim()
    || (typeof conditions?.humidityPct === 'number' && Number.isFinite(conditions.humidityPct)
      ? getHumidityBucketValue(conditions.humidityPct)
      : '');
  const todayPrep = String(conditions?.prep || '').trim();
  const todayPrepStrict = Boolean(conditions?.prepStrict);

  const todayFeatureCount =
    (todaySnow ? 1 : 0) +
    (todayTrack ? 1 : 0) +
    (todayAirTempC !== null ? 1 : 0) +
    (todayHumidity ? 1 : 0);

  if (todayFeatureCount === 0) {
    return buildEmptyInsight(baseScore);
  }

  // Hent kun gyldige, ikke-slettede, ikke-fremtidige erfaringer for akkurat dette paret
  const rawEntries = decorateLogEntriesWithIds(ski).filter((entry) => {
    if (!entry._isExperience) return false;
    if (entry.deleted === true || entry._deleted === true) return false;
    if (!isValidIsoDate(entry.date)) return false;
    if (entry.date > todayIso) return false;
    return true;
  });

  // Dedupliser samme tur (behold nyeste redigerte post)
  const dedupMap = new Map();
  for (const entry of rawEntries) {
    const key = getDedupeKey(entry);
    const existing = dedupMap.get(key);
    if (!existing || getSampleTimestamp(entry) >= getSampleTimestamp(existing)) {
      dedupMap.set(key, entry);
    }
  }
  const uniqueEntries = Array.from(dedupMap.values());

  const matches = [];
  for (const entry of uniqueEntries) {
    const ratingInfo = computeTripCompositeRating(entry, ski);
    if (!ratingInfo) continue;

    // 1. Snøtype (motstridende utelukkes alltid!)
    const snowRes = computeSnowSimilarity(todaySnow, String(entry.snowType || '').trim());
    if (snowRes.conflict) continue;

    // 2. Spor / underlag
    const trackRes = computeTrackSimilarity(todayTrack, String(entry.track || '').trim(), discipline);

    // 3. Lufttemperatur (kun mot entry.airTempC, aldri entry.snowTempC)
    const entryAirTemp = typeof entry.airTempC === 'number' && Number.isFinite(entry.airTempC)
      ? entry.airTempC
      : null;
    const tempRes = computeAirTempSimilarity(todayAirTempC, entryAirTemp);

    // 4. Fuktighet
    const humRes = computeHumiditySimilarity(todayHumidity, String(entry.humidity || '').trim());

    const resultsByKey = {
      snowType: snowRes,
      track: trackRes,
      airTempC: tempRes,
      humidity: humRes
    };

    let weightedSimSum = 0;
    let availableWeight = 0;
    let matchedCount = 0;
    let hasPrimaryComparable = false;
    const comparableKeys = [];
    const comparableLabels = [];
    const missingLabels = [];
    const matchedLabels = [];

    for (const def of fieldDefs) {
      const r = resultsByKey[def.key];
      if (r.known) {
        comparableKeys.push(def.key);
        comparableLabels.push(def.label);
        if (def.isPrimary) hasPrimaryComparable = true;
        availableWeight += def.weight;
        weightedSimSum += r.sim * def.weight;
        if (r.sim > 0) {
          matchedCount++;
          if (def.key === 'snowType') {
            matchedLabels.push(
              r.sim >= 0.99
                ? `Snø: ${getConditionOptionLabel('snow', todaySnow)}`
                : `Snø (lignende): ${getConditionOptionLabel('snow', entry.snowType)}`
            );
          } else if (def.key === 'track') {
            const lbl = discipline === 'langrenn' ? 'Spor' : 'Underlag';
            matchedLabels.push(
              r.sim >= 0.99
                ? `${lbl}: ${getConditionOptionLabel('track', todayTrack)}`
                : `${lbl} (lignende): ${getConditionOptionLabel('track', entry.track)}`
            );
          } else if (def.key === 'airTempC') {
            matchedLabels.push(`Luft: ${entryAirTemp}°C`);
          } else if (def.key === 'humidity') {
            matchedLabels.push(`Fukt: ${getConditionOptionLabel('humidity', entry.humidity)}`);
          }
        }
      } else {
        missingLabels.push(def.label);
      }
    }

    if (availableWeight <= 0 || matchedCount === 0) continue;

    const similarity = weightedSimSum / availableWeight;
    const exactPrimaryMatch = (snowRes.known && snowRes.sim >= 0.99) || (trackRes.known && trackRes.sim >= 0.99);

    // Krev reell likhet — avvis svake eller tilfeldige treff
    if (similarity < 0.45) continue;
    if (todayFeatureCount >= 2 && matchedCount === 1 && !exactPrimaryMatch && similarity < 0.75) {
      continue;
    }

    // Eksplisitt datadekning adskilt fra likhet
    const comparableCount = comparableKeys.length;
    const coverageKind =
      comparableCount === fieldDefs.length
        ? 'full'
        : (hasPrimaryComparable ? 'partial' : 'weather_only');
    const coverageFactor = getCoverageFactor(coverageKind, comparableCount);

    // Demping ved tydelig ulik kjent prepp
    const prepMismatch = isPrepMismatch(todayPrep, entry.prep, { strict: todayPrepStrict });
    const prepFactor = prepMismatch ? 0.55 : 1.0;

    const effectiveWeight = similarity * coverageFactor * prepFactor;

    matches.push({
      id: entry._entryId,
      date: entry.date,
      location: entry.location || '',
      comment: String(entry.comment || entry.title || '').trim().slice(0, 220),
      prep: String(entry.prep || '').trim().slice(0, 100),
      ratings: ratingInfo.usedRatings,
      tripRating: ratingInfo.composite,
      similarity,
      // ALDRI vis prosent ved ufullstendig sammenligning!
      similarityPct: coverageKind === 'full' ? Math.round(similarity * 100) : null,
      coverageKind,
      coverageFactor,
      comparableCount,
      comparableLabels,
      missingLabels,
      effectiveWeight,
      matchedLabels,
      prepMismatch
    });
  }

  if (matches.length === 0) {
    return buildEmptyInsight(baseScore);
  }

  // Sorter treffene etter datadekning (full > delvis > kun værdata), deretter likhet og nyeste dato
  const covRank = { full: 2, partial: 1, weather_only: 0 };
  matches.sort((a, b) => {
    if (covRank[b.coverageKind] !== covRank[a.coverageKind]) {
      return covRank[b.coverageKind] - covRank[a.coverageKind];
    }
    if (Math.abs(b.similarity - a.similarity) > 0.001) return b.similarity - a.similarity;
    return String(b.date || '').localeCompare(String(a.date || ''));
  });

  // Samlet datadekning — blandede treff (f.eks. full + delvis/kun værdata) gir ALDRI prosent!
  const allFull = matches.every((m) => m.coverageKind === 'full');
  const allWeatherOnly = matches.every((m) => m.coverageKind === 'weather_only');
  const overallCoverage = allFull ? 'full' : (allWeatherOnly ? 'weather_only' : 'partial');
  const showSimilarityPct = overallCoverage === 'full';

  let sumW = 0;
  let sumRatingW = 0;
  let sumSimW = 0;
  let sumCovFactorW = 0;
  let anyPrepDamped = false;

  for (const m of matches) {
    sumW += m.effectiveWeight;
    sumRatingW += m.tripRating * m.effectiveWeight;
    sumSimW += m.similarity * m.effectiveWeight;
    sumCovFactorW += m.coverageFactor * m.effectiveWeight;
    if (m.prepMismatch) anyPrepDamped = true;
  }

  const avgRating = sumW > 0 ? Math.round((sumRatingW / sumW) * 10) / 10 : 3.0;
  const avgSimilarity = sumW > 0 ? sumSimW / sumW : 0;
  const avgCoverageFactor = sumW > 0 ? sumCovFactorW / sumW : 1;
  const avgSimilarityPct = showSimilarityPct ? Math.round(avgSimilarity * 100) : null;
  const avgCentered = (avgRating - 3.0) / 2.0; // 3/5 => 0.0 (nøytral)
  const sampleFactor = getSampleFactor(matches.length);
  const limitedBasis = matches.length <= 2;

  const isMountain = discipline === 'alpint' || discipline === 'topptur';
  let delta = 0;
  let weightSafetyCapped = false;

  if (isMountain) {
    const rawDelta = avgCentered * avgSimilarity * sampleFactor * avgCoverageFactor * MAX_MOUNTAIN_DELTA;
    delta = Math.round(rawDelta * 10) / 10;
    if (Object.is(delta, -0)) delta = 0;
    if (safetyBlocked && delta > 0) {
      delta = 0;
      weightSafetyCapped = true;
    }
  } else {
    const rawDelta = avgCentered * avgSimilarity * sampleFactor * avgCoverageFactor * MAX_XC_DELTA;
    delta = Math.round(rawDelta);
    if (Object.is(delta, -0)) delta = 0;
    // Sikkerhet / vekt: positiv erfaring får ALDRI overstyre vektadvarsel
    if ((safetyBlocked || isWeightMatch === false) && delta > 0) {
      delta = 0;
      weightSafetyCapped = true;
    }
  }

  const finalScore = baseScore === null
    ? null
    : (isMountain
      ? Math.round((baseScore + delta) * 10) / 10
      : Math.max(10, Math.min(100, Math.round(baseScore + delta))));

  const deltaLabel = isMountain
    ? (delta > 0 ? `+${formatNumberNo(delta, 1)}` : (delta < 0 ? formatNumberNo(delta, 1) : '0'))
    : (delta > 0 ? `+${delta} p` : (delta < 0 ? `${delta} p` : '0 p'));

  const coverageLabel =
    overallCoverage === 'full'
      ? `${avgSimilarityPct} % likhet`
      : (overallCoverage === 'weather_only'
        ? 'Kun værdata · føre ukjent'
        : 'Delvis grunnlag');

  const parts = [
    `${matches.length} treff${limitedBasis ? ' (begrenset grunnlag)' : ''}`,
    `snitt ${formatNumberNo(avgRating, 1)}/5`,
    coverageLabel,
    deltaLabel
  ];
  if (anyPrepDamped) parts.push('dempet pga. ulik prepp');
  if (weightSafetyCapped) parts.push('begrenset av vektavvik');

  return {
    baseScore,
    delta,
    finalScore,
    matchCount: matches.length,
    avgRating,
    avgSimilarityPct,
    showSimilarityPct,
    overallCoverage,
    coverageLabel,
    limitedBasis,
    prepDamped: anyPrepDamped,
    weightSafetyCapped,
    summary: parts.join(' · '),
    matches: matches.slice(0, maxShown)
  };
}

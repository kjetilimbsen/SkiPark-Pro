// Skirådgiveren (beta) — Steg 3 i SkiPark Pro
// 100 % lokal, faktabasert søke- og svarlogikk uten sideeffekter.
// AI (valgfri Gemini) brukes ALDRI til å skrive svar, fakta eller utføre handlinger —
// kun (etter brukerens aktive valg) til å tolke spørsmålstekst til et strengt validert søkefilter.

import {
  decorateLogEntriesWithIds,
  getOsloTodayIso,
  isValidIsoDate,
  getConditionOptionLabel,
  getDisciplineRatingFields,
  getHumidityBucketValue,
  normalizeMountainSurfaceId,
  parseRating
} from './experienceLog.js';
import {
  evaluateSkiExperience,
  computeTripCompositeRating
} from './experienceRecommendations.js';
import { getSkiDiscipline, getDisciplineLabel } from './disciplines.js';

export const MAX_QUESTION_LENGTH = 280;

export const ADVISOR_PRIVACY_NOTE =
  'Søk og svar skjer alltid lokalt i appen. Ved valgfri AI-tolking sendes kun selve spørsmålet til Google Gemini for å lage et søkefilter. Ingen logger, notater, skidata, profil eller posisjon sendes.';

export const ADVISOR_SUGGESTIONS = [
  'Hva skrev jeg sist?',
  'Hvilke ski hadde best glid ved -10 til -5 grader?',
  'Hva fungerte dårlig på nysnø?',
  'Sammenlign to par',
  'Hvilket par i dag?'
];

export const ALLOWED_INTENTS = [
  'last_entry',
  'best_rating',
  'worst_condition',
  'compare_pairs',
  'recommend_today',
  'search_logs',
  'prep_history',
  'notes',
  'unknown'
];

export const ALLOWED_SCOPES = ['selected', 'all_active'];
export const ALLOWED_DISCIPLINES = ['langrenn', 'alpint', 'topptur'];
export const ALLOWED_RATING_METRICS = ['overall', 'glide', 'grip', 'up', 'down'];
export const ALLOWED_SENTIMENTS = ['best', 'worst'];
export const ALLOWED_SNOW_TYPES = ['nysno', 'finkornet', 'omdannet', 'kunstsno', 'vat', 'is'];
export const ALLOWED_TRACKS = ['hardt', 'los', 'trikkeskinner', 'oppkjort', 'preparert', 'isete', 'lost'];
export const ALLOWED_HUMIDITIES = ['torr', 'normal', 'fuktig'];

const PREP_LOG_TYPES = new Set(['Glider / Feste', 'Håndstruktur', 'Slip', 'Kantarbeid', 'Gliding', 'Glider', 'Feste', 'Klister', 'Struktur']);

const STOPWORDS_NO = new Set([
  'hva', 'hvilke', 'hvilken', 'hvilket', 'hvem', 'hvor', 'hvordan', 'når', 'om', 'på', 'i', 'til',
  'fra', 'for', 'med', 'uten', 'av', 'og', 'eller', 'men', 'som', 'det', 'den', 'de', 'dem', 'jeg',
  'meg', 'min', 'mitt', 'mine', 'vi', 'oss', 'er', 'var', 'har', 'hadde', 'skal', 'bør', 'kan',
  'vil', 'ble', 'blir', 'ikke', 'enn', 'ved', 'mellom', 'under', 'over', 'rundt', 'cirka', 'ca',
  'ski', 'skipar', 'skiene', 'par', 'paret', 'grader', 'grad', 'celsius', 'dag', 'dager', 'sist',
  'siste', 'skrev', 'noterte', 'fungerte', 'funket', 'gikk', 'bra', 'god', 'godt', 'best', 'beste',
  'dårlig', 'dårligste', 'verst', 'verste', 'sammenlign', 'mot', 'vs', 'versus', 'to', 'glid',
  'gli', 'feste', 'opp', 'ned', 'helhet', 'føre', 'snø', 'spor', 'underlag', 'velge', 'ta',
  'anbefal', 'anbefaling', 'prepp', 'smøring', 'slip', 'notat', 'notater', 'minus', 'pluss',
  'en', 'et', 'ei', 'noen', 'alle', 'bare', 'også', 'mer', 'mest', 'lite', 'mye', 'ny', 'nye',
  'langrenn', 'alpint', 'topptur', 'klassisk', 'skate', 'skøyting', 'felleski', 'der', 'her',
  'siden', 'denne', 'dette', 'etter', 'før', 'uke', 'uka', 'måned', 'måneden', 'år', 'iår'
]);

const MONTH_MAP_NO = {
  januar: 1, jan: 1,
  februar: 2, feb: 2,
  mars: 3, mar: 3,
  april: 4, apr: 4,
  mai: 5,
  juni: 6, jun: 6,
  juli: 7, jul: 7,
  august: 8, aug: 8,
  september: 9, sep: 9, sept: 9,
  oktober: 10, okt: 10,
  november: 11, nov: 11,
  desember: 12, des: 12
};

export function createEmptyAdvisorFilter(scope = 'all_active') {
  return {
    intent: 'unknown',
    scope: ALLOWED_SCOPES.includes(scope) ? scope : 'all_active',
    discipline: null,
    skiSelectors: [],
    ratingMetric: null,
    sentiment: null,
    snowType: null,
    track: null,
    humidity: null,
    tempMinC: null,
    tempMaxC: null,
    dateFrom: null,
    dateTo: null,
    includeNotes: false,
    includePrep: false,
    keywords: [],
    usePreviousContext: false
  };
}

export function sanitizeQuestionText(raw) {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_QUESTION_LENGTH);
}

function cleanShortToken(val, maxLen = 40) {
  if (typeof val !== 'string') return '';
  return val
    .replace(/[\u0000-\u001f\u007f<>{}\[\]`$]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function cleanEnum(val, allowed) {
  if (typeof val !== 'string') return null;
  const v = val.trim().toLowerCase();
  return allowed.includes(v) ? v : null;
}

function cleanTemp(val) {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'boolean') return null;
  const n = typeof val === 'number' ? val : Number(String(val).trim().replace(',', '.'));
  if (!Number.isFinite(n)) return null;
  const clamped = Math.max(-50, Math.min(40, n));
  return Math.round(clamped * 10) / 10;
}

function cleanIsoDate(val) {
  if (typeof val !== 'string') return null;
  const s = val.trim();
  return isValidIsoDate(s) ? s : null;
}

// Streng allowlist-validering av søkefilter (brukes på både lokalt og AI-tolket svar).
// Alle ukjente felt, ugyldige typer og handlinger forkastes stille.
export function sanitizeAdvisorFilter(raw, { defaultScope = 'all_active' } = {}) {
  const base = createEmptyAdvisorFilter(defaultScope);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return base;
  }

  const intent = cleanEnum(raw.intent, ALLOWED_INTENTS) || 'unknown';
  const scope = cleanEnum(raw.scope, ALLOWED_SCOPES) || base.scope;
  const discipline = cleanEnum(raw.discipline, ALLOWED_DISCIPLINES);
  const ratingMetric = cleanEnum(raw.ratingMetric, ALLOWED_RATING_METRICS);
  const sentiment = cleanEnum(raw.sentiment, ALLOWED_SENTIMENTS);
  const snowType = cleanEnum(raw.snowType, ALLOWED_SNOW_TYPES);
  const track = cleanEnum(raw.track, ALLOWED_TRACKS);
  const humidity = cleanEnum(raw.humidity, ALLOWED_HUMIDITIES);

  let tempMinC = cleanTemp(raw.tempMinC);
  let tempMaxC = cleanTemp(raw.tempMaxC);
  if (tempMinC !== null && tempMaxC !== null && tempMinC > tempMaxC) {
    const tmp = tempMinC;
    tempMinC = tempMaxC;
    tempMaxC = tmp;
  }

  let dateFrom = cleanIsoDate(raw.dateFrom);
  let dateTo = cleanIsoDate(raw.dateTo);
  if (dateFrom && dateTo && dateFrom > dateTo) {
    const tmp = dateFrom;
    dateFrom = dateTo;
    dateTo = tmp;
  }

  const rawSelectors = Array.isArray(raw.skiSelectors) ? raw.skiSelectors : [];
  const skiSelectors = [];
  const seenSel = new Set();
  for (const item of rawSelectors) {
    const clean = cleanShortToken(typeof item === 'string' ? item : '', 60);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seenSel.has(key)) continue;
    seenSel.add(key);
    skiSelectors.push(clean);
    if (skiSelectors.length >= 4) break;
  }

  const rawKeywords = Array.isArray(raw.keywords) ? raw.keywords : [];
  const keywords = [];
  const seenKw = new Set();
  for (const item of rawKeywords) {
    const clean = cleanShortToken(typeof item === 'string' ? item : '', 40).toLowerCase();
    if (!clean || clean.length < 2 || STOPWORDS_NO.has(clean)) continue;
    if (seenKw.has(clean)) continue;
    seenKw.add(clean);
    keywords.push(clean);
    if (keywords.length >= 6) break;
  }

  return {
    intent,
    scope,
    discipline,
    skiSelectors,
    ratingMetric,
    sentiment,
    snowType,
    track,
    humidity,
    tempMinC,
    tempMaxC,
    dateFrom,
    dateTo,
    includeNotes: raw.includeNotes === true,
    includePrep: raw.includePrep === true,
    keywords,
    usePreviousContext: raw.usePreviousContext === true
  };
}

function shiftIsoDate(isoDate, deltaDays) {
  if (!isValidIsoDate(isoDate)) return null;
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return dt.toISOString().slice(0, 10);
}

function parseNumberToken(raw) {
  const s = String(raw || '')
    .trim()
    .toLowerCase()
    .replace('−', '-')
    .replace('–', '-')
    .replace(',', '.');
  if (!s) return null;
  if (s.startsWith('minus ')) {
    const n = Number(s.slice(6).trim());
    return Number.isFinite(n) ? -Math.abs(n) : null;
  }
  if (s.startsWith('pluss ')) {
    const n = Number(s.slice(6).trim());
    return Number.isFinite(n) ? Math.abs(n) : null;
  }
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

function parseTemperatureFilter(textLower) {
  // Normaliser tankestrek/minustegn og norske ord for minus/pluss
  const normalized = textLower
    .replace(/[−–—]/g, '-')
    .replace(/(\d)\s*°\s*c?\b/g, '$1')
    .replace(/\bgrader\b|\bgrad\b/g, '')
    .replace(/\bminus\s+/g, '-')
    .replace(/\bpluss\s+/g, '+')
    .replace(/\s+/g, ' ');

  // Område: "-10 til -5", "mellom -8 og -2", "fra -5 til +2"
  const rangeRe = /(?:mellom|fra)?\s*([+-]?\d+(?:[.,]\d+)?)\s*(?:til|og|\.\.)\s*([+-]?\d+(?:[.,]\d+)?)/;
  const rangeMatch = normalized.match(rangeRe);
  if (rangeMatch) {
    const a = parseNumberToken(rangeMatch[1]);
    const b = parseNumberToken(rangeMatch[2]);
    // Unngå å feiltolke datoer (f.eks. 01.02) eller parnummer som temperatur med mindre det finnes kontekstord
    const hasTempCue = /-\d|\+\d|grader|grad|minus|pluss|temp|kaldt|varmt|°|c\b/.test(textLower);
    if (a !== null && b !== null && hasTempCue && Math.abs(a) <= 45 && Math.abs(b) <= 45) {
      return { tempMinC: Math.min(a, b), tempMaxC: Math.max(a, b) };
    }
  }

  // "under -10" / "kalder enn -8" / "kaldest"
  const underMatch = normalized.match(/(?:under|kaldere enn|<=|<)\s*([+-]?\d+(?:[.,]\d+)?)/);
  if (underMatch) {
    const v = parseNumberToken(underMatch[1]);
    if (v !== null && Math.abs(v) <= 45) {
      return { tempMinC: null, tempMaxC: v };
    }
  }

  // "over 0" / "varmere enn -2"
  const overMatch = normalized.match(/(?:over|varmere enn|>=|>)\s*([+-]?\d+(?:[.,]\d+)?)/);
  if (overMatch) {
    const v = parseNumberToken(overMatch[1]);
    if (v !== null && Math.abs(v) <= 45) {
      return { tempMinC: v, tempMaxC: null };
    }
  }

  // "rundt -5" / "ca -5" / "ved -5"
  const aroundMatch = normalized.match(/(?:rundt|cirka|ca\.?|ved|omtrent)\s*([+-]?\d+(?:[.,]\d+)?)/);
  if (aroundMatch) {
    const v = parseNumberToken(aroundMatch[1]);
    const hasTempCue = /-\d|\+\d|grader|grad|minus|pluss|temp|°/.test(textLower);
    if (v !== null && hasTempCue && Math.abs(v) <= 45) {
      return { tempMinC: v - 2, tempMaxC: v + 2 };
    }
  }

  // Enkeltstående negativ temperatur eller eksplisitt grader: "-5", "0 grader"
  const singleMatch = textLower.replace(/[−–—]/g, '-').match(/(?:^|\s)(-\d+(?:[.,]\d+)?)(?:\s*°|\s*grader|\s*grad|\b)|(\b\d+(?:[.,]\d+)?)\s*(?:°\s*c?|grader\b|grad\b)/);
  if (singleMatch) {
    const raw = singleMatch[1] || singleMatch[2];
    const v = parseNumberToken(raw);
    if (v !== null && Math.abs(v) <= 45) {
      return { tempMinC: v - 1.5, tempMaxC: v + 1.5 };
    }
  }

  return { tempMinC: null, tempMaxC: null };
}

function parseDateFilter(textLower, todayIso) {
  // Eksplisitt ISO-dato
  const isoMatches = textLower.match(/\b(20\d{2}-\d{2}-\d{2})\b/g);
  if (isoMatches && isoMatches.length >= 2) {
    const d1 = cleanIsoDate(isoMatches[0]);
    const d2 = cleanIsoDate(isoMatches[1]);
    if (d1 && d2) {
      return d1 <= d2 ? { dateFrom: d1, dateTo: d2 } : { dateFrom: d2, dateTo: d1 };
    }
  }
  if (isoMatches && isoMatches.length === 1) {
    const d = cleanIsoDate(isoMatches[0]);
    if (d) return { dateFrom: d, dateTo: d };
  }

  // DD.MM.YYYY
  const noDateMatch = textLower.match(/\b(\d{1,2})\.(\d{1,2})\.(20\d{2})\b/);
  if (noDateMatch) {
    const dd = String(noDateMatch[1]).padStart(2, '0');
    const mm = String(noDateMatch[2]).padStart(2, '0');
    const yyyy = noDateMatch[3];
    const candidate = `${yyyy}-${mm}-${dd}`;
    if (isValidIsoDate(candidate)) return { dateFrom: candidate, dateTo: candidate };
  }

  if (/\bi går\b|\bigår\b/.test(textLower)) {
    const y = shiftIsoDate(todayIso, -1);
    return { dateFrom: y, dateTo: y };
  }
  if (/\bsiste\s+7\s+dager\b|\bsiste\s+uke\b|\bdenne\s+uka\b|\bi\s+uka\b/.test(textLower)) {
    return { dateFrom: shiftIsoDate(todayIso, -7), dateTo: todayIso };
  }
  if (/\bsiste\s+14\s+dager\b|\bsiste\s+to\s+uker\b/.test(textLower)) {
    return { dateFrom: shiftIsoDate(todayIso, -14), dateTo: todayIso };
  }
  if (/\bsiste\s+30\s+dager\b|\bsiste\s+måned\b|\bdenne\s+måneden\b/.test(textLower)) {
    return { dateFrom: shiftIsoDate(todayIso, -30), dateTo: todayIso };
  }
  if (/\bi\s+vinter\b|\bdenne\s+sesongen\b|\bi\s+sesong/.test(textLower)) {
    const [y, m] = todayIso.split('-').map(Number);
    const startYear = m >= 9 ? y : y - 1;
    return { dateFrom: `${startYear}-10-01`, dateTo: todayIso };
  }

  // Månedsnavn (velg nyeste forekomst som ikke er i fremtiden)
  for (const [name, monthNum] of Object.entries(MONTH_MAP_NO)) {
    const re = new RegExp(`\\b${name}\\b`);
    if (re.test(textLower)) {
      const [curY, curM] = todayIso.split('-').map(Number);
      const year = monthNum > curM ? curY - 1 : curY;
      const mm = String(monthNum).padStart(2, '0');
      const lastDay = new Date(Date.UTC(year, monthNum, 0)).getUTCDate();
      return {
        dateFrom: `${year}-${mm}-01`,
        dateTo: `${year}-${mm}-${String(lastDay).padStart(2, '0')}`
      };
    }
  }

  return { dateFrom: null, dateTo: null };
}

function parseSnowType(textLower) {
  if (/nysnø|nysno|ny snø|nylig snø|pudder|løssnø/.test(textLower)) return 'nysno';
  if (/finkornet|tørrsnø|tørr snø|kald tørr/.test(textLower)) return 'finkornet';
  if (/kunstsnø|kunstsno|produksjonssnø/.test(textLower)) return 'kunstsno';
  if (/omdannet|kornet|gammel snø|vårsnø|sukkersnø/.test(textLower)) return 'omdannet';
  if (/slaps|slush|våt snø|våtsnø|\bvåt\b/.test(textLower)) return 'vat';
  if (/skare|\bisete\b|\bis\b|hardt og isete/.test(textLower)) return 'is';
  return null;
}

function parseTrack(textLower) {
  if (/trikkeskinner/.test(textLower)) return 'trikkeskinner';
  if (/oppkjørt|sukkersnø/.test(textLower)) return 'oppkjort';
  if (/preparert/.test(textLower)) return 'preparert';
  if (/isete/.test(textLower)) return 'isete';
  if (/\bløst\b|\bløs\b|\bmykt\b|myke spor/.test(textLower)) return 'los';
  if (/\bhardt\b|\bfast\b|harde spor/.test(textLower)) return 'hardt';
  return null;
}

function parseHumidity(textLower) {
  if (/fuktig|høy luftfuktighet/.test(textLower)) return 'fuktig';
  if (/tørr luft|lav luftfuktighet/.test(textLower)) return 'torr';
  return null;
}

function parseDiscipline(textLower) {
  if (/topptur|randonee|rando\b|skitour/.test(textLower)) return 'topptur';
  if (/alpint|alpin\b|slalåm|storslalåm|bakke\b|allmountain|freeride/.test(textLower)) return 'alpint';
  if (/langrenn|klassisk|skate|skøyting|felleski|marka/.test(textLower)) return 'langrenn';
  return null;
}

function parseRatingMetric(textLower) {
  if (/\bglid\b|\bgli\b|gliden/.test(textLower)) return 'glide';
  if (/\bfeste\b|festet|glapp|bakhalt|klabbet/.test(textLower)) return 'grip';
  if (/\bopp\b|feller|gå-egenskaper|motbakke/.test(textLower)) return 'up';
  if (/\bned\b|nedkjøring|kjøring/.test(textLower)) return 'down';
  if (/\bhelhet\b|totalt/.test(textLower)) return 'overall';
  return null;
}

function parseSkiSelectors(question, availableSkis = []) {
  const selectors = [];
  const seen = new Set();
  const add = (s) => {
    const clean = cleanShortToken(s, 60);
    if (!clean) return;
    const k = clean.toLowerCase();
    if (!seen.has(k)) {
      seen.add(k);
      selectors.push(clean);
    }
  };

  // Eksplisitte parnummer: #01, #2, par 03
  const numMatches = question.match(/#\d{1,3}\b|\bpar\s+\d{1,3}\b/gi) || [];
  for (const m of numMatches) {
    const digits = m.replace(/\D/g, '');
    if (digits) add(`#${digits}`);
  }

  // Sitert kallenavn/navn «...» eller "..."
  const quoted = question.match(/[«"]([^»"]{2,40})[»"]/g) || [];
  for (const q of quoted) {
    add(q.replace(/^[«"]|[»"]$/g, ''));
  }

  // Match mot faktiske aktive ski for løperen (merke, modell, kallenavn)
  const qLower = question.toLowerCase();
  if (Array.isArray(availableSkis)) {
    for (const s of availableSkis) {
      if (!s) continue;
      const nick = String(s.nickname || '').trim();
      const brand = String(s.brand || '').trim();
      const model = String(s.model || '').trim();
      if (nick && nick.length >= 3 && qLower.includes(nick.toLowerCase())) {
        add(nick);
      } else if (model && model.length >= 4 && qLower.includes(model.toLowerCase())) {
        add(model);
      } else if (brand && brand.length >= 4 && qLower.includes(brand.toLowerCase())) {
        add(brand);
      }
    }
  }

  return selectors.slice(0, 4);
}

function extractKeywords(textLower) {
  const tokens = textLower
    .replace(/[^a-zæøå0-9\s-]/g, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 3 && !/^-?\d+$/.test(t) && !STOPWORDS_NO.has(t));
  return Array.from(new Set(tokens)).slice(0, 6);
}

function isFollowUpQuestion(textLower, parsed) {
  if (/^(og|men|hva med|enn|bare|kun|samme|hvorfor|hvordan med|på den|for den)\b/.test(textLower)) {
    return true;
  }
  if (/\b(det paret|den skien|den dårligste|den beste|samme føre|samme temp)\b/.test(textLower)) {
    return true;
  }
  // Kort oppfølging som kun spesifiserer et filter uten nytt tydelig spørsmålsmål
  const words = textLower.split(/\s+/).filter(Boolean);
  const hasNewAnchorIntent = ['last_entry', 'compare_pairs', 'recommend_today', 'prep_history', 'notes'].includes(parsed.intent);
  const hasFacet = Boolean(
    parsed.snowType ||
    parsed.track ||
    parsed.humidity ||
    parsed.discipline ||
    parsed.ratingMetric ||
    parsed.sentiment ||
    parsed.tempMinC !== null ||
    parsed.tempMaxC !== null ||
    parsed.dateFrom ||
    parsed.dateTo ||
    parsed.skiSelectors.length > 0
  );
  if (words.length <= 5 && hasFacet && !hasNewAnchorIntent) {
    return true;
  }
  return false;
}

// Lokal deterministisk parser for norske spørsmål.
export function parseQuestionLocally(question, { defaultScope = 'all_active', todayIso = getOsloTodayIso(), availableSkis = [] } = {}) {
  const cleanQ = sanitizeQuestionText(question);
  const empty = createEmptyAdvisorFilter(defaultScope);
  if (!cleanQ) return empty;

  const qLower = cleanQ.toLowerCase();
  const { tempMinC, tempMaxC } = parseTemperatureFilter(qLower);
  const { dateFrom, dateTo } = parseDateFilter(qLower, todayIso);
  const snowType = parseSnowType(qLower);
  const track = parseTrack(qLower);
  const humidity = parseHumidity(qLower);
  const discipline = parseDiscipline(qLower);
  const ratingMetric = parseRatingMetric(qLower);
  const skiSelectors = parseSkiSelectors(cleanQ, availableSkis);

  const hasBest = /\b(best|beste|god|godt|gode|bra|fungerte bra|funket bra|topp|favoritt|vinner|raskest|glir best)\b/.test(qLower);
  const hasWorst = /\b(dårlig|dårlige|dårligst|dårligste|verst|verste|fungerte dårlig|funket dårlig|problem|problemer|sleit|sliter|glapp|bakhalt|klabbet|trøbbel)\b/.test(qLower);
  const sentiment = hasWorst ? 'worst' : (hasBest ? 'best' : null);

  let intent = 'unknown';
  let includeNotes = false;
  let includePrep = false;

  if (/\b(sammenlign|sammenligne|versus|\bvs\b|forskjell mellom|mot hverandre)\b/.test(qLower) || (skiSelectors.length >= 2 && /\b(og|mot|vs|mellom)\b/.test(qLower))) {
    intent = 'compare_pairs';
  } else if (/\b(i dag|idag|velge i dag|anbefal|anbefaling|hvilket par bør|hvilke ski bør|ta med i dag|gå på i dag)\b/.test(qLower)) {
    intent = 'recommend_today';
  } else if (/\b(skrev.*sist|siste.*skrev|sist jeg skrev|siste erfaring|siste logg|siste tur|nyeste logg|nyeste erfaring|hva skrev jeg|sist gang)\b/.test(qLower)) {
    intent = 'last_entry';
    includeNotes = true;
    includePrep = true;
  } else if (/\b(slip|slipt|prepp|preppet|smøring|smøre|smørte|voks|klister|glider|struktur|kantarbeid|kantvinkel)\b/.test(qLower)) {
    intent = 'prep_history';
    includePrep = true;
  } else if (/\b(notat|notater|faste notater|kommentar|kommentarer|hva står om)\b/.test(qLower)) {
    intent = 'notes';
    includeNotes = true;
  } else if (hasWorst) {
    intent = 'worst_condition';
  } else if (hasBest || (ratingMetric && /\b(hvilke|hvilket|best|hvordan)\b/.test(qLower))) {
    intent = 'best_rating';
  } else if (
    snowType ||
    track ||
    humidity ||
    tempMinC !== null ||
    tempMaxC !== null ||
    dateFrom ||
    dateTo ||
    ratingMetric ||
    skiSelectors.length > 0 ||
    discipline
  ) {
    intent = 'search_logs';
    includeNotes = true;
    includePrep = true;
  }

  // Filtrer bort selve skienavnene fra fritekstsøkord
  const selectorWords = new Set(
    skiSelectors
      .join(' ')
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean)
  );
  const rawKeywords = extractKeywords(qLower).filter((kw) => !selectorWords.has(kw));
  // Unngå å behandle føre/månedsord/kjente termer som strenge tekstnøkler
  const keywords = rawKeywords.filter(
    (kw) => !(kw in MONTH_MAP_NO) && !['nysnø', 'kunstsnø', 'finkornet', 'omdannet', 'slaps', 'skare', 'trikkeskinner', 'oppkjørt', 'preparert', 'isete', 'hardt', 'løst', 'fuktig', 'tørr'].includes(kw)
  );

  // Hvis helt ukjent og inneholder tydelig ikke-støttet spørsmål uten skirelevante ord -> behold 'unknown'
  const candidate = {
    intent,
    scope: defaultScope,
    discipline,
    skiSelectors,
    ratingMetric,
    sentiment,
    snowType,
    track,
    humidity,
    tempMinC,
    tempMaxC,
    dateFrom,
    dateTo,
    includeNotes,
    includePrep,
    keywords,
    usePreviousContext: false
  };

  candidate.usePreviousContext = isFollowUpQuestion(qLower, candidate);

  return sanitizeAdvisorFilter(candidate, { defaultScope });
}

// Slår sammen oppfølgingsspørsmål med forrige aktive filter uten å miste kontekst.
export function mergeFollowUpFilter(prevFilter, nextFilter, question = '') {
  const safeNext = sanitizeAdvisorFilter(nextFilter, { defaultScope: prevFilter?.scope || 'all_active' });
  if (!prevFilter || prevFilter.intent === 'unknown') {
    return safeNext;
  }

  const qLower = sanitizeQuestionText(question).toLowerCase();
  const shouldMerge = safeNext.usePreviousContext || isFollowUpQuestion(qLower, safeNext);
  if (!shouldMerge) {
    return safeNext;
  }

  const hasNewTemp = safeNext.tempMinC !== null || safeNext.tempMaxC !== null;
  const hasNewDate = Boolean(safeNext.dateFrom || safeNext.dateTo);
  const hasNewSelectors = safeNext.skiSelectors.length > 0;

  // Hvis bruker kun bytter f.eks. føre/temp/disiplin, behold tidligere intent (med mindre ny eksplisitt intent er satt)
  const mergedIntent =
    safeNext.intent !== 'unknown' && safeNext.intent !== 'search_logs'
      ? safeNext.intent
      : prevFilter.intent;

  const mergedSentiment =
    safeNext.sentiment ||
    (mergedIntent === 'worst_condition' ? 'worst' : (mergedIntent === 'best_rating' ? 'best' : prevFilter.sentiment));

  return sanitizeAdvisorFilter({
    intent: mergedIntent,
    scope: safeNext.scope || prevFilter.scope,
    discipline: safeNext.discipline ?? prevFilter.discipline,
    skiSelectors: hasNewSelectors ? safeNext.skiSelectors : prevFilter.skiSelectors,
    ratingMetric: safeNext.ratingMetric ?? prevFilter.ratingMetric,
    sentiment: mergedSentiment,
    snowType: safeNext.snowType ?? prevFilter.snowType,
    track: safeNext.track ?? prevFilter.track,
    humidity: safeNext.humidity ?? prevFilter.humidity,
    tempMinC: hasNewTemp ? safeNext.tempMinC : prevFilter.tempMinC,
    tempMaxC: hasNewTemp ? safeNext.tempMaxC : prevFilter.tempMaxC,
    dateFrom: hasNewDate ? safeNext.dateFrom : prevFilter.dateFrom,
    dateTo: hasNewDate ? safeNext.dateTo : prevFilter.dateTo,
    includeNotes: safeNext.includeNotes || prevFilter.includeNotes,
    includePrep: safeNext.includePrep || prevFilter.includePrep,
    keywords: safeNext.keywords.length > 0 ? safeNext.keywords : prevFilter.keywords,
    usePreviousContext: true
  }, { defaultScope: safeNext.scope || prevFilter.scope });
}

function getActiveMemberSkis(skis, activeMemberId) {
  if (!Array.isArray(skis)) return [];
  return skis.filter((s) => {
    if (!s || typeof s !== 'object') return false;
    if (s.deleted === true || s._deleted === true) return false;
    if (activeMemberId && s.memberId && s.memberId !== activeMemberId && s.memberId !== 'all') {
      return false;
    }
    return true;
  });
}

function skiDisplayLabel(ski) {
  const num = ski?.skiNumber ? `${ski.skiNumber} ` : '';
  const name = [ski?.brand, ski?.model].filter(Boolean).join(' ').trim() || 'Ukjent skipar';
  const nick = ski?.nickname ? ` («${ski.nickname}»)` : '';
  return `${num}${name}${nick}`.trim();
}

function matchesSkiSelector(ski, selector) {
  const raw = String(selector || '').trim().toLowerCase();
  if (!raw) return false;
  if (raw.startsWith('#')) {
    const numOnly = raw.replace(/\D/g, '').replace(/^0+/, '') || '0';
    const skiNumOnly = String(ski?.skiNumber || '').replace(/\D/g, '').replace(/^0+/, '') || '';
    if (skiNumOnly && skiNumOnly === numOnly) return true;
    return String(ski?.skiNumber || '').toLowerCase() === raw;
  }
  const haystack = [
    ski?.skiNumber,
    ski?.brand,
    ski?.model,
    ski?.nickname,
    ski?.type,
    ski?.alpineCategory
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  return haystack.includes(raw);
}

export function resolveTargetSkis(filter, skis, { activeMemberId = null, selectedSkiId = null } = {}) {
  const activeSkis = getActiveMemberSkis(skis, activeMemberId);
  let pool = activeSkis;

  if (filter.discipline) {
    pool = pool.filter((s) => getSkiDiscipline(s) === filter.discipline);
  }

  // Ved sammenligning eller eksplisitt navngitte par søker vi i alle aktive ski for løperen
  if (filter.intent === 'compare_pairs' || filter.skiSelectors.length > 0) {
    if (filter.skiSelectors.length > 0) {
      const matched = [];
      const seen = new Set();
      for (const sel of filter.skiSelectors) {
        const hits = pool.filter((s) => matchesSkiSelector(s, sel));
        for (const h of hits) {
          if (!seen.has(h.id)) {
            seen.add(h.id);
            matched.push(h);
          }
        }
      }
      return { skis: matched, activeSkis, usedSelectedScope: false };
    }
    return { skis: pool, activeSkis, usedSelectedScope: false };
  }

  if (filter.scope === 'selected' && selectedSkiId && filter.intent !== 'recommend_today') {
    const single = activeSkis.find((s) => s.id === selectedSkiId);
    if (single) {
      // Hvis bruker spesifiserte disiplin som ikke stemmer med valgt par, si fra (tom liste)
      if (filter.discipline && getSkiDiscipline(single) !== filter.discipline) {
        return { skis: [], activeSkis, usedSelectedScope: true };
      }
      return { skis: [single], activeSkis, usedSelectedScope: true };
    }
  }

  return { skis: pool, activeSkis, usedSelectedScope: false };
}

function getMetricLabel(metric) {
  if (metric === 'glide') return 'glid';
  if (metric === 'grip') return 'feste';
  if (metric === 'up') return 'opp (feller/gå)';
  if (metric === 'down') return 'ned (kjøring)';
  if (metric === 'overall') return 'helhet';
  return 'vurdering';
}

function formatNumberNo(val, decimals = 1) {
  return Number(val).toFixed(decimals).replace('.', ',');
}

function formatTempFilterLabel(filter) {
  const { tempMinC, tempMaxC } = filter;
  if (tempMinC !== null && tempMaxC !== null) {
    if (Math.abs(tempMinC - tempMaxC) < 0.01) return `${formatNumberNo(tempMinC, 1)} °C`;
    return `${formatNumberNo(tempMinC, 0)} til ${formatNumberNo(tempMaxC, 0)} °C`;
  }
  if (tempMaxC !== null) return `under ${formatNumberNo(tempMaxC, 0)} °C`;
  if (tempMinC !== null) return `over ${formatNumberNo(tempMinC, 0)} °C`;
  return '';
}

function formatFilterSummary(filter) {
  const parts = [];
  if (filter.discipline) parts.push(getDisciplineLabel(filter.discipline));
  if (filter.snowType) parts.push(getConditionOptionLabel('snow', filter.snowType));
  if (filter.track) parts.push(getConditionOptionLabel('track', filter.track));
  if (filter.humidity) parts.push(getConditionOptionLabel('humidity', filter.humidity));
  const tLabel = formatTempFilterLabel(filter);
  if (tLabel) parts.push(`luft ${tLabel}`);
  if (filter.dateFrom && filter.dateTo) {
    parts.push(filter.dateFrom === filter.dateTo ? filter.dateFrom : `${filter.dateFrom}–${filter.dateTo}`);
  } else if (filter.dateFrom) {
    parts.push(`fra ${filter.dateFrom}`);
  } else if (filter.dateTo) {
    parts.push(`til ${filter.dateTo}`);
  }
  return parts;
}

function formatConditionLabelsForEntry(entry) {
  const labels = [];
  if (entry.snowType) labels.push(`Snø: ${getConditionOptionLabel('snow', entry.snowType)}`);
  if (entry.track) labels.push(`Spor/underlag: ${getConditionOptionLabel('track', entry.track)}`);
  if (typeof entry.airTempC === 'number' && Number.isFinite(entry.airTempC)) {
    labels.push(`Luft: ${formatNumberNo(entry.airTempC, entry.airTempC % 1 === 0 ? 0 : 1)} °C`);
  }
  if (typeof entry.snowTempC === 'number' && Number.isFinite(entry.snowTempC)) {
    labels.push(`Snøtemp: ${formatNumberNo(entry.snowTempC, entry.snowTempC % 1 === 0 ? 0 : 1)} °C`);
  }
  if (entry.humidity) labels.push(`Fukt: ${getConditionOptionLabel('humidity', entry.humidity)}`);
  return labels;
}

function formatRatingsForCard(ratings, ski) {
  if (!ratings || typeof ratings !== 'object') return [];
  const fields = getDisciplineRatingFields(ski);
  return fields
    .map((f) => {
      const val = parseRating(ratings[f.key]);
      return val === null ? null : { key: f.key, label: f.label, value: val };
    })
    .filter(Boolean);
}

function entryMatchesFilter(entry, filter, todayIso) {
  if (!entry || entry.deleted === true || entry._deleted === true) return false;
  if (!isValidIsoDate(entry.date)) return false;
  if (entry.date > todayIso) return false;

  if (filter.dateFrom && entry.date < filter.dateFrom) return false;
  if (filter.dateTo && entry.date > filter.dateTo) return false;

  if (filter.snowType) {
    if (String(entry.snowType || '').trim() !== filter.snowType) return false;
  }

  if (filter.track) {
    const entryTrack = String(entry.track || '').trim();
    const normEntry = normalizeMountainSurfaceId(entryTrack) || entryTrack;
    const normFilter = normalizeMountainSurfaceId(filter.track) || filter.track;
    if (entryTrack !== filter.track && normEntry !== normFilter) return false;
  }

  if (filter.humidity) {
    if (String(entry.humidity || '').trim() !== filter.humidity) return false;
  }

  // Lufttemperatur sammenlignes KUN mot entry.airTempC (aldri snowTempC!)
  if (filter.tempMinC !== null || filter.tempMaxC !== null) {
    if (typeof entry.airTempC !== 'number' || !Number.isFinite(entry.airTempC)) return false;
    if (filter.tempMinC !== null && entry.airTempC < filter.tempMinC) return false;
    if (filter.tempMaxC !== null && entry.airTempC > filter.tempMaxC) return false;
  }

  if (filter.keywords && filter.keywords.length > 0 && filter.intent === 'search_logs') {
    const haystack = [entry.comment, entry.title, entry.prep, entry.location, entry.grindCode, entry.grindNote]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    const anyHit = filter.keywords.some((kw) => haystack.includes(kw));
    if (!anyHit) return false;
  }

  return true;
}

function buildSourceCardFromLog(ski, entry, extra = {}) {
  const isExp = Boolean(entry._isExperience);
  const isPrep = PREP_LOG_TYPES.has(String(entry.type || '').trim());
  const rawText = isExp
    ? String(entry.comment || entry.title || '').trim()
    : String(entry.title || entry.comment || '').trim();

  return {
    id: `${ski.id}:${entry._entryId || entry.date}:${extra.kind || 'log'}`,
    skiId: ski.id,
    skiNumber: ski.skiNumber || '',
    skiLabel: skiDisplayLabel(ski),
    nickname: ski.nickname || '',
    discipline: getSkiDiscipline(ski),
    date: entry.date || '',
    type: extra.typeLabel || (isExp ? 'Erfaring' : (isPrep ? (entry.type || 'Prepp') : (entry.type || 'Loggpost'))),
    location: entry.location || '',
    excerpt: rawText.slice(0, 220),
    prep: String(entry.prep || entry.grindCode || '').trim().slice(0, 120),
    ratings: formatRatingsForCard(entry.ratings, ski),
    conditionLabels: formatConditionLabelsForEntry(entry),
    coverageKind: extra.coverageKind || null,
    coverageLabel: extra.coverageLabel || '',
    similarityPct: extra.similarityPct ?? null,
    matchCount: extra.matchCount ?? null,
    scoreLabel: extra.scoreLabel || '',
    matchedLabels: extra.matchedLabels || [],
    missingLabels: extra.missingLabels || [],
    reasons: extra.reasons || [],
    warnings: extra.warnings || []
  };
}

function buildSourceCardFromNotes(ski) {
  const notes = String(ski?.notes || '').trim();
  if (!notes) return null;
  return {
    id: `${ski.id}:notes`,
    skiId: ski.id,
    skiNumber: ski.skiNumber || '',
    skiLabel: skiDisplayLabel(ski),
    nickname: ski.nickname || '',
    discipline: getSkiDiscipline(ski),
    date: '',
    type: 'Faste notater',
    location: '',
    excerpt: notes.slice(0, 260),
    prep: ski.grind ? `Slip: ${ski.grind}` : '',
    ratings: [],
    conditionLabels: [],
    coverageKind: null,
    coverageLabel: '',
    similarityPct: null,
    matchCount: null,
    scoreLabel: '',
    matchedLabels: [],
    missingLabels: [],
    reasons: [],
    warnings: []
  };
}

function getAllLogsForSkis(targetSkis, todayIso, { filter = null, onlyExperience = false, onlyPrep = false } = {}) {
  const rows = [];
  for (const ski of targetSkis) {
    const decorated = decorateLogEntriesWithIds(ski);
    for (const entry of decorated) {
      if (entry.deleted === true || entry._deleted === true) continue;
      if (!isValidIsoDate(entry.date) || entry.date > todayIso) continue;
      if (onlyExperience && !entry._isExperience) continue;
      if (onlyPrep && !PREP_LOG_TYPES.has(String(entry.type || '').trim()) && !String(entry.prep || '').trim()) continue;
      if (filter && !entryMatchesFilter(entry, filter, todayIso)) continue;
      rows.push({ ski, entry });
    }
  }
  rows.sort((a, b) => {
    const dCmp = String(b.entry.date || '').localeCompare(String(a.entry.date || ''));
    if (dCmp !== 0) return dCmp;
    const tA = Date.parse(a.entry.updatedAt || a.entry.createdAt || '') || 0;
    const tB = Date.parse(b.entry.updatedAt || b.entry.createdAt || '') || 0;
    return tB - tA;
  });
  return rows;
}

function handleRecommendToday(filter, targetSkis, { activeMemberId, todayIso, todayContext }) {
  if (targetSkis.length === 0) {
    return {
      intent: 'recommend_today',
      answerText: 'Fant ingen aktive ski for denne løperen og disiplinen å anbefale i dag.',
      sourceCards: [],
      insufficientData: true,
      appliedFilter: filter
    };
  }

  const requestedDisc = filter.discipline || todayContext?.discipline || getSkiDiscipline(targetSkis[0]);
  const discSkis = targetSkis.filter((s) => getSkiDiscipline(s) === requestedDisc);
  const pool = discSkis.length > 0 ? discSkis : targetSkis;
  const isMountain = requestedDisc === 'alpint' || requestedDisc === 'topptur';

  if (isMountain) {
    const surface = todayContext?.surface || '';
    const airTempC = typeof todayContext?.airTempC === 'number' && Number.isFinite(todayContext.airTempC)
      ? todayContext.airTempC
      : null;
    const humidity = todayContext?.humidity ||
      (typeof todayContext?.humidityPct === 'number' && Number.isFinite(todayContext.humidityPct)
        ? getHumidityBucketValue(todayContext.humidityPct)
        : '');
    const snowType = todayContext?.snowType || '';
    const conds = { surface, airTempC, humidity, snowType };

    const ranked = pool.map((s, origIdx) => {
      const match = surface && (
        String(s.preferredSurface || '').toLowerCase().includes(surface.toLowerCase()) ||
        (surface === 'Løst' && /pudder|løssnø/.test(String(s.preferredSurface).toLowerCase()))
      );
      const category = surface === 'Løst' ? /freeride/i : surface === 'Preparert' ? /^(SL|GS|allmountain)$/i : surface === 'Hardt' ? /^(SL|GS)$/i : null;
      const fit = category?.test(s.alpineCategory || '');
      const baseScore = match ? 2 : fit ? 1 : 0;
      const reason = match ? 'Matcher registrert underlag' : `Basert på kategori ${s.alpineCategory || getDisciplineLabel(requestedDisc)}`;
      const insight = evaluateSkiExperience(s, conds, {
        baseScore,
        todayIso,
        activeMemberId,
        expectedDiscipline: getSkiDiscipline(s)
      });
      return { ski: s, baseScore, score: insight.finalScore ?? baseScore, reason, insight, origIdx };
    }).sort((a, b) => {
      if (Math.abs(b.score - a.score) > 0.001) return b.score - a.score;
      return a.origIdx - b.origIdx;
    });

    const top = ranked[0];
    const hasCriteria = Boolean(surface || airTempC !== null || humidity || snowType);
    const cards = ranked.slice(0, 3).map(({ ski, score, reason, insight }) => ({
      id: `today:${ski.id}`,
      skiId: ski.id,
      skiNumber: ski.skiNumber || '',
      skiLabel: skiDisplayLabel(ski),
      nickname: ski.nickname || '',
      discipline: getSkiDiscipline(ski),
      date: todayIso,
      type: 'Rangering i dag',
      location: todayContext?.locationName || '',
      excerpt: insight.matchCount > 0 ? insight.summary : reason,
      prep: '',
      ratings: [],
      conditionLabels: [
        snowType ? `Snø: ${getConditionOptionLabel('snow', snowType)}` : '',
        surface ? `Underlag: ${surface}` : '',
        airTempC !== null ? `Luft: ${formatNumberNo(airTempC, 0)} °C` : ''
      ].filter(Boolean),
      coverageKind: insight.overallCoverage,
      // ALDRI vis prosent ved ufullstendig eller blandet grunnlag!
      coverageLabel: insight.matchCount > 0 ? insight.coverageLabel : '',
      similarityPct: insight.showSimilarityPct ? insight.avgSimilarityPct : null,
      matchCount: insight.matchCount,
      scoreLabel: `Score ${formatNumberNo(score, 1)}`,
      matchedLabels: insight.matches[0]?.matchedLabels || [],
      missingLabels: insight.matches[0]?.missingLabels || [],
      reasons: [reason],
      warnings: []
    }));

    const summaryLine = hasCriteria
      ? `For ${getDisciplineLabel(requestedDisc).toLowerCase()} i dag ligger ${skiDisplayLabel(top.ski)} øverst (samme rangering som på I dag).`
      : `Det er ikke registrert underlag eller vær for i dag ennå. ${skiDisplayLabel(top.ski)} vises først basert på kategori og rekkefølge.`;
    const expNote = top.insight.matchCount > 0
      ? ` Erfaringsgrunnlag: ${top.insight.summary}.`
      : ' Ingen tidligere erfaringer matchet dagens kjente forhold.';

    return {
      intent: 'recommend_today',
      answerText: `${summaryLine}${expNote}`,
      sourceCards: cards,
      insufficientData: !hasCriteria && top.insight.matchCount === 0,
      appliedFilter: filter
    };
  }

  // Langrenn: gjenbruk eksakt «I dag»-rangering fra memberSkisWithScore når tilgjengelig
  const weatherReady = Boolean(todayContext?.isWeatherReady);
  const preRanked = Array.isArray(todayContext?.rankedXcSkis) ? todayContext.rankedXcSkis : [];

  if (!weatherReady && preRanked.length === 0) {
    return {
      intent: 'recommend_today',
      answerText: 'Værdata er ikke klare for i dag ennå. Velg sted under «I dag» for å få rangering med dagens temperatur og luftfuktighet, eller spør om tidligere erfaringer.',
      sourceCards: [],
      insufficientData: true,
      appliedFilter: filter
    };
  }

  let ranked;
  if (preRanked.length > 0) {
    const allowedIds = new Set(pool.map((s) => s.id));
    ranked = preRanked
      .filter((s) => allowedIds.has(s.id))
      .map((s) => ({
        ski: s,
        matchScore: s.matchScore ?? null,
        reasons: Array.isArray(s.reasons) ? s.reasons : [],
        warnings: Array.isArray(s.warnings) ? s.warnings : [],
        insight: s.experienceInsight || null
      }))
      .sort((a, b) => (b.matchScore ?? -1) - (a.matchScore ?? -1));
  } else {
    // Fallback for rene enhetstester uten precomputed memberSkisWithScore
    const airTempC = typeof todayContext?.airTempC === 'number' ? todayContext.airTempC : null;
    const humBucket = todayContext?.humidity || (typeof todayContext?.humidityPct === 'number' ? getHumidityBucketValue(todayContext.humidityPct) : '');
    const conds = {
      snowType: todayContext?.snowType || '',
      track: todayContext?.track || '',
      airTempC,
      humidity: humBucket
    };
    ranked = pool.map((s) => {
      const insight = evaluateSkiExperience(s, conds, {
        baseScore: 50,
        todayIso,
        activeMemberId,
        expectedDiscipline: 'langrenn'
      });
      return {
        ski: s,
        matchScore: insight.finalScore ?? 50,
        reasons: [],
        warnings: [],
        insight
      };
    }).sort((a, b) => (b.matchScore ?? 0) - (a.matchScore ?? 0));
  }

  if (ranked.length === 0) {
    return {
      intent: 'recommend_today',
      answerText: 'Fant ingen langrennsski å rangere for dagens valg.',
      sourceCards: [],
      insufficientData: true,
      appliedFilter: filter
    };
  }

  const top = ranked[0];
  const cards = ranked.slice(0, 3).map(({ ski, matchScore, reasons, warnings, insight }) => ({
    id: `today:${ski.id}`,
    skiId: ski.id,
    skiNumber: ski.skiNumber || '',
    skiLabel: skiDisplayLabel(ski),
    nickname: ski.nickname || '',
    discipline: getSkiDiscipline(ski),
    date: todayIso,
    type: 'Rangering i dag',
    location: todayContext?.locationName || '',
    excerpt: insight?.matchCount > 0 ? insight.summary : (reasons[0] || 'Grunnrangering fra I dag'),
    prep: ski.grind ? `Slip: ${ski.grind}` : '',
    ratings: [],
    conditionLabels: [
      todayContext?.snowType ? `Snø: ${getConditionOptionLabel('snow', todayContext.snowType)}` : '',
      todayContext?.track ? `Spor: ${getConditionOptionLabel('track', todayContext.track)}` : '',
      typeof todayContext?.airTempC === 'number' ? `Luft: ${formatNumberNo(todayContext.airTempC, 0)} °C` : '',
      todayContext?.humidity ? `Fukt: ${getConditionOptionLabel('humidity', todayContext.humidity)}` : ''
    ].filter(Boolean),
    coverageKind: insight?.overallCoverage || 'none',
    // ALDRI vis prosent ved ufullstendig eller blandet grunnlag!
    coverageLabel: insight?.matchCount > 0 ? insight.coverageLabel : '',
    similarityPct: insight?.showSimilarityPct ? insight.avgSimilarityPct : null,
    matchCount: insight?.matchCount ?? 0,
    scoreLabel: matchScore !== null ? `${matchScore} poeng` : '',
    matchedLabels: insight?.matches?.[0]?.matchedLabels || [],
    missingLabels: insight?.matches?.[0]?.missingLabels || [],
    reasons: reasons.slice(0, 2),
    warnings: warnings.slice(0, 2)
  }));

  const scorePart = top.matchScore !== null ? ` med ${top.matchScore} poeng` : '';
  const expPart = top.insight?.matchCount > 0
    ? ` Erfaring: ${top.insight.summary}.`
    : ' Ingen tidligere erfaringer matchet dagens kjente forhold.';
  const warnPart = top.warnings.length > 0 ? ` Merk: ${top.warnings[0]}.` : '';

  return {
    intent: 'recommend_today',
    answerText: `I dag rangeres ${skiDisplayLabel(top.ski)} øverst${scorePart} (samme beregning som på I dag).${expPart}${warnPart}`,
    sourceCards: cards,
    insufficientData: false,
    appliedFilter: filter
  };
}

function handleComparePairs(filter, targetSkis, allActiveSkis, todayIso) {
  let pairList = targetSkis;
  if (filter.skiSelectors.length === 0 && allActiveSkis.length === 2) {
    pairList = allActiveSkis;
  } else if (filter.skiSelectors.length === 0 && pairList.length > 2) {
    // Hvis ingen par er navngitt og bruker har > 2 par, velg de 2 med flest erfaringer eller be om presisering
    const withCounts = pairList.map((s) => ({
      ski: s,
      count: getAllLogsForSkis([s], todayIso, { onlyExperience: true }).length
    })).sort((a, b) => b.count - a.count);
    const topTwo = withCounts.slice(0, 2);
    if (topTwo[0].count === 0) {
      return {
        intent: 'compare_pairs',
        answerText: 'Du har flere enn to par, men ingen registrerte erfaringer ennå. Skriv f.eks. «Sammenlign #01 og #02» for å sammenligne spesifikke par.',
        sourceCards: [],
        insufficientData: true,
        appliedFilter: filter
      };
    }
    pairList = topTwo.map((x) => x.ski);
  }

  if (pairList.length < 2) {
    return {
      intent: 'compare_pairs',
      answerText: allActiveSkis.length < 2
        ? 'Du må ha minst to aktive skipar for denne løperen for å sammenligne.'
        : 'Jeg fant ikke to tydelige par å sammenligne. Prøv f.eks. «Sammenlign #01 og #02» eller bruk merke/modell.',
      sourceCards: [],
      insufficientData: true,
      appliedFilter: filter
    };
  }

  const [skiA, skiB] = pairList;
  const compareFilter = {
    ...filter,
    intent: 'search_logs',
    keywords: []
  };

  const buildSummary = (ski) => {
    const expRows = getAllLogsForSkis([ski], todayIso, { filter: compareFilter, onlyExperience: true });
    const rated = expRows
      .map((r) => ({ row: r, comp: computeTripCompositeRating(r.entry, ski) }))
      .filter((x) => x.comp !== null);
    const avgOverall = rated.length > 0
      ? Math.round((rated.reduce((s, x) => s + x.comp.composite, 0) / rated.length) * 10) / 10
      : null;

    const latestPrep = getAllLogsForSkis([ski], todayIso, { onlyPrep: true })[0]?.entry || null;
    const latestExp = expRows[0]?.entry || null;

    const parts = [];
    parts.push(`${expRows.length} erfaring${expRows.length === 1 ? '' : 'er'}`);
    if (avgOverall !== null) parts.push(`snitt ${formatNumberNo(avgOverall, 1)}/5`);
    if (ski.grind) parts.push(`slip ${ski.grind}`);
    else if (latestPrep?.type) parts.push(`siste prepp ${latestPrep.type} (${latestPrep.date})`);
    if (ski.notes) parts.push(`notat: ${String(ski.notes).slice(0, 90)}`);
    else if (latestExp?.comment) parts.push(`sist: «${String(latestExp.comment).slice(0, 90)}»`);

    const card = {
      id: `compare:${ski.id}`,
      skiId: ski.id,
      skiNumber: ski.skiNumber || '',
      skiLabel: skiDisplayLabel(ski),
      nickname: ski.nickname || '',
      discipline: getSkiDiscipline(ski),
      date: latestExp?.date || latestPrep?.date || '',
      type: 'Sammenligning',
      location: latestExp?.location || '',
      excerpt: parts.join(' · '),
      prep: latestPrep ? `${latestPrep.type}${latestPrep.title ? `: ${latestPrep.title}` : ''}`.slice(0, 100) : (ski.grind ? `Slip: ${ski.grind}` : ''),
      ratings: latestExp ? formatRatingsForCard(latestExp.ratings, ski) : [],
      conditionLabels: latestExp ? formatConditionLabelsForEntry(latestExp) : [],
      coverageKind: null,
      coverageLabel: '',
      similarityPct: null,
      matchCount: expRows.length,
      scoreLabel: avgOverall !== null ? `Snitt ${formatNumberNo(avgOverall, 1)}/5` : 'Ingen vurderinger',
      matchedLabels: [],
      missingLabels: [],
      reasons: [],
      warnings: []
    };

    return { ski, expCount: expRows.length, avgOverall, card };
  };

  const sumA = buildSummary(skiA);
  const sumB = buildSummary(skiB);
  const condBits = formatFilterSummary(filter);
  const condSuffix = condBits.length > 0 ? ` for ${condBits.join(', ')}` : '';

  let verdict;
  if (sumA.avgOverall === null && sumB.avgOverall === null) {
    verdict = `Det finnes for få vurderinger${condSuffix} til å rangere parene mot hverandre.`;
  } else if (sumA.avgOverall !== null && sumB.avgOverall === null) {
    verdict = `Kun ${skiDisplayLabel(skiA)} har vurderinger${condSuffix} (${formatNumberNo(sumA.avgOverall, 1)}/5).`;
  } else if (sumB.avgOverall !== null && sumA.avgOverall === null) {
    verdict = `Kun ${skiDisplayLabel(skiB)} har vurderinger${condSuffix} (${formatNumberNo(sumB.avgOverall, 1)}/5).`;
  } else if (Math.abs(sumA.avgOverall - sumB.avgOverall) < 0.15) {
    verdict = `Parene ligger svært jevnt${condSuffix} (${formatNumberNo(sumA.avgOverall, 1)}/5 mot ${formatNumberNo(sumB.avgOverall, 1)}/5).`;
  } else {
    const winner = sumA.avgOverall > sumB.avgOverall ? sumA : sumB;
    const loser = winner === sumA ? sumB : sumA;
    verdict = `${skiDisplayLabel(winner.ski)} har høyest snitt${condSuffix} (${formatNumberNo(winner.avgOverall, 1)}/5 over ${winner.expCount} tur${winner.expCount === 1 ? '' : 'er'}) mot ${skiDisplayLabel(loser.ski)} (${formatNumberNo(loser.avgOverall, 1)}/5 over ${loser.expCount}).`;
  }

  return {
    intent: 'compare_pairs',
    answerText: verdict,
    sourceCards: [sumA.card, sumB.card],
    insufficientData: sumA.avgOverall === null && sumB.avgOverall === null,
    appliedFilter: filter
  };
}

export function runAdvisorQuery(
  rawFilter,
  {
    skis = [],
    activeMemberId = null,
    selectedSkiId = null,
    todayIso = getOsloTodayIso(),
    todayContext = null
  } = {}
) {
  const filter = sanitizeAdvisorFilter(rawFilter);
  const { skis: targetSkis, activeSkis, usedSelectedScope } = resolveTargetSkis(filter, skis, {
    activeMemberId,
    selectedSkiId
  });

  if (activeSkis.length === 0) {
    return {
      intent: filter.intent,
      answerText: 'Ingen aktive skipar er registrert for denne løperen ennå. Registrer et skipar og legg til erfaringer for å bruke Skirådgiveren.',
      sourceCards: [],
      insufficientData: true,
      appliedFilter: filter
    };
  }

  if (filter.intent === 'unknown') {
    return {
      intent: 'unknown',
      answerText: 'Jeg forstår dessverre ikke det spørsmålet ennå. Jeg kan bare svare ut fra dine egne logger, notater, prepp og rangeringen på I dag. Prøv et av forslagene under.',
      sourceCards: [],
      insufficientData: true,
      appliedFilter: filter
    };
  }

  if (filter.intent === 'recommend_today') {
    return handleRecommendToday(filter, targetSkis, { activeMemberId, todayIso, todayContext });
  }

  if (filter.intent === 'compare_pairs') {
    return handleComparePairs(filter, targetSkis, activeSkis, todayIso);
  }

  const scopeHint = usedSelectedScope && targetSkis.length === 1
    ? ` (kun valgt par ${skiDisplayLabel(targetSkis[0])})`
    : '';

  if (targetSkis.length === 0) {
    return {
      intent: filter.intent,
      answerText: 'Fant ingen skipar som matcher valgt filter eller disiplin for denne løperen.',
      sourceCards: [],
      insufficientData: true,
      appliedFilter: filter
    };
  }

  // 1. Hva skrev jeg sist?
  if (filter.intent === 'last_entry') {
    const rows = getAllLogsForSkis(targetSkis, todayIso, { filter });
    const latest = rows[0];
    if (!latest) {
      const notesCards = targetSkis.map(buildSourceCardFromNotes).filter(Boolean).slice(0, 2);
      if (notesCards.length > 0) {
        return {
          intent: 'last_entry',
          answerText: `Ingen daterte loggposter funnet${scopeHint}, men jeg fant faste notater på paret.`,
          sourceCards: notesCards,
          insufficientData: true,
          appliedFilter: filter
        };
      }
      return {
        intent: 'last_entry',
        answerText: `Ingen erfaringer, loggposter eller notater er registrert ennå${scopeHint}.`,
        sourceCards: [],
        insufficientData: true,
        appliedFilter: filter
      };
    }

    const cards = rows.slice(0, 3).map(({ ski, entry }) => buildSourceCardFromLog(ski, entry));
    const latestText = String(latest.entry.comment || latest.entry.title || '').trim().slice(0, 140);
    return {
      intent: 'last_entry',
      answerText: `Siste registrering${scopeHint} var ${latest.entry.date} på ${skiDisplayLabel(latest.ski)}: «${latestText}».`,
      sourceCards: cards,
      insufficientData: false,
      appliedFilter: filter
    };
  }

  // 2. Faste notater
  if (filter.intent === 'notes') {
    const cards = targetSkis.map(buildSourceCardFromNotes).filter(Boolean);
    if (cards.length === 0) {
      return {
        intent: 'notes',
        answerText: `Det er ikke registrert faste notater ennå${scopeHint}.`,
        sourceCards: [],
        insufficientData: true,
        appliedFilter: filter
      };
    }
    return {
      intent: 'notes',
      answerText: `Fant faste notater på ${cards.length} skipar${scopeHint}.`,
      sourceCards: cards.slice(0, 4),
      insufficientData: false,
      appliedFilter: filter
    };
  }

  // 3. Prepp og slip
  if (filter.intent === 'prep_history') {
    const rows = getAllLogsForSkis(targetSkis, todayIso, { filter, onlyPrep: true });
    if (rows.length === 0) {
      const grindCards = targetSkis
        .filter((s) => s.grind)
        .map((s) => ({
          id: `grind:${s.id}`,
          skiId: s.id,
          skiNumber: s.skiNumber || '',
          skiLabel: skiDisplayLabel(s),
          nickname: s.nickname || '',
          discipline: getSkiDiscipline(s),
          date: '',
          type: 'Aktiv slip',
          location: '',
          excerpt: `Registrert slipkode: ${s.grind}`,
          prep: s.grind,
          ratings: [],
          conditionLabels: [],
          coverageKind: null,
          coverageLabel: '',
          similarityPct: null,
          matchCount: null,
          scoreLabel: '',
          matchedLabels: [],
          missingLabels: [],
          reasons: [],
          warnings: []
        }));
      if (grindCards.length > 0) {
        return {
          intent: 'prep_history',
          answerText: `Ingen daterte prepp-poster matchet filteret${scopeHint}, men følgende aktiv slip er registrert.`,
          sourceCards: grindCards.slice(0, 4),
          insufficientData: false,
          appliedFilter: filter
        };
      }
      return {
        intent: 'prep_history',
        answerText: `Ingen prepp- eller slipposter funnet${scopeHint}.`,
        sourceCards: [],
        insufficientData: true,
        appliedFilter: filter
      };
    }

    const cards = rows.slice(0, 5).map(({ ski, entry }) => buildSourceCardFromLog(ski, entry));
    return {
      intent: 'prep_history',
      answerText: `Fant ${rows.length} prepp-/slippost${rows.length === 1 ? '' : 'er'}${scopeHint}. Nyeste var ${rows[0].entry.date} på ${skiDisplayLabel(rows[0].ski)}.`,
      sourceCards: cards,
      insufficientData: false,
      appliedFilter: filter
    };
  }

  // 4. Beste vurdering / Hva fungerte dårlig (strengt basert på egne strukturerte vurderinger)
  if (filter.intent === 'best_rating' || filter.intent === 'worst_condition') {
    const isWorst = filter.intent === 'worst_condition' || filter.sentiment === 'worst';
    const metric = filter.ratingMetric || 'overall';
    const condBits = formatFilterSummary(filter);
    const condText = condBits.length > 0 ? ` for ${condBits.join(', ')}` : '';

    const expRows = getAllLogsForSkis(targetSkis, todayIso, { filter, onlyExperience: true });
    const scoredRows = [];

    for (const { ski, entry } of expRows) {
      let score = parseRating(entry?.ratings?.[metric]);
      // Hvis bruker ikke ba om spesifikk delvurdering og helhet mangler, bruk gyldig vektet snitt
      if (score === null && !filter.ratingMetric) {
        const comp = computeTripCompositeRating(entry, ski);
        if (comp) score = comp.composite;
      }
      if (score === null) continue;
      scoredRows.push({ ski, entry, score });
    }

    if (scoredRows.length === 0) {
      // Sjekk om det finnes teksttreff/erfaringer uten vurdering for samme filter
      if (expRows.length > 0 && isWorst) {
        const badHits = expRows.filter(({ entry }) =>
          /dårlig|problem|glapp|bakhalt|klabbet|tregt|sug|tungt|sleit/.test(String(entry.comment || '').toLowerCase())
        );
        if (badHits.length > 0) {
          return {
            intent: filter.intent,
            answerText: `Fant ingen tallvurderinger${condText}${scopeHint}, men ${badHits.length} erfaring${badHits.length === 1 ? '' : 'er'} nevner utfordringer i kommentaren.`,
            sourceCards: badHits.slice(0, 4).map(({ ski, entry }) => buildSourceCardFromLog(ski, entry)),
            insufficientData: true,
            appliedFilter: filter
          };
        }
      }
      return {
        intent: filter.intent,
        answerText: `For lite grunnlag: fant ingen erfaringer med ${getMetricLabel(metric)}-vurdering${condText}${scopeHint}. Legg til flere erfaringer med vurdering 1–5 for bedre svar.`,
        sourceCards: [],
        insufficientData: true,
        appliedFilter: filter
      };
    }

    // Ved "dårlig" viser vi primært vurderinger <= 2 (eller <= 3 hvis bare det finnes, med ærlig melding)
    let relevantRows = isWorst ? scoredRows.filter((r) => r.score <= 2) : scoredRows;
    let onlyNeutralOrGood = false;
    if (isWorst && relevantRows.length === 0) {
      relevantRows = [...scoredRows].sort((a, b) => a.score - b.score);
      onlyNeutralOrGood = true;
    } else if (isWorst) {
      relevantRows.sort((a, b) => a.score - b.score || String(b.entry.date).localeCompare(String(a.entry.date)));
    } else {
      relevantRows.sort((a, b) => b.score - a.score || String(b.entry.date).localeCompare(String(a.entry.date)));
    }

    // Gruppér per par for best-svar, behold alle relevante turkort som kilder
    const top = relevantRows[0];
    const metricWord = getMetricLabel(metric);
    const limited = relevantRows.length <= 2 ? ' (begrenset grunnlag)' : '';

    let answerText;
    if (isWorst && onlyNeutralOrGood) {
      answerText = `Ingen erfaringer${condText}${scopeHint} har lav vurdering (1–2/5). Laveste registrerte ${metricWord} var ${formatNumberNo(top.score, top.score % 1 === 0 ? 0 : 1)}/5 på ${skiDisplayLabel(top.ski)} (${top.entry.date})${limited}.`;
    } else if (isWorst) {
      answerText = `Fant ${relevantRows.length} erfaring${relevantRows.length === 1 ? '' : 'er'} med lav ${metricWord}${condText}${scopeHint}. Lavest var ${formatNumberNo(top.score, top.score % 1 === 0 ? 0 : 1)}/5 på ${skiDisplayLabel(top.ski)} (${top.entry.date})${limited}.`;
    } else {
      answerText = `${skiDisplayLabel(top.ski)} hadde høyest ${metricWord}${condText}${scopeHint} med ${formatNumberNo(top.score, top.score % 1 === 0 ? 0 : 1)}/5 (${top.entry.date})${limited}.`;
    }

    return {
      intent: filter.intent,
      answerText,
      sourceCards: relevantRows.slice(0, 5).map(({ ski, entry, score }) =>
        buildSourceCardFromLog(ski, entry, {
          scoreLabel: `${metricWord} ${formatNumberNo(score, score % 1 === 0 ? 0 : 1)}/5`
        })
      ),
      insufficientData: onlyNeutralOrGood,
      appliedFilter: filter
    };
  }

  // 5. Generelt søk i egne logger og notater
  const rows = getAllLogsForSkis(targetSkis, todayIso, { filter });
  const cards = rows.slice(0, 5).map(({ ski, entry }) => buildSourceCardFromLog(ski, entry));

  if (cards.length === 0 && filter.includeNotes) {
    const noteCards = targetSkis
      .map(buildSourceCardFromNotes)
      .filter((c) => {
        if (!c) return false;
        if (!filter.keywords.length) return true;
        const lower = c.excerpt.toLowerCase();
        return filter.keywords.some((kw) => lower.includes(kw));
      });
    if (noteCards.length > 0) {
      return {
        intent: 'search_logs',
        answerText: `Fant ingen loggposter som matchet filteret${scopeHint}, men fant relevante faste notater.`,
        sourceCards: noteCards.slice(0, 3),
        insufficientData: false,
        appliedFilter: filter
      };
    }
  }

  const condBits = formatFilterSummary(filter);
  const condText = condBits.length > 0 ? ` for ${condBits.join(', ')}` : '';
  if (cards.length === 0) {
    return {
      intent: 'search_logs',
      answerText: `Fant ingen loggposter eller erfaringer${condText}${scopeHint}.`,
      sourceCards: [],
      insufficientData: true,
      appliedFilter: filter
    };
  }

  return {
    intent: 'search_logs',
    answerText: `Fant ${rows.length} treff${condText}${scopeHint}. Viser de ${cards.length} nyeste.`,
    sourceCards: cards,
    insufficientData: false,
    appliedFilter: filter
  };
}

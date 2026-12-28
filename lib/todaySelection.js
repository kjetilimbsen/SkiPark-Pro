// Manuelt skivalg og parspesifikke smøretips for «I dag» i SkiPark Pro.
// Ren, deterministisk logikk — ingen databaseendringer, ingen logging av tur eller bruk.

import { getOsloTodayIso } from './experienceLog.js';
import { getSkiDiscipline } from './disciplines.js';

export const TODAY_SELECTION_PREFIX = 'skipark.todaySki.';

export function buildTodaySelectionStorageKey({ userId = 'demo', memberId = '', discipline = 'langrenn' } = {}) {
  const safeUser = String(userId || 'demo').trim() || 'demo';
  const safeMember = String(memberId || '').trim();
  const safeDisc = String(discipline || 'langrenn').trim().toLowerCase() || 'langrenn';
  return `${TODAY_SELECTION_PREFIX}${JSON.stringify([safeUser, safeMember, safeDisc])}`;
}

export function readStoredTodaySkiChoice(
  storage,
  { userId = 'demo', memberId = '', discipline = 'langrenn', todayIso = getOsloTodayIso() } = {}
) {
  if (!storage || typeof storage.getItem !== 'function') {
    return { skiId: null, expired: false };
  }
  const key = buildTodaySelectionStorageKey({ userId, memberId, discipline });
  try {
    const raw = storage.getItem(key);
    if (!raw) return { skiId: null, expired: false };
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || typeof parsed.skiId !== 'string' || !parsed.skiId.trim()) {
      return { skiId: null, expired: true };
    }
    if (String(parsed.date || '') !== String(todayIso || '')) {
      try {
        storage.removeItem?.(key);
      } catch {
        // Ignorer lagringsfeil
      }
      return { skiId: null, expired: true };
    }
    return { skiId: parsed.skiId.trim(), expired: false };
  } catch {
    return { skiId: null, expired: true };
  }
}

export function writeStoredTodaySkiChoice(
  storage,
  { userId = 'demo', memberId = '', discipline = 'langrenn', todayIso = getOsloTodayIso(), skiId } = {}
) {
  if (!storage || typeof storage.setItem !== 'function') return false;
  const key = buildTodaySelectionStorageKey({ userId, memberId, discipline });
  const cleanId = typeof skiId === 'string' ? skiId.trim() : '';
  if (!cleanId) {
    return clearStoredTodaySkiChoice(storage, { userId, memberId, discipline });
  }
  try {
    storage.setItem(key, JSON.stringify({ date: String(todayIso || getOsloTodayIso()), skiId: cleanId }));
    return true;
  } catch {
    return false;
  }
}

export function clearStoredTodaySkiChoice(
  storage,
  { userId = 'demo', memberId = '', discipline = 'langrenn' } = {}
) {
  if (!storage || typeof storage.removeItem !== 'function') return false;
  const key = buildTodaySelectionStorageKey({ userId, memberId, discipline });
  try {
    storage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

export function formatSkiDisplayName(ski) {
  if (!ski || typeof ski !== 'object') return '';
  const num = String(ski.skiNumber || '').trim();
  const base = [ski.brand, ski.model].filter(Boolean).join(' ').trim() || 'Skipar';
  const nick = String(ski.nickname || '').trim();
  const withNum = num ? `${num} ${base}` : base;
  return nick ? `${withNum} («${nick}»)` : withNum;
}

export function resolveTodayActiveSki({ rankedSkis = [], recommendedSki = null, storedSkiId = null } = {}) {
  const list = Array.isArray(rankedSkis) ? rankedSkis.filter(Boolean) : [];
  const rec = recommendedSki || list[0] || null;
  if (!rec) {
    return {
      recommendedSki: null,
      activeSki: null,
      isManualSelection: false,
      fellBackFromInvalid: Boolean(storedSkiId)
    };
  }
  if (!storedSkiId) {
    return {
      recommendedSki: rec,
      activeSki: rec,
      isManualSelection: false,
      fellBackFromInvalid: false
    };
  }
  const found = list.find((s) => s.id === storedSkiId) || null;
  if (!found) {
    return {
      recommendedSki: rec,
      activeSki: rec,
      isManualSelection: false,
      fellBackFromInvalid: true
    };
  }
  const isManualSelection = found.id !== rec.id;
  return {
    recommendedSki: rec,
    activeSki: found,
    isManualSelection,
    fellBackFromInvalid: false
  };
}

export function getTodayWaxMode(ski) {
  const disc = getSkiDiscipline(ski);
  if (disc !== 'langrenn') return 'mountain';
  const t = String(ski?.type || '').trim().toLowerCase();
  if (t.includes('fell') || t.includes('skin')) return 'skin';
  if (t.includes('skate') || t.includes('skøyt')) return 'skate';
  return 'classic';
}

function getLatestPrepEntry(ski) {
  const logs = Array.isArray(ski?.maintenanceLog) ? ski.maintenanceLog : [];
  const prepTypes = new Set(['Glider / Feste', 'Håndstruktur', 'Slip', 'Kantarbeid', 'Gliding', 'Glider', 'Feste', 'Klister', 'Struktur']);
  const hits = logs.filter((l) => l && !l.deleted && l.date && prepTypes.has(String(l.type || '').trim()));
  if (hits.length === 0) return null;
  return hits.slice().sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))[0];
}

const SNOW_STRUCTURE_ADVICE = {
  vat: 'Våt snø · prøv grovere struktur for drenering.',
  is: 'Skare · velg en slitesterk glider.',
  nysno: 'Nysnø · prøv fin struktur dersom snøen er tørr.',
  omdannet: 'Omdannet snø · vurder grovere struktur ved fuktighet.',
  finkornet: 'Finkornet tørr snø · prøv fin struktur.'
};

function computeBaseGlide(temp, mode) {
  if (mode === 'skin') {
    return temp <= -4 ? 'Swix PS6 (Blå) + 0.5mm rill' : 'Swix PS8 (Rød) + 1.0mm rill';
  }
  if (mode === 'skate' || mode === 'mountain') {
    if (temp <= -10) return 'Swix PS5 (Turkis). Fin 0.3mm rill/slip.';
    if (temp <= -4) return 'Swix PS6 / Marathon. 0.5mm rett rill.';
    if (temp <= 0) return 'Swix PS7 / Pure Race Rød. 0.75mm rill.';
    return 'Swix PS10 (Gul). 1.0mm til 2.0mm grov rill.';
  }
  // classic
  if (temp < -12) return 'Swix PS5 (Kald). Fin rill.';
  if (temp <= -7) return 'Swix PS6 (Blå). 0.5mm rill.';
  if (temp <= -2) return 'Swix Marathon / Rode R20.';
  if (temp <= 0.5) return 'Swix PS8 / Rød. 1.0mm rill.';
  return 'Swix PS10 / Gul. Grov rill.';
}

// Bygger komplett smøretips styrt utelukkende av valgt par + dagens vær og føre.
// Fjerner automatisk alle råd fra andre skityper (ingen felleråd på klassiske smøreski, ingen festeseksjon på skate).
export function buildTodayWaxAdvice(
  ski,
  {
    temp = null,
    humidity = null,
    snowType = '',
    track = '',
    surface = '',
    isWeatherReady = false,
    todayIso = getOsloTodayIso()
  } = {}
) {
  const cleanName = formatSkiDisplayName(ski);
  const mode = getTodayWaxMode(ski);
  const hasTemp = isWeatherReady && typeof temp === 'number' && Number.isFinite(temp);
  const hasHumidity = isWeatherReady && typeof humidity === 'number' && Number.isFinite(humidity);
  const cleanSnow = String(snowType || '').trim();
  const cleanTrack = String(track || '').trim();
  const cleanSurface = String(surface || '').trim();

  const selectionStamp = [
    ski?.id || 'none',
    mode,
    todayIso,
    hasTemp ? temp : 'no-temp',
    hasHumidity ? humidity : 'no-hum',
    cleanSnow || 'no-snow',
    cleanTrack || 'no-track',
    cleanSurface || 'no-surf',
    ski?.grind || '',
    ski?.bindingShift || ''
  ].join('|');

  if (!ski) {
    return {
      mode,
      title: 'Smøretips',
      selectionStamp,
      hasWeather: hasTemp,
      primarySection: null,
      glideSection: null,
      pairNotes: [],
      missingBasis: ['Ingen tilgjengelige skipar for valgt filter.']
    };
  }

  const missingBasis = [];
  if (!hasTemp) missingBasis.push('Temperatur fra Yr mangler – vent på væroppdatering for presise smøretips.');
  if (hasTemp && !hasHumidity) missingBasis.push('Luftfuktighet mangler i værdataene.');
  if (mode !== 'mountain' && !cleanSnow) missingBasis.push('Snøtype er ikke valgt – rådet er kun basert på temperatur og luftfuktighet.');
  if (mode === 'classic' && !cleanTrack) missingBasis.push('Sportype er ikke valgt.');
  if (mode === 'mountain' && !cleanSurface) missingBasis.push('Underlag er ikke valgt ennå.');

  const pairNotes = [];
  if (ski.grind) {
    pairNotes.push(`Aktiv slip: ${ski.grind}`);
  } else if (mode !== 'mountain') {
    missingBasis.push('Ingen slipkode er registrert på dette paret.');
  }

  if (mode !== 'mountain') {
    const binding = ski.bindingRecommendation || ski.bindingShift || '';
    if (binding) pairNotes.push(`Binding: ${binding}`);
    if (mode === 'classic' && (ski.hbw === null || ski.hbw === undefined || ski.hbw === '')) {
      missingBasis.push('HBW/spenn er ikke målt på dette paret – test festet under skia.');
    }
  } else {
    if (ski.edgeAngleDeg || ski.baseAngleDeg) {
      pairNotes.push(`Kant/såle: ${ski.edgeAngleDeg ?? '-'}° / ${ski.baseAngleDeg ?? '-'}°`);
    }
    if (ski.preferredSurface) {
      pairNotes.push(`Registrert underlag: ${ski.preferredSurface}`);
    }
  }

  const latestPrep = getLatestPrepEntry(ski);
  if (latestPrep) {
    const titlePart = latestPrep.title ? ` (${String(latestPrep.title).slice(0, 80)})` : '';
    pairNotes.push(`Siste prepp på paret: ${latestPrep.type} ${latestPrep.date}${titlePart}`);
  }

  // Hvis værdata ikke er klare, ikke vis gamle eller ufullstendige smøretips
  if (!hasTemp) {
    return {
      mode,
      title: `Smøretips for ${cleanName}`,
      selectionStamp,
      hasWeather: false,
      primarySection: null,
      glideSection: null,
      pairNotes,
      missingBasis
    };
  }

  let glideText = computeBaseGlide(temp, mode);
  const snowStructure = cleanSnow ? SNOW_STRUCTURE_ADVICE[cleanSnow] : '';
  if (snowStructure) {
    glideText = `${glideText.split(/ \+ |\. (?=Fin|Grov|0|1)/)[0]} · ${snowStructure}`;
  }

  let primarySection = null;
  if (mode === 'classic') {
    let kickText = '';
    if (cleanSnow === 'is') {
      kickText = 'Is og skare · prøv et tynt lag isklister tilpasset temperaturen.';
    } else if (cleanSnow === 'vat') {
      kickText = 'Våt snø · prøv våtklister ved grove korn. Test festet først.';
    } else if (temp < -12) {
      kickText = 'Swix VG30 / Grønn. Korkes godt.';
    } else if (temp <= -7) {
      kickText = 'Swix VP30 / Blå Super. 4–5 tynne lag.';
    } else if (temp <= -2) {
      kickText = 'Swix VP45 / Rode B17.';
    } else if (temp <= 0.5) {
      kickText = hasHumidity && humidity > 85 ? 'Swix VP65 / Klisterdekke.' : 'Swix VP55.';
    } else {
      kickText = 'Klisterføre: Rode Multigrade eller Swix Universal.';
    }
    primarySection = {
      label: 'FESTESMØRING / KLISTER',
      text: kickText,
      variant: 'wax'
    };
  } else if (mode === 'skin') {
    let fellCare = 'Rengjør og impregner fellen med Swix Skin Care eller Rode Skin Cleaner.';
    if (temp >= -1 || cleanSnow === 'vat' || (hasHumidity && humidity > 85)) {
      fellCare += ' OBS: Bruk anti-ice for å unngå ising i fellen!';
    }
    primarySection = {
      label: 'FELLEPLEIE',
      text: fellCare,
      variant: 'skin'
    };
  }
  // mode === 'skate' og mode === 'mountain' har primarySection === null (kun glid!)

  const glideLabel = mode === 'mountain' ? 'GLIDER' : 'GLIDER & RILL';

  return {
    mode,
    title: `Smøretips for ${cleanName}`,
    selectionStamp,
    hasWeather: true,
    primarySection,
    glideSection: {
      label: glideLabel,
      text: glideText
    },
    pairNotes,
    missingBasis
  };
}

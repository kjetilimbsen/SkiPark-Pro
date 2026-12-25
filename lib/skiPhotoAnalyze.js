// Delte hjelpefunksjoner for «Ta bilde av skiene» BETA:
// 1) Streng sanitering av Gemini-svar (kun synlig merke, modell, variant, disiplin, skitype, lengde, eksplisitt sesong)
// 2) Lokal katalogmatching mot skis.json (maks 3 relevante treff, ingen tvunget match)
// 3) Bygging av bekreftet skjemapatch uten gjettede tekniske verdier

export const ALLOWED_SKI_PHOTO_DISCIPLINES = ['langrenn', 'alpint', 'topptur'];
export const ALLOWED_XC_SKI_TYPES = ['Klassisk', 'Skate', 'Felleski'];
export const MAX_SKI_CATALOG_SUGGESTIONS = 3;

const EXPLICIT_SEASON_RE = /^(?:19|20)\d{2}(?:\s*\/\s*(?:(?:19|20)?\d{2}))?$|^\d{2}\s*\/\s*\d{2}$/;

function cleanText(val, maxLen = 80) {
  if (typeof val !== 'string') return '';
  return val
    .replace(/[\r\n\t\0]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function normalizeMatchText(val) {
  return String(val ?? '')
    .toLowerCase()
    .replace(/æ/g, 'ae')
    .replace(/ø/g, 'o')
    .replace(/å/g, 'a')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenize(val) {
  return normalizeMatchText(val)
    .split(' ')
    .filter((t) => t.length >= 2 || /^\d+$/.test(t));
}

export function normalizeExplicitSeason(val) {
  const s = cleanText(val, 24);
  if (!s) return '';
  if (EXPLICIT_SEASON_RE.test(s)) return s.replace(/\s+/g, '');
  // Aksepter f.eks. "2024/25" eller "24/25" kun hvis hele strengen er en eksplisitt sesong/årsmodell
  return '';
}

export function normalizeSkiTypeForDiscipline(rawType, discipline) {
  const cleaned = cleanText(rawType, 40);
  if (!cleaned) return '';
  const low = cleaned.toLowerCase();

  if (discipline === 'langrenn' || !discipline) {
    if (low.includes('klassisk') || low.includes('classic') || low === 'cl') return 'Klassisk';
    if (low.includes('skøyt') || low.includes('skoyt') || low.includes('skate') || low === 'sk') return 'Skate';
    if (low.includes('felle') || low.includes('skin') || low.includes('twinskin') || low.includes('skintec')) return 'Felleski';
    return '';
  }

  return cleaned;
}

export function sanitizeSkiPhotoAnalysis(raw) {
  const obj = raw && typeof raw === 'object' ? raw : {};

  const brand = cleanText(obj.brand, 60);
  const model = cleanText(obj.model, 100);
  const variant = cleanText(obj.variant, 60);

  const rawDisc = cleanText(obj.discipline, 20).toLowerCase();
  const discipline = ALLOWED_SKI_PHOTO_DISCIPLINES.includes(rawDisc) ? rawDisc : '';

  const skiType = normalizeSkiTypeForDiscipline(obj.skiType, discipline);

  const rawLen = typeof obj.lengthCm === 'number' ? obj.lengthCm : Number(obj.lengthCm);
  const lengthCm =
    obj.lengthCm !== null &&
    obj.lengthCm !== undefined &&
    obj.lengthCm !== '' &&
    Number.isFinite(rawLen) &&
    rawLen >= 50 &&
    rawLen <= 250
      ? Math.round(rawLen)
      : null;

  const season = normalizeExplicitSeason(obj.season);

  const rawConf = Number(obj.confidence);
  const confidence = Number.isFinite(rawConf) ? Math.max(0, Math.min(1, rawConf)) : 0;
  const uncertain = Boolean(obj.uncertain) || confidence < 0.6;

  return {
    brand,
    model,
    variant,
    discipline,
    skiType,
    lengthCm,
    season,
    confidence,
    uncertain
  };
}

export function hasAnySkiPhotoField(analysis) {
  if (!analysis || typeof analysis !== 'object') return false;
  return Boolean(
    analysis.brand ||
    analysis.model ||
    analysis.variant ||
    analysis.discipline ||
    analysis.skiType ||
    analysis.lengthCm !== null && analysis.lengthCm !== undefined && analysis.lengthCm !== '' ||
    analysis.season
  );
}

// Lokal matching mot skis.json (langrennskatalog) med maks 3 relevante treff.
// Ingen tvunget match: returnerer [] ved alpint/topptur, manglende merke/modell eller lav treffscore.
export function matchSkiPhotoToCatalog(analysis, catalog, maxResults = MAX_SKI_CATALOG_SUGGESTIONS) {
  if (!analysis || !Array.isArray(catalog) || catalog.length === 0) return [];
  const limit = Math.max(1, Math.min(MAX_SKI_CATALOG_SUGGESTIONS, Number(maxResults) || MAX_SKI_CATALOG_SUGGESTIONS));

  // Produktkatalogen skis.json er kun langrenn
  if (analysis.discipline === 'alpint' || analysis.discipline === 'topptur') {
    return [];
  }

  const brandNorm = normalizeMatchText(analysis.brand);
  const modelQuery = [analysis.model, analysis.variant].filter(Boolean).join(' ');
  const modelNorm = normalizeMatchText(modelQuery);
  const queryTokens = tokenize(modelQuery);

  if (!brandNorm && queryTokens.length === 0) return [];

  const targetLen =
    analysis.lengthCm !== null && analysis.lengthCm !== undefined && analysis.lengthCm !== ''
      ? Number(analysis.lengthCm)
      : null;

  const targetStyle = ALLOWED_XC_SKI_TYPES.includes(analysis.skiType) ? analysis.skiType : '';

  const scored = [];

  for (const ski of catalog) {
    if (!ski || typeof ski !== 'object') continue;
    const skiBrandNorm = normalizeMatchText(ski.brand);
    const skiModelNorm = normalizeMatchText(`${ski.model || ''} ${ski.sourceTitle || ''}`);
    const skiModelOnlyNorm = normalizeMatchText(ski.model || '');

    let score = 0;
    const reasons = [];

    // Merke
    let brandMatched = false;
    if (brandNorm) {
      if (skiBrandNorm === brandNorm) {
        score += 35;
        brandMatched = true;
        reasons.push('Merke');
      } else if (skiBrandNorm.includes(brandNorm) || brandNorm.includes(skiBrandNorm)) {
        score += 20;
        brandMatched = true;
        reasons.push('Lignende merke');
      } else {
        // Annet merke når merke er avlest: hopp over for å unngå falske treff
        continue;
      }
    }

    // Modell / variant
    let tokenMatches = 0;
    if (queryTokens.length > 0) {
      for (const tok of queryTokens) {
        if (skiModelOnlyNorm.split(' ').includes(tok)) {
          tokenMatches += 1;
        } else if (tok.length >= 3 && skiModelNorm.includes(tok)) {
          tokenMatches += 0.7;
        }
      }
      const ratio = tokenMatches / queryTokens.length;
      if (ratio > 0) {
        score += Math.round(ratio * 50);
        if (skiModelOnlyNorm === modelNorm) {
          score += 20;
          reasons.push('Eksakt modell');
        } else if (modelNorm && skiModelOnlyNorm.includes(modelNorm)) {
          score += 12;
          reasons.push('Modelltreff');
        } else if (ratio >= 0.5) {
          reasons.push('Delvis modelltreff');
        }
      } else if (!brandMatched) {
        continue;
      }
    }

    // Krev reell modelllikhet – ikke vis tilfeldige ski kun fordi merket stemmer
    if (queryTokens.length > 0 && tokenMatches < 0.7) continue;
    if (queryTokens.length === 0 && !brandMatched) continue;
    if (queryTokens.length === 0) continue; // Aldri match kun på merkenavn alene

    // Stilart / skitype
    if (targetStyle && ski.style) {
      if (ski.style === targetStyle) {
        score += 12;
        reasons.push('Skitype');
      } else {
        score -= 10;
      }
    }

    // Lengde (match variant eller lengthsCm)
    let matchedVariant = null;
    const lengths = Array.isArray(ski.lengthsCm) ? ski.lengthsCm : [];
    const variants = Array.isArray(ski.variants) ? ski.variants : [];
    if (targetLen && Number.isFinite(targetLen)) {
      const exactVar = variants.find((v) => Number(v?.lengthCm) === targetLen) || null;
      if (exactVar || lengths.some((l) => Number(l) === targetLen)) {
        score += 10;
        matchedVariant = exactVar;
        reasons.push(`${targetLen} cm`);
      }
    }

    // Terskel for å unngå svake/tvungne forslag
    if (score < 45) continue;

    scored.push({
      ski,
      matchedVariant,
      score,
      reasons
    });
  }

  scored.sort((a, b) => b.score - a.score || String(a.ski.model || '').localeCompare(String(b.ski.model || ''), 'nb'));

  const seenIds = new Set();
  const top = [];
  for (const entry of scored) {
    const key = entry.ski.id || `${entry.ski.brand}|${entry.ski.model}|${entry.ski.style}`;
    if (seenIds.has(key)) continue;
    seenIds.add(key);
    top.push(entry);
    if (top.length >= limit) break;
  }

  return top;
}

// Bygg kun bekreftede og valgte felt som skal inn i det eksisterende manuelle skjemaet.
// Aldri gjett spenn, vekt, år eller andre tekniske verdier.
export function buildConfirmedSkiPhotoPatch(draft, selectedFields, matchedCatalogEntry = null) {
  const safeDraft = draft && typeof draft === 'object' ? draft : {};
  const flags = selectedFields && typeof selectedFields === 'object' ? selectedFields : {};
  const patch = {};

  if (flags.discipline && ALLOWED_SKI_PHOTO_DISCIPLINES.includes(safeDraft.discipline)) {
    patch.discipline = safeDraft.discipline;
  }

  if (matchedCatalogEntry?.ski) {
    const catSki = matchedCatalogEntry.ski;
    const catVar = matchedCatalogEntry.matchedVariant || null;
    if (flags.brand && catSki.brand) patch.brand = cleanText(catSki.brand, 60);
    if (flags.model && catSki.model) patch.model = cleanText(catSki.model, 100);
    if (flags.skiType && (catVar?.style || catSki.style)) {
      patch.type = cleanText(catVar?.style || catSki.style, 40);
    }
    patch.catalogId = catSki.id || null;
    patch.catalogSku = catVar?.sku || null;
    patch.catalogBarcode = catVar?.barcode || null;
    if (!patch.discipline) patch.discipline = 'langrenn';
  } else {
    if (flags.brand && cleanText(safeDraft.brand, 60)) {
      patch.brand = cleanText(safeDraft.brand, 60);
    }
    if (flags.model) {
      const combinedModel = [cleanText(safeDraft.model, 100), flags.variant ? cleanText(safeDraft.variant, 60) : '']
        .filter(Boolean)
        .join(' ')
        .trim()
        .slice(0, 120);
      if (combinedModel) patch.model = combinedModel;
    } else if (flags.variant && cleanText(safeDraft.variant, 60)) {
      patch.model = cleanText(safeDraft.variant, 60);
    }
    if (flags.skiType && cleanText(safeDraft.skiType, 40)) {
      const disc = patch.discipline || safeDraft.discipline || '';
      const normType = normalizeSkiTypeForDiscipline(safeDraft.skiType, disc);
      if (normType) {
        if (disc === 'alpint' || disc === 'topptur') {
          patch.alpineCategory = normType;
        } else {
          patch.type = normType;
        }
      }
    }
  }

  if (flags.lengthCm) {
    const n = Number(safeDraft.lengthCm);
    if (safeDraft.lengthCm !== '' && safeDraft.lengthCm !== null && safeDraft.lengthCm !== undefined && Number.isFinite(n) && n >= 50 && n <= 250) {
      patch.lengthCm = String(Math.round(n));
    }
  }

  if (flags.season) {
    const cleanSeason = cleanText(safeDraft.season, 24);
    if (cleanSeason) patch.season = cleanSeason;
  }

  return patch;
}

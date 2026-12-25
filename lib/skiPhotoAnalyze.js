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

// Strengt filter for modell-ID fra env eller models.list
const SAFE_MODEL_ID_RE = /^[a-z0-9][a-z0-9._-]{1,80}$/i;

// Utgåtte eller forbudte modeller skal aldri velges
const DEPRECATED_MODEL_IDS = new Set([
  'gemini-1.5-flash',
  'gemini-1.5-flash-latest',
  'gemini-1.5-flash-001',
  'gemini-1.5-flash-002',
  'gemini-1.5-flash-8b',
  'gemini-1.5-pro',
  'gemini-pro',
  'gemini-2.0-flash',
  'gemini-2.0-flash-001',
  'gemini-2.0-flash-exp',
  'gemini-2.0-flash-lite',
  'gemini-2.0-flash-thinking',
  'gemini-2.0-flash-thinking-exp',
  'gemini-2.0-pro'
]);

const EXCLUDED_MODEL_KEYWORDS = [
  'image',
  'audio',
  'live',
  'tts',
  'transcribe',
  'video',
  'omni',
  'lyria',
  'genie',
  'embedding',
  'decision',
  'thinking',
  'robotics',
  'computer-use',
  'tuning'
];

export function sanitizeModelId(raw) {
  const s = String(raw || '').trim().replace(/^models\//i, '');
  if (!SAFE_MODEL_ID_RE.test(s)) return '';
  return s;
}

function parseModelVersionScore(id) {
  const m = /^gemini-(\d+)(?:\.(\d+))?/i.exec(id);
  if (!m) return 0;
  const major = Number(m[1] || 0);
  const minor = Number(m[2] || 0);
  return major * 100 + minor;
}

export function isEligibleFlashModel(modelObj) {
  if (!modelObj || typeof modelObj !== 'object') return false;
  const id = sanitizeModelId(modelObj.name);
  if (!id) return false;
  const low = id.toLowerCase();
  if (!low.startsWith('gemini-')) return false;
  if (!low.includes('flash')) return false;
  if (DEPRECATED_MODEL_IDS.has(low)) return false;
  if (EXCLUDED_MODEL_KEYWORDS.some((kw) => low.includes(kw))) return false;
  const methods = Array.isArray(modelObj.supportedGenerationMethods)
    ? modelObj.supportedGenerationMethods
    : [];
  if (!methods.includes('generateContent')) return false;
  return true;
}

// Velg raske, stabile Flash-modeller (unngå preview/exp hvis mulig) og støtt valgfri env override
export function selectFlashModels(modelsList, envOverride = '', maxCount = 2) {
  const ranked = [];
  const list = Array.isArray(modelsList) ? modelsList : [];

  for (const m of list) {
    if (!isEligibleFlashModel(m)) continue;
    const id = sanitizeModelId(m.name);
    const low = id.toLowerCase();
    const isPreview = low.includes('preview') || low.includes('exp');
    const isLite = low.includes('lite');
    const isLatestAlias = low.endsWith('-latest');
    const versionScore = parseModelVersionScore(low);
    // Prioritet: stabil ikke-lite > stabil lite > preview ikke-lite > preview lite
    const tierScore = (!isPreview ? 1000 : 0) + (!isLite ? 400 : 0) + (!isLatestAlias ? 50 : 0);
    ranked.push({
      id,
      score: tierScore + versionScore,
      isPreview
    });
  }

  ranked.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));

  const out = [];
  const seen = new Set();

  const overrideId = sanitizeModelId(envOverride);
  if (overrideId && !DEPRECATED_MODEL_IDS.has(overrideId.toLowerCase())) {
    out.push(overrideId);
    seen.add(overrideId.toLowerCase());
  }

  for (const item of ranked) {
    if (seen.has(item.id.toLowerCase())) continue;
    out.push(item.id);
    seen.add(item.id.toLowerCase());
    if (out.length >= maxCount) break;
  }

  return out;
}

// Bygg kompakt generateContent-body uten å tvinge alle felt og med minimal/null thinking der støttet
export function buildGenerateContentBody({
  modelId,
  mimeType,
  base64Data,
  systemInstruction,
  userPrompt,
  responseSchema,
  includeThinkingConfig = true
}) {
  const lowModel = String(modelId || '').toLowerCase();
  const generationConfig = {
    responseMimeType: 'application/json',
    responseSchema,
    maxOutputTokens: 256
  };

  if (includeThinkingConfig) {
    if (lowModel.includes('gemini-2.5-')) {
      generationConfig.thinkingConfig = { thinkingBudget: 0 };
    } else if (/^gemini-(3|4|helium)/.test(lowModel)) {
      generationConfig.thinkingConfig = { thinkingLevel: 'minimal' };
    }
  }

  return {
    system_instruction: {
      parts: [{ text: systemInstruction }]
    },
    contents: [
      {
        role: 'user',
        parts: [
          {
            inline_data: {
              mime_type: mimeType,
              data: base64Data
            }
          },
          { text: userPrompt }
        ]
      }
    ],
    generationConfig
  };
}

// Trekk ut JSON-tekst fra REST generateContent-svar (hopp over evt. thought-deler)
export function extractJsonTextFromRestResponse(data) {
  const candidates = Array.isArray(data?.candidates) ? data.candidates : [];
  const parts = Array.isArray(candidates[0]?.content?.parts)
    ? candidates[0].content.parts
    : [];
  for (const part of parts) {
    if (part && typeof part === 'object' && part.thought === true) continue;
    if (typeof part?.text === 'string' && part.text.trim()) {
      return part.text.trim();
    }
  }
  return '';
}

export function sanitizeSkiPhotoAnalysis(raw) {
  const obj = raw && typeof raw === 'object' ? raw : {};

  const brand = cleanText(obj.brand, 60);
  const model = cleanText(obj.model, 100);
  const variant = cleanText(obj.variant, 60);
  const grind = cleanText(obj.grind, 30);

  const rawDisc = cleanText(obj.discipline, 20).toLowerCase();
  const discipline = ALLOWED_SKI_PHOTO_DISCIPLINES.includes(rawDisc) ? rawDisc : '';

  const skiType = normalizeSkiTypeForDiscipline(obj.skiType, discipline);

  // Tillat kun eksplisitt cm-tall mellom 50 og 250; avvis strenger som inneholder kg, lb, spenn, hbw, fbw, flex, mm
  let lengthCm = null;
  if (typeof obj.lengthCm === 'number' && Number.isFinite(obj.lengthCm) && obj.lengthCm >= 50 && obj.lengthCm <= 250) {
    lengthCm = Math.round(obj.lengthCm);
  } else if (typeof obj.lengthCm === 'string') {
    const rawLenStr = obj.lengthCm.trim().toLowerCase();
    if (rawLenStr && !/(kg|lb|lbs|spenn|hbw|fbw|flex|mm|mp|mondo)/.test(rawLenStr)) {
      const m = /^(\d{2,3})(?:\s*cm)?$/.exec(rawLenStr);
      if (m) {
        const n = Number(m[1]);
        if (Number.isFinite(n) && n >= 50 && n <= 250) {
          lengthCm = Math.round(n);
        }
      }
    }
  }

  const season = normalizeExplicitSeason(obj.season);

  const rawConf = Number(obj.confidence);
  const hasExplicitConf =
    obj.confidence !== undefined &&
    obj.confidence !== null &&
    obj.confidence !== '' &&
    Number.isFinite(rawConf);
  const confidence = hasExplicitConf ? Math.max(0, Math.min(1, rawConf)) : 0;

  // Deltreff som f.eks. KÄSTLE + COLD + CW1 uten modell skal beholdes som gyldig deltreff
  const hasAny = Boolean(
    brand || model || variant || grind || discipline || skiType || lengthCm !== null || season
  );
  const uncertain = Boolean(obj.uncertain) || (hasExplicitConf && confidence < 0.6) || (hasAny && !model);

  return {
    brand,
    model,
    variant,
    grind,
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
    analysis.grind ||
    analysis.discipline ||
    analysis.skiType ||
    (analysis.lengthCm !== null && analysis.lengthCm !== undefined && analysis.lengthCm !== '') ||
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

  if (flags.grind) {
    const cleanGrind = cleanText(safeDraft.grind, 30);
    if (cleanGrind) patch.grind = cleanGrind;
  }

  if (flags.season) {
    const cleanSeason = cleanText(safeDraft.season, 24);
    if (cleanSeason) patch.season = cleanSeason;
  }

  return patch;
}

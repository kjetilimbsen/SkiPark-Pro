// Lokal etikett-lesing (OCR) i nettleseren med tesseract.js og lokalt bundlet worker/wasm/traineddata.
// Ingen CDN-kall, ingen bildeopplasting, lazy-loaded kun når brukeren trykker analyser.

const LOCAL_WORKER_PATH = '/tesseract/worker.min.js';
const LOCAL_CORE_PATH = '/tesseract/core';
const LOCAL_LANG_PATH = '/tesseract/lang';
const DEFAULT_OCR_TIMEOUT_MS = 28000;
const OCR_ROTATIONS = [0, 90, 270, 180];

// Kjente skimerker med normalisert visningsnavn og OCR-tolerante mønstre (inkl. symbol foran)
const BRAND_PATTERNS = [
  {
    name: 'Kästle',
    // Dekker Kästle, KÄSTLE, KASTLE, KAESTLE, KÅSTLE, K4STLE, KAST1E og symbol/støy rett foran
    re: /(?:^|[\s|/\\•·*~<>()[\]{}©®™°§"'`.,:;!?_+=-]|[^a-zA-Z0-9])[kK][aäåæ4@eE]{1,2}[sS5][tT7][lL1iI][eE3](?=$|[\s|/\\•·*~<>()[\]{}©®™°§"'`.,:;!?_+=-])/i,
    weight: 40
  },
  { name: 'Fischer', re: /(?:^|[^a-zA-Z])f[i1l]s[c(]h[e3]r(?=$|[^a-zA-Z])/i, weight: 38 },
  { name: 'Atomic', re: /(?:^|[^a-zA-Z])at[o0]m[i1l]c(?=$|[^a-zA-Z])/i, weight: 38 },
  { name: 'Madshus', re: /(?:^|[^a-zA-Z])madshus(?=$|[^a-zA-Z])/i, weight: 38 },
  { name: 'Salomon', re: /(?:^|[^a-zA-Z])sal[o0]m[o0]n(?=$|[^a-zA-Z])/i, weight: 38 },
  { name: 'Rossignol', re: /(?:^|[^a-zA-Z])r[o0]ss[i1l]gn[o0]l(?=$|[^a-zA-Z])/i, weight: 38 },
  { name: 'Peltonen', re: /(?:^|[^a-zA-Z])pelt[o0]nen(?=$|[^a-zA-Z])/i, weight: 36 },
  { name: 'Ski Trab', re: /(?:^|[^a-zA-Z])sk[i1l]\s*trab(?=$|[^a-zA-Z])/i, weight: 36 },
  { name: 'Åsnes', re: /(?:^|[^a-zA-Z])[aåä]snes|aasnes(?=$|[^a-zA-Z])/i, weight: 36 },
  { name: 'Head', re: /(?:^|[^a-zA-Z])head(?=$|[^a-zA-Z])/i, weight: 30 },
  { name: 'Völkl', re: /(?:^|[^a-zA-Z])v[oöøe]{1,2}lkl(?=$|[^a-zA-Z])/i, weight: 36 },
  { name: 'Blizzard', re: /(?:^|[^a-zA-Z])bl[i1l]zzard(?=$|[^a-zA-Z])/i, weight: 36 },
  { name: 'Nordica', re: /(?:^|[^a-zA-Z])n[o0]rd[i1l]ca(?=$|[^a-zA-Z])/i, weight: 36 },
  { name: 'Dynafit', re: /(?:^|[^a-zA-Z])dynaf[i1l]t(?=$|[^a-zA-Z])/i, weight: 36 },
  { name: 'Black Crows', re: /(?:^|[^a-zA-Z])black\s*cr[o0]ws(?=$|[^a-zA-Z])/i, weight: 38 },
  { name: 'Movement', re: /(?:^|[^a-zA-Z])m[o0]vement(?=$|[^a-zA-Z])/i, weight: 34 },
  { name: 'Elan', re: /(?:^|[^a-zA-Z])elan(?=$|[^a-zA-Z])/i, weight: 30 },
  { name: 'Hagan', re: /(?:^|[^a-zA-Z])hagan(?=$|[^a-zA-Z])/i, weight: 32 },
  { name: 'Armada', re: /(?:^|[^a-zA-Z])armada(?=$|[^a-zA-Z])/i, weight: 34 },
  { name: 'Faction', re: /(?:^|[^a-zA-Z])fact[i1l][o0]n(?=$|[^a-zA-Z])/i, weight: 34 }
];

// Kjente føre-/variantord på etiketter (gjetter ikke modellnavn)
const VARIANT_TOKENS = [
  'COLD',
  'PLUS',
  'ZERO',
  'WARM',
  'WET',
  'SOFT',
  'MEDIUM',
  'HARD',
  'UNIVERSAL',
  'KLISTER'
];

// Eksplisitte slip-/strukturkoder (holdes alltid adskilt fra modell!)
const LABELED_GRIND_RE = /\b(?:slip|grind|struct(?:ure|ur)?)\s*[:=\-#]?\s*([A-Z]{1,4}\d{1,3}[A-Z]?)\b/i;
const KNOWN_GRIND_CODE_RE = /\b(CW\d{1,2}|CS\d{1,2}|LJ\d{2}|SL\d{1,2}|G5|M5|M6|L5|L6|L7|UM\d{1,2}|WL\d{1,2})\b/i;

// Linjer som beskriver vekt/spenn/målinger må aldri tolkes som skilengde
const NON_LENGTH_CONTEXT_RE = /\b(kg|lb|lbs|vekt|weight|spenn|flex|hbw|fbw|hb|fb|camber|mm|mp|mondo|ean|gtin|upc|art|sku|tel|tlf|kr|nok|nok\.|pris|price)\b/i;

function normalizeSpaces(str) {
  return String(str || '')
    .replace(/\r\n/g, '\n')
    .replace(/\t/g, ' ')
    .replace(/[ ]{2,}/g, ' ')
    .trim();
}

function detectBrand(text) {
  const normalizedLines = normalizeSpaces(text).split('\n');

  // 1. Direkte match mot kjente merker (tåler symboler rett foran, f.eks. «*KASTLE», «|KÄSTLE», «©KASTLE»)
  for (const line of normalizedLines) {
    const cleaned = line.replace(/^[^a-zA-Z0-9äöüåæøÄÖÜÅÆØ]+/, '').trim();
    for (const candidate of [line, cleaned]) {
      for (const b of BRAND_PATTERNS) {
        if (b.re.test(candidate)) {
          return b.name;
        }
      }
    }
  }

  // 2. Spesifikk ekstra feillesing for Kästle der OCR leser ett symbol/bokstav tett inntil foran (f.eks. «RKASTLE», «IKASTLE», «>KASTLE», «KÅSTLE»)
  const folded = text
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (/(?:^|[^A-Z])[A-Z0-9|/\\•·*~<>()[\]{}©®™°§"'`._-]?K[AE]{1,2}[S5][T7][L1I][E3](?:$|[^A-Z])/.test(folded)) {
    return 'Kästle';
  }

  return '';
}

function detectVariant(text) {
  const folded = text
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  for (const tok of VARIANT_TOKENS) {
    const re = new RegExp(`(?:^|[^A-Z0-9])${tok}(?:$|[^A-Z0-9])`);
    if (re.test(folded)) {
      return tok;
    }
  }
  return '';
}

function detectGrind(text) {
  const labeled = LABELED_GRIND_RE.exec(text);
  if (labeled && labeled[1]) {
    return labeled[1].toUpperCase().slice(0, 20);
  }
  const upper = text.toUpperCase();
  const known = KNOWN_GRIND_CODE_RE.exec(upper);
  if (known && known[1]) {
    return known[1].toUpperCase().slice(0, 20);
  }
  // OCR-feillesing av CW1 der 1 leses som I eller l eller | etter CW
  const cwFuzzy = /(?:^|[^A-Z0-9])(CW)([1Il|234])(?:$|[^A-Z0-9])/i.exec(text);
  if (cwFuzzy) {
    const digit = /[Il|]/.test(cwFuzzy[2]) ? '1' : cwFuzzy[2];
    return `CW${digit}`;
  }
  return '';
}

function detectDisciplineAndType(text) {
  const low = text.toLowerCase();
  if (/\b(twin\s*skin|skintec|felleski|mohair\s*skin)\b/.test(low)) {
    return { discipline: 'langrenn', skiType: 'Felleski' };
  }
  if (/\b(skate|skøyte|skoyte)\b/.test(low)) {
    return { discipline: 'langrenn', skiType: 'Skate' };
  }
  if (/\b(classic|klassisk)\b/.test(low)) {
    return { discipline: 'langrenn', skiType: 'Klassisk' };
  }
  if (/\b(topptur|touring|randonnee|randonnée|backcountry)\b/.test(low)) {
    return { discipline: 'topptur', skiType: '' };
  }
  if (/\b(alpint|slalom|giant\s*slalom|freeride|all\s*mountain)\b/.test(low)) {
    return { discipline: 'alpint', skiType: '' };
  }
  return { discipline: '', skiType: '' };
}

function detectExplicitLengthCm(text) {
  const lines = normalizeSpaces(text).split('\n');

  for (const line of lines) {
    if (NON_LENGTH_CONTEXT_RE.test(line)) {
      // Tillat kun hvis linjen har eksplisitt «cm» rett etter et eget tall adskilt fra kg/spenn
      const explicitCmOnMixedLine = /\b(\d{2,3})\s*cm\b/i.exec(line);
      if (explicitCmOnMixedLine) {
        const n = Number(explicitCmOnMixedLine[1]);
        if (Number.isFinite(n) && n >= 50 && n <= 250) return Math.round(n);
      }
      continue;
    }

    const cmMatch = /\b(\d{2,3})\s*cm\b/i.exec(line);
    if (cmMatch) {
      const n = Number(cmMatch[1]);
      if (Number.isFinite(n) && n >= 50 && n <= 250) return Math.round(n);
    }

    const labeledMatch = /\b(?:length|lengde|len|size|l)\s*[:=]\s*(\d{2,3})\b/i.exec(line);
    if (labeledMatch) {
      const n = Number(labeledMatch[1]);
      if (Number.isFinite(n) && n >= 50 && n <= 250) return Math.round(n);
    }
  }

  return null;
}

function detectExplicitSeason(text) {
  const slashMatch = /\b((?:20)?[12]\d\s*\/\s*(?:20)?[123]\d)\b/.exec(text);
  if (slashMatch) {
    return slashMatch[1].replace(/\s+/g, '');
  }
  const labeledYear = /\b(?:season|sesong|model\s*year|årsmodell|arsmodell|mod|yr)\s*[:=\-#]?\s*((?:19|20)\d{2})\b/i.exec(text);
  if (labeledYear) {
    return labeledYear[1];
  }
  return '';
}

function detectExplicitModel(text, brand, variant, grind) {
  // Gjett ALDRI modell fra etikett – aksepter kun eksplisitt «Modell: ...» / «Model: ...» linje
  const m = /\b(?:model|modell)\s*[:=]\s*([^\n]{2,60})/i.exec(text);
  if (!m || !m[1]) return '';
  let candidate = m[1].trim();
  if (brand) candidate = candidate.replace(new RegExp(brand, 'ig'), '').trim();
  if (variant) candidate = candidate.replace(new RegExp(`\\b${variant}\\b`, 'ig'), '').trim();
  if (grind) candidate = candidate.replace(new RegExp(`\\b${grind}\\b`, 'ig'), '').trim();
  candidate = candidate.replace(/\s+/g, ' ').trim();
  if (candidate.length < 2) return '';
  return candidate.slice(0, 80);
}

// Ren og deterministisk tolkning av OCR-tekst fra skietikett.
// Returnerer lokale deltreff umiddelbart uten å gjette modell eller lengde.
export function parseSkiLabelText(rawText, ocrConfidence = 0) {
  const cleanedText = normalizeSpaces(rawText).slice(0, 1200);
  if (!cleanedText) {
    return {
      brand: '',
      model: '',
      variant: '',
      grind: '',
      discipline: '',
      skiType: '',
      lengthCm: null,
      season: '',
      rawText: '',
      confidence: 0,
      uncertain: true,
      foundAny: false
    };
  }

  const brand = detectBrand(cleanedText);
  const variant = detectVariant(cleanedText);
  const grind = detectGrind(cleanedText);
  const { discipline, skiType } = detectDisciplineAndType(cleanedText);
  const lengthCm = detectExplicitLengthCm(cleanedText);
  const season = detectExplicitSeason(cleanedText);
  const model = detectExplicitModel(cleanedText, brand, variant, grind);

  const foundAny = Boolean(
    brand || model || variant || grind || discipline || skiType || lengthCm !== null || season
  );

  const normConf = Number.isFinite(Number(ocrConfidence))
    ? Math.max(0, Math.min(1, Number(ocrConfidence) > 1 ? Number(ocrConfidence) / 100 : Number(ocrConfidence)))
    : 0;

  // Deltreff uten modell skal alltid markeres uncertain=true slik at brukeren ser hjelpeteksten
  const uncertain = !foundAny || !model || normConf < 0.65;

  return {
    brand,
    model,
    variant,
    grind,
    discipline,
    skiType,
    lengthCm,
    season,
    rawText: cleanedText,
    confidence: Math.round(normConf * 100) / 100,
    uncertain,
    foundAny
  };
}

export function scoreOcrResult(parsed) {
  if (!parsed) return 0;
  let score = 0;
  if (parsed.brand) score += 40;
  if (parsed.model) score += 25;
  if (parsed.variant) score += 20;
  if (parsed.grind) score += 20;
  if (parsed.skiType) score += 12;
  if (parsed.discipline) score += 8;
  if (parsed.lengthCm !== null && parsed.lengthCm !== undefined) score += 18;
  if (parsed.season) score += 8;
  score += Math.round((parsed.confidence || 0) * 15);
  return score;
}

export function pickBestOcrResult(results) {
  if (!Array.isArray(results) || results.length === 0) {
    return parseSkiLabelText('', 0);
  }
  const ranked = results.slice().sort((a, b) => scoreOcrResult(b) - scoreOcrResult(a));
  return ranked[0];
}

// Tegner bildet rotert og med lett kontrast-/gråtoneforbedring for bedre OCR på etiketter
async function renderRotatedCanvas(file, angleDeg, maxDim = 1500) {
  const imgUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Kunne ikke klargjøre bildet for lokal tekstlesing.'));
      el.src = imgUrl;
    });

    const natW = img.naturalWidth || img.width;
    const natH = img.naturalHeight || img.height;
    if (!natW || !natH) throw new Error('Ugyldige bildedimensjoner.');

    const scale = Math.min(1, maxDim / Math.max(natW, natH));
    const drawW = Math.max(1, Math.round(natW * scale));
    const drawH = Math.max(1, Math.round(natH * scale));
    const swap = angleDeg === 90 || angleDeg === 270;

    const canvas = document.createElement('canvas');
    canvas.width = swap ? drawH : drawW;
    canvas.height = swap ? drawW : drawH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Kunne ikke opprette canvas for lokal tekstlesing.');

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.save();
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate((angleDeg * Math.PI) / 180);
    ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();

    // Lett gråtone + kontrastløft som hjelper OCR på blanke skietiketter
    try {
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const data = imageData.data;
      const contrast = 1.28;
      for (let i = 0; i < data.length; i += 4) {
        const gray = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
        const boosted = Math.max(0, Math.min(255, (gray - 128) * contrast + 128));
        data[i] = boosted;
        data[i + 1] = boosted;
        data[i + 2] = boosted;
      }
      ctx.putImageData(imageData, 0, 0);
    } catch {
      // Behold ubehandlet canvas hvis getImageData ikke er tilgjengelig
    }

    return canvas;
  } finally {
    URL.revokeObjectURL(imgUrl);
  }
}

// Lazy-loadet lokal OCR med tesseract.js (kun lokalt bundlet worker, wasm og eng.traineddata.gz)
export async function runLocalSkiLabelOcr(file, {
  signal,
  onProgress,
  timeoutMs = DEFAULT_OCR_TIMEOUT_MS
} = {}) {
  if (!file) throw new Error('Ingen bildefil valgt.');
  if (typeof window === 'undefined') {
    throw new Error('Lokal tekstlesing er kun tilgjengelig i nettleseren.');
  }

  let worker = null;
  let timedOut = false;
  let aborted = false;
  const deadline = Date.now() + timeoutMs;

  const timer = setTimeout(() => {
    timedOut = true;
    if (worker) {
      worker.terminate().catch(() => {});
    }
  }, timeoutMs);

  const onAbort = () => {
    aborted = true;
    if (worker) {
      worker.terminate().catch(() => {});
    }
  };

  if (signal) {
    if (signal.aborted) {
      clearTimeout(timer);
      throw new Error('Lokal tekstlesing ble avbrutt.');
    }
    signal.addEventListener('abort', onAbort, { once: true });
  }

  try {
    onProgress?.({ stage: 'Laster lokal leser...', rotation: 0 });
    const tesseractMod = await import('tesseract.js');
    const createWorker = tesseractMod.createWorker || tesseractMod.default?.createWorker;
    if (typeof createWorker !== 'function') {
      throw new Error('Klarte ikke å starte lokal tekstleser.');
    }

    if (timedOut || aborted) {
      throw new Error(aborted ? 'Lokal tekstlesing ble avbrutt.' : 'Lokal tekstlesing tok for lang tid.');
    }

    // Bruk KUN lokale filer (ingen CDN)
    worker = await createWorker('eng', 1, {
      workerPath: LOCAL_WORKER_PATH,
      corePath: LOCAL_CORE_PATH,
      langPath: LOCAL_LANG_PATH,
      gzip: true,
      workerBlobURL: false,
      cacheMethod: 'none',
      logger: () => {} // Ingen logging av innhold eller støy
    });

    if (typeof worker.setParameters === 'function') {
      // Auto-rotasjon + segmentering for spredt etikett-tekst
      await worker.setParameters({
        tessedit_pageseg_mode: '3'
      }).catch(() => {});
    }

    const results = [];
    for (let idx = 0; idx < OCR_ROTATIONS.length; idx++) {
      if (aborted) throw new Error('Lokal tekstlesing ble avbrutt.');
      if (timedOut || Date.now() >= deadline) break;

      const angle = OCR_ROTATIONS[idx];
      onProgress?.({
        stage: idx === 0 ? 'Leser tekst lokalt...' : `Tester rotasjon ${angle}°...`,
        rotation: angle
      });

      const canvas = await renderRotatedCanvas(file, angle);
      if (aborted) throw new Error('Lokal tekstlesing ble avbrutt.');
      if (timedOut || Date.now() >= deadline) break;

      const rec = await worker.recognize(canvas, { rotateAuto: idx === 0 });
      const rawText = rec?.data?.text || '';
      const conf = rec?.data?.confidence ?? 0;
      const parsed = parseSkiLabelText(rawText, conf);
      results.push({ ...parsed, rotation: angle });

      // Stopp tidlig når vi har tydelig merke + (variant, slip, lengde eller modell)
      const hasStrongHit =
        Boolean(parsed.brand) &&
        Boolean(parsed.variant || parsed.grind || parsed.lengthCm !== null || parsed.model);
      if (hasStrongHit) break;
    }

    if (aborted) {
      throw new Error('Lokal tekstlesing ble avbrutt.');
    }

    const best = pickBestOcrResult(results);
    return {
      ...best,
      timedOut: timedOut && !best.foundAny,
      rotationsTried: results.length
    };
  } catch (err) {
    if (aborted) {
      throw new Error('Lokal tekstlesing ble avbrutt. Bildet ligger fortsatt klart.');
    }
    if (timedOut) {
      throw new Error('Lokal tekstlesing tok for lang tid. Prøv et nærmere bilde, fyll inn manuelt, eller bruk Gemini valgfritt.');
    }
    throw new Error(err?.message || 'Lokal tekstlesing feilet. Fyll inn manuelt eller prøv Gemini valgfritt.');
  } finally {
    clearTimeout(timer);
    if (signal) {
      signal.removeEventListener('abort', onAbort);
    }
    if (worker) {
      const w = worker;
      worker = null;
      await w.terminate().catch(() => {});
    }
  }
}

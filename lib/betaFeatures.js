// Delte hjelpefunksjoner og konstanter for SkiPark Pro Beta:
// 1) Kallenavn & private skibilder (maks 5 per par, komprimert uten EXIF)
// 2) Streng duplisering av skipar (kun trygge basisfelt)
// 3) Invitasjon med fast UTM-lenke uten persondata
// 4) Validering og lokal spam-cooldown for tilbakemeldinger

import { detectReceiptMimeFromBytes, sanitizeStorageFileName } from './purchaseHistory.js';

export const APP_VERSION = '0.1.0-beta';

export const INVITE_URL =
  'https://ski-park-pro.vercel.app/?utm_source=invitasjon&utm_medium=deling&utm_campaign=beta';
export const INVITE_SHARE_TITLE = 'SkiPark Pro (Beta)';
export const INVITE_SHARE_TEXT =
  'Prøv SkiPark Pro (Beta) – en norsk app for oversikt over ski, føreforhold, smøring og vedlikehold for langrenn, alpint og topptur.';

export const SKI_PHOTOS_BUCKET = 'ski-photos';
export const FEEDBACK_BUCKET = 'feedback-screenshots';
export const MAX_SKI_PHOTOS = 5;
export const MAX_PHOTO_INPUT_BYTES = 10 * 1024 * 1024; // 10 MB før komprimering
export const MAX_PHOTO_STORED_BYTES = 5 * 1024 * 1024; // 5 MB etter komprimering (match SQL-bøtte)
export const PHOTO_SIGNED_URL_TTL = 300; // 5 minutter

export const ALLOWED_PHOTO_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp'
];

export const FEEDBACK_CATEGORIES = [
  { id: 'feil', label: 'Feil' },
  { id: 'forbedring', label: 'Forbedring' },
  { id: 'manglende_funksjon', label: 'Manglende funksjon' },
  { id: 'ros', label: 'Ros' },
  { id: 'annet', label: 'Annet' }
];

const FEEDBACK_CATEGORY_IDS = new Set(FEEDBACK_CATEGORIES.map((c) => c.id));
const SIMPLE_EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FEEDBACK_COOLDOWN_KEY = 'skipark_beta_feedback_ts';
const FEEDBACK_CLIENT_ID_KEY = 'skipark_beta_feedback_client';

// ---------------------------------------------------------------------
// 1. KALLENAVN
// ---------------------------------------------------------------------
export function normalizeNickname(val) {
  return String(val ?? '')
    .replace(/[\r\n\t\0]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 40);
}

export function validateNickname(val) {
  const raw = String(val ?? '').trim();
  if (!raw) return '';
  if (raw.length > 40) return 'Kallenavn kan maks være 40 tegn.';
  return '';
}

export function formatSkiLabel(ski, { includeNickname = true } = {}) {
  if (!ski) return '';
  const base = `${String(ski.brand || '').trim()} ${String(ski.model || '').trim()}`.trim();
  if (!includeNickname) return base;
  const nick = normalizeNickname(ski.nickname);
  return nick ? `${base} (${nick})` : base;
}

// ---------------------------------------------------------------------
// 2. PRIVATE SKIBILDER (metadata & stisikkerhet)
// ---------------------------------------------------------------------
function photoExtForMime(mimeType) {
  if (mimeType === 'image/png') return 'png';
  if (mimeType === 'image/webp') return 'webp';
  return 'jpg';
}

export function buildSkiPhotoStoragePath(userId, skiId, mimeType, photoId) {
  const cleanUser = String(userId || '').trim();
  const cleanSki = String(skiId || '').trim();
  const cleanPhoto = String(photoId || '').trim();
  if (!UUID_RE.test(cleanUser) || !UUID_RE.test(cleanSki) || !UUID_RE.test(cleanPhoto)) {
    throw new Error('Ugyldige identifikatorer for bildesti.');
  }
  return `${cleanUser}/${cleanSki}/${cleanPhoto}.${photoExtForMime(mimeType)}`;
}

export function isValidSkiPhotoPathForUser(path, userId) {
  if (typeof path !== 'string' || typeof userId !== 'string' || !UUID_RE.test(userId.trim())) {
    return false;
  }
  if (path.includes('..') || path.includes('\\') || path.includes('\0')) return false;
  return (
    path.startsWith(`${userId.trim()}/`) &&
    new RegExp(`^${userId.trim()}/[0-9a-f-]{36}/[0-9a-f-]{36}\\.(jpg|png|webp)$`, 'i').test(path)
  );
}

export function buildFeedbackScreenshotPath(userId, mimeType, fileId) {
  const cleanUser = String(userId || '').trim();
  const cleanFile = String(fileId || '').trim();
  if (!UUID_RE.test(cleanUser) || !UUID_RE.test(cleanFile)) {
    throw new Error('Ugyldige identifikatorer for skjermbilde.');
  }
  return `${cleanUser}/${cleanFile}.${photoExtForMime(mimeType)}`;
}

export function isValidFeedbackPathForUser(path, userId) {
  if (typeof path !== 'string' || typeof userId !== 'string' || !UUID_RE.test(userId.trim())) {
    return false;
  }
  if (path.includes('..') || path.includes('\\') || path.includes('\0')) return false;
  return new RegExp(`^${userId.trim()}/[0-9a-f-]{36}\\.(jpg|png|webp)$`, 'i').test(path);
}

export function normalizeSkiPhotos(rawPhotos) {
  if (!Array.isArray(rawPhotos)) return [];
  const seen = new Set();
  const out = [];
  for (const p of rawPhotos) {
    if (!p || typeof p !== 'object') continue;
    const id = typeof p.id === 'string' && p.id.trim() ? p.id.trim() : '';
    const path = typeof p.path === 'string' && p.path.trim() ? p.path.trim() : '';
    if (!id || !path || seen.has(id) || path.includes('..') || path.includes('\\')) continue;
    seen.add(id);
    const mimeType = ALLOWED_PHOTO_MIME_TYPES.includes(String(p.mimeType || '').toLowerCase())
      ? String(p.mimeType).toLowerCase()
      : 'image/jpeg';
    out.push({
      id,
      path,
      mimeType,
      fileName: sanitizeStorageFileName(p.fileName || 'skibilde.jpg'),
      sizeBytes: typeof p.sizeBytes === 'number' && Number.isFinite(p.sizeBytes) ? p.sizeBytes : null,
      uploadedAt: typeof p.uploadedAt === 'string' ? p.uploadedAt : new Date().toISOString(),
      isPrimary: Boolean(p.isPrimary)
    });
    if (out.length >= MAX_SKI_PHOTOS) break;
  }
  if (out.length > 0 && !out.some((p) => p.isPrimary)) {
    out[0].isPrimary = true;
  } else if (out.filter((p) => p.isPrimary).length > 1) {
    let foundFirst = false;
    for (const item of out) {
      if (item.isPrimary && !foundFirst) {
        foundFirst = true;
      } else {
        item.isPrimary = false;
      }
    }
  }
  return out;
}

export function getPrimarySkiPhoto(ski) {
  const list = normalizeSkiPhotos(ski?.photos);
  if (list.length === 0) return null;
  if (ski?.primaryPhotoId) {
    const byId = list.find((p) => p.id === ski.primaryPhotoId);
    if (byId) return byId;
  }
  return list.find((p) => p.isPrimary) || list[0];
}

export function canAddMoreSkiPhotos(ski) {
  return normalizeSkiPhotos(ski?.photos).length < MAX_SKI_PHOTOS;
}

export function setPrimarySkiPhoto(photos, targetPhotoId) {
  const list = normalizeSkiPhotos(photos);
  if (!list.some((p) => p.id === targetPhotoId)) return list;
  return list.map((p) => ({ ...p, isPrimary: p.id === targetPhotoId }));
}

export function removeSkiPhoto(photos, targetPhotoId) {
  const filtered = normalizeSkiPhotos(photos).filter((p) => p.id !== targetPhotoId);
  return normalizeSkiPhotos(filtered);
}

// Komprimerer bilde via HTML Canvas til flat JPEG (fjerner ALL EXIF/GPS/kameradata)
export async function compressImageWithoutExif(file, { maxDimension = 1600, quality = 0.82 } = {}) {
  if (!file) throw new Error('Ingen bildefil valgt.');
  const rawType = String(file.type || '').toLowerCase();
  if (!ALLOWED_PHOTO_MIME_TYPES.includes(rawType)) {
    throw new Error('Ugyldig bildeformat. Velg JPEG, PNG eller WebP.');
  }
  if (file.size <= 0 || file.size > MAX_PHOTO_INPUT_BYTES) {
    throw new Error('Bildet må være mellom 1 byte og 10 MB før komprimering.');
  }

  const buf = new Uint8Array(await file.arrayBuffer());
  const detected = detectReceiptMimeFromBytes(buf);
  if (!detected || !ALLOWED_PHOTO_MIME_TYPES.includes(detected)) {
    throw new Error('Filinnholdet ser ikke ut til å være et gyldig bilde (JPEG, PNG eller WebP).');
  }
  if (rawType && rawType !== detected) {
    throw new Error('Filtype stemmer ikke med bildets faktiske innhold.');
  }

  const imgSrc = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Kunne ikke lese bildet.'));
      el.src = imgSrc;
    });

    const natW = img.naturalWidth || img.width;
    const natH = img.naturalHeight || img.height;
    if (!natW || !natH) throw new Error('Ugyldige bildedimensjoner.');

    const scale = Math.min(1, maxDimension / Math.max(natW, natH));
    const drawW = Math.max(1, Math.round(natW * scale));
    const drawH = Math.max(1, Math.round(natH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = drawW;
    canvas.height = drawH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Kunne ikke klargjøre bildekomprimering.');

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, drawW, drawH);
    ctx.drawImage(img, 0, 0, drawW, drawH);

    let blob = null;
    for (const q of [quality, 0.72, 0.6]) {
      blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', q));
      if (blob && blob.size <= MAX_PHOTO_STORED_BYTES) break;
    }
    if (!blob || blob.size <= 0 || blob.size > MAX_PHOTO_STORED_BYTES) {
      throw new Error('Bildet ble for stort selv etter komprimering (maks 5 MB).');
    }

    const baseName = sanitizeStorageFileName(String(file.name || 'skibilde').replace(/\.[^.]+$/, ''));
    const outFile = new File([blob], `${baseName}.jpg`, { type: 'image/jpeg' });
    return {
      file: outFile,
      mimeType: 'image/jpeg',
      sizeBytes: blob.size,
      fileName: outFile.name,
      width: drawW,
      height: drawH
    };
  } finally {
    URL.revokeObjectURL(imgSrc);
  }
}

// ---------------------------------------------------------------------
// 3. DUPLISER SKIPAR (STRENG ALLOWLIST)
// Kopierer KUN: merke, modell, årsmodell, lengde, disiplin, type og kategori.
// ALDRI spenn, Strava-tag, km, kjøp, bilder, kallenavn eller historikk.
// ---------------------------------------------------------------------
export function buildDuplicateSkiDraft(sourceSki, nextSkiNumber = '') {
  if (!sourceSki || typeof sourceSki !== 'object') return null;
  const rawDisc = String(sourceSki.discipline || '').trim().toLowerCase();
  const discipline = rawDisc === 'alpint' ? 'alpint' : rawDisc === 'topptur' ? 'topptur' : 'langrenn';

  const type =
    discipline === 'langrenn'
      ? (['Klassisk', 'Skate', 'Felleski'].includes(sourceSki.type) ? sourceSki.type : 'Klassisk')
      : String(sourceSki.type || (discipline === 'topptur' ? 'Topptur' : 'Alpint')).trim();

  const alpineCategory =
    discipline === 'langrenn'
      ? ''
      : String(sourceSki.alpineCategory || (discipline === 'topptur' ? 'Topptur' : '')).trim();

  const lengthCm =
    sourceSki.lengthCm !== null && sourceSki.lengthCm !== undefined && String(sourceSki.lengthCm).trim() !== ''
      ? String(sourceSki.lengthCm)
      : '';

  return {
    discipline,
    skiNumber: String(nextSkiNumber || '').trim(),
    nickname: '',
    brand: String(sourceSki.brand || '').trim(),
    model: String(sourceSki.model || '').trim(),
    type,
    alpineCategory,
    season: String(sourceSki.season || '').trim(),
    lengthCm,
    // Eksplisitt nullstilt: aldri kopiert
    tag: '',
    camberType: '',
    waistMm: '',
    radiusM: '',
    bindingType: '',
    edgeAngleDeg: '',
    baseAngleDeg: '',
    skiDays: '',
    preferredSurface: '',
    weightKgMin: '',
    weightKgMax: '',
    tempOptimalMin: '',
    tempOptimalMax: '',
    grind: '',
    hbw: '',
    fbw: '',
    pocketFrontCm: '',
    pocketRearCm: '',
    goodOn: { temp: [], snow: [], humidity: [], track: [] },
    badOn: { temp: [], snow: [], humidity: [], track: [] },
    priorKm: '',
    usageCondition: 'Ukjent',
    purchaseDate: '',
    purchaseStore: '',
    purchasePrice: '',
    notes: ''
  };
}

// ---------------------------------------------------------------------
// 4. TILBAKEMELDING (side uten query, validering, payload, spam-cooldown)
// ---------------------------------------------------------------------
export function sanitizePagePath(rawPath) {
  const s = String(rawPath || '/').trim();
  const withoutQueryOrHash = s.split('?')[0].split('#')[0].trim();
  if (!withoutQueryOrHash || !withoutQueryOrHash.startsWith('/')) return '/';
  return withoutQueryOrHash.slice(0, 200);
}

export function validateFeedbackForm({ category, description, email, honeypot } = {}) {
  if (String(honeypot || '').trim() !== '') {
    return 'Kunne ikke sende tilbakemelding.';
  }
  if (!FEEDBACK_CATEGORY_IDS.has(String(category || '').trim())) {
    return 'Velg en kategori.';
  }
  const cleanDesc = String(description || '').trim();
  if (cleanDesc.length < 10) {
    return 'Beskrivelsen må være minst 10 tegn.';
  }
  if (cleanDesc.length > 2000) {
    return 'Beskrivelsen kan maks være 2000 tegn.';
  }
  const cleanEmail = String(email || '').trim();
  if (cleanEmail && (cleanEmail.length > 254 || !SIMPLE_EMAIL_RE.test(cleanEmail))) {
    return 'Skriv inn en gyldig e-postadresse, eller la feltet stå tomt.';
  }
  return '';
}

export function buildFeedbackPayload({
  category,
  description,
  email,
  screenshotPath = null,
  pagePath = '/',
  appVersion = APP_VERSION,
  userId = null,
  clientHash = null,
  honeypot = '',
  clientTimestamp = new Date().toISOString()
}) {
  const cleanEmail = String(email || '').trim();
  const cleanUserId = userId && UUID_RE.test(userId) ? userId : null;
  return {
    user_id: cleanUserId,
    category: String(category || '').trim(),
    description: String(description || '').trim().slice(0, 2000),
    email: cleanEmail || null,
    screenshot_path: cleanUserId ? (screenshotPath || null) : null,
    page_path: sanitizePagePath(pagePath),
    app_version: String(appVersion || APP_VERSION).trim().slice(0, 40),
    client_timestamp: clientTimestamp,
    client_hash: clientHash ? String(clientHash).slice(0, 80) : null,
    honeypot: String(honeypot || '')
  };
}

export function getOrCreateFeedbackClientHash() {
  if (typeof window === 'undefined') return null;
  try {
    let existing = localStorage.getItem(FEEDBACK_CLIENT_ID_KEY);
    if (existing && /^[a-z0-9-]{16,64}$/i.test(existing)) return existing;
    const rand = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `c-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
    localStorage.setItem(FEEDBACK_CLIENT_ID_KEY, rand);
    return rand;
  } catch {
    return null;
  }
}

export function checkLocalFeedbackCooldown(nowMs = Date.now()) {
  if (typeof window === 'undefined') return { ok: true, waitSeconds: 0 };
  try {
    const raw = localStorage.getItem(FEEDBACK_COOLDOWN_KEY);
    const list = raw ? JSON.parse(raw) : [];
    const recent = (Array.isArray(list) ? list : []).filter(
      (ts) => typeof ts === 'number' && nowMs - ts < 10 * 60 * 1000
    );
    const last = recent.length > 0 ? Math.max(...recent) : 0;
    if (last && nowMs - last < 30 * 1000) {
      return { ok: false, waitSeconds: Math.ceil((30 * 1000 - (nowMs - last)) / 1000) };
    }
    if (recent.length >= 5) {
      return { ok: false, waitSeconds: 60 };
    }
    return { ok: true, waitSeconds: 0 };
  } catch {
    return { ok: true, waitSeconds: 0 };
  }
}

export function recordLocalFeedbackTimestamp(nowMs = Date.now()) {
  if (typeof window === 'undefined') return;
  try {
    const raw = localStorage.getItem(FEEDBACK_COOLDOWN_KEY);
    const list = raw ? JSON.parse(raw) : [];
    const recent = (Array.isArray(list) ? list : []).filter(
      (ts) => typeof ts === 'number' && nowMs - ts < 10 * 60 * 1000
    );
    recent.push(nowMs);
    localStorage.setItem(FEEDBACK_COOLDOWN_KEY, JSON.stringify(recent));
  } catch {}
}

let cachedSkis = null;
let cachedPrepp = null;

export async function loadSkisCatalog() {
  if (cachedSkis) return cachedSkis;
  const res = await fetch("/skis.json");
  if (!res.ok) throw new Error("Kunne ikke laste skis.json");
  const data = await res.json();
  cachedSkis = Array.isArray(data) ? data : [];
  return cachedSkis;
}

export async function loadPreppCatalog() {
  if (cachedPrepp) return cachedPrepp;
  const res = await fetch("/prepp.json");
  if (!res.ok) throw new Error("Kunne ikke laste prepp.json");
  const data = await res.json();
  cachedPrepp = data && typeof data === "object" ? data : {};
  return cachedPrepp;
}

export const PREPP_CATEGORIES = [
  { id: "all", label: "Alle" },
  { id: "gliders", label: "Glider" },
  { id: "gripWaxes", label: "Festevoks" },
  { id: "klisters", label: "Klister" },
  { id: "gripTapes", label: "Festetape" },
  { id: "structures", label: "Struktur" },
  { id: "grinds", label: "Slip" }
];

export const CATEGORY_LABELS = {
  gliders: "Glider",
  gripWaxes: "Festevoks",
  klisters: "Klister",
  gripTapes: "Festetape",
  structures: "Struktur",
  grinds: "Slip"
};

export function flattenPrepp(preppData) {
  if (!preppData || typeof preppData !== "object") return [];
  const order = ["gliders", "gripWaxes", "klisters", "gripTapes", "structures", "grinds"];
  const out = [];
  for (const key of order) {
    const arr = preppData[key];
    if (!Array.isArray(arr)) continue;
    for (const item of arr) {
      out.push({ ...item, _cat: key });
    }
  }
  return out;
}

function normText(v) {
  return String(v ?? "").trim().toLowerCase();
}

export function searchSkisCatalog(skisCatalog, query, brandFilter = "Alle", styleFilter = "Alle") {
  const q = normText(query);
  const bFilter = normText(brandFilter);
  const results = [];

  for (const ski of skisCatalog || []) {
    if (brandFilter !== "Alle" && normText(ski.brand) !== bFilter) continue;
    if (styleFilter !== "Alle" && ski.style !== styleFilter) continue;

    const variants = Array.isArray(ski.variants) ? ski.variants : [];
    if (!q) {
      results.push({ ski, matchedVariants: variants, exactBarcodeMatch: false });
      continue;
    }

    const headerHay = [
      ski.brand,
      ski.model,
      ski.sourceTitle,
      ...(Array.isArray(ski.articleCodes) ? ski.articleCodes : []),
      ...(Array.isArray(ski.ean13) ? ski.ean13 : [])
    ].map(normText).join(" ");

    const headerMatch = headerHay.includes(q);
    const eanExact = (Array.isArray(ski.ean13) ? ski.ean13 : []).some(c => normText(c) === q);

    const matchedVariants = variants.filter(v => {
      const vHay = [v.sku, v.barcode, v.label, v.style].map(normText).join(" ");
      return vHay.includes(q);
    });
    const exactBarcodeMatch = eanExact || variants.some(v => normText(v.barcode) === q || normText(v.sku) === q);

    if (headerMatch || matchedVariants.length > 0) {
      results.push({
        ski,
        matchedVariants: matchedVariants.length > 0 ? matchedVariants : variants,
        directVariantMatch: matchedVariants.length > 0,
        exactBarcodeMatch
      });
    }
  }

  return results;
}

export function searchPreppCatalog(flatItems, query, categoryFilter = "all") {
  const q = normText(query);
  const hits = [];

  for (const item of flatItems || []) {
    if (categoryFilter !== "all" && item._cat !== categoryFilter) continue;

    const eans = Array.isArray(item.ean13) ? item.ean13.map(String) : [];
    const ambEans = Array.isArray(item.ambiguousEan13) ? item.ambiguousEan13.map(String) : [];

    if (!q) {
      hits.push({
        item,
        matchedViaAmbiguousEan: false,
        matchedExactCode: false
      });
      continue;
    }

    const textHay = [
      item.brand,
      item.provider,
      item.name,
      item.code,
      item.sku,
      item.pattern,
      item.toolFamily,
      item.note,
      ...eans,
      ...ambEans
    ].map(normText).join(" ");

    if (!textHay.includes(q)) continue;

    const matchedViaAmbiguousEan = ambEans.some(c => normText(c).includes(q));
    const matchedExactCode =
      eans.some(c => normText(c) === q) ||
      ambEans.some(c => normText(c) === q) ||
      normText(item.sku) === q ||
      normText(item.code) === q;

    hits.push({ item, matchedViaAmbiguousEan, matchedExactCode });
  }

  return hits;
}

// Streng temperaturmatch: kun temperatureStatus === "specified", skiller air/snow.
// Gjetter ALDRI snøtemperatur fra lufttemperatur.
export function matchPreppTemperature(item, airTempC, snowTempC) {
  if (!item || item.temperatureStatus !== "specified") {
    return { eligible: false, matched: false, basis: null, reason: null };
  }
  const ranges = Array.isArray(item.ranges) ? item.ranges : [];
  if (ranges.length === 0) {
    return { eligible: false, matched: false, basis: null, reason: null };
  }

  const hasAir = typeof airTempC === "number" && Number.isFinite(airTempC);
  const hasSnow = typeof snowTempC === "number" && Number.isFinite(snowTempC);

  let checkedAny = false;
  for (const r of ranges) {
    const minC = typeof r.minC === "number" ? r.minC : null;
    const maxC = typeof r.maxC === "number" ? r.maxC : null;
    if (minC === null && maxC === null) continue;

    if (r.basis === "air" && hasAir) {
      checkedAny = true;
      if ((minC === null || airTempC >= minC) && (maxC === null || airTempC <= maxC)) {
        return { eligible: true, matched: true, basis: "air", reason: `Luft ${minC ?? "-"}–${maxC ?? "-"}°C` };
      }
    } else if (r.basis === "snow" && hasSnow) {
      checkedAny = true;
      if ((minC === null || snowTempC >= minC) && (maxC === null || snowTempC <= maxC)) {
        return { eligible: true, matched: true, basis: "snow", reason: `Snø ${minC ?? "-"}–${maxC ?? "-"}°C` };
      }
    }
  }

  return { eligible: checkedAny, matched: false, basis: null, reason: null };
}

export function formatPreppTempBadge(item) {
  if (!item) return "";
  if (item._cat === "grinds") {
    return Array.isArray(item.conditions) && item.conditions.length
      ? item.conditions.join(", ")
      : "Slip (ingen temp-grense)";
  }
  const status = item.temperatureStatus || "missing";
  const ranges = Array.isArray(item.ranges) ? item.ranges : [];
  if (status === "specified" && ranges.length > 0) {
    return ranges.map(r => {
      const lbl = r.basis === "air" ? "Luft" : r.basis === "snow" ? "Snø" : "Ukjent";
      return `${lbl}: ${r.minC ?? "?"}–${r.maxC ?? "?"}°C`;
    }).join(" • ");
  }
  if (status === "unspecified") {
    const rTxt = ranges.length > 0 ? ` (${ranges.map(r => `${r.minC ?? "?"}–${r.maxC ?? "?"}°C`).join(", ")})` : "";
    return `Uspesifisert temp-type${rTxt} – ikke auto-match`;
  }
  if (status === "review") return "Temp må kontrolleres";
  return "Ingen temperatur oppgitt";
}

const PERSONAL_LOG_TYPES = new Set(["Dokument", "Eierskifte", "Erfaring per tur", "Erfaring"]);

function isPrivateExperienceOrStrava(entry) {
  if (!entry || typeof entry !== "object") return false;
  const type = String(entry.type || "").trim();
  if (PERSONAL_LOG_TYPES.has(type)) return true;
  if (entry.source === "experience" || entry.isExperience === true) return true;
  if (entry.source === "strava") return true;
  if (entry.stravaActivityId !== undefined && entry.stravaActivityId !== null && String(entry.stravaActivityId).trim() !== "") return true;
  const title = String(entry.title || "").trim();
  if (/^Strava:\s*/i.test(title) && type === "Økt") return true;
  return false;
}

function cleanGrindHistory(arr) {
  if (!Array.isArray(arr)) return [];
  const seen = new Set();
  const out = [];
  for (const g of arr) {
    if (!g || typeof g !== "object") continue;
    const date = String(g.date || "").trim();
    const code = String(g.code || "").trim();
    const note = String(g.note || "").trim();
    if (!code && !note) continue;
    const key = `${date}|${code.toLowerCase()}|${note.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ date, code, ...(note ? { note } : {}) });
  }
  return out;
}

function cleanMaintenanceLog(arr, { stripPersonal = true } = {}) {
  if (!Array.isArray(arr)) return [];
  const seen = new Set();
  const out = [];
  for (const entry of arr) {
    if (!entry || typeof entry !== "object") continue;
    const date = String(entry.date || "").trim();
    const type = String(entry.type || "").trim();
    const title = String(entry.title || "").trim();
    const comment = String(entry.comment || "").trim();
    if (!title && !comment) continue;
    if (stripPersonal) {
      if (isPrivateExperienceOrStrava(entry)) continue;
      if (/overført til\s+/i.test(title) || /kvittering/i.test(title)) continue;
      const air = typeof entry.airTempC === "number" && Number.isFinite(entry.airTempC) ? entry.airTempC : undefined;
      const snow = typeof entry.snowTempC === "number" && Number.isFinite(entry.snowTempC) ? entry.snowTempC : undefined;
      const key = `${date}|${type.toLowerCase()}|${title.toLowerCase()}|${air ?? ""}|${snow ?? ""}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({
        date,
        title,
        ...(type ? { type } : {}),
        ...(air !== undefined ? { airTempC: air } : {}),
        ...(snow !== undefined ? { snowTempC: snow } : {})
      });
    } else {
      const air = typeof entry.airTempC === "number" && Number.isFinite(entry.airTempC) ? entry.airTempC : undefined;
      const snow = typeof entry.snowTempC === "number" && Number.isFinite(entry.snowTempC) ? entry.snowTempC : undefined;
      const idKey = typeof entry.id === "string" && entry.id.trim() ? `id:${entry.id.trim()}` : "";
      const key = idKey || `${date}|${type.toLowerCase()}|${title.toLowerCase()}|${air ?? ""}|${snow ?? ""}|${entry.stravaActivityId ?? ""}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const preserved = {
        ...entry,
        date,
        ...(title ? { title } : {}),
        ...(type ? { type } : {}),
        ...(air !== undefined ? { airTempC: air } : {}),
        ...(snow !== undefined ? { snowTempC: snow } : {})
      };
      if (air === undefined) delete preserved.airTempC;
      if (snow === undefined) delete preserved.snowTempC;
      out.push(preserved);
    }
  }
  return out;
}

export function mergeTechnicalHistory(existingSki, incomingSki) {
  const grindHistory = cleanGrindHistory([
    ...(Array.isArray(existingSki?.grindHistory) ? existingSki.grindHistory : []),
    ...(Array.isArray(incomingSki?.grindHistory) ? incomingSki.grindHistory : [])
  ]);
  const maintenanceLog = cleanMaintenanceLog([
    ...(Array.isArray(existingSki?.maintenanceLog) ? existingSki.maintenanceLog : []),
    ...(Array.isArray(incomingSki?.maintenanceLog) ? incomingSki.maintenanceLog : [])
  ], { stripPersonal: false });
  return { grindHistory, maintenanceLog };
}

export function sanitizeSkiForShare(ski) {
  if (!ski || typeof ski !== "object") return ski;
  const {
    memberId,
    ownerId,
    ownerName,
    ownerEmail,
    userId,
    email,
    preppInventory,
    privateInventory,
    inventory,
    receiptUrl,
    receipt,
    receiptStoragePath,
    receiptPath,
    receiptMeta,
    purchaseDate,
    purchaseStore,
    purchasePrice,
    nickname,
    notes,
    experienceLog,
    experienceInsight,
    baseMatchScore,
    photos,
    primaryPhotoId,
    photoPath,
    photoPaths,
    thumbnailUrl,
    transferCode,
    stravaActivityIds,
    heightCm,
    birthYear,
    club,
    isDefault,
    archived,
    archivedAt,
    ...rest
  } = ski;
  void memberId; void ownerId; void ownerName; void ownerEmail; void userId; void email;
  void preppInventory; void privateInventory; void inventory;
  void receiptUrl; void receipt; void receiptStoragePath; void receiptPath; void receiptMeta;
  void purchaseDate; void purchaseStore; void purchasePrice;
  void nickname; void notes; void experienceLog; void experienceInsight; void baseMatchScore;
  void photos; void primaryPhotoId; void photoPath; void photoPaths;
  void thumbnailUrl;
  void transferCode; void stravaActivityIds;
  void heightCm; void birthYear; void club; void isDefault; void archived; void archivedAt;

  return {
    ...rest,
    grindHistory: cleanGrindHistory(ski.grindHistory),
    maintenanceLog: cleanMaintenanceLog(ski.maintenanceLog, { stripPersonal: true })
  };
}

export function buildSkiCardExport(ski) {
  const clean = sanitizeSkiForShare(ski);
  if (!clean) return null;
  const rawDisc = String(clean.discipline || "").trim().toLowerCase();
  const discipline = rawDisc === "alpint" ? "alpint" : rawDisc === "topptur" ? "topptur" : "langrenn";
  const safeUsage = ["Nye", "Lite brukt", "Mye brukt", "Ukjent"].includes(String(clean.usageCondition || "").trim())
    ? String(clean.usageCondition).trim()
    : "Ukjent";
  const safePriorKm =
    typeof clean.priorKm === "number" && Number.isFinite(clean.priorKm) && clean.priorKm >= 0
      ? clean.priorKm
      : null;
  return {
    schemaVersion: 1,
    exportKind: "copy",
    sourceSkiId: clean.sourceSkiId || clean.id || null,
    exportedAt: new Date().toISOString(),
    discipline,
    skiNumber: clean.skiNumber || "",
    tag: clean.tag || "",
    brand: clean.brand || "",
    model: clean.model || "",
    type: clean.type || (discipline === "langrenn" ? "Klassisk" : (clean.alpineCategory || (discipline === "topptur" ? "Topptur" : "Alpint"))),
    alpineCategory: clean.alpineCategory || "",
    camberType: clean.camberType || "",
    lengthCm: clean.lengthCm ?? null,
    waistMm: clean.waistMm ?? null,
    radiusM: clean.radiusM ?? null,
    bindingType: clean.bindingType || "",
    edgeAngleDeg: clean.edgeAngleDeg ?? null,
    baseAngleDeg: clean.baseAngleDeg ?? null,
    skiDays: clean.skiDays ?? null,
    preferredSurface: clean.preferredSurface || "",
    weightKgMin: clean.weightKgMin ?? null,
    weightKgMax: clean.weightKgMax ?? null,
    tempOptimalMin: clean.tempOptimalMin ?? null,
    tempOptimalMax: clean.tempOptimalMax ?? null,
    bindingShift: clean.bindingShift || "",
    grind: clean.grind || "",
    hbw: clean.hbw ?? null,
    fbw: clean.fbw ?? null,
    pocketFrontCm: clean.pocketFrontCm ?? null,
    pocketRearCm: clean.pocketRearCm ?? null,
    goodOn: clean.goodOn || { temp: [], snow: [], humidity: [], track: [] },
    badOn: clean.badOn || { temp: [], snow: [], humidity: [], track: [] },
    stravaKm: typeof clean.stravaKm === "number" ? clean.stravaKm : 0,
    season: String(clean.season || "").trim().slice(0, 40),
    priorKm: safePriorKm,
    usageCondition: safeUsage,
    catalogId: clean.catalogId || null,
    catalogSku: clean.catalogSku || null,
    catalogBarcode: clean.catalogBarcode || null,
    grindHistory: clean.grindHistory,
    maintenanceLog: clean.maintenanceLog
  };
}

export function applySkiCardCopyImport(rawData, existingSkis, targetMemberId, { nowIso = new Date().toISOString().split("T")[0], makeId = () => "ski-" + Date.now() } = {}) {
  if (!rawData || typeof rawData !== "object" || !String(rawData.brand || "").trim() || !String(rawData.model || "").trim()) {
    throw new Error("Ugyldig skikort. Fant ikke merke eller modell.");
  }
  const clean = sanitizeSkiForShare(rawData);
  const srcId = rawData.sourceSkiId || rawData.id || null;
  const list = Array.isArray(existingSkis) ? existingSkis : [];

  const duplicate = list.find(s =>
    s.memberId === targetMemberId &&
    srcId &&
    (s.sourceSkiId === srcId || s.id === srcId)
  );

  if (duplicate) {
    const merged = mergeTechnicalHistory(duplicate, clean);
    const updatedSki = {
      ...duplicate,
      grindHistory: merged.grindHistory,
      maintenanceLog: merged.maintenanceLog
    };
    return {
      status: "merged",
      ski: updatedSki,
      skis: list.map(s => s.id === duplicate.id ? updatedSki : s)
    };
  }

  const copyLogEntry = {
    date: nowIso,
    title: "Importert kopi av skikort (original ikke slettet)",
    type: "Kopi"
  };

  const importedSki = {
    ...clean,
    id: makeId(),
    sourceSkiId: srcId,
    importKind: "copy",
    isDemo: false,
    memberId: targetMemberId,
    transferActive: false,
    transferCode: null,
    thumbnailUrl: null,
    receiptUrl: null,
    receipt: null,
    notes: clean.notes ? String(clean.notes).trim() : "",
    grindHistory: clean.grindHistory,
    maintenanceLog: cleanMaintenanceLog([copyLogEntry, ...clean.maintenanceLog], { stripPersonal: false })
  };

  return {
    status: "created",
    ski: importedSki,
    skis: [importedSki, ...list]
  };
}

export async function decodeBarcodeFromSource(source) {
  if (typeof window === "undefined" || !("BarcodeDetector" in window)) {
    return {
      ok: false,
      code: "",
      error: "Lokal strekkode-/QR-dekoding støttes ikke i denne nettleseren. Bruk bildeopplasting eller skriv inn koden manuelt."
    };
  }
  try {
    const formats = ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "code_39", "qr_code"];
    const detector = new window.BarcodeDetector({ formats });
    const hits = await detector.detect(source);
    if (!hits || hits.length === 0) {
      return { ok: false, code: "", error: "Fant ingen lesbar strekkode eller QR-kode. Prøv bedre lys eller skriv inn koden manuelt." };
    }
    const raw = String(hits[0].rawValue || "").trim();
    if (!raw) {
      return { ok: false, code: "", error: "Tom kode avlest." };
    }
    return { ok: true, code: raw, error: "" };
  } catch (err) {
    return {
      ok: false,
      code: "",
      error: err?.message || "Klarte ikke å dekode bildet lokalt."
    };
  }
}

export async function decodeBarcodeFromFile(file) {
  if (!file) return { ok: false, code: "", error: "Ingen fil valgt." };
  if (typeof window === "undefined") return { ok: false, code: "", error: "Kun tilgjengelig i nettleser." };
  try {
    if ("createImageBitmap" in window) {
      const bitmap = await createImageBitmap(file);
      const res = await decodeBarcodeFromSource(bitmap);
      if (bitmap.close) bitmap.close();
      return res;
    }
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = reject;
        el.src = url;
      });
      return await decodeBarcodeFromSource(img);
    } finally {
      URL.revokeObjectURL(url);
    }
  } catch (err) {
    return { ok: false, code: "", error: "Kunne ikke lese bildet: " + (err?.message || "ukjent feil") };
  }
}

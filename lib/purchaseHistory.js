// Kjøp og historikk + privat kvittering + sladdet videresalgskopi (delt klient/server)

export const RECEIPT_BUCKET = "ski-receipts";
export const MAX_RECEIPT_BYTES = 8 * 1024 * 1024; // 8 MB
export const SIGNED_URL_TTL_SECONDS = 300; // 5 minutter

export const ALLOWED_RECEIPT_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf"
];

export const USAGE_CONDITIONS = ["Nye", "Lite brukt", "Mye brukt", "Ukjent"];

// Strengt private felt som ALDRI skal inkluderes ved deling, eksport, offentlig skikort eller eierskifte
export const PRIVATE_PURCHASE_KEYS = [
  "purchaseDate",
  "purchaseStore",
  "purchasePrice",
  "receipt",
  "receiptUrl",
  "receiptStoragePath",
  "receiptPath",
  "receiptMeta",
  "nickname",
  "photos",
  "primaryPhotoId",
  "photoPath",
  "photoPaths"
];

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isValidIsoCalendarDate(dateStr) {
  if (!ISO_DATE_RE.test(dateStr)) return false;
  const [y, m, d] = dateStr.split("-").map(Number);
  if (y < 1950 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

function parseOptionalFiniteNumber(val) {
  if (val === null || val === undefined) return null;
  if (typeof val === "number") return Number.isFinite(val) ? val : NaN;
  const s = String(val).trim().replace(/\s+/g, "").replace(",", ".");
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}

export function createEmptyPurchaseFields() {
  return {
    season: "",
    priorKm: "",
    usageCondition: "Ukjent",
    purchaseDate: "",
    purchaseStore: "",
    purchasePrice: ""
  };
}

// Normaliserer til lagringsformat. Viktig: priorKm = null betyr UKJENT (ulik 0!).
export function normalizePurchaseFields(raw) {
  const src = raw && typeof raw === "object" ? raw : {};

  const season = String(src.season ?? "").trim().slice(0, 40);

  const rawPriorKm = parseOptionalFiniteNumber(src.priorKm);
  const priorKm =
    rawPriorKm !== null && Number.isFinite(rawPriorKm) && rawPriorKm >= 0
      ? Math.round(rawPriorKm * 10) / 10
      : null;

  const rawUsage = String(src.usageCondition ?? "").trim();
  const usageCondition = USAGE_CONDITIONS.includes(rawUsage) ? rawUsage : "Ukjent";

  const rawDate = String(src.purchaseDate ?? "").trim();
  const purchaseDate = rawDate && isValidIsoCalendarDate(rawDate) ? rawDate : "";

  const purchaseStore = String(src.purchaseStore ?? "").trim().slice(0, 120);

  const rawPrice = parseOptionalFiniteNumber(src.purchasePrice);
  const purchasePrice =
    rawPrice !== null && Number.isFinite(rawPrice) && rawPrice >= 0
      ? Math.round(rawPrice * 100) / 100
      : null;

  return {
    season,
    priorKm,
    usageCondition,
    purchaseDate,
    purchaseStore,
    purchasePrice
  };
}

export function validatePurchaseFields(raw) {
  const src = raw && typeof raw === "object" ? raw : {};

  if (src.season !== undefined && src.season !== null && String(src.season).trim().length > 40) {
    return "Sesong/årsmodell kan være maks 40 tegn.";
  }

  const rawPriorKm = src.priorKm;
  if (rawPriorKm !== undefined && rawPriorKm !== null && String(rawPriorKm).trim() !== "") {
    const km = parseOptionalFiniteNumber(rawPriorKm);
    if (!Number.isFinite(km) || km < 0 || km > 100000) {
      return "Tidligere km må være et gyldig tall fra 0 til 100 000 (la stå tomt hvis ukjent).";
    }
  }

  const rawUsage = String(src.usageCondition ?? "").trim();
  if (rawUsage && !USAGE_CONDITIONS.includes(rawUsage)) {
    return "Ugyldig verdi for brukstilstand.";
  }

  const rawDate = String(src.purchaseDate ?? "").trim();
  if (rawDate && !isValidIsoCalendarDate(rawDate)) {
    return "Kjøpsdato må være på gyldig format (ÅÅÅÅ-MM-DD).";
  }

  if (src.purchaseStore !== undefined && src.purchaseStore !== null && String(src.purchaseStore).trim().length > 120) {
    return "Butikknavn kan være maks 120 tegn.";
  }

  const rawPrice = src.purchasePrice;
  if (rawPrice !== undefined && rawPrice !== null && String(rawPrice).trim() !== "") {
    const price = parseOptionalFiniteNumber(rawPrice);
    if (!Number.isFinite(price) || price < 0 || price > 1000000) {
      return "Kjøpspris må være et gyldig beløp mellom 0 og 1 000 000 kr.";
    }
  }

  return "";
}

export function formatPriorKm(val) {
  if (val === null || val === undefined || val === "") return "Ukjent";
  const n = parseOptionalFiniteNumber(val);
  if (n === null || !Number.isFinite(n) || n < 0) return "Ukjent";
  if (n === 0) return "0 km (estimat)";
  const rounded = Number.isInteger(n) ? n : Math.round(n * 10) / 10;
  return `~${rounded.toLocaleString("nb-NO")} km (estimat)`;
}

export function formatPriceNok(val) {
  if (val === null || val === undefined || val === "") return "Ikke oppgitt";
  const n = parseOptionalFiniteNumber(val);
  if (n === null || !Number.isFinite(n) || n < 0) return "Ikke oppgitt";
  return `${Math.round(n).toLocaleString("nb-NO")} kr`;
}

export function formatPurchaseDateNb(dateStr) {
  if (!dateStr || !isValidIsoCalendarDate(String(dateStr).trim())) return "Ikke oppgitt";
  const [y, m, d] = String(dateStr).trim().split("-");
  return `${d}.${m}.${y}`;
}

export function stripPrivatePurchaseFields(obj) {
  if (!obj || typeof obj !== "object") return obj;
  const copy = { ...obj };
  for (const key of PRIVATE_PURCHASE_KEYS) {
    delete copy[key];
  }
  return copy;
}

export function hasPrivateReceiptMeta(ski) {
  return Boolean(ski?.receipt && typeof ski.receipt === "object" && typeof ski.receipt.path === "string" && ski.receipt.path.trim());
}

export function extensionForMime(mimeType) {
  if (mimeType === "image/png") return "png";
  if (mimeType === "image/webp") return "webp";
  if (mimeType === "application/pdf") return "pdf";
  return "jpg";
}

export function sanitizeStorageFileName(rawName) {
  const base = String(rawName || "kvittering")
    .replace(/[\r\n\t\0]/g, "")
    .replace(/[^a-zA-Z0-9._\-æøåÆØÅ ]+/g, "_")
    .trim();
  return (base || "kvittering").slice(0, 80);
}

export function buildReceiptStoragePath(userId, skiId, mimeType, fileId) {
  const cleanUser = String(userId || "").replace(/[^a-zA-Z0-9-]/g, "");
  const cleanSki = String(skiId || "").replace(/[^a-zA-Z0-9-]/g, "");
  const cleanFile = String(fileId || "").replace(/[^a-zA-Z0-9-]/g, "");
  if (!cleanUser || !cleanSki || !cleanFile) {
    throw new Error("Ugyldige identifikatorer for lagringssti.");
  }
  const ext = extensionForMime(mimeType);
  return `${cleanUser}/${cleanSki}/${cleanFile}.${ext}`;
}

export function isValidReceiptPathForUser(path, userId) {
  if (typeof path !== "string" || typeof userId !== "string" || !userId.trim()) return false;
  if (path.includes("..") || path.includes("\\") || path.includes("\0")) return false;
  return path.startsWith(`${userId.trim()}/`) && path.length > userId.trim().length + 3;
}

export function validateReceiptFileMeta({ sizeBytes, mimeType }) {
  if (!ALLOWED_RECEIPT_MIME_TYPES.includes(mimeType)) {
    return {
      ok: false,
      error: "Ugyldig filtype. Last opp JPEG, PNG, WebP eller PDF."
    };
  }
  if (typeof sizeBytes !== "number" || !Number.isFinite(sizeBytes) || sizeBytes <= 0) {
    return { ok: false, error: "Filen er tom eller uleselig." };
  }
  if (sizeBytes > MAX_RECEIPT_BYTES) {
    return {
      ok: false,
      error: `Filen er for stor (maks ${Math.round(MAX_RECEIPT_BYTES / (1024 * 1024))} MB).`
    };
  }
  return { ok: true, error: "" };
}

// Magisk byte-sjekk (JPEG, PNG, WebP, PDF) for å hindre forfalskede filtyper
export function detectReceiptMimeFromBytes(bytes) {
  if (!bytes || bytes.length < 12) return null;
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);

  // JPEG: FF D8 FF
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) {
    return "image/jpeg";
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    b[0] === 0x89 &&
    b[1] === 0x50 &&
    b[2] === 0x4e &&
    b[3] === 0x47 &&
    b[4] === 0x0d &&
    b[5] === 0x0a &&
    b[6] === 0x1a &&
    b[7] === 0x0a
  ) {
    return "image/png";
  }

  // WebP: RIFF....WEBP
  if (
    b[0] === 0x52 &&
    b[1] === 0x49 &&
    b[2] === 0x46 &&
    b[3] === 0x46 &&
    b[8] === 0x57 &&
    b[9] === 0x45 &&
    b[10] === 0x42 &&
    b[11] === 0x50
  ) {
    return "image/webp";
  }

  // PDF: %PDF-
  if (
    b[0] === 0x25 &&
    b[1] === 0x50 &&
    b[2] === 0x44 &&
    b[3] === 0x46 &&
    b[4] === 0x2d
  ) {
    return "application/pdf";
  }

  return null;
}

export function normalizeBoundingBox(box) {
  if (!box || typeof box !== "object") return null;
  const ymin = Number(box.ymin);
  const xmin = Number(box.xmin);
  const ymax = Number(box.ymax);
  const xmax = Number(box.xmax);
  if (![ymin, xmin, ymax, xmax].every(Number.isFinite)) return null;
  const cYmin = Math.max(0, Math.min(1000, ymin));
  const cXmin = Math.max(0, Math.min(1000, xmin));
  const cYmax = Math.max(0, Math.min(1000, ymax));
  const cXmax = Math.max(0, Math.min(1000, xmax));
  if (cYmax <= cYmin + 2 || cXmax <= cXmin + 2) return null;
  const label = typeof box.label === "string" ? box.label.trim().slice(0, 40) : "";
  return { ymin: cYmin, xmin: cXmin, ymax: cYmax, xmax: cXmax, ...(label ? { label } : {}) };
}

const VALID_DISCIPLINES = new Set(["langrenn", "alpint", "topptur"]);
const VALID_XC_STYLES = new Set(["Klassisk", "Skate", "Felleski"]);

// Saniterer varelinjer fra Gemini-svar. Gjetter ALDRI sesong eller ukjente felt.
export function sanitizeParsedReceiptItems(rawItems) {
  if (!Array.isArray(rawItems)) return [];
  const out = [];
  for (const item of rawItems) {
    if (!item || typeof item !== "object") continue;
    const brand = typeof item.brand === "string" ? item.brand.trim().slice(0, 80) : "";
    const model = typeof item.model === "string" ? item.model.trim().slice(0, 120) : "";
    const rawLen = parseOptionalFiniteNumber(item.lengthCm);
    const lengthCm =
      rawLen !== null && Number.isFinite(rawLen) && rawLen >= 50 && rawLen <= 250
        ? Math.round(rawLen * 10) / 10
        : null;
    const rawDisc = typeof item.discipline === "string" ? item.discipline.trim().toLowerCase() : "";
    const discipline = VALID_DISCIPLINES.has(rawDisc) ? rawDisc : null;
    const rawStyle = typeof item.style === "string" ? item.style.trim() : "";
    const style = discipline === "langrenn" && VALID_XC_STYLES.has(rawStyle) ? rawStyle : null;
    const rawPrice = parseOptionalFiniteNumber(item.purchasePrice);
    const purchasePrice =
      rawPrice !== null && Number.isFinite(rawPrice) && rawPrice >= 0 && rawPrice <= 1000000
        ? Math.round(rawPrice * 100) / 100
        : null;
    const season = typeof item.season === "string" ? item.season.trim().slice(0, 40) : "";
    const rawLabel = typeof item.label === "string" ? item.label.trim().slice(0, 120) : "";
    const label = rawLabel || [brand, model, lengthCm ? `${lengthCm} cm` : ""].filter(Boolean).join(" ").trim();
    if (!brand && !model && !label) continue;
    out.push({
      label: label || "Skipar",
      brand,
      model,
      lengthCm,
      discipline,
      style,
      purchasePrice,
      season
    });
    if (out.length >= 12) break;
  }
  return out;
}

// Bygger redigerbart forhåndsutfyllingsutkast ut fra valgt vare + kvitteringsfelt
export function buildReceiptPrefillDraft({ fields = {}, selectedItem = null, fallbackDiscipline = "langrenn" } = {}) {
  const f = fields && typeof fields === "object" ? fields : {};
  const item = selectedItem && typeof selectedItem === "object" ? selectedItem : {};
  const disc = item.discipline && VALID_DISCIPLINES.has(item.discipline)
    ? item.discipline
    : (VALID_DISCIPLINES.has(fallbackDiscipline) ? fallbackDiscipline : "langrenn");

  const priceVal =
    item.purchasePrice !== null && item.purchasePrice !== undefined
      ? item.purchasePrice
      : (f.purchasePrice !== null && f.purchasePrice !== undefined ? f.purchasePrice : null);

  // Sesong tas KUN hvis eksplisitt trykt i varelinje eller kvittering (gjettes aldri)
  const explicitSeason = String(item.season || f.season || "").trim().slice(0, 40);

  return {
    brand: String(item.brand || "").trim(),
    model: String(item.model || "").trim(),
    discipline: disc,
    type: disc === "langrenn" ? (item.style || "Klassisk") : (disc === "topptur" ? "Topptur" : "Alpint"),
    lengthCm: item.lengthCm !== null && item.lengthCm !== undefined ? String(item.lengthCm) : "",
    purchaseDate: String(f.purchaseDate || "").trim(),
    purchaseStore: String(f.purchaseStore || "").trim(),
    purchasePrice: priceVal !== null && priceVal !== undefined ? String(priceVal) : "",
    season: explicitSeason
  };
}

// Lager en ny, flat raster-PNG der originalpiksler under sladde-rektangler er permanent overskrevet
// (ingen EXIF-metadata, ingen vektorlag, ingen originalfil).
export function renderRedactedImageBlob({
  imageElement,
  autoBoxes = [],
  manualBoxes = [],
  priceBoxes = [],
  hidePrice = true,
  hideAll = false,
  maxDimension = 1800
}) {
  return new Promise((resolve, reject) => {
    try {
      const natW = imageElement.naturalWidth || imageElement.width;
      const natH = imageElement.naturalHeight || imageElement.height;
      if (!natW || !natH) {
        reject(new Error("Kunne ikke lese bildedimensjoner."));
        return;
      }

      const scale = Math.min(1, maxDimension / Math.max(natW, natH));
      const drawW = Math.max(1, Math.round(natW * scale));
      const drawH = Math.max(1, Math.round(natH * scale));
      const footerH = 44;

      const canvas = document.createElement("canvas");
      canvas.width = drawW;
      canvas.height = drawH + footerH;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("Kunne ikke opprette tegneflate for sladding."));
        return;
      }

      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      if (hideAll) {
        ctx.fillStyle = "#0c2941";
        ctx.fillRect(0, 0, drawW, drawH);
        ctx.fillStyle = "#f8fafc";
        ctx.font = `700 ${Math.max(18, Math.round(drawW * 0.036))}px system-ui, -apple-system, sans-serif`;
        ctx.textAlign = "center";
        ctx.fillText("Hele kvitteringen er skjult av hensyn til personvern", drawW / 2, drawH / 2 - 10);
        ctx.fillStyle = "#94a3b8";
        ctx.font = `500 ${Math.max(13, Math.round(drawW * 0.022))}px system-ui, -apple-system, sans-serif`;
        ctx.fillText("Bruk kjøpsoversikt for videresalg med godkjente felt.", drawW / 2, drawH / 2 + 22);
      } else {
        ctx.drawImage(imageElement, 0, 0, drawW, drawH);

        const drawMask = (box, padPx = 0) => {
          const norm = normalizeBoundingBox(box);
          if (!norm) return;
          const x = Math.max(0, (norm.xmin / 1000) * drawW - padPx);
          const y = Math.max(0, (norm.ymin / 1000) * drawH - padPx);
          const x2 = Math.min(drawW, (norm.xmax / 1000) * drawW + padPx);
          const y2 = Math.min(drawH, (norm.ymax / 1000) * drawH + padPx);
          ctx.fillStyle = "#0c2941";
          ctx.fillRect(Math.floor(x), Math.floor(y), Math.ceil(x2 - x), Math.ceil(y2 - y));
        };

        for (const box of autoBoxes) drawMask(box, 6);
        if (hidePrice) {
          for (const box of priceBoxes) drawMask(box, 6);
        }
        for (const box of manualBoxes) drawMask(box, 0);
      }

      // Egen bunnlinje utenfor originalbildet
      ctx.fillStyle = "#0f172a";
      ctx.fillRect(0, drawH, drawW, footerH);
      ctx.fillStyle = "#e2e8f0";
      ctx.font = "600 13px system-ui, -apple-system, sans-serif";
      ctx.textAlign = "left";
      ctx.fillText("Sladdet rasterkopi for videresalg • SkiPark Pro", 14, drawH + 27);

      canvas.toBlob(
        (blob) => {
          if (!blob) {
            reject(new Error("Klarte ikke å generere PNG-fil."));
            return;
          }
          resolve(blob);
        },
        "image/png"
      );
    } catch (err) {
      reject(err);
    }
  });
}

// Lager en separat PNG-kjøpsoversikt kun med eksplisitt godkjente felt (ingen originalbilde eller persondata)
export function renderPurchaseSummaryPngBlob({ ski, approvedFields = {}, values = {} }) {
  return new Promise((resolve, reject) => {
    try {
      const rows = [];
      const brandModel = `${String(ski?.brand || "").trim()} ${String(ski?.model || "").trim()}`.trim();
      if (brandModel) rows.push(["Skipar", brandModel]);
      if (approvedFields.season && String(values.season || "").trim()) {
        rows.push(["Sesong / årsmodell", String(values.season).trim()]);
      }
      if (approvedFields.usageCondition && String(values.usageCondition || "").trim()) {
        rows.push(["Brukstilstand", String(values.usageCondition).trim()]);
      }
      if (approvedFields.priorKm) {
        rows.push(["Tidligere km (estimat)", formatPriorKm(values.priorKm)]);
      }
      if (approvedFields.purchaseDate && String(values.purchaseDate || "").trim()) {
        rows.push(["Kjøpsdato", formatPurchaseDateNb(values.purchaseDate)]);
      }
      if (approvedFields.purchaseStore && String(values.purchaseStore || "").trim()) {
        rows.push(["Kjøpssted / butikk", String(values.purchaseStore).trim()]);
      }
      if (
        approvedFields.purchasePrice &&
        values.purchasePrice !== null &&
        values.purchasePrice !== undefined &&
        values.purchasePrice !== ""
      ) {
        rows.push(["Kjøpspris", formatPriceNok(values.purchasePrice)]);
      }

      const width = 960;
      const headerH = 128;
      const rowH = 66;
      const footerH = 84;
      const height = headerH + Math.max(1, rows.length) * rowH + 40 + footerH;

      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("Kunne ikke opprette tegneflate for kjøpsoversikt."));
        return;
      }

      ctx.fillStyle = "#f8fafc";
      ctx.fillRect(0, 0, width, height);

      // Toppfelt
      ctx.fillStyle = "#0c2941";
      ctx.fillRect(0, 0, width, headerH);
      ctx.fillStyle = "#2dd4bf";
      ctx.fillRect(0, headerH - 5, width, 5);

      ctx.fillStyle = "#5eead4";
      ctx.font = "700 18px system-ui, -apple-system, sans-serif";
      ctx.fillText("SKIPARK PRO • KJØPSOVERSIKT FOR VIDERESALG", 48, 50);

      ctx.fillStyle = "#ffffff";
      ctx.font = "800 32px system-ui, -apple-system, sans-serif";
      ctx.fillText(brandModel || "Skipar", 48, 96);

      // Rader
      let y = headerH + 24;
      rows.forEach(([label, val], idx) => {
        ctx.fillStyle = idx % 2 === 0 ? "#ffffff" : "#f1f5f9";
        ctx.fillRect(40, y, width - 80, rowH - 8);
        ctx.strokeStyle = "#e2e8f0";
        ctx.lineWidth = 1;
        ctx.strokeRect(40, y, width - 80, rowH - 8);

        ctx.fillStyle = "#64748b";
        ctx.font = "600 18px system-ui, -apple-system, sans-serif";
        ctx.textAlign = "left";
        ctx.fillText(label, 64, y + 36);

        ctx.fillStyle = "#0c2941";
        ctx.font = "700 21px system-ui, -apple-system, sans-serif";
        ctx.textAlign = "right";
        ctx.fillText(String(val).slice(0, 48), width - 64, y + 37);

        y += rowH;
      });

      // Bunntekst
      const fy = height - footerH;
      ctx.fillStyle = "#e2e8f0";
      ctx.fillRect(40, fy, width - 80, 1);
      ctx.textAlign = "left";
      ctx.fillStyle = "#475569";
      ctx.font = "500 16px system-ui, -apple-system, sans-serif";
      ctx.fillText(
        "Eiergodkjent sammendrag uten originalkvittering, persondata, betalingsdata eller strekkoder.",
        40,
        fy + 36
      );
      const todayNb = new Date().toLocaleDateString("nb-NO");
      ctx.fillStyle = "#64748b";
      ctx.font = "500 15px system-ui, -apple-system, sans-serif";
      ctx.fillText(`Opprettet ${todayNb} • Ikke en juridisk kvittering`, 40, fy + 62);

      canvas.toBlob(
        (blob) => {
          if (!blob) {
            reject(new Error("Klarte ikke å generere PNG-bilde."));
            return;
          }
          resolve(blob);
        },
        "image/png"
      );
    } catch (err) {
      reject(err);
    }
  });
}

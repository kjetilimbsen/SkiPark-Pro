// Supabase sky-synk for SkiPark Pro (kun preview, ingen DDL eller hemmeligheter)
// Forutsetter eksisterende public-skjema med RLS:
//   athletes(id uuid PK, user_id uuid, payload jsonb, deleted bool, updated_at)
//   skis(id uuid PK, user_id uuid, athlete_id uuid, brand text, model text, ski_type text, payload jsonb, deleted bool, updated_at)
//   wax_inventory(id uuid PK, user_id uuid, payload jsonb, deleted bool, updated_at)
// og RPC: offer_ski(p_ski uuid, p_snapshot jsonb), cancel_ski(p_ski uuid), claim_ski(p_code uuid, p_athlete uuid)

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isUuid(value) {
  return typeof value === "string" && UUID_RE.test(value.trim());
}

export function isRealCloudUser(user) {
  if (!user || !user.id) return false;
  if (user.id === "demo-user") return false;
  if (String(user.id).startsWith("local-")) return false;
  return isUuid(user.id);
}

export function makeUuid() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

// Stabil, deterministisk UUID (v5-format) fra vilkårlig nøkkel slik at engangsimport ikke dupliserer rader.
export function deterministicUuid(namespace, key) {
  const input = `${String(namespace || "")}:${String(key || "")}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  let h3 = 0x9e3779b9;
  let h4 = 0x85ebca6b;
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (c + i), 0x85ebca6b) >>> 0;
    h3 = Math.imul(h3 ^ (c * 31 + 17), 0xc2b2ae35) >>> 0;
    h4 = Math.imul(h4 ^ (c ^ (i << 3)), 0x27d4eb2f) >>> 0;
  }
  // Ekstra spredning
  h1 = (h1 ^ (h2 >>> 13) ^ (h3 << 7)) >>> 0;
  h2 = (h2 ^ (h3 >>> 11) ^ (h4 << 5)) >>> 0;
  h3 = (h3 ^ (h4 >>> 15) ^ (h1 << 9)) >>> 0;
  h4 = (h4 ^ (h1 >>> 7) ^ (h2 << 13)) >>> 0;

  const hex =
    h1.toString(16).padStart(8, "0") +
    h2.toString(16).padStart(8, "0") +
    h3.toString(16).padStart(8, "0") +
    h4.toString(16).padStart(8, "0");

  const versionNibble = "5";
  const variantNibble = ["8", "9", "a", "b"][parseInt(hex[16], 16) % 4];
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${versionNibble}${hex.slice(13, 16)}-${variantNibble}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

const SECRET_KEYS = new Set([
  "session",
  "access_token",
  "refresh_token",
  "accessToken",
  "refreshToken",
  "stravaToken",
  "strava_token",
  "customClientId",
  "customClientSecret",
  "strava_client_id",
  "strava_client_secret",
  "transferCode",
  "password",
  "apiKey",
  "anonKey",
  "serviceRoleKey",
  "_updatedAt",
  "_syncStatus",
  "_deleted"
]);

export function stripSecretsForPayload(obj) {
  if (!obj || typeof obj !== "object") return obj;
  if (Array.isArray(obj)) return obj.map(stripSecretsForPayload);
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    if (SECRET_KEYS.has(k)) continue;
    if (v === undefined) continue;
    out[k] = (v && typeof v === "object") ? stripSecretsForPayload(v) : v;
  }
  return out;
}

const ALLOWED_TECH_LOG_TYPES = new Set([
  "Slip",
  "Kantarbeid",
  "Gliding",
  "Måling",
  "Glider / Feste",
  "Håndstruktur",
  "Glider",
  "Feste",
  "Klister",
  "Struktur",
  "Skidag / Notat",
  "Tur",
  "Økt"
]);

const CONDITION_KEYS = ["temp", "snow", "humidity", "track"];

function cleanConditionAllowlist(raw) {
  const out = {};
  for (const k of CONDITION_KEYS) {
    const arr = Array.isArray(raw?.[k]) ? raw[k] : [];
    const cleaned = arr
      .filter((v) => typeof v === "string" && /^[a-z0-9_-]{1,32}$/i.test(v.trim()))
      .map((v) => v.trim());
    if (cleaned.length > 0) out[k] = Array.from(new Set(cleaned));
  }
  return out;
}

function toFiniteNumberOrNull(v) {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(String(v).replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

// Streng allowlist for offer_ski(p_ski, p_snapshot):
// Kun tekniske spesifikasjoner + strukturert historikk UTEN persondata, fritekst, ID eller GPS.
export function buildSafeOfferSnapshot(ski) {
  if (!ski || typeof ski !== "object") return null;

  const grindHistory = (Array.isArray(ski.grindHistory) ? ski.grindHistory : [])
    .map((g) => {
      if (!g || typeof g !== "object") return null;
      const date = typeof g.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(g.date.trim()) ? g.date.trim() : "";
      const code = typeof g.code === "string" ? g.code.trim().slice(0, 40) : "";
      if (!code) return null;
      return date ? { date, code } : { code };
    })
    .filter(Boolean);

  const seenGrind = new Set();
  const dedupGrindHistory = grindHistory.filter((g) => {
    const key = `${g.date || ""}|${g.code.toLowerCase()}`;
    if (seenGrind.has(key)) return false;
    seenGrind.add(key);
    return true;
  });

  const maintenanceLog = (Array.isArray(ski.maintenanceLog) ? ski.maintenanceLog : [])
    .map((entry) => {
      if (!entry || typeof entry !== "object") return null;
      const type = typeof entry.type === "string" ? entry.type.trim() : "";
      if (!ALLOWED_TECH_LOG_TYPES.has(type)) return null;
      const date = typeof entry.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(entry.date.trim()) ? entry.date.trim() : "";
      const airTempC = toFiniteNumberOrNull(entry.airTempC);
      const snowTempC = toFiniteNumberOrNull(entry.snowTempC);
      const distanceKm = toFiniteNumberOrNull(entry.distanceKm);
      const code = typeof entry.code === "string" ? entry.code.trim().slice(0, 40) : "";
      if (!date && airTempC === null && snowTempC === null && distanceKm === null && !code) return null;
      const cleaned = { type };
      if (date) cleaned.date = date;
      if (code) cleaned.code = code;
      if (airTempC !== null) cleaned.airTempC = airTempC;
      if (snowTempC !== null) cleaned.snowTempC = snowTempC;
      if (distanceKm !== null) cleaned.distanceKm = distanceKm;
      return cleaned;
    })
    .filter(Boolean);

  const seenLog = new Set();
  const dedupMaintenanceLog = maintenanceLog.filter((l) => {
    const key = `${l.date || ""}|${l.type}|${l.code || ""}|${l.airTempC ?? ""}|${l.snowTempC ?? ""}|${l.distanceKm ?? ""}`;
    if (seenLog.has(key)) return false;
    seenLog.add(key);
    return true;
  });

  const rawDisc = String(ski.discipline || "").trim().toLowerCase();
  const discipline = rawDisc === "alpint" ? "alpint" : rawDisc === "topptur" ? "topptur" : "langrenn";

  const rawUsage = String(ski.usageCondition || "").trim();
  const usageCondition = ["Nye", "Lite brukt", "Mye brukt", "Ukjent"].includes(rawUsage) ? rawUsage : "Ukjent";
  const rawPriorKm = toFiniteNumberOrNull(ski.priorKm);
  const priorKm = rawPriorKm !== null && rawPriorKm >= 0 ? Math.round(rawPriorKm * 10) / 10 : null;

  const snapshot = {
    discipline,
    brand: String(ski.brand || "").trim().slice(0, 80),
    model: String(ski.model || "").trim().slice(0, 120),
    type: String(ski.type || (discipline === "langrenn" ? "Klassisk" : (ski.alpineCategory || (discipline === "topptur" ? "Topptur" : "Alpint")))).trim().slice(0, 40),
    alpineCategory: String(ski.alpineCategory || "").trim().slice(0, 40),
    camberType: String(ski.camberType || "").trim().slice(0, 60),
    lengthCm: toFiniteNumberOrNull(ski.lengthCm),
    waistMm: toFiniteNumberOrNull(ski.waistMm),
    radiusM: toFiniteNumberOrNull(ski.radiusM),
    bindingType: String(ski.bindingType || "").trim().slice(0, 80),
    edgeAngleDeg: toFiniteNumberOrNull(ski.edgeAngleDeg),
    baseAngleDeg: toFiniteNumberOrNull(ski.baseAngleDeg),
    skiDays: toFiniteNumberOrNull(ski.skiDays),
    preferredSurface: String(ski.preferredSurface || "").trim().slice(0, 60),
    weightKgMin: toFiniteNumberOrNull(ski.weightKgMin),
    weightKgMax: toFiniteNumberOrNull(ski.weightKgMax),
    tempOptimalMin: toFiniteNumberOrNull(ski.tempOptimalMin),
    tempOptimalMax: toFiniteNumberOrNull(ski.tempOptimalMax),
    bindingShift: String(ski.bindingShift || "").trim().slice(0, 40),
    grind: String(ski.grind || "").trim().slice(0, 40),
    hbw: toFiniteNumberOrNull(ski.hbw),
    fbw: toFiniteNumberOrNull(ski.fbw),
    pocketFrontCm: toFiniteNumberOrNull(ski.pocketFrontCm),
    pocketRearCm: toFiniteNumberOrNull(ski.pocketRearCm),
    goodOn: cleanConditionAllowlist(ski.goodOn),
    badOn: cleanConditionAllowlist(ski.badOn),
    stravaKm: typeof ski.stravaKm === "number" && Number.isFinite(ski.stravaKm) ? Math.round(ski.stravaKm * 10) / 10 : 0,
    season: String(ski.season || "").trim().slice(0, 40),
    priorKm,
    usageCondition,
    grindHistory: dedupGrindHistory,
    maintenanceLog: dedupMaintenanceLog
  };

  return snapshot;
}

export function resolveAthleteUuid(memberId, userId) {
  if (isUuid(memberId)) return memberId.trim();
  return deterministicUuid(`skipark:${userId}:athlete`, String(memberId || "default"));
}

export function resolveSkiUuid(skiId, userId) {
  if (isUuid(skiId)) return skiId.trim();
  return deterministicUuid(`skipark:${userId}:ski`, String(skiId || "default"));
}

export function resolveWaxUuid(catalogItemId, userId) {
  if (isUuid(catalogItemId)) return catalogItemId.trim();
  return deterministicUuid(`skipark:${userId}:wax`, String(catalogItemId || "default"));
}

export function validateAthleteForm(input) {
  const cleanName = String(input?.name || "").trim();
  if (!cleanName) return { ok: false, error: "Skriv inn navn på løper." };

  const weightKg = toFiniteNumberOrNull(input?.weightKg);
  if (weightKg === null || weightKg <= 0 || weightKg > 300) {
    return { ok: false, error: "Oppgi en gyldig vekt i kg (over 0)." };
  }

  let heightCm = null;
  if (input?.heightCm !== undefined && input?.heightCm !== null && String(input.heightCm).trim() !== "") {
    const h = toFiniteNumberOrNull(input.heightCm);
    if (h === null || h < 50 || h > 250) {
      return { ok: false, error: "Høyde må være mellom 50 og 250 cm." };
    }
    heightCm = Math.round(h);
  }

  let birthYear = null;
  if (input?.birthYear !== undefined && input?.birthYear !== null && String(input.birthYear).trim() !== "") {
    const rawYear = String(input.birthYear).trim();
    const maxYear = new Date().getFullYear();
    const y = Number(rawYear);
    if (!/^\d{4}$/.test(rawYear) || !Number.isInteger(y) || y < 1900 || y > maxYear) {
      return { ok: false, error: `Fødselsår må være et 4-sifret tall (1900–${maxYear}).` };
    }
    birthYear = y;
  }

  const club = String(input?.club || "").trim().slice(0, 120);

  return {
    ok: true,
    error: "",
    normalized: {
      name: cleanName.slice(0, 120),
      weightKg: Math.round(weightKg * 10) / 10,
      heightCm,
      birthYear,
      club
    }
  };
}

export function getDefaultActiveMember(members) {
  const active = (Array.isArray(members) ? members : []).filter((m) => m && !m.archived);
  return active.find((m) => m.isDefault === true) || active[0] || null;
}

export function applySetDefaultMember(members, targetId) {
  const list = Array.isArray(members) ? members : [];
  const target = list.find((m) => m.id === targetId && !m.archived);
  if (!target) return { ok: false, error: "Fant ikke aktiv løper." };
  return {
    ok: true,
    members: list.map((m) => (m.isDefault === (m.id === targetId) ? m : { ...m, isDefault: m.id === targetId }))
  };
}

export function applyArchiveMember(members, targetId, nowIso = new Date().toISOString()) {
  const list = Array.isArray(members) ? members : [];
  const active = list.filter((m) => m && !m.archived);
  const target = active.find((m) => m.id === targetId);
  if (!target) return { ok: false, error: "Fant ikke aktiv løper." };
  if (active.length <= 1) {
    return { ok: false, error: "Kan ikke arkivere den siste aktive løperen." };
  }
  const remaining = active.filter((m) => m.id !== targetId);
  const needNewDefault = target.isDefault || !remaining.some((m) => m.isDefault === true);
  const nextDefaultId = needNewDefault ? remaining[0].id : remaining.find((m) => m.isDefault === true).id;

  const updated = list.map((m) => {
    if (m.id === targetId) {
      return { ...m, archived: true, archivedAt: nowIso, isDefault: false };
    }
    if (needNewDefault && m.id === nextDefaultId) {
      return { ...m, isDefault: true };
    }
    if (needNewDefault && m.isDefault) {
      return { ...m, isDefault: false };
    }
    return m;
  });

  return { ok: true, members: updated, nextDefaultId };
}

export function applyRestoreMember(members, targetId) {
  const list = Array.isArray(members) ? members : [];
  const target = list.find((m) => m.id === targetId && m.archived);
  if (!target) return { ok: false, error: "Fant ikke arkivert løper." };
  const hasActiveDefault = list.some((m) => !m.archived && m.isDefault === true);
  const updated = list.map((m) =>
    m.id === targetId
      ? { ...m, archived: false, archivedAt: null, isDefault: hasActiveDefault ? Boolean(m.isDefault) : true }
      : m
  );
  return { ok: true, members: updated };
}

export function toAthleteRow(member, userId, overrideId = null) {
  const id = overrideId || resolveAthleteUuid(member.id, userId);
  const payload = stripSecretsForPayload({
    ...member,
    id: undefined,
    name: String(member.name || "Løper").trim(),
    weightKg: toFiniteNumberOrNull(member.weightKg) ?? 75,
    heightCm: toFiniteNumberOrNull(member.heightCm),
    birthYear: member.birthYear ? parseInt(member.birthYear, 10) || null : null,
    club: String(member.club || "").trim(),
    isDefault: Boolean(member.isDefault),
    archived: Boolean(member.archived),
    archivedAt: member.archived ? (member.archivedAt || null) : null,
    legacyId: isUuid(member.id) ? member.legacyId : (member.legacyId || member.id)
  });
  // Arkivering bruker alltid payload.archived=true, ALDRI deleted=true!
  return { id, user_id: userId, payload, deleted: false };
}

export function fromAthleteRow(row) {
  const p = row?.payload && typeof row.payload === "object" ? row.payload : {};
  return {
    ...p,
    id: row.id,
    name: String(p.name || "Løper"),
    weightKg: typeof p.weightKg === "number" && Number.isFinite(p.weightKg) ? p.weightKg : (toFiniteNumberOrNull(p.weightKg) ?? 75),
    heightCm: toFiniteNumberOrNull(p.heightCm),
    birthYear: p.birthYear ? parseInt(p.birthYear, 10) || null : null,
    club: String(p.club || ""),
    isDefault: Boolean(p.isDefault),
    archived: Boolean(p.archived),
    archivedAt: p.archived ? (p.archivedAt || null) : null,
    _updatedAt: row.updated_at || null,
    _deleted: Boolean(row.deleted)
  };
}

export function toSkiRow(ski, userId, athleteUuid, overrideId = null) {
  const id = overrideId || resolveSkiUuid(ski.id, userId);
  const brand = String(ski.brand || "").trim();
  const model = String(ski.model || "").trim();
  const rawDisc = String(ski.discipline || "").trim().toLowerCase();
  const discipline = rawDisc === "alpint" ? "alpint" : rawDisc === "topptur" ? "topptur" : "langrenn";
  const skiType = discipline === "langrenn"
    ? String(ski.type || "Klassisk").trim()
    : String(ski.alpineCategory || (discipline === "topptur" ? "Topptur" : "Alpint")).trim();
  const payload = stripSecretsForPayload({
    ...ski,
    id,
    memberId: athleteUuid,
    discipline,
    brand,
    model,
    type: skiType,
    isDemo: false
  });
  return {
    id,
    user_id: userId,
    athlete_id: athleteUuid,
    brand,
    model,
    ski_type: skiType,
    payload,
    deleted: false
  };
}

export function fromSkiRow(row) {
  const p = row?.payload && typeof row.payload === "object" ? row.payload : {};
  const rawDisc = String(p.discipline || "").trim().toLowerCase();
  const discipline = rawDisc === "alpint" ? "alpint" : rawDisc === "topptur" ? "topptur" : "langrenn";
  return {
    ...p,
    id: row.id,
    memberId: row.athlete_id || p.memberId || "",
    discipline,
    brand: row.brand || p.brand || "",
    model: row.model || p.model || "",
    type: row.ski_type || p.type || (discipline === "langrenn" ? "Klassisk" : (p.alpineCategory || (discipline === "topptur" ? "Topptur" : "Alpint"))),
    isDemo: false,
    _updatedAt: row.updated_at || null,
    _deleted: Boolean(row.deleted)
  };
}

export function toWaxRow(catalogItemId, entry, userId, overrideId = null) {
  const id = overrideId || resolveWaxUuid(catalogItemId, userId);
  const owned = Boolean(entry?.owned);
  const qty = Math.max(0, parseInt(entry?.qty ?? (owned ? 1 : 0), 10) || 0);
  const note = String(entry?.note || "").trim();
  const deleted = !owned && !note;
  return {
    id,
    user_id: userId,
    payload: {
      catalogItemId: String(catalogItemId),
      owned,
      qty,
      ...(note ? { note } : {})
    },
    deleted
  };
}

export function fromWaxRow(row) {
  const p = row?.payload && typeof row.payload === "object" ? row.payload : {};
  const key = String(p.catalogItemId || row.id);
  return [
    key,
    {
      id: row.id,
      owned: row.deleted ? false : Boolean(p.owned),
      qty: typeof p.qty === "number" ? p.qty : 0,
      note: String(p.note || ""),
      _updatedAt: row.updated_at || null,
      _deleted: Boolean(row.deleted)
    }
  ];
}

export async function getActiveCloudSession(client) {
  if (!client?.auth?.getSession) return null;
  const { data, error } = await client.auth.getSession();
  if (error || !data?.session?.user) return null;
  if (!isRealCloudUser(data.session.user)) return null;
  return data.session;
}

export async function loadCloudState(client, userId) {
  if (!client || !isUuid(userId)) {
    throw new Error("Mangler gyldig Supabase-sesjon.");
  }

  const [athRes, skiRes, waxRes] = await Promise.all([
    client
      .from("athletes")
      .select("id, user_id, payload, deleted, updated_at")
      .eq("user_id", userId),
    client
      .from("skis")
      .select("id, user_id, athlete_id, brand, model, ski_type, payload, deleted, updated_at")
      .eq("user_id", userId),
    client
      .from("wax_inventory")
      .select("id, user_id, payload, deleted, updated_at")
      .eq("user_id", userId)
  ]);

  if (athRes.error) throw new Error("Løpere (sky): " + athRes.error.message);
  if (skiRes.error) throw new Error("Ski (sky): " + skiRes.error.message);
  if (waxRes.error) throw new Error("Smørebod (sky): " + waxRes.error.message);

  return {
    athletes: Array.isArray(athRes.data) ? athRes.data : [],
    skis: Array.isArray(skiRes.data) ? skiRes.data : [],
    wax: Array.isArray(waxRes.data) ? waxRes.data : []
  };
}

export async function fetchSingleRow(client, table, id, userId) {
  const cols = table === "skis"
    ? "id, user_id, athlete_id, brand, model, ski_type, payload, deleted, updated_at"
    : "id, user_id, payload, deleted, updated_at";
  const { data, error } = await client
    .from(table)
    .select(cols)
    .eq("id", id)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data || null;
}

export async function insertCloudRow(client, table, row) {
  const cols = table === "skis"
    ? "id, user_id, athlete_id, brand, model, ski_type, payload, deleted, updated_at"
    : "id, user_id, payload, deleted, updated_at";
  // Send aldri updated_at — serverstyrt!
  const insertBody = { ...row };
  delete insertBody.updated_at;

  const { data, error } = await client
    .from(table)
    .insert(insertBody)
    .select(cols)
    .single();

  if (error) {
    if (error.code === "23505") {
      const remoteRow = await fetchSingleRow(client, table, row.id, row.user_id).catch(() => null);
      return { status: "conflict", reason: "already_exists", remoteRow, error: "Raden finnes allerede i skyen." };
    }
    return { status: "error", error: error.message };
  }
  return { status: "ok", row: data };
}

export async function conditionalUpdateCloudRow(client, table, row, expectedUpdatedAt) {
  const cols = table === "skis"
    ? "id, user_id, athlete_id, brand, model, ski_type, payload, deleted, updated_at"
    : "id, user_id, payload, deleted, updated_at";

  if (!expectedUpdatedAt) {
    const remoteRow = await fetchSingleRow(client, table, row.id, row.user_id).catch(() => null);
    if (!remoteRow) return insertCloudRow(client, table, row);
    return {
      status: "conflict",
      reason: "missing_updated_at",
      remoteRow,
      error: "Raden ble oppdatert på en annen enhet."
    };
  }

  const updateBody = { ...row };
  delete updateBody.id;
  delete updateBody.user_id;
  delete updateBody.updated_at;

  const { data, error } = await client
    .from(table)
    .update(updateBody)
    .eq("id", row.id)
    .eq("user_id", row.user_id)
    .eq("updated_at", expectedUpdatedAt)
    .select(cols);

  if (error) {
    return { status: "error", error: error.message };
  }
  if (!Array.isArray(data) || data.length === 0) {
    const remoteRow = await fetchSingleRow(client, table, row.id, row.user_id).catch(() => null);
    return {
      status: "conflict",
      reason: "stale_updated_at",
      remoteRow,
      error: "Konflikt: raden er endret på en annen enhet."
    };
  }
  return { status: "ok", row: data[0] };
}

// Last-før-skriving + betinget update/insert
export async function syncSaveRow(client, table, row, expectedUpdatedAt) {
  try {
    const remoteBefore = await fetchSingleRow(client, table, row.id, row.user_id);
    if (!remoteBefore) {
      return await insertCloudRow(client, table, row);
    }
    if (!expectedUpdatedAt) {
      return {
        status: "conflict",
        reason: "already_exists",
        remoteRow: remoteBefore,
        error: "Raden finnes allerede i skyen."
      };
    }
    if (remoteBefore.updated_at !== expectedUpdatedAt) {
      return {
        status: "conflict",
        reason: "stale_updated_at",
        remoteRow: remoteBefore,
        error: "Konflikt: nyere versjon finnes i skyen."
      };
    }
    return await conditionalUpdateCloudRow(client, table, row, expectedUpdatedAt);
  } catch (err) {
    return { status: "error", error: err?.message || "Synkroniseringsfeil" };
  }
}

export async function syncSoftDeleteRow(client, table, rowBase, expectedUpdatedAt) {
  const softRow = { ...rowBase, deleted: true };
  return syncSaveRow(client, table, softRow, expectedUpdatedAt);
}

// Planlegg bekreftet engangsimport fra lokal kontobackup til sky uten duplikater/overskriving/demodata.
export function planLocalToCloudMigration({ localMembers, localSkis, localWax, cloudState, userId }) {
  const cloudAthletes = Array.isArray(cloudState?.athletes) ? cloudState.athletes : [];
  const cloudSkis = Array.isArray(cloudState?.skis) ? cloudState.skis : [];
  const cloudWax = Array.isArray(cloudState?.wax) ? cloudState.wax : [];

  const cloudAthleteIds = new Set(cloudAthletes.map((r) => r.id));
  const cloudAthleteByName = new Map();
  for (const r of cloudAthletes) {
    if (r.deleted) continue;
    const nm = String(r.payload?.name || "").trim().toLowerCase();
    if (nm) cloudAthleteByName.set(nm, r.id);
  }

  const memberIdToCloudUuid = new Map();
  const athletesToInsert = [];
  let skippedExistingCount = 0;
  let skippedDemoCount = 0;

  for (const m of Array.isArray(localMembers) ? localMembers : []) {
    if (!m || !m.id) continue;
    if (m.isDemo) {
      skippedDemoCount++;
      continue;
    }
    const resolvedId = resolveAthleteUuid(m.id, userId);
    const normName = String(m.name || "").trim().toLowerCase();
    if (cloudAthleteIds.has(resolvedId)) {
      memberIdToCloudUuid.set(m.id, resolvedId);
      skippedExistingCount++;
      continue;
    }
    if (normName && cloudAthleteByName.has(normName)) {
      memberIdToCloudUuid.set(m.id, cloudAthleteByName.get(normName));
      skippedExistingCount++;
      continue;
    }
    memberIdToCloudUuid.set(m.id, resolvedId);
    athletesToInsert.push(toAthleteRow(m, userId, resolvedId));
  }

  const cloudSkiIds = new Set(cloudSkis.map((r) => r.id));
  const cloudSkiFingerprints = new Set(
    cloudSkis
      .filter((r) => !r.deleted)
      .map((r) => `${r.athlete_id}|${String(r.payload?.skiNumber || "").trim().toLowerCase()}|${String(r.brand || "").trim().toLowerCase()}|${String(r.model || "").trim().toLowerCase()}`)
  );

  const skisToInsert = [];
  for (const s of Array.isArray(localSkis) ? localSkis : []) {
    if (!s || !s.id) continue;
    if (s.isDemo) {
      skippedDemoCount++;
      continue;
    }
    const athleteUuid = memberIdToCloudUuid.get(s.memberId) || resolveAthleteUuid(s.memberId, userId);
    const resolvedId = resolveSkiUuid(s.id, userId);
    const fp = `${athleteUuid}|${String(s.skiNumber || "").trim().toLowerCase()}|${String(s.brand || "").trim().toLowerCase()}|${String(s.model || "").trim().toLowerCase()}`;

    if (cloudSkiIds.has(resolvedId) || cloudSkiFingerprints.has(fp)) {
      skippedExistingCount++;
      continue;
    }
    skisToInsert.push(toSkiRow(s, userId, athleteUuid, resolvedId));
    cloudSkiFingerprints.add(fp);
  }

  const cloudWaxIds = new Set(cloudWax.map((r) => r.id));
  const cloudWaxCatalogIds = new Set(
    cloudWax.map((r) => String(r.payload?.catalogItemId || "")).filter(Boolean)
  );
  const waxToInsert = [];
  if (localWax && typeof localWax === "object" && !Array.isArray(localWax)) {
    for (const [itemId, entry] of Object.entries(localWax)) {
      if (!entry || (!entry.owned && !entry.note)) continue;
      const resolvedId = resolveWaxUuid(itemId, userId);
      if (cloudWaxIds.has(resolvedId) || cloudWaxCatalogIds.has(String(itemId))) {
        skippedExistingCount++;
        continue;
      }
      waxToInsert.push(toWaxRow(itemId, entry, userId, resolvedId));
    }
  }

  return {
    athletesToInsert,
    skisToInsert,
    waxToInsert,
    skippedExistingCount,
    skippedDemoCount,
    totalToInsert: athletesToInsert.length + skisToInsert.length + waxToInsert.length
  };
}

// Kjør engangsimport: last alltid fersk skytilstand først, kun INSERT (ingen overskriving/sletting).
export async function executeLocalToCloudMigration(client, userId, localData) {
  const latestCloud = await loadCloudState(client, userId);
  const freshPlan = planLocalToCloudMigration({
    ...localData,
    cloudState: latestCloud,
    userId
  });

  const inserted = { athletes: [], skis: [], wax: [] };
  const errors = [];

  for (const row of freshPlan.athletesToInsert) {
    const res = await insertCloudRow(client, "athletes", row);
    if (res.status === "ok") inserted.athletes.push(res.row);
    else if (res.status === "error") errors.push(`Løper ${row.payload?.name}: ${res.error}`);
  }

  for (const row of freshPlan.skisToInsert) {
    const res = await insertCloudRow(client, "skis", row);
    if (res.status === "ok") inserted.skis.push(res.row);
    else if (res.status === "error") errors.push(`Ski ${row.brand} ${row.model}: ${res.error}`);
  }

  for (const row of freshPlan.waxToInsert) {
    const res = await insertCloudRow(client, "wax_inventory", row);
    if (res.status === "ok") inserted.wax.push(res.row);
    else if (res.status === "error") errors.push(`Prepp ${row.payload?.catalogItemId}: ${res.error}`);
  }

  return { inserted, errors, plan: freshPlan };
}

// RPC for faktisk eierskifte (kun for innloggede brukere mot Supabase)
export async function rpcOfferSki(client, skiUuid, snapshot) {
  if (!isUuid(skiUuid)) throw new Error("Ugyldig ski-ID (forventer UUID).");
  const { data, error } = await client.rpc("offer_ski", {
    p_ski: skiUuid,
    p_snapshot: snapshot
  });
  if (error) throw new Error(error.message || "Kunne ikke aktivere eierskifte.");
  const code = typeof data === "string" ? data : (data?.code || data?.p_code || data?.token || null);
  if (!code || !isUuid(String(code))) {
    throw new Error("Uventet engangskode returnert fra server.");
  }
  return String(code);
}

export async function rpcCancelSki(client, skiUuid) {
  if (!isUuid(skiUuid)) throw new Error("Ugyldig ski-ID (forventer UUID).");
  const { error } = await client.rpc("cancel_ski", { p_ski: skiUuid });
  if (error) throw new Error(error.message || "Kunne ikke avbryte eierskifte.");
  return true;
}

export async function rpcClaimSki(client, codeUuid, athleteUuid) {
  if (!isUuid(codeUuid)) throw new Error("Ugyldig engangskode (forventer UUID).");
  if (!isUuid(athleteUuid)) throw new Error("Velg en gyldig løper (UUID) først.");
  const { data, error } = await client.rpc("claim_ski", {
    p_code: codeUuid.trim(),
    p_athlete: athleteUuid.trim()
  });
  if (error) throw new Error(error.message || "Kunne ikke overta skiparet.");
  const newSkiId = typeof data === "string" ? data : (data?.ski_id || data?.id || null);
  if (!newSkiId || !isUuid(String(newSkiId))) {
    throw new Error("Overtakelse fullført, men mottok ingen ny ski-ID.");
  }
  return String(newSkiId);
}

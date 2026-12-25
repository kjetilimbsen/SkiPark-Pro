import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import {
  ALLOWED_PHOTO_MIME_TYPES,
  MAX_PHOTO_STORED_BYTES
} from "../../../../lib/betaFeatures";
import { detectReceiptMimeFromBytes } from "../../../../lib/purchaseHistory";
import {
  sanitizeSkiPhotoAnalysis,
  selectFlashModels,
  buildGenerateContentBody,
  extractJsonTextFromRestResponse
} from "../../../../lib/skiPhotoAnalyze";

export const maxDuration = 60;
export const runtime = "nodejs";

const GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta";
const TOTAL_BUDGET_MS = 42000; // Absolutt budsjett < 45s inkl. auth og body
const MODELS_CACHE_TTL_MS = 10 * 60 * 1000;
const MODELS_LIST_TIMEOUT_MS = 4000;
const PRIMARY_CALL_TIMEOUT_MS = 18000;
const MIN_CALL_BUDGET_MS = 3500;
const RESPONSE_RESERVE_MS = 1500;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

// Enkel cache for models.list i serverminne (ingen sensitive data)
let modelsCache = { expiresAt: 0, models: [] };

// Enkel per-bruker misbruksbegrensning i serverminne (maks 10 analyser per 10 min)
const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_MAX_REQUESTS = 10;
const userRateBuckets = new Map();

function checkUserRateLimit(userId, nowMs = Date.now()) {
  if (userRateBuckets.size > 2000) {
    for (const [key, list] of userRateBuckets.entries()) {
      const fresh = list.filter((ts) => nowMs - ts < RATE_WINDOW_MS);
      if (fresh.length === 0) userRateBuckets.delete(key);
      else userRateBuckets.set(key, fresh);
    }
  }
  const existing = userRateBuckets.get(userId) || [];
  const recent = existing.filter((ts) => nowMs - ts < RATE_WINDOW_MS);
  if (recent.length >= RATE_MAX_REQUESTS) {
    const oldest = Math.min(...recent);
    const retryAfterSec = Math.max(10, Math.ceil((RATE_WINDOW_MS - (nowMs - oldest)) / 1000));
    return { ok: false, retryAfterSec };
  }
  recent.push(nowMs);
  userRateBuckets.set(userId, recent);
  return { ok: true, retryAfterSec: 0 };
}

// Liten strukturert JSON-respons uten tvungne felt (deltreff som KÄSTLE + COLD er gyldige)
const SKI_PHOTO_RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    brand: { type: "STRING", nullable: true },
    model: { type: "STRING", nullable: true },
    variant: { type: "STRING", nullable: true },
    discipline: { type: "STRING", nullable: true },
    skiType: { type: "STRING", nullable: true },
    lengthCm: { type: "INTEGER", nullable: true },
    season: { type: "STRING", nullable: true },
    confidence: { type: "NUMBER", nullable: true },
    uncertain: { type: "BOOLEAN", nullable: true }
  }
};

const SYSTEM_INSTRUCTION =
  "Les kun synlig tekst på skien/etiketten. Returner kort JSON; utelat eller sett null for alt usikkert. " +
  "Deltreff er OK (f.eks. brand='KÄSTLE', variant='COLD' uten model). " +
  "discipline: 'langrenn', 'alpint' eller 'topptur' hvis tydelig. " +
  "skiType: 'Klassisk', 'Skate' eller 'Felleski' for langrenn, ellers synlig kategori. " +
  "lengthCm: KUN eksplisitt trykt lengde i cm (50-250); ALDRI gjett lengde fra kg, vekt, spenn, flex eller HBW/FBW. " +
  "season: KUN eksplisitt trykt år/sesong (f.eks. 2024/25).";

const USER_PROMPT = "Les synlige felt fra skibilde/etikett. Ikke gjett ukjente verdier.";

function remainingMs(deadlineMs) {
  return Math.max(0, deadlineMs - Date.now());
}

async function fetchWithTimeout(url, options, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.max(500, timeoutMs));
  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal,
      cache: "no-store"
    });
  } finally {
    clearTimeout(timer);
  }
}

async function verifySupabaseUser(req, deadlineMs) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabaseAnonKey) {
    return {
      ok: false,
      status: 503,
      error: "Supabase-konfigurasjon mangler på serveren."
    };
  }

  const authHeader = req.headers.get("authorization") || req.headers.get("Authorization") || "";
  if (!authHeader.startsWith("Bearer ")) {
    return {
      ok: false,
      status: 401,
      error: "Du må være innlogget med Supabase-konto for å analysere skibilder."
    };
  }
  const token = authHeader.slice(7).trim();
  if (!token) {
    return {
      ok: false,
      status: 401,
      error: "Ugyldig innloggingstoken."
    };
  }

  const budget = Math.min(6000, remainingMs(deadlineMs) - 5000);
  if (budget < 1500) {
    return {
      ok: false,
      status: 504,
      error: "Forespørselen tok for lang tid. Prøv igjen."
    };
  }

  try {
    const authFetch = (url, init) => fetchWithTimeout(url, init, budget);
    const client = createClient(supabaseUrl, supabaseAnonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { fetch: authFetch }
    });
    const { data, error } = await client.auth.getUser(token);
    if (error || !data?.user?.id || !UUID_RE.test(data.user.id)) {
      return {
        ok: false,
        status: 401,
        error: "Kunne ikke verifisere innlogget bruker."
      };
    }
    return { ok: true, userId: data.user.id };
  } catch (err) {
    if (err?.name === "AbortError") {
      return {
        ok: false,
        status: 504,
        error: "Innloggingssjekken tok for lang tid. Prøv igjen."
      };
    }
    return {
      ok: false,
      status: 401,
      error: "Kunne ikke verifisere innlogget sesjon."
    };
  }
}

async function discoverFlashModels(apiKey, deadlineMs) {
  const envOverride = process.env.GEMINI_SKI_PHOTO_MODEL?.trim() || "";
  const now = Date.now();

  if (modelsCache.models.length > 0 && now < modelsCache.expiresAt) {
    return selectFlashModels(modelsCache.models, envOverride, 2);
  }

  const listTimeout = Math.min(MODELS_LIST_TIMEOUT_MS, remainingMs(deadlineMs) - 12000);
  if (listTimeout < 1200) {
    return selectFlashModels(modelsCache.models, envOverride, 2);
  }

  try {
    const res = await fetchWithTimeout(
      `${GEMINI_API_BASE}/models?pageSize=100`,
      {
        method: "GET",
        headers: {
          "x-goog-api-key": apiKey,
          Accept: "application/json"
        }
      },
      listTimeout
    );

    if (!res.ok) {
      return selectFlashModels(modelsCache.models, envOverride, 2);
    }

    const data = await res.json().catch(() => null);
    const list = Array.isArray(data?.models) ? data.models : [];
    if (list.length > 0) {
      modelsCache = {
        expiresAt: now + MODELS_CACHE_TTL_MS,
        models: list
      };
    }
    return selectFlashModels(list, envOverride, 2);
  } catch {
    return selectFlashModels(modelsCache.models, envOverride, 2);
  }
}

async function callGenerateContent({
  apiKey,
  modelId,
  mimeType,
  base64Data,
  timeoutMs,
  includeThinkingConfig = true
}) {
  const body = buildGenerateContentBody({
    modelId,
    mimeType,
    base64Data,
    systemInstruction: SYSTEM_INSTRUCTION,
    userPrompt: USER_PROMPT,
    responseSchema: SKI_PHOTO_RESPONSE_SCHEMA,
    includeThinkingConfig
  });

  const url = `${GEMINI_API_BASE}/models/${encodeURIComponent(modelId)}:generateContent`;
  const res = await fetchWithTimeout(
    url,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
        Accept: "application/json"
      },
      body: JSON.stringify(body)
    },
    timeoutMs
  );

  const rawText = await res.text();
  let json = null;
  try {
    json = rawText ? JSON.parse(rawText) : null;
  } catch {
    json = null;
  }

  return { ok: res.ok, status: res.status, json };
}

function isThinkingConfigError(status, json) {
  if (status !== 400) return false;
  const msg = String(json?.error?.message || "").toLowerCase();
  return msg.includes("thinking");
}

function mapAttemptError(attempt) {
  if (attempt.kind === "timeout") {
    return {
      status: 504,
      code: "timeout",
      error: "Bildeanalysen tok for lang tid. Prøv igjen med det samme bildet, eller fyll inn manuelt."
    };
  }
  if (attempt.status === 429) {
    return {
      status: 429,
      code: "quota",
      error: "Kvote- eller hastighetsgrense nådd hos bildeanalysen. Vent litt og prøv igjen, eller fyll inn manuelt."
    };
  }
  if (attempt.kind === "non_json") {
    return {
      status: 502,
      code: "invalid_json",
      error: "Bildeanalysen returnerte et uleselig svar (ikke gyldig JSON). Prøv igjen eller fyll inn manuelt."
    };
  }
  if (attempt.status === 401 || attempt.status === 403) {
    return {
      status: 503,
      code: "config",
      error: "Bildeanalyse er midlertidig utilgjengelig (API-tilgang). Fyll inn manuelt eller bruk bildet uten AI."
    };
  }
  if (attempt.kind === "network") {
    return {
      status: 502,
      code: "network",
      error: "Nettverksfeil mot bildeanalysen. Sjekk tilkoblingen og prøv igjen, eller fyll inn manuelt."
    };
  }
  return {
    status: 502,
    code: "upstream",
    error: "Bildeanalysen svarte ikke som forventet. Prøv igjen eller fyll inn manuelt."
  };
}

export async function POST(req) {
  const deadlineMs = Date.now() + TOTAL_BUDGET_MS;

  try {
    // 1. Verifiser Supabase-bruker på serversiden
    const auth = await verifySupabaseUser(req, deadlineMs);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    // 2. Begrens misbruk per bruker
    const rate = checkUserRateLimit(auth.userId);
    if (!rate.ok) {
      return NextResponse.json(
        {
          code: "quota",
          error: `For mange bildeanalyser på kort tid. Vent ${rate.retryAfterSec} sekunder og prøv igjen.`
        },
        { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } }
      );
    }

    // 3. Sjekk at Gemini-nøkkel er konfigurert på serveren
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      return NextResponse.json(
        {
          code: "config",
          error: "Bildeanalyse er ikke aktivert ennå på serveren. Fyll inn manuelt eller bruk bildet uten AI."
        },
        { status: 503 }
      );
    }

    // 4. Les og valider filinnhold (kun JPEG/PNG/WebP, maks 5 MB etter komprimering, magiske bytes)
    const contentType = (req.headers.get("content-type") || "").toLowerCase();
    if (!contentType.includes("multipart/form-data")) {
      return NextResponse.json(
        { error: "Ugyldig forespørselsformat. Send bildet som multipart/form-data." },
        { status: 400 }
      );
    }

    const formData = await req.formData();
    const file = formData.get("file");
    if (!file || typeof file.arrayBuffer !== "function") {
      return NextResponse.json({ error: "Ingen bildefil mottatt." }, { status: 400 });
    }
    if (file.size <= 0) {
      return NextResponse.json({ error: "Bildefilen er tom." }, { status: 400 });
    }
    if (file.size > MAX_PHOTO_STORED_BYTES) {
      return NextResponse.json(
        { error: "Bildet er for stort (maks 5 MB etter komprimering)." },
        { status: 413 }
      );
    }

    const declaredMime = String(file.type || "").trim().toLowerCase();
    const buffer = Buffer.from(await file.arrayBuffer());
    if (buffer.length === 0 || buffer.length > MAX_PHOTO_STORED_BYTES) {
      return NextResponse.json(
        { error: "Ugyldig bildestørrelse (maks 5 MB)." },
        { status: 413 }
      );
    }

    const detectedMime = detectReceiptMimeFromBytes(buffer);
    if (!detectedMime || !ALLOWED_PHOTO_MIME_TYPES.includes(detectedMime)) {
      return NextResponse.json(
        { error: "Ugyldig bildeformat. Velg JPEG, PNG eller WebP." },
        { status: 400 }
      );
    }
    if (declaredMime && declaredMime !== detectedMime) {
      return NextResponse.json(
        { error: "Bildefilens innhold stemmer ikke med angitt filtype." },
        { status: 400 }
      );
    }

    // 5. Finn tilgjengelige stabile Flash-modeller via models.list (cache + tidsgrense)
    const candidates = await discoverFlashModels(apiKey, deadlineMs);
    if (candidates.length === 0) {
      return NextResponse.json(
        {
          code: "config",
          error: "Fant ingen tilgjengelig Gemini Flash-modell akkurat nå. Prøv igjen senere eller fyll inn manuelt."
        },
        { status: 503 }
      );
    }

    const base64Data = buffer.toString("base64");
    let lastAttempt = null;

    // 6. Kjører primær Flash-modell + maks én kontrollert fallback innenfor absolutt budsjett (< 45s)
    for (let i = 0; i < candidates.length; i++) {
      const modelId = candidates[i];
      const rem = remainingMs(deadlineMs) - RESPONSE_RESERVE_MS;
      if (rem < MIN_CALL_BUDGET_MS) {
        lastAttempt = lastAttempt || { kind: "timeout" };
        break;
      }

      const hasFallback = i < candidates.length - 1;
      const attemptTimeout = hasFallback
        ? Math.min(PRIMARY_CALL_TIMEOUT_MS, Math.max(MIN_CALL_BUDGET_MS, rem - 7000))
        : Math.max(MIN_CALL_BUDGET_MS, rem);

      try {
        let restRes = await callGenerateContent({
          apiKey,
          modelId,
          mimeType: detectedMime,
          base64Data,
          timeoutMs: attemptTimeout,
          includeThinkingConfig: true
        });

        // Hvis modellen ikke støtter thinkingConfig, prøv én rask gang uten thinkingConfig hvis tid igjen
        if (!restRes.ok && isThinkingConfigError(restRes.status, restRes.json)) {
          const retryRem = remainingMs(deadlineMs) - RESPONSE_RESERVE_MS;
          if (retryRem >= MIN_CALL_BUDGET_MS) {
            restRes = await callGenerateContent({
              apiKey,
              modelId,
              mimeType: detectedMime,
              base64Data,
              timeoutMs: Math.min(attemptTimeout, retryRem),
              includeThinkingConfig: false
            });
          }
        }

        if (!restRes.ok) {
          lastAttempt = { kind: "http", status: restRes.status };
          // Ingen vits å prøve fallback ved ugyldig API-nøkkel/auth
          if (restRes.status === 401 || restRes.status === 403) break;
          continue;
        }

        if (!restRes.json) {
          lastAttempt = { kind: "non_json", status: restRes.status };
          continue;
        }

        const rawOutput = extractJsonTextFromRestResponse(restRes.json);
        if (!rawOutput) {
          lastAttempt = { kind: "non_json", status: restRes.status };
          continue;
        }

        let parsed;
        try {
          parsed = JSON.parse(rawOutput);
        } catch {
          lastAttempt = { kind: "non_json", status: restRes.status };
          continue;
        }

        const fields = sanitizeSkiPhotoAnalysis(parsed);
        return NextResponse.json({
          ok: true,
          fields
        });
      } catch (err) {
        if (err?.name === "AbortError") {
          lastAttempt = { kind: "timeout" };
        } else {
          lastAttempt = { kind: "network" };
        }
      }
    }

    const mapped = mapAttemptError(lastAttempt || { kind: "timeout" });
    return NextResponse.json(
      { code: mapped.code, error: mapped.error },
      { status: mapped.status }
    );
  } catch {
    // Logg aldri bildeinnhold, nøkler eller sensitiv kontekst
    return NextResponse.json(
      {
        code: "upstream",
        error: "Bildeanalyse feilet. Prøv igjen med samme bilde, eller fyll inn manuelt og bruk bildet uten AI."
      },
      { status: 500 }
    );
  }
}

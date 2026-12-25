import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { GoogleGenAI } from "@google/genai";
import {
  ALLOWED_PHOTO_MIME_TYPES,
  MAX_PHOTO_STORED_BYTES
} from "../../../../lib/betaFeatures";
import { detectReceiptMimeFromBytes } from "../../../../lib/purchaseHistory";
import { sanitizeSkiPhotoAnalysis } from "../../../../lib/skiPhotoAnalyze";

export const maxDuration = 40;
export const runtime = "nodejs";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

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

const SKI_PHOTO_SCHEMA = {
  type: "object",
  properties: {
    brand: { type: ["string", "null"] },
    model: { type: ["string", "null"] },
    variant: { type: ["string", "null"] },
    discipline: { type: ["string", "null"] },
    skiType: { type: ["string", "null"] },
    lengthCm: { type: ["number", "null"] },
    season: { type: ["string", "null"] },
    confidence: { type: "number" },
    uncertain: { type: "boolean" }
  },
  required: [
    "brand",
    "model",
    "variant",
    "discipline",
    "skiType",
    "lengthCm",
    "season",
    "confidence",
    "uncertain"
  ]
};

const SYSTEM_INSTRUCTION = [
  "Du leser synlig trykt tekst på ett fotografi av et skipar.",
  "Returner KUN gyldig JSON etter angitt skjema.",
  "Strenge regler – ALDRI gjett:",
  "- brand: skimerke KUN hvis tydelig lesbart på skien (f.eks. Fischer, Atomic, Madshus, Salomon, Rossignol, Völkl, Head, Åsnes, Black Crows), ellers null.",
  "- model: hovedmodellnavn KUN hvis tydelig lesbart, ellers null.",
  "- variant: eventuell synlig variant/utgave/konstruksjonsnavn (f.eks. 'Plus 902', 'Cold', 'Zero', 'Gen S', 'Skintec', 'Twin Skin', 'Pro'), ellers null.",
  "- discipline: 'langrenn', 'alpint' eller 'topptur' KUN hvis tydelig dokumentert på skien eller utvetydig synlig av skitype/binding på bildet, ellers null.",
  "- skiType: for langrenn KUN 'Klassisk', 'Skate' eller 'Felleski' hvis synlig trykt (f.eks. Classic/Skate/Skin/Twin Skin/Skintec). For alpint/topptur kun synlig trykt kategori (f.eks. SL, GS, Allmountain, Freeride). Ellers null.",
  "- lengthCm: skilengde i cm (heltall 50–250) KUN hvis tydelig trykt på skien/etiketten, ellers null.",
  "- season: KUN hvis sesong eller årsmodell er EKSPLISITT trykt på skien/etiketten (f.eks. '2024/25', '24/25', '2023'). GJETT ALDRI år ut fra grafikk, farge eller modellgenerasjon!",
  "- Ignorer og returner ALDRI spenn, stivhet, målinger, vekt, HBW/FBW, slipkode eller andre tekniske antakelser.",
  "- Sett uncertain = true og lav confidence (0..1) hvis bildet er uklart, tekst er avkuttet, eller du er usikker."
].join("\n");

async function verifySupabaseUser(req) {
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

  try {
    const client = createClient(supabaseUrl, supabaseAnonKey, {
      auth: { persistSession: false, autoRefreshToken: false }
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
  } catch {
    return {
      ok: false,
      status: 401,
      error: "Kunne ikke verifisere innlogget sesjon."
    };
  }
}

export async function POST(req) {
  try {
    // 1. Verifiser Supabase-bruker på serversiden
    const auth = await verifySupabaseUser(req);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    // 2. Begrens misbruk per bruker
    const rate = checkUserRateLimit(auth.userId);
    if (!rate.ok) {
      return NextResponse.json(
        { error: `For mange bildeanalyser på kort tid. Vent ${rate.retryAfterSec} sekunder og prøv igjen.` },
        { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } }
      );
    }

    // 3. Sjekk at Gemini-nøkkel er konfigurert på serveren
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      return NextResponse.json(
        { error: "Bildeanalyse er ikke aktivert ennå på serveren. Fyll inn manuelt eller bruk bildet uten AI." },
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

    // 5. Kall server-side Gemini Interactions API (store: false, INGEN logging av bilder)
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { "User-Agent": "aistudio-build" } }
    });

    const interaction = await ai.interactions.create({
      model: "gemini-helium",
      system_instruction: SYSTEM_INSTRUCTION,
      input: [
        {
          type: "image",
          mime_type: detectedMime,
          data: buffer.toString("base64")
        },
        {
          type: "text",
          text: "Les kun synlig merke, modell, variant, disiplin, skitype, lengde og eksplisitt trykt sesong fra bildet. Sett alt som ikke er tydelig synlig til null. Gjett aldri spenn, vekt, år eller tekniske verdier."
        }
      ],
      generation_config: { thinking_level: "low" },
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: SKI_PHOTO_SCHEMA
      },
      store: false
    });

    const rawOutput = typeof interaction?.output_text === "string" ? interaction.output_text : "";
    if (!rawOutput) {
      return NextResponse.json(
        { error: "Klarte ikke å tolke svaret fra bildeanalysen. Fyll inn manuelt eller prøv et tydeligere bilde." },
        { status: 502 }
      );
    }

    let parsed;
    try {
      parsed = JSON.parse(rawOutput);
    } catch {
      return NextResponse.json(
        { error: "Ugyldig struktur i svaret fra bildeanalysen. Fyll inn manuelt." },
        { status: 502 }
      );
    }

    // 6. Streng sanitering – ukjent forblir tomt/null, ingen tekniske antakelser
    const fields = sanitizeSkiPhotoAnalysis(parsed);

    return NextResponse.json({
      ok: true,
      fields
    });
  } catch {
    // Logg aldri bildeinnhold eller sensitiv kontekst
    return NextResponse.json(
      { error: "Bildeanalyse feilet. Prøv igjen senere, eller fyll inn manuelt og bruk bildet uten AI." },
      { status: 500 }
    );
  }
}

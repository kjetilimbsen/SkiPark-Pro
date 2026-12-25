import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { GoogleGenAI } from "@google/genai";
import {
  MAX_RECEIPT_BYTES,
  ALLOWED_RECEIPT_MIME_TYPES,
  detectReceiptMimeFromBytes,
  normalizeBoundingBox,
  sanitizeParsedReceiptItems
} from "../../../../lib/purchaseHistory";

export const maxDuration = 45;
export const runtime = "nodejs";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const RECEIPT_PARSE_SCHEMA = {
  type: "object",
  properties: {
    purchaseDate: { type: ["string", "null"] },
    purchaseStore: { type: ["string", "null"] },
    purchasePrice: { type: ["number", "null"] },
    season: { type: ["string", "null"] },
    confidence: { type: "number" },
    uncertain: { type: "boolean" },
    sensitiveBoxes: {
      type: "array",
      items: {
        type: "object",
        properties: {
          ymin: { type: "number" },
          xmin: { type: "number" },
          ymax: { type: "number" },
          xmax: { type: "number" },
          label: { type: "string" }
        },
        required: ["ymin", "xmin", "ymax", "xmax", "label"]
      }
    },
    priceBoxes: {
      type: "array",
      items: {
        type: "object",
        properties: {
          ymin: { type: "number" },
          xmin: { type: "number" },
          ymax: { type: "number" },
          xmax: { type: "number" },
          label: { type: "string" }
        },
        required: ["ymin", "xmin", "ymax", "xmax", "label"]
      }
    },
    items: {
      type: "array",
      items: {
        type: "object",
        properties: {
          label: { type: "string" },
          brand: { type: ["string", "null"] },
          model: { type: ["string", "null"] },
          lengthCm: { type: ["number", "null"] },
          discipline: { type: ["string", "null"] },
          style: { type: ["string", "null"] },
          purchasePrice: { type: ["number", "null"] },
          season: { type: ["string", "null"] }
        },
        required: ["label", "brand", "model", "lengthCm", "discipline", "style", "purchasePrice", "season"]
      }
    }
  },
  required: [
    "purchaseDate",
    "purchaseStore",
    "purchasePrice",
    "season",
    "confidence",
    "uncertain",
    "sensitiveBoxes",
    "priceBoxes",
    "items"
  ]
};

const SYSTEM_INSTRUCTION = [
  "Du leser en norsk eller nordisk kvittering for kjøp av ski.",
  "Returner KUN gyldig JSON etter angitt skjema.",
  "Regler for felter:",
  "- purchaseDate: kjøpsdato i format ÅÅÅÅ-MM-DD dersom tydelig lesbar, ellers null.",
  "- purchaseStore: kort butikknavn/kjede dersom tydelig lesbar, ellers null.",
  "- purchasePrice: numerisk beløp i NOK for totalsum kun hvis kvitteringen gjelder ett skipar, ellers null (bruk items[].purchasePrice per varelinje).",
  "- season: sett KUN verdi hvis sesong eller årsmodell er EKSPLISITT trykt på kvitteringen (f.eks. '2024/25', '24/25', '2023'). GJETT ALDRI sesong ut fra kjøpsdato! Hvis ikke eksplisitt trykt, returner null.",
  "- items: list opp HVERT skipar på kvitteringen som eget objekt (ikke ta med staver, sko, klær, voks eller binding alene). For hvert skipar:",
  "  - label: kort varetekst slik den står på kvitteringen.",
  "  - brand: skimerke dersom dokumentert, ellers null.",
  "  - model: skimodell dersom dokumentert, ellers null.",
  "  - lengthCm: skilengde i cm dersom tydelig trykt (tall 50–250), ellers null.",
  "  - discipline: 'langrenn', 'alpint' eller 'topptur' KUN hvis tydelig dokumentert av varetekst/modellnavn, ellers null.",
  "  - style: for langrenn kun 'Klassisk', 'Skate' eller 'Felleski' hvis tydelig trykt, ellers null.",
  "  - purchasePrice: linjepris i NOK for dette skiparet hvis synlig, ellers null.",
  "  - season: KUN hvis sesong/årsmodell står eksplisitt trykt på varelinjen, ellers null. GJETT ALDRI.",
  "Regler for sladding (koordinater 0..1000 som ymin, xmin, ymax, xmax):",
  "- sensitiveBoxes: marker ALT av persondata (navn, adresse, telefon, e-post, signatur, kundenummer, medlemsnummer/bonus), betalingsdata (kortnummer/siste 4, Vipps/Klarna, autorisasjonskode, terminal-ID, bankreferanse), strekkoder, QR-koder, kvitterings-/ordre-/fakturanummer, ekspeditørnavn, samt ALLE ANDRE varelinjer som ikke er selve skiparet.",
  "- priceBoxes: marker alle prisfelt, delsum, MVA og totalsum for valgfri skjuling av pris.",
  "- Sett uncertain = true og lav confidence (0..1) hvis kvaliteten er dårlig, tekst er utydelig, dokumentet har flere sider/varer, eller du er det minste usikker på om alt sensitivt er markert."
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
      error: "Du må være innlogget med Supabase-konto for automatisk kvitteringslesing."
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

    // 2. Sjekk at Gemini-nøkkel er satt på serveren
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      return NextResponse.json(
        { error: "Kvitteringslesing er ikke aktivert ennå (mangler GEMINI_API_KEY på serveren)." },
        { status: 503 }
      );
    }

    // 3. Les og valider filinnhold (størrelsesgrense + MIME + magiske bytes)
    const contentType = (req.headers.get("content-type") || "").toLowerCase();
    let buffer = null;
    let declaredMime = "";

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const file = formData.get("file");
      if (!file || typeof file.arrayBuffer !== "function") {
        return NextResponse.json({ error: "Ingen kvitteringsfil mottatt." }, { status: 400 });
      }
      if (file.size > MAX_RECEIPT_BYTES) {
        return NextResponse.json(
          { error: "Filen er for stor (maks 8 MB)." },
          { status: 413 }
        );
      }
      declaredMime = String(file.type || "").trim().toLowerCase();
      buffer = Buffer.from(await file.arrayBuffer());
    } else if (contentType.includes("application/json")) {
      const contentLength = Number(req.headers.get("content-length") || "0");
      if (contentLength > Math.ceil(MAX_RECEIPT_BYTES * 1.4) + 8192) {
        return NextResponse.json(
          { error: "Forespørselen er for stor (maks 8 MB fil)." },
          { status: 413 }
        );
      }
      const body = await req.json();
      const base64 = typeof body?.dataBase64 === "string" ? body.dataBase64.trim() : "";
      declaredMime = String(body?.mimeType || "").trim().toLowerCase();
      if (!base64) {
        return NextResponse.json({ error: "Ingen kvitteringsdata mottatt." }, { status: 400 });
      }
      buffer = Buffer.from(base64, "base64");
    } else {
      return NextResponse.json(
        { error: "Ugyldig forespørselsformat. Send fil som multipart eller JSON." },
        { status: 400 }
      );
    }

    if (!buffer || buffer.length === 0) {
      return NextResponse.json({ error: "Filen er tom." }, { status: 400 });
    }
    if (buffer.length > MAX_RECEIPT_BYTES) {
      return NextResponse.json({ error: "Filen er for stor (maks 8 MB)." }, { status: 413 });
    }

    const detectedMime = detectReceiptMimeFromBytes(buffer);
    if (!detectedMime || !ALLOWED_RECEIPT_MIME_TYPES.includes(detectedMime)) {
      return NextResponse.json(
        { error: "Ugyldig eller ikke-støttet filtype. Bruk JPEG, PNG, WebP eller PDF." },
        { status: 400 }
      );
    }
    if (declaredMime && declaredMime !== detectedMime) {
      return NextResponse.json(
        { error: "Filens faktiske innhold stemmer ikke med angitt filtype." },
        { status: 400 }
      );
    }

    // 4. Kall server-side Gemini Interactions API (store: false, INGEN logging av innhold)
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { "User-Agent": "aistudio-build" } }
    });

    const base64Data = buffer.toString("base64");
    const mediaBlock =
      detectedMime === "application/pdf"
        ? { type: "document", mime_type: "application/pdf", data: base64Data }
        : { type: "image", mime_type: detectedMime, data: base64Data };

    const interaction = await ai.interactions.create({
      model: "gemini-helium",
      system_instruction: SYSTEM_INSTRUCTION,
      input: [
        mediaBlock,
        {
          type: "text",
          text: "Analyser kvitteringen og returner feltene samt koordinater for sladding. Sett season til null hvis sesong/årsmodell ikke står eksplisitt trykt."
        }
      ],
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: RECEIPT_PARSE_SCHEMA
      },
      store: false
    });

    const rawOutput = typeof interaction?.output_text === "string" ? interaction.output_text : "";
    if (!rawOutput) {
      return NextResponse.json(
        { error: "Klarte ikke å tolke svaret fra kvitteringslesingen." },
        { status: 502 }
      );
    }

    let parsed;
    try {
      parsed = JSON.parse(rawOutput);
    } catch {
      return NextResponse.json(
        { error: "Ugyldig struktur i svaret fra kvitteringslesingen." },
        { status: 502 }
      );
    }

    // 5. Saniter og normaliser resultatet strengt før retur
    const rawDate = typeof parsed?.purchaseDate === "string" ? parsed.purchaseDate.trim() : "";
    const purchaseDate = ISO_DATE_RE.test(rawDate) ? rawDate : "";
    const purchaseStore =
      typeof parsed?.purchaseStore === "string" ? parsed.purchaseStore.trim().slice(0, 120) : "";
    const rawPrice =
      typeof parsed?.purchasePrice === "number" && Number.isFinite(parsed.purchasePrice) && parsed.purchasePrice >= 0 && parsed.purchasePrice <= 1000000
        ? Math.round(parsed.purchasePrice * 100) / 100
        : null;
    // Aldri gjett sesong: aksepter kun kort streng direkte fra dokumentet
    const season =
      typeof parsed?.season === "string" ? parsed.season.trim().slice(0, 40) : "";

    const rawConf = Number(parsed?.confidence);
    const confidence = Number.isFinite(rawConf) ? Math.max(0, Math.min(1, rawConf)) : 0;

    const sensitiveBoxes = (Array.isArray(parsed?.sensitiveBoxes) ? parsed.sensitiveBoxes : [])
      .map(normalizeBoundingBox)
      .filter(Boolean)
      .slice(0, 80);

    const priceBoxes = (Array.isArray(parsed?.priceBoxes) ? parsed.priceBoxes : [])
      .map(normalizeBoundingBox)
      .filter(Boolean)
      .slice(0, 40);

    const items = sanitizeParsedReceiptItems(parsed?.items);

    const isPdf = detectedMime === "application/pdf";
    // Ved PDF, lav sikkerhet eller eksplisitt usikkerhet skal klienten skjule alt som standard
    const uncertain = Boolean(parsed?.uncertain) || isPdf || confidence < 0.75;

    return NextResponse.json({
      ok: true,
      fields: {
        purchaseDate,
        purchaseStore,
        purchasePrice: rawPrice,
        season
      },
      items,
      sensitiveBoxes,
      priceBoxes,
      confidence,
      uncertain,
      isPdf
    });
  } catch {
    // Logg aldri kvitteringsinnhold eller sensitiv kontekst
    return NextResponse.json(
      { error: "Automatisk kvitteringslesing feilet. Prøv igjen senere eller fyll inn manuelt." },
      { status: 500 }
    );
  }
}

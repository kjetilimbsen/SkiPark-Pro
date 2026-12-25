'use client';

import { useState, useRef, useEffect, useMemo } from 'react';
import {
  SKI_PHOTOS_BUCKET,
  MAX_PHOTO_STORED_BYTES,
  ALLOWED_PHOTO_MIME_TYPES,
  buildSkiPhotoStoragePath,
  compressImageWithoutExif
} from '../lib/betaFeatures';
import { makeUuid } from '../lib/supabaseSync';
import {
  ALLOWED_SKI_PHOTO_DISCIPLINES,
  ALLOWED_XC_SKI_TYPES,
  sanitizeSkiPhotoAnalysis,
  hasAnySkiPhotoField,
  matchSkiPhotoToCatalog,
  buildConfirmedSkiPhotoPatch
} from '../lib/skiPhotoAnalyze';
import { runLocalSkiLabelOcr } from '../lib/localSkiOcr';
import { BetaBadge } from './BetaWidgets';
import {
  Camera,
  ImagePlus,
  RefreshCw,
  Check,
  X,
  Lock,
  AlertTriangle,
  Info,
  Search,
  Trash2,
  SkiIcon,
  ShieldCheck
} from './Icons';

const DISCIPLINE_LABELS = {
  langrenn: 'Langrenn',
  alpint: 'Alpint',
  topptur: 'Topptur'
};

const inputStyle = {
  width: '100%',
  minHeight: '44px',
  border: '1px solid #cbd5e1',
  padding: '9px 11px',
  borderRadius: '10px',
  boxSizing: 'border-box',
  fontSize: '14px',
  background: '#ffffff',
  color: '#0c2941'
};

const labelStyle = {
  fontSize: '12px',
  fontWeight: '700',
  color: '#0c2941'
};

const CLIENT_ANALYZE_TIMEOUT_MS = 55000;

// Valgfritt kall mot separat API-rute /api/ski-photo/analyze (kun etter eksplisitt Gemini-valg)
export async function analyzeSkiPhotoWithGemini({ supabase, file, signal: externalSignal }) {
  if (!supabase) {
    throw new Error('Logg inn med en konto for å bruke Google Gemini-utfylling.');
  }
  if (!file) {
    throw new Error('Velg eller ta et bilde først.');
  }
  const mime = String(file.type || '').toLowerCase();
  if (!ALLOWED_PHOTO_MIME_TYPES.includes(mime)) {
    throw new Error('Ugyldig bildeformat. Velg JPEG, PNG eller WebP.');
  }
  if (file.size <= 0 || file.size > MAX_PHOTO_STORED_BYTES) {
    throw new Error('Bildet er for stort etter komprimering (maks 5 MB).');
  }
  const { data: sessionData, error: sessionErr } = await supabase.auth.getSession();
  const accessToken = sessionData?.session?.access_token;
  if (sessionErr || !accessToken) {
    throw new Error('Fant ingen gyldig innloggingssesjon. Logg inn på nytt.');
  }

  const fd = new FormData();
  fd.append('file', file);

  const controller = new AbortController();
  let timedOut = false;
  const timeoutTimer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, CLIENT_ANALYZE_TIMEOUT_MS);

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      clearTimeout(timeoutTimer);
      throw new Error('Gemini-analysen ble avbrutt. Bildet ligger fortsatt klart.');
    }
    externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }

  let res;
  try {
    res = await fetch('/api/ski-photo/analyze', {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
      body: fd,
      signal: controller.signal
    });
  } catch (err) {
    if (timedOut || err?.name === 'AbortError') {
      throw new Error('Gemini-analysen tok for lang tid (tidsavbrudd). Lokale treff og bildet er beholdt.');
    }
    throw new Error('Nettverksfeil: klarte ikke å kontakte serveren. Sjekk tilkoblingen og prøv igjen.');
  } finally {
    clearTimeout(timeoutTimer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }

  const contentType = String(res.headers.get('content-type') || '').toLowerCase();
  const rawText = await res.text().catch(() => '');
  let payload = null;
  if (contentType.includes('application/json') || rawText.trim().startsWith('{')) {
    try {
      payload = rawText ? JSON.parse(rawText) : null;
    } catch {
      payload = null;
    }
  }

  if (!payload || typeof payload !== 'object') {
    if (res.status === 504 || res.status === 408) {
      throw new Error('Gemini-analysen tok for lang tid (timeout). Lokale treff og bildet er beholdt.');
    }
    if (res.status === 429) {
      throw new Error('For mange forespørsler eller kvote nådd. Vent litt og prøv på nytt.');
    }
    throw new Error('Serveren returnerte et uleselig svar (ikke gyldig JSON). Bildet er beholdt.');
  }

  if (!res.ok || !payload?.ok) {
    if (res.status === 504 || res.status === 408 || payload?.code === 'timeout') {
      throw new Error(payload?.error || 'Gemini-analysen tok for lang tid (timeout).');
    }
    if (res.status === 429 || payload?.code === 'quota') {
      throw new Error(payload?.error || 'Kvote- eller hastighetsgrense nådd. Vent litt og prøv igjen.');
    }
    if (payload?.code === 'invalid_json') {
      throw new Error(payload?.error || 'Uleselig svar fra Gemini (ikke gyldig JSON).');
    }
    if (payload?.code === 'network') {
      throw new Error(payload?.error || 'Nettverksfeil mot Gemini.');
    }
    throw new Error(payload?.error || 'Gemini-analyse feilet. Lokale treff og bildet er beholdt.');
  }

  return sanitizeSkiPhotoAnalysis(payload.fields);
}

// Gjenbrukbar privat opplasting av første bilde som hovedbilde (etter vellykket skylagring)
export async function uploadPrivatePrimarySkiPhoto({ supabase, user, skiId, pendingPhoto }) {
  if (!supabase || !user?.id || !skiId || !pendingPhoto?.file) {
    throw new Error('Mangler innlogging, skipar-ID eller bilde for privat lagring.');
  }
  const mime = String(pendingPhoto.mimeType || pendingPhoto.file.type || 'image/jpeg').toLowerCase();
  if (!ALLOWED_PHOTO_MIME_TYPES.includes(mime)) {
    throw new Error('Ugyldig bildeformat. Velg JPEG, PNG eller WebP.');
  }
  const sizeBytes = typeof pendingPhoto.sizeBytes === 'number' && pendingPhoto.sizeBytes > 0
    ? pendingPhoto.sizeBytes
    : pendingPhoto.file.size;
  if (!sizeBytes || sizeBytes > MAX_PHOTO_STORED_BYTES) {
    throw new Error('Bildet er tomt eller for stort (maks 5 MB).');
  }

  const photoId = makeUuid();
  const storagePath = buildSkiPhotoStoragePath(user.id, skiId, mime, photoId);

  const { error: uploadErr } = await supabase.storage
    .from(SKI_PHOTOS_BUCKET)
    .upload(storagePath, pendingPhoto.file, {
      contentType: mime,
      upsert: false,
      cacheControl: '0'
    });

  if (uploadErr) {
    const msg = String(uploadErr.message || '');
    if (/bucket/i.test(msg) || /not found/i.test(msg)) {
      throw new Error('Privat bildebøtte «ski-photos» er ikke opprettet i Supabase ennå. Kjør migrasjonen 20261225_ski_beta.sql først.');
    }
    throw new Error('Kunne ikke laste opp hovedbildet: ' + msg);
  }

  return {
    id: photoId,
    path: storagePath,
    mimeType: mime,
    fileName: pendingPhoto.fileName || 'skibilde.jpg',
    sizeBytes,
    uploadedAt: new Date().toISOString(),
    isPrimary: true
  };
}

function emptyDraft(currentDiscipline) {
  return {
    brand: '',
    model: '',
    variant: '',
    grind: '',
    discipline: ALLOWED_SKI_PHOTO_DISCIPLINES.includes(currentDiscipline) ? currentDiscipline : '',
    skiType: '',
    lengthCm: '',
    season: ''
  };
}

function initialFlagsFromDraft(draft) {
  return {
    brand: Boolean(draft.brand),
    model: Boolean(draft.model),
    variant: Boolean(draft.variant),
    grind: Boolean(draft.grind),
    discipline: Boolean(draft.discipline),
    skiType: Boolean(draft.skiType),
    lengthCm: draft.lengthCm !== '' && draft.lengthCm !== null && draft.lengthCm !== undefined,
    season: Boolean(draft.season)
  };
}

export default function SkiPhotoRegisterPanel({
  isCloudMode,
  supabase,
  user,
  currentDiscipline,
  pendingSkiPhoto,
  onPendingSkiPhotoChange,
  ensureSkisCatalogLoaded,
  onApplyFields,
  onUsePhotoOnly,
  onCancel
}) {
  const cameraInputRef = useRef(null);
  const galleryInputRef = useRef(null);
  const activeAbortRef = useRef(null);

  const [preparing, setPreparing] = useState(false);
  const [ocrBusy, setOcrBusy] = useState(false);
  const [ocrStage, setOcrStage] = useState('');
  const [geminiBusy, setGeminiBusy] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');
  const [geminiErrorMsg, setGeminiErrorMsg] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [analysisDone, setAnalysisDone] = useState(false);
  const [analysisSource, setAnalysisSource] = useState(''); // 'local' | 'local+gemini' | 'gemini'
  const [analysisMeta, setAnalysisMeta] = useState({
    confidence: 0,
    uncertain: false,
    foundAny: false,
    rotationsTried: 0,
    timedOut: false
  });
  const [rawOcrText, setRawOcrText] = useState('');
  const [draft, setDraft] = useState(() => emptyDraft(currentDiscipline));
  const [selectedFlags, setSelectedFlags] = useState(() => initialFlagsFromDraft(emptyDraft(currentDiscipline)));
  const [useAsPrimary, setUseAsPrimary] = useState(Boolean(pendingSkiPhoto?.useAsPrimary ?? isCloudMode));
  const [catalogList, setCatalogList] = useState([]);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [selectedCatalogId, setSelectedCatalogId] = useState(null);

  const canUseCloud = Boolean(isCloudMode && supabase && user?.id);
  const isBusy = ocrBusy || geminiBusy;

  useEffect(() => {
    if (!isBusy) {
      setElapsedSec(0);
      return;
    }
    const start = Date.now();
    const timer = setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - start) / 1000));
    }, 1000);
    return () => clearInterval(timer);
  }, [isBusy]);

  useEffect(() => {
    return () => {
      if (activeAbortRef.current) {
        activeAbortRef.current.abort();
        activeAbortRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!pendingSkiPhoto) {
      setUseAsPrimary(canUseCloud);
    } else if (typeof pendingSkiPhoto.useAsPrimary === 'boolean') {
      setUseAsPrimary(pendingSkiPhoto.useAsPrimary);
    }
  }, [pendingSkiPhoto?.fileName, pendingSkiPhoto?.sizeBytes, canUseCloud]);

  useEffect(() => {
    if (!analysisDone || !ensureSkisCatalogLoaded) return;
    if (draft.discipline === 'alpint' || draft.discipline === 'topptur') {
      setCatalogList([]);
      return;
    }
    let active = true;
    setCatalogLoading(true);
    ensureSkisCatalogLoaded()
      .then((list) => {
        if (active && Array.isArray(list)) setCatalogList(list);
      })
      .catch(() => {
        if (active) setCatalogList([]);
      })
      .finally(() => {
        if (active) setCatalogLoading(false);
      });
    return () => { active = false; };
  }, [analysisDone, draft.discipline, ensureSkisCatalogLoaded]);

  const catalogMatches = useMemo(() => {
    if (!analysisDone || catalogList.length === 0) return [];
    return matchSkiPhotoToCatalog(
      {
        brand: draft.brand,
        model: draft.model,
        variant: draft.variant,
        discipline: draft.discipline,
        skiType: draft.skiType,
        lengthCm: draft.lengthCm === '' ? null : Number(draft.lengthCm)
      },
      catalogList,
      3
    );
  }, [analysisDone, catalogList, draft.brand, draft.model, draft.variant, draft.discipline, draft.skiType, draft.lengthCm]);

  useEffect(() => {
    if (selectedCatalogId && !catalogMatches.some((m) => m.ski.id === selectedCatalogId)) {
      setSelectedCatalogId(null);
    }
  }, [catalogMatches, selectedCatalogId]);

  const selectedCatalogEntry = useMemo(
    () => catalogMatches.find((m) => m.ski.id === selectedCatalogId) || null,
    [catalogMatches, selectedCatalogId]
  );

  const resetAnalysisState = () => {
    if (activeAbortRef.current) {
      activeAbortRef.current.abort();
      activeAbortRef.current = null;
    }
    setErrorMsg('');
    setGeminiErrorMsg('');
    setStatusMsg('');
    setOcrStage('');
    setAnalysisDone(false);
    setAnalysisSource('');
    setRawOcrText('');
    setAnalysisMeta({ confidence: 0, uncertain: false, foundAny: false, rotationsTried: 0, timedOut: false });
    const nextDraft = emptyDraft('');
    setDraft(nextDraft);
    setSelectedFlags(initialFlagsFromDraft(nextDraft));
    setSelectedCatalogId(null);
  };

  const handleAbortActive = () => {
    if (activeAbortRef.current) {
      activeAbortRef.current.abort();
      activeAbortRef.current = null;
    }
  };

  const handlePickFile = async (e) => {
    const file = e.target.files?.[0];
    if (e.target) e.target.value = '';
    if (!file) return;

    resetAnalysisState();
    setPreparing(true);
    try {
      const compressed = await compressImageWithoutExif(file, { maxDimension: 1600, quality: 0.82 });
      const objectUrl = URL.createObjectURL(compressed.file);
      onPendingSkiPhotoChange({
        file: compressed.file,
        mimeType: compressed.mimeType,
        fileName: compressed.fileName,
        sizeBytes: compressed.sizeBytes,
        objectUrl,
        useAsPrimary: canUseCloud ? useAsPrimary : false
      });
      setStatusMsg('Bildet er komprimert lokalt uten EXIF/posisjonsdata. Ingen ting er sendt eller lagret.');
    } catch (err) {
      setErrorMsg(err?.message || 'Kunne ikke bruke bildet.');
    } finally {
      setPreparing(false);
    }
  };

  const handleRemovePhoto = () => {
    resetAnalysisState();
    onPendingSkiPhotoChange(null);
  };

  const handleToggleUseAsPrimary = (checked) => {
    const nextVal = Boolean(checked && canUseCloud);
    setUseAsPrimary(nextVal);
    if (pendingSkiPhoto) {
      onPendingSkiPhotoChange({ ...pendingSkiPhoto, useAsPrimary: nextVal });
    }
  };

  // Førstevalg: lokal tekstlesing i nettleseren (ingen opplasting, fungerer også i demo/offline)
  const handleRunLocalOcr = async () => {
    if (!pendingSkiPhoto?.file || isBusy) return;
    handleAbortActive();
    const ctrl = new AbortController();
    activeAbortRef.current = ctrl;

    setErrorMsg('');
    setGeminiErrorMsg('');
    setStatusMsg('');
    setOcrStage('Laster lokal tekstleser...');
    setOcrBusy(true);
    try {
      const result = await runLocalSkiLabelOcr(pendingSkiPhoto.file, {
        signal: ctrl.signal,
        timeoutMs: 28000,
        onProgress: (p) => {
          if (p?.stage) setOcrStage(p.stage);
        }
      });

      const nextDraft = {
        brand: result.brand || '',
        model: result.model || '',
        variant: result.variant || '',
        grind: result.grind || '',
        discipline: result.discipline || '',
        skiType: result.skiType || '',
        lengthCm: result.lengthCm !== null && result.lengthCm !== undefined ? String(result.lengthCm) : '',
        season: result.season || ''
      };
      setDraft(nextDraft);
      setSelectedFlags(initialFlagsFromDraft(nextDraft));
      setSelectedCatalogId(null);
      setRawOcrText(result.rawText || '');
      setAnalysisSource('local');
      setAnalysisMeta({
        confidence: result.confidence,
        uncertain: result.uncertain,
        foundAny: result.foundAny,
        rotationsTried: result.rotationsTried || 1,
        timedOut: Boolean(result.timedOut)
      });
      setAnalysisDone(true);
    } catch (err) {
      setErrorMsg(err?.message || 'Lokal tekstlesing feilet. Du kan prøve på nytt, bruke Gemini valgfritt eller fylle inn manuelt.');
    } finally {
      if (activeAbortRef.current === ctrl) activeAbortRef.current = null;
      setOcrBusy(false);
      setOcrStage('');
    }
  };

  // Valgfri Gemini-utfylling (kun etter eget aktivt valg, bevarer lokale treff)
  const handleRunOptionalGemini = async () => {
    if (!pendingSkiPhoto?.file || isBusy) return;
    if (!canUseCloud) {
      setGeminiErrorMsg('Logg inn med en konto for å bruke valgfri Gemini-utfylling. Lokal lesing virker uten innlogging.');
      return;
    }

    handleAbortActive();
    const ctrl = new AbortController();
    activeAbortRef.current = ctrl;

    setGeminiErrorMsg('');
    setErrorMsg('');
    setGeminiBusy(true);
    try {
      const result = await analyzeSkiPhotoWithGemini({
        supabase,
        file: pendingSkiPhoto.file,
        signal: ctrl.signal
      });

      const hadLocal = analysisDone && (analysisSource === 'local' || analysisSource === 'local+gemini');
      const nextDraft = hadLocal
        ? {
            brand: draft.brand || result.brand || '',
            model: draft.model || result.model || '',
            variant: draft.variant || result.variant || '',
            grind: draft.grind || result.grind || '',
            discipline: draft.discipline || result.discipline || '',
            skiType: draft.skiType || result.skiType || '',
            lengthCm: draft.lengthCm !== '' ? draft.lengthCm : (result.lengthCm !== null && result.lengthCm !== undefined ? String(result.lengthCm) : ''),
            season: draft.season || result.season || ''
          }
        : {
            brand: result.brand || '',
            model: result.model || '',
            variant: result.variant || '',
            grind: result.grind || '',
            discipline: result.discipline || '',
            skiType: result.skiType || '',
            lengthCm: result.lengthCm !== null && result.lengthCm !== undefined ? String(result.lengthCm) : '',
            season: result.season || ''
          };

      const foundAny = hasAnySkiPhotoField(nextDraft);
      setDraft(nextDraft);
      setSelectedFlags(initialFlagsFromDraft(nextDraft));
      setSelectedCatalogId(null);
      setAnalysisSource(hadLocal ? 'local+gemini' : 'gemini');
      setAnalysisMeta({
        confidence: Math.max(analysisMeta.confidence || 0, result.confidence || 0),
        uncertain: Boolean(result.uncertain) || !nextDraft.model,
        foundAny,
        rotationsTried: analysisMeta.rotationsTried || 0,
        timedOut: false
      });
      setAnalysisDone(true);
    } catch (err) {
      setGeminiErrorMsg(err?.message || 'Valgfri Gemini-utfylling feilet. Lokale treff og bildet er beholdt.');
    } finally {
      if (activeAbortRef.current === ctrl) activeAbortRef.current = null;
      setGeminiBusy(false);
    }
  };

  const updateDraftField = (key, value) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
    const hasVal = value !== '' && value !== null && value !== undefined;
    setSelectedFlags((prev) => ({ ...prev, [key]: hasVal }));
  };

  const toggleFlag = (key) => {
    setSelectedFlags((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleApply = () => {
    const patch = buildConfirmedSkiPhotoPatch(draft, selectedFlags, selectedCatalogEntry);
    if (pendingSkiPhoto) {
      onPendingSkiPhotoChange({ ...pendingSkiPhoto, useAsPrimary: canUseCloud ? useAsPrimary : false });
    }
    onApplyFields(patch, { keepPhoto: Boolean(canUseCloud && useAsPrimary && pendingSkiPhoto) });
  };

  const handleManualWithOptionalPhoto = () => {
    handleAbortActive();
    if (pendingSkiPhoto && canUseCloud && useAsPrimary) {
      onPendingSkiPhotoChange({ ...pendingSkiPhoto, useAsPrimary: true });
      onUsePhotoOnly(true);
    } else {
      onPendingSkiPhotoChange(null);
      onUsePhotoOnly(false);
    }
  };

  const anySelected = Object.keys(selectedFlags).some((k) => {
    if (!selectedFlags[k]) return false;
    const v = draft[k];
    return v !== '' && v !== null && v !== undefined;
  });

  return (
    <section
      aria-label="Ta bilde av skiene"
      style={{
        background: '#f8fafc',
        border: '1.5px solid #0284c7',
        borderRadius: '14px',
        padding: '14px',
        marginBottom: '14px',
        display: 'flex',
        flexDirection: 'column',
        gap: '12px'
      }}
    >
      {/* Topplinje */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <Camera size={18} color="#0284c7" />
          <h3 style={{ margin: 0, fontSize: '15px', fontWeight: '800', color: '#0c2941' }}>
            Ta bilde av skiene
          </h3>
          <BetaBadge />
        </div>
        <button
          type="button"
          onClick={() => { handleAbortActive(); onCancel(); }}
          aria-label="Lukk bildeanalyse"
          style={{
            minWidth: '44px',
            minHeight: '44px',
            background: '#ffffff',
            border: '1px solid #cbd5e1',
            borderRadius: '10px',
            color: '#334155',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer'
          }}
        >
          <X size={16} />
        </button>
      </div>

      {/* Kort fototips */}
      <div style={{ background: '#f0f9ff', border: '1px solid #bae6fd', borderRadius: '10px', padding: '9px 11px', fontSize: '12px', color: '#0c2941', lineHeight: 1.45, display: 'flex', alignItems: 'flex-start', gap: '7px' }}>
        <Info size={15} color="#0284c7" style={{ flexShrink: 0, marginTop: '1px' }} />
        <span>
          <strong>Fototips:</strong> Ta bilde nært etiketten eller skiteksten i godt lys slik at merke, føre, slipkode og lengde (cm) er tydelig lesbare.
        </span>
      </div>

      {/* Skjulte filvelgere */}
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        capture="environment"
        style={{ display: 'none' }}
        onChange={handlePickFile}
      />
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        style={{ display: 'none' }}
        onChange={handlePickFile}
      />

      {/* Steg 1: Velg/ta bilde */}
      {!pendingSkiPhoto ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              disabled={preparing}
              onClick={() => cameraInputRef.current?.click()}
              style={{
                flex: '1 1 150px',
                minHeight: '46px',
                background: '#0c2941',
                color: '#ffffff',
                border: 'none',
                borderRadius: '11px',
                padding: '10px 14px',
                fontSize: '13px',
                fontWeight: '700',
                cursor: preparing ? 'wait' : 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '7px'
              }}
            >
              <Camera size={16} color="#5eead4" />
              <span>{preparing ? 'Klargjør...' : 'Ta bilde'}</span>
            </button>
            <button
              type="button"
              disabled={preparing}
              onClick={() => galleryInputRef.current?.click()}
              style={{
                flex: '1 1 150px',
                minHeight: '46px',
                background: '#ffffff',
                color: '#0c2941',
                border: '1px solid #cbd5e1',
                borderRadius: '11px',
                padding: '10px 14px',
                fontSize: '13px',
                fontWeight: '700',
                cursor: preparing ? 'wait' : 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '7px'
              }}
            >
              <ImagePlus size={16} color="#0284c7" />
              <span>Velg fra galleri</span>
            </button>
          </div>
          <div style={{ fontSize: '11px', color: '#475569', display: 'flex', alignItems: 'center', gap: '5px', lineHeight: 1.4 }}>
            <ShieldCheck size={14} color="#0d9488" style={{ flexShrink: 0 }} />
            <span>
              Tekstlesing skjer lokalt i nettleseren din uten opplasting til sky eller CDN.
            </span>
          </div>
        </div>
      ) : (
        /* Steg 2: Forhåndsvisning + lokal OCR først */
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div style={{ background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '12px', padding: '10px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
              <img
                src={pendingSkiPhoto.objectUrl}
                alt="Forhåndsvisning av bilde av skiene"
                style={{ width: '92px', height: '92px', objectFit: 'cover', borderRadius: '10px', border: '1px solid #e2e8f0', flexShrink: 0 }}
              />
              <div style={{ flex: '1 1 160px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <div style={{ fontSize: '13px', fontWeight: '700', color: '#0c2941', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {pendingSkiPhoto.fileName}
                </div>
                <div style={{ fontSize: '11px', color: '#0f766e', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <Check size={13} />
                  <span>Komprimert uten EXIF ({Math.max(1, Math.round((pendingSkiPhoto.sizeBytes || 0) / 1024))} KB)</span>
                </div>
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    disabled={isBusy || preparing}
                    onClick={() => galleryInputRef.current?.click()}
                    style={{ minHeight: '44px', background: '#f1f5f9', color: '#0c2941', border: '1px solid #cbd5e1', borderRadius: '9px', padding: '6px 10px', fontSize: '12px', fontWeight: '700', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                  >
                    <ImagePlus size={14} />
                    <span>Bytt bilde</span>
                  </button>
                  <button
                    type="button"
                    disabled={isBusy || preparing}
                    onClick={() => cameraInputRef.current?.click()}
                    style={{ minHeight: '44px', background: '#f1f5f9', color: '#0c2941', border: '1px solid #cbd5e1', borderRadius: '9px', padding: '6px 10px', fontSize: '12px', fontWeight: '700', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                  >
                    <Camera size={14} />
                    <span>Ta nytt</span>
                  </button>
                  <button
                    type="button"
                    disabled={isBusy || preparing}
                    onClick={handleRemovePhoto}
                    aria-label="Fjern bilde"
                    style={{ minWidth: '44px', minHeight: '44px', background: '#ffffff', color: '#b91c1c', border: '1px solid #fecaca', borderRadius: '9px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            </div>

            {canUseCloud ? (
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', fontWeight: '700', color: '#0c2941', cursor: 'pointer', padding: '6px 8px', background: '#f0fdfa', borderRadius: '8px', border: '1px solid #ccfbf1' }}>
                <input
                  type="checkbox"
                  checked={useAsPrimary}
                  onChange={(e) => handleToggleUseAsPrimary(e.target.checked)}
                  style={{ width: '18px', height: '18px', accentColor: '#0d9488' }}
                />
                <span>Bruk bildet som privat hovedbilde etter at skiparet lagres</span>
              </label>
            ) : (
              <div style={{ fontSize: '11px', color: '#64748b', display: 'flex', alignItems: 'center', gap: '5px' }}>
                <Lock size={13} />
                <span>Lokal lesing virker uten innlogging. Privat lagring av bildet krever konto.</span>
              </div>
            )}
          </div>

          {!analysisDone && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div style={{ fontSize: '12px', color: '#0f172a', lineHeight: 1.45, background: '#f0fdfa', border: '1px solid #99f6e4', borderRadius: '10px', padding: '9px 11px', display: 'flex', alignItems: 'flex-start', gap: '7px' }}>
                <ShieldCheck size={15} color="#0d9488" style={{ flexShrink: 0, marginTop: '1px' }} />
                <span>
                  <strong>Privat lokal lesing:</strong> «Les tekst lokalt» analyserer bildet direkte i nettleseren din med automatisk rotasjon. Bildet sendes ikke til Google Gemini med mindre du selv velger det etterpå.
                </span>
              </div>

              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  disabled={isBusy || preparing}
                  onClick={handleRunLocalOcr}
                  style={{
                    flex: '1 1 190px',
                    minHeight: '46px',
                    background: '#0c2941',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '11px',
                    padding: '10px 14px',
                    fontSize: '14px',
                    fontWeight: '700',
                    cursor: isBusy ? 'wait' : 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '7px'
                  }}
                >
                  {ocrBusy ? <RefreshCw size={15} color="#5eead4" /> : <Search size={15} color="#5eead4" />}
                  <span>{ocrBusy ? `Leser lokalt... (${elapsedSec} s)` : 'Les tekst lokalt'}</span>
                </button>
                {ocrBusy ? (
                  <button
                    type="button"
                    onClick={handleAbortActive}
                    style={{
                      minHeight: '46px',
                      background: '#ffffff',
                      color: '#b91c1c',
                      border: '1px solid #fecaca',
                      borderRadius: '11px',
                      padding: '10px 14px',
                      fontSize: '13px',
                      fontWeight: '700',
                      cursor: 'pointer'
                    }}
                  >
                    Avbryt lesing
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={handleManualWithOptionalPhoto}
                    style={{
                      flex: '1 1 150px',
                      minHeight: '46px',
                      background: '#ffffff',
                      color: '#0c2941',
                      border: '1px solid #cbd5e1',
                      borderRadius: '11px',
                      padding: '10px 12px',
                      fontSize: '13px',
                      fontWeight: '700',
                      cursor: 'pointer'
                    }}
                  >
                    {canUseCloud && useAsPrimary ? 'Fyll manuelt med bildet' : 'Fyll manuelt'}
                  </button>
                )}
              </div>

              {ocrBusy && (
                <div style={{ fontSize: '12px', color: '#0f766e', background: '#f0fdfa', border: '1px solid #99f6e4', borderRadius: '9px', padding: '8px 10px', lineHeight: 1.4 }}>
                  {ocrStage || 'Leser tekst lokalt i nettleseren...'}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {statusMsg && !errorMsg && !analysisDone && !isBusy && (
        <div style={{ fontSize: '12px', color: '#0f766e', fontWeight: '600' }}>
          {statusMsg}
        </div>
      )}

      {errorMsg && (
        <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '10px', padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <div style={{ fontSize: '12px', color: '#991b1b', fontWeight: '700', display: 'flex', alignItems: 'flex-start', gap: '6px', lineHeight: 1.4 }}>
            <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: '1px' }} />
            <span>{errorMsg}</span>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {pendingSkiPhoto && (
              <button
                type="button"
                disabled={isBusy}
                onClick={handleRunLocalOcr}
                style={{ minHeight: '44px', background: '#0c2941', color: '#ffffff', border: 'none', borderRadius: '9px', padding: '6px 12px', fontSize: '12px', fontWeight: '700', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
              >
                <RefreshCw size={14} color="#5eead4" />
                <span>Prøv lokal lesing igjen</span>
              </button>
            )}
            {pendingSkiPhoto && canUseCloud && (
              <button
                type="button"
                disabled={isBusy}
                onClick={handleRunOptionalGemini}
                style={{ minHeight: '44px', background: '#f0f9ff', color: '#0c2941', border: '1px solid #0284c7', borderRadius: '9px', padding: '6px 12px', fontSize: '12px', fontWeight: '700', cursor: 'pointer' }}
              >
                {geminiBusy ? `Prøver Gemini... (${elapsedSec} s)` : 'Prøv Gemini (valgfritt)'}
              </button>
            )}
            <button
              type="button"
              onClick={handleManualWithOptionalPhoto}
              style={{ minHeight: '44px', background: '#ffffff', color: '#0c2941', border: '1px solid #cbd5e1', borderRadius: '9px', padding: '6px 12px', fontSize: '12px', fontWeight: '700', cursor: 'pointer' }}
            >
              Fyll manuelt
            </button>
          </div>
        </div>
      )}

      {/* Steg 3: Gjennomgang av lokale deltreff + redigerbar hjelpetekst + valgfri Gemini-utfylling */}
      {analysisDone && (
        <div style={{ background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '12px', padding: '12px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '11px', fontWeight: '800', color: analysisSource === 'local' ? '#0f766e' : '#0369a1', background: analysisSource === 'local' ? '#f0fdfa' : '#f0f9ff', border: `1px solid ${analysisSource === 'local' ? '#99f6e4' : '#bae6fd'}`, borderRadius: '6px', padding: '3px 7px' }}>
              {analysisSource === 'local'
                ? 'Lest lokalt i nettleseren (ikke lastet opp)'
                : analysisSource === 'local+gemini'
                  ? 'Lokal lesing + Gemini-utfylling'
                  : 'Lest med Google Gemini'}
            </span>
          </div>

          {(!analysisMeta.foundAny || analysisMeta.uncertain || analysisMeta.timedOut) && (
            <div style={{ background: '#fffbeb', border: '1px solid #fcd34d', borderRadius: '9px', padding: '9px 11px', fontSize: '12px', color: '#78350f', lineHeight: 1.4, display: 'flex', alignItems: 'flex-start', gap: '6px' }}>
              <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: '1px' }} />
              <span>
                {analysisMeta.timedOut
                  ? 'Lokal lesing nådde tidsgrensen uten sikre treff. Prøv et nærmere bilde, fyll inn manuelt, eller velg valgfri Gemini nedenfor.'
                  : !analysisMeta.foundAny
                    ? 'Fant ingen sikre felt lokalt. Kontroller teksten under, fyll inn manuelt, eller prøv Gemini valgfritt.'
                    : !draft.model
                      ? 'Fant lokale deltreff uten modellnavn. Slipkode holdes adskilt fra modell – kontroller feltene før du bruker dem.'
                      : 'Noen detaljer var usikre. Kontroller og rett feltene før du bruker dem i skjemaet.'}
              </span>
            </div>
          )}

          {/* Redigerbar hjelpetekst for synlig OCR-tekst ved usikkerhet/deltreff */}
          {(rawOcrText || analysisMeta.uncertain || !analysisMeta.foundAny) && (
            <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '9px 10px' }}>
              <label htmlFor="ski-ocr-raw-text" style={{ display: 'block', fontSize: '11px', fontWeight: '700', color: '#334155', marginBottom: '4px' }}>
                Synlig tekst lest lokalt (redigerbar hjelp)
              </label>
              <textarea
                id="ski-ocr-raw-text"
                rows={3}
                value={rawOcrText}
                onChange={(e) => setRawOcrText(e.target.value)}
                placeholder="Ingen synlig tekst fanget opp – du kan skrive stikkord eller fylle feltene direkte nedenfor."
                style={{ width: '100%', border: '1px solid #cbd5e1', borderRadius: '8px', padding: '8px', fontSize: '12px', lineHeight: 1.4, boxSizing: 'border-box', color: '#0c2941', background: '#ffffff' }}
              />
            </div>
          )}

          <div>
            <div style={{ fontSize: '13px', fontWeight: '800', color: '#0c2941', marginBottom: '2px' }}>
              Bekreft og velg felt fra bildet
            </div>
            <div style={{ fontSize: '11px', color: '#64748b' }}>
              Kun avhukede felt legges inn i registreringsskjemaet. Modell, lengde og spenn gjettes aldri fra etiketten.
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {/* Merke */}
            <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '8px', alignItems: 'center' }}>
              <input
                type="checkbox"
                aria-label="Bruk merke"
                checked={Boolean(selectedFlags.brand && draft.brand)}
                disabled={!draft.brand}
                onChange={() => toggleFlag('brand')}
                style={{ width: '18px', height: '18px', accentColor: '#0c2941' }}
              />
              <div>
                <label style={labelStyle}>Merke</label>
                <input
                  type="text"
                  maxLength={60}
                  value={draft.brand}
                  onChange={(e) => updateDraftField('brand', e.target.value)}
                  placeholder="Tomt hvis ikke synlig"
                  style={inputStyle}
                />
              </div>
            </div>

            {/* Modell */}
            <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '8px', alignItems: 'center' }}>
              <input
                type="checkbox"
                aria-label="Bruk modell"
                checked={Boolean(selectedFlags.model && draft.model)}
                disabled={!draft.model}
                onChange={() => toggleFlag('model')}
                style={{ width: '18px', height: '18px', accentColor: '#0c2941' }}
              />
              <div>
                <label style={labelStyle}>Modell (gjettes aldri)</label>
                <input
                  type="text"
                  maxLength={100}
                  value={draft.model}
                  onChange={(e) => updateDraftField('model', e.target.value)}
                  placeholder="Fyll inn modell manuelt hvis ukjent"
                  style={inputStyle}
                />
              </div>
            </div>

            {/* Variant / føre & Slip (adskilt fra modell!) */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '8px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '8px', alignItems: 'center' }}>
                <input
                  type="checkbox"
                  aria-label="Bruk variant"
                  checked={Boolean(selectedFlags.variant && draft.variant)}
                  disabled={!draft.variant}
                  onChange={() => toggleFlag('variant')}
                  style={{ width: '18px', height: '18px', accentColor: '#0c2941' }}
                />
                <div>
                  <label style={labelStyle}>Variant / føre</label>
                  <input
                    type="text"
                    maxLength={60}
                    value={draft.variant}
                    onChange={(e) => updateDraftField('variant', e.target.value)}
                    placeholder="F.eks. COLD, PLUS"
                    style={inputStyle}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '8px', alignItems: 'center' }}>
                <input
                  type="checkbox"
                  aria-label="Bruk slipkode"
                  checked={Boolean(selectedFlags.grind && draft.grind)}
                  disabled={!draft.grind}
                  onChange={() => toggleFlag('grind')}
                  style={{ width: '18px', height: '18px', accentColor: '#0c2941' }}
                />
                <div>
                  <label style={labelStyle}>Slip / struktur</label>
                  <input
                    type="text"
                    maxLength={30}
                    value={draft.grind}
                    onChange={(e) => updateDraftField('grind', e.target.value)}
                    placeholder="F.eks. CW1"
                    style={inputStyle}
                  />
                </div>
              </div>
            </div>

            {/* Disiplin */}
            <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '8px', alignItems: 'center' }}>
              <input
                type="checkbox"
                aria-label="Bruk disiplin"
                checked={Boolean(selectedFlags.discipline && draft.discipline)}
                disabled={!draft.discipline}
                onChange={() => toggleFlag('discipline')}
                style={{ width: '18px', height: '18px', accentColor: '#0c2941' }}
              />
              <div>
                <label style={labelStyle}>Disiplin</label>
                <select
                  value={draft.discipline}
                  onChange={(e) => updateDraftField('discipline', e.target.value)}
                  style={inputStyle}
                >
                  <option value="">Ukjent (la stå uendret)</option>
                  {ALLOWED_SKI_PHOTO_DISCIPLINES.map((d) => (
                    <option key={d} value={d}>{DISCIPLINE_LABELS[d]}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Skitype */}
            <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '8px', alignItems: 'center' }}>
              <input
                type="checkbox"
                aria-label="Bruk skitype"
                checked={Boolean(selectedFlags.skiType && draft.skiType)}
                disabled={!draft.skiType}
                onChange={() => toggleFlag('skiType')}
                style={{ width: '18px', height: '18px', accentColor: '#0c2941' }}
              />
              <div>
                <label style={labelStyle}>
                  {draft.discipline === 'alpint' || draft.discipline === 'topptur' ? 'Kategori / skitype' : 'Skitype'}
                </label>
                {draft.discipline === 'alpint' || draft.discipline === 'topptur' ? (
                  <input
                    type="text"
                    maxLength={40}
                    value={draft.skiType}
                    onChange={(e) => updateDraftField('skiType', e.target.value)}
                    placeholder="Tomt hvis ikke synlig"
                    style={inputStyle}
                  />
                ) : (
                  <select
                    value={draft.skiType}
                    onChange={(e) => updateDraftField('skiType', e.target.value)}
                    style={inputStyle}
                  >
                    <option value="">Ukjent (la stå tomt)</option>
                    {ALLOWED_XC_SKI_TYPES.map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            {/* Lengde & Eksplisitt sesong */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '8px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '8px', alignItems: 'center' }}>
                <input
                  type="checkbox"
                  aria-label="Bruk lengde"
                  checked={Boolean(selectedFlags.lengthCm && draft.lengthCm !== '')}
                  disabled={draft.lengthCm === ''}
                  onChange={() => toggleFlag('lengthCm')}
                  style={{ width: '18px', height: '18px', accentColor: '#0c2941' }}
                />
                <div>
                  <label style={labelStyle}>Lengde (cm)</label>
                  <input
                    type="number"
                    min={50}
                    max={250}
                    step={1}
                    value={draft.lengthCm}
                    onChange={(e) => updateDraftField('lengthCm', e.target.value)}
                    placeholder="Ukjent"
                    style={inputStyle}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '8px', alignItems: 'center' }}>
                <input
                  type="checkbox"
                  aria-label="Bruk sesong"
                  checked={Boolean(selectedFlags.season && draft.season)}
                  disabled={!draft.season}
                  onChange={() => toggleFlag('season')}
                  style={{ width: '18px', height: '18px', accentColor: '#0c2941' }}
                />
                <div>
                  <label style={labelStyle}>Eksplisitt sesong</label>
                  <input
                    type="text"
                    maxLength={24}
                    value={draft.season}
                    onChange={(e) => updateDraftField('season', e.target.value)}
                    placeholder="Kun hvis trykt på skien"
                    style={inputStyle}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Valgfri Google Gemini-utfylling som eget aktivt valg */}
          <div style={{ background: '#f0f9ff', border: '1px solid #bae6fd', borderRadius: '10px', padding: '10px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ fontSize: '11px', color: '#0c2941', lineHeight: 1.45 }}>
              <strong>Valgfri sky-utfylling:</strong> Hvis etiketten fortsatt mangler detaljer, kan du sende det komprimerte bildet (uten EXIF) til <strong>Google Gemini</strong>. Lokale treff beholdes.
            </div>
            {canUseCloud ? (
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={handleRunOptionalGemini}
                  style={{
                    minHeight: '44px',
                    background: '#ffffff',
                    color: '#0c2941',
                    border: '1.5px solid #0284c7',
                    borderRadius: '10px',
                    padding: '8px 12px',
                    fontSize: '12px',
                    fontWeight: '700',
                    cursor: isBusy ? 'wait' : 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px'
                  }}
                >
                  {geminiBusy ? <RefreshCw size={14} color="#0284c7" /> : <Search size={14} color="#0284c7" />}
                  <span>
                    {geminiBusy
                      ? `Analyserer med Gemini... (${elapsedSec} s)`
                      : (analysisMeta.foundAny ? 'Utfyll med Gemini (valgfritt)' : 'Prøv Google Gemini (valgfritt)')}
                  </span>
                </button>
                {geminiBusy && (
                  <button
                    type="button"
                    onClick={handleAbortActive}
                    style={{ minHeight: '44px', background: '#ffffff', color: '#b91c1c', border: '1px solid #fecaca', borderRadius: '10px', padding: '8px 12px', fontSize: '12px', fontWeight: '700', cursor: 'pointer' }}
                  >
                    Avbryt
                  </button>
                )}
              </div>
            ) : (
              <div style={{ fontSize: '11px', color: '#475569', display: 'flex', alignItems: 'center', gap: '5px' }}>
                <Lock size={13} />
                <span>Logg inn med konto for valgfri Gemini-utfylling. Ingen filer sendes i demo/lokal modus.</span>
              </div>
            )}
            {geminiErrorMsg && (
              <div style={{ fontSize: '12px', color: '#991b1b', fontWeight: '700', lineHeight: 1.4 }}>
                {geminiErrorMsg}
              </div>
            )}
          </div>

          {/* Valgfri lokal katalogmatch (maks 3, ingen tvunget match) */}
          {draft.discipline !== 'alpint' && draft.discipline !== 'topptur' && (
            <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: '10px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div style={{ fontSize: '12px', fontWeight: '800', color: '#0c2941', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <SkiIcon size={15} color="#0284c7" />
                <span>Treff i produktkatalogen (valgfritt, maks 3)</span>
              </div>
              {catalogLoading ? (
                <div style={{ fontSize: '12px', color: '#64748b' }}>Søker i lokal produktkatalog...</div>
              ) : catalogMatches.length === 0 ? (
                <div style={{ fontSize: '12px', color: '#64748b' }}>
                  Ingen tydelige treff i katalogen. Du kan bruke de bekreftede feltene eller fylle inn manuelt.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {catalogMatches.map((m) => {
                    const active = selectedCatalogId === m.ski.id;
                    return (
                      <button
                        key={m.ski.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setSelectedCatalogId(active ? null : m.ski.id)}
                        style={{
                          minHeight: '48px',
                          textAlign: 'left',
                          background: active ? '#f0f9ff' : '#f8fafc',
                          border: active ? '1.5px solid #0284c7' : '1px solid #cbd5e1',
                          borderRadius: '10px',
                          padding: '9px 11px',
                          cursor: 'pointer',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: '8px'
                        }}
                      >
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: '13px', fontWeight: '800', color: '#0c2941' }}>
                            {m.ski.brand} {m.ski.model}
                          </div>
                          <div style={{ fontSize: '11px', color: '#475569', marginTop: '2px' }}>
                            {m.ski.style || 'Langrenn'}
                            {m.matchedVariant?.lengthCm ? ` • ${m.matchedVariant.lengthCm} cm` : ''}
                            {m.reasons?.length ? ` • Match: ${m.reasons.join(', ')}` : ''}
                          </div>
                        </div>
                        <span style={{
                          minWidth: '22px',
                          height: '22px',
                          borderRadius: '999px',
                          border: active ? 'none' : '1.5px solid #94a3b8',
                          background: active ? '#0284c7' : '#ffffff',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0
                        }}>
                          {active && <Check size={13} color="#ffffff" />}
                        </span>
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => setSelectedCatalogId(null)}
                    style={{
                      minHeight: '44px',
                      textAlign: 'left',
                      background: selectedCatalogId === null ? '#f0fdfa' : '#ffffff',
                      border: selectedCatalogId === null ? '1px solid #0d9488' : '1px solid #e2e8f0',
                      borderRadius: '10px',
                      padding: '8px 11px',
                      fontSize: '12px',
                      fontWeight: '700',
                      color: '#334155',
                      cursor: 'pointer'
                    }}
                  >
                    Ingen match – bruk bare de bekreftede feltene over
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Handlingsknapper (lagrer IKKE skiparet ennå) */}
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', paddingTop: '4px' }}>
            <button
              type="button"
              onClick={handleApply}
              style={{
                flex: '1 1 200px',
                minHeight: '46px',
                background: '#0c2941',
                color: '#ffffff',
                border: 'none',
                borderRadius: '11px',
                padding: '10px 14px',
                fontSize: '14px',
                fontWeight: '700',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px'
              }}
            >
              <Check size={16} color="#5eead4" />
              <span>{anySelected || selectedCatalogEntry ? 'Bruk valgte verdier i skjema' : 'Fortsett til manuelt skjema'}</span>
            </button>
            <button
              type="button"
              disabled={isBusy}
              onClick={handleRunLocalOcr}
              style={{
                minHeight: '46px',
                background: '#ffffff',
                color: '#0c2941',
                border: '1px solid #cbd5e1',
                borderRadius: '11px',
                padding: '10px 12px',
                fontSize: '13px',
                fontWeight: '700',
                cursor: 'pointer'
              }}
            >
              Les lokalt på nytt
            </button>
            <button
              type="button"
              onClick={() => { handleAbortActive(); onCancel(); }}
              style={{
                minHeight: '46px',
                background: '#f1f5f9',
                color: '#334155',
                border: '1px solid #cbd5e1',
                borderRadius: '11px',
                padding: '10px 12px',
                fontSize: '13px',
                fontWeight: '700',
                cursor: 'pointer'
              }}
            >
              Avbryt
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

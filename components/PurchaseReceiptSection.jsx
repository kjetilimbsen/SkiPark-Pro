'use client';

import { useState, useRef, useEffect } from 'react';
import {
  RECEIPT_BUCKET,
  MAX_RECEIPT_BYTES,
  SIGNED_URL_TTL_SECONDS,
  ALLOWED_RECEIPT_MIME_TYPES,
  USAGE_CONDITIONS,
  normalizePurchaseFields,
  formatPriorKm,
  formatPriceNok,
  formatPurchaseDateNb,
  hasPrivateReceiptMeta,
  sanitizeStorageFileName,
  buildReceiptStoragePath,
  isValidReceiptPathForUser,
  validateReceiptFileMeta,
  detectReceiptMimeFromBytes,
  renderRedactedImageBlob,
  renderPurchaseSummaryPngBlob
} from '../lib/purchaseHistory';
import { makeUuid } from '../lib/supabaseSync';
import {
  Lock,
  ShieldCheck,
  Upload,
  Download,
  Eye,
  Trash2,
  AlertTriangle,
  Check,
  X,
  RotateCcw,
  FileText,
  ImageIcon,
  RefreshCw,
  Info
} from './Icons';

const inputStyle = {
  width: '100%',
  minHeight: '44px',
  border: '1px solid #cbd5e1',
  padding: '10px 11px',
  borderRadius: '10px',
  boxSizing: 'border-box',
  fontSize: '14px',
  background: '#ffffff',
  color: '#0c2941'
};

const labelStyle = {
  fontSize: '12px',
  fontWeight: '700',
  color: '#0c2941',
  display: 'block',
  marginBottom: '4px'
};

// Gjenbrukbar skjemaseksjon for registrering og redigering (alle disipliner)
export function PurchaseHistoryFields({ data, onChange, defaultOpen = false, summaryLabel = 'Kjøp og historikk (valgfritt)' }) {
  const safe = data || {};
  const update = (patch) => onChange({ ...safe, ...patch });

  return (
    <details
      open={defaultOpen || undefined}
      style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '12px' }}
    >
      <summary style={{ cursor: 'pointer', fontSize: '13px', fontWeight: '700', color: '#0c2941', minHeight: '28px', display: 'flex', alignItems: 'center', gap: '6px' }}>
        <FileText size={15} color="#0d9488" />
        <span>{summaryLabel}</span>
      </summary>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginTop: '12px' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '10px' }}>
          <div>
            <label style={labelStyle}>Sesong / årsmodell</label>
            <input
              type="text"
              maxLength={40}
              placeholder="F.eks. 2024/25"
              value={safe.season ?? ''}
              onChange={(e) => update({ season: e.target.value })}
              style={inputStyle}
            />
            <div style={{ fontSize: '11px', color: '#64748b', marginTop: '3px' }}>
              La stå tom hvis ukjent.
            </div>
          </div>

          <div>
            <label style={labelStyle}>Bruk</label>
            <select
              value={safe.usageCondition || 'Ukjent'}
              onChange={(e) => update({ usageCondition: e.target.value })}
              style={inputStyle}
            >
              {USAGE_CONDITIONS.map((opt) => (
                <option key={opt} value={opt}>{opt}</option>
              ))}
            </select>
          </div>

          <div>
            <label style={labelStyle}>Tidligere km (estimat)</label>
            <input
              type="text"
              inputMode="decimal"
              placeholder="Ukjent (la stå tomt)"
              value={safe.priorKm === null || safe.priorKm === undefined ? '' : String(safe.priorKm)}
              onChange={(e) => update({ priorKm: e.target.value })}
              style={inputStyle}
            />
            <div style={{ fontSize: '11px', color: '#64748b', marginTop: '3px' }}>
              Ukjent ≠ 0. Holdes separat fra Strava.
            </div>
          </div>
        </div>

        <div style={{ background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '10px', padding: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: '800', color: '#0c2941', marginBottom: '8px' }}>
            <Lock size={14} color="#0d9488" />
            <span>Privat kjøpsinformasjon (deles aldri)</span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(135px, 1fr))', gap: '10px' }}>
            <div>
              <label style={labelStyle}>Kjøpsdato</label>
              <input
                type="date"
                value={safe.purchaseDate ?? ''}
                onChange={(e) => update({ purchaseDate: e.target.value })}
                style={inputStyle}
              />
            </div>

            <div>
              <label style={labelStyle}>Butikk</label>
              <input
                type="text"
                maxLength={120}
                placeholder="F.eks. Anton Sport"
                value={safe.purchaseStore ?? ''}
                onChange={(e) => update({ purchaseStore: e.target.value })}
                style={inputStyle}
              />
            </div>

            <div>
              <label style={labelStyle}>Pris (kr)</label>
              <input
                type="text"
                inputMode="decimal"
                placeholder="F.eks. 4990"
                value={safe.purchasePrice === null || safe.purchasePrice === undefined ? '' : String(safe.purchasePrice)}
                onChange={(e) => update({ purchasePrice: e.target.value })}
                style={inputStyle}
              />
            </div>
          </div>
          <div style={{ fontSize: '11px', color: '#64748b', marginTop: '6px' }}>
            Kjøpsdato, butikk, pris og kvittering utelates alltid ved deling, eksport og eierskifte.
          </div>
        </div>
      </div>
    </details>
  );
}

// Skrivebeskyttet visning på skikortet (skill mellom delbar historikk og private kjøpsfelt)
export function PurchaseHistorySummary({ ski }) {
  if (!ski) return null;
  const p = normalizePurchaseFields(ski);
  const stravaKm = typeof ski.stravaKm === 'number' && Number.isFinite(ski.stravaKm) ? ski.stravaKm : 0;

  return (
    <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '18px', padding: '18px' }}>
      <h3 style={{ margin: '0 0 12px 0', fontSize: '15px', fontWeight: '800', color: '#0c2941', display: 'flex', alignItems: 'center', gap: '7px' }}>
        <FileText size={16} color="#0d9488" />
        <span>Kjøp og historikk</span>
      </h3>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '8px', marginBottom: '12px' }}>
        <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '10px' }}>
          <div style={{ fontSize: '10px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>Sesong / årsmodell</div>
          <div style={{ fontSize: '14px', fontWeight: '800', color: '#0c2941', marginTop: '2px' }}>{p.season || 'Ikke oppgitt'}</div>
        </div>
        <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '10px' }}>
          <div style={{ fontSize: '10px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>Bruk</div>
          <div style={{ fontSize: '14px', fontWeight: '800', color: '#0c2941', marginTop: '2px' }}>{p.usageCondition}</div>
        </div>
        <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '10px' }}>
          <div style={{ fontSize: '10px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>Tidligere km</div>
          <div style={{ fontSize: '13px', fontWeight: '800', color: '#0c2941', marginTop: '2px' }}>{formatPriorKm(p.priorKm)}</div>
        </div>
        <div style={{ background: '#f0fdfa', border: '1px solid #99f6e4', borderRadius: '10px', padding: '10px' }}>
          <div style={{ fontSize: '10px', fontWeight: '700', color: '#0f766e', textTransform: 'uppercase' }}>Strava-km (separat)</div>
          <div style={{ fontSize: '14px', fontWeight: '800', color: '#0c2941', marginTop: '2px' }}>{stravaKm} km</div>
        </div>
      </div>

      <div style={{ background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '12px', padding: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px', fontWeight: '800', color: '#0c2941', textTransform: 'uppercase', letterSpacing: '0.03em', marginBottom: '8px' }}>
          <Lock size={13} color="#0d9488" />
          <span>Privat kjøpsinformasjon – utelates ved deling og eierskifte</span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: '8px', fontSize: '13px' }}>
          <div>
            <span style={{ color: '#64748b', display: 'block', fontSize: '11px', fontWeight: '600' }}>Kjøpsdato</span>
            <strong style={{ color: '#0c2941' }}>{formatPurchaseDateNb(p.purchaseDate)}</strong>
          </div>
          <div>
            <span style={{ color: '#64748b', display: 'block', fontSize: '11px', fontWeight: '600' }}>Butikk</span>
            <strong style={{ color: '#0c2941' }}>{p.purchaseStore || 'Ikke oppgitt'}</strong>
          </div>
          <div>
            <span style={{ color: '#64748b', display: 'block', fontSize: '11px', fontWeight: '600' }}>Pris</span>
            <strong style={{ color: '#0c2941' }}>{formatPriceNok(p.purchasePrice)}</strong>
          </div>
        </div>
      </div>
    </div>
  );
}

// Privat kvittering (Supabase Storage) + valgfri Gemini-lesing + sladdet videresalgskopi / kjøpsoversikt
export function ReceiptVaultAndRedaction({ ski, supabase, user, isCloudMode, onUpdateSki }) {
  const fileInputRef = useRef(null);
  const redactionImgRef = useRef(null);
  const overlayRef = useRef(null);
  const dragStartRef = useRef(null);

  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [busy, setBusy] = useState(false);

  // Midlertidig signert URL (kun privat for eier i 5 min)
  const [signedUrl, setSignedUrl] = useState('');
  const [signedMime, setSignedMime] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Lokal midlertidig filreferanse (brukes for eks. ved lokal forhåndsvisning / redigering uten å lagre i localStorage)
  const [tempFile, setTempFile] = useState(null);
  const [tempObjectUrl, setTempObjectUrl] = useState('');

  // Gemini-resultat + gjennomgang før utfylling
  const [parsing, setParsing] = useState(false);
  const [parseResult, setParseResult] = useState(null);
  const [reviewDraft, setReviewDraft] = useState(null);
  const [reviewAccept, setReviewAccept] = useState({
    purchaseDate: true,
    purchaseStore: true,
    purchasePrice: true,
    season: true
  });

  // Sladding & eksport for videresalg
  const [showResaleTool, setShowResaleTool] = useState(false);
  const [resaleMode, setResaleMode] = useState('image'); // 'image' | 'summary'
  const [autoBoxes, setAutoBoxes] = useState([]);
  const [priceBoxes, setPriceBoxes] = useState([]);
  const [manualBoxes, setManualBoxes] = useState([]);
  const [hidePrice, setHidePrice] = useState(true);
  const [hideAll, setHideAll] = useState(true); // Trygg standard inntil bruker har kontrollert
  const [activeDragBox, setActiveDragBox] = useState(null);
  const [previewBlob, setPreviewBlob] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [manualCheckConfirmed, setManualCheckConfirmed] = useState(false);
  const [resaleBusy, setResaleBusy] = useState(false);

  // Godkjente felt for separat kjøpsoversikt (minimal standard)
  const [approvedSummaryFields, setApprovedSummaryFields] = useState({
    season: true,
    usageCondition: true,
    priorKm: false,
    purchaseDate: false,
    purchaseStore: false,
    purchasePrice: false
  });

  const receiptMeta = hasPrivateReceiptMeta(ski) ? ski.receipt : null;
  const activeMime = tempFile?.type || signedMime || receiptMeta?.mimeType || '';
  const isPdfActive = activeMime === 'application/pdf';
  const activeImageUrl = !isPdfActive ? (tempObjectUrl || signedUrl) : '';

  // Rydd opp midlertidige blob-URL-er ved ski-bytte eller unmount
  useEffect(() => {
    setSignedUrl('');
    setSignedMime('');
    setConfirmDelete(false);
    setParseResult(null);
    setReviewDraft(null);
    setErrorMsg('');
    setStatusMsg('');
    setShowResaleTool(false);
    setManualBoxes([]);
    setAutoBoxes([]);
    setPriceBoxes([]);
    setHideAll(true);
    setManualCheckConfirmed(false);
    setPreviewBlob(null);
    setPreviewUrl((prev) => { if (prev) URL.revokeObjectURL(prev); return ''; });
    setTempFile(null);
    setTempObjectUrl((prev) => { if (prev) URL.revokeObjectURL(prev); return ''; });
  }, [ski?.id]);

  useEffect(() => {
    return () => {
      if (tempObjectUrl) URL.revokeObjectURL(tempObjectUrl);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [tempObjectUrl, previewUrl]);

  const clearPreview = () => {
    setManualCheckConfirmed(false);
    setPreviewBlob(null);
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return '';
    });
  };

  const resetResaleBoxes = (nextUncertain, nextAuto, nextPrice, nextIsPdf) => {
    setAutoBoxes(Array.isArray(nextAuto) ? nextAuto : []);
    setPriceBoxes(Array.isArray(nextPrice) ? nextPrice : []);
    setManualBoxes([]);
    setHidePrice(true);
    // Ved PDF eller usikkerhet: skjul alt og anbefal separat kjøpsoversikt
    const mustHideAll = Boolean(nextIsPdf || nextUncertain || !Array.isArray(nextAuto));
    setHideAll(mustHideAll);
    setResaleMode(nextIsPdf ? 'summary' : 'image');
    clearPreview();
  };

  const validateAndReadFile = async (file) => {
    const metaCheck = validateReceiptFileMeta({
      sizeBytes: file.size,
      mimeType: String(file.type || '').toLowerCase()
    });
    if (!metaCheck.ok) {
      throw new Error(metaCheck.error);
    }
    const buf = new Uint8Array(await file.arrayBuffer());
    const detected = detectReceiptMimeFromBytes(buf);
    if (!detected || !ALLOWED_RECEIPT_MIME_TYPES.includes(detected)) {
      throw new Error('Filinnholdet ser ikke ut til å være en gyldig JPEG, PNG, WebP eller PDF.');
    }
    if (file.type && file.type.toLowerCase() !== detected) {
      throw new Error('Filtype stemmer ikke med filens faktiske innhold.');
    }
    return { detected, sizeBytes: buf.byteLength };
  };

  const handleFileSelected = async (e) => {
    const file = e.target.files?.[0];
    if (e.target) e.target.value = '';
    if (!file || !ski) return;

    setErrorMsg('');
    setStatusMsg('');
    setParseResult(null);
    setReviewDraft(null);
    clearPreview();

    setBusy(true);
    try {
      const { detected, sizeBytes } = await validateAndReadFile(file);

      // Hold kun en midlertidig lokal referanse i minne for evt. lesing/sladding (aldri i localStorage)
      const localObjUrl = URL.createObjectURL(file);
      setTempFile(file);
      setTempObjectUrl((prev) => { if (prev) URL.revokeObjectURL(prev); return localObjUrl; });
      resetResaleBoxes(true, [], [], detected === 'application/pdf');

      if (!isCloudMode || !supabase || !user?.id) {
        setStatusMsg('Filen er valgt midlertidig i nettleseren (ikke lagret permanent). Logg inn med Supabase-konto for privat lagring.');
        return;
      }

      const oldPath = receiptMeta?.path || null;
      const newPath = buildReceiptStoragePath(user.id, ski.id, detected, makeUuid());

      const { error: uploadError } = await supabase.storage
        .from(RECEIPT_BUCKET)
        .upload(newPath, file, {
          contentType: detected,
          upsert: false,
          cacheControl: '0'
        });

      if (uploadError) {
        const msg = String(uploadError.message || '');
        if (/bucket/i.test(msg) || /not found/i.test(msg)) {
          throw new Error('Privat lagringsbøtte «ski-receipts» er ikke opprettet i Supabase ennå. Kjør SQL-migrasjonen først.');
        }
        throw new Error('Kunne ikke laste opp kvittering: ' + msg);
      }

      const newMeta = {
        path: newPath,
        mimeType: detected,
        fileName: sanitizeStorageFileName(file.name),
        sizeBytes,
        uploadedAt: new Date().toISOString()
      };

      onUpdateSki({
        ...ski,
        receipt: newMeta,
        receiptUrl: null,
        updatedAt: new Date().toISOString()
      });

      // Slett tidligere privat kvittering kun etter at ny opplasting lyktes
      if (oldPath && oldPath !== newPath && isValidReceiptPathForUser(oldPath, user.id)) {
        await supabase.storage.from(RECEIPT_BUCKET).remove([oldPath]).catch(() => {});
      }

      setSignedUrl('');
      setSignedMime(detected);
      setStatusMsg('Kvittering lastet opp privat. Automatisk lesing kjøres ikke før du velger det selv.');
    } catch (err) {
      setErrorMsg(err?.message || 'Kunne ikke lagre kvitteringen.');
    } finally {
      setBusy(false);
    }
  };

  const handleLoadSignedReceipt = async () => {
    if (!receiptMeta?.path || !supabase || !user?.id) return;
    if (!isValidReceiptPathForUser(receiptMeta.path, user.id)) {
      setErrorMsg('Ugyldig lagringssti for kvittering.');
      return;
    }
    setErrorMsg('');
    setBusy(true);
    try {
      const { data, error } = await supabase.storage
        .from(RECEIPT_BUCKET)
        .createSignedUrl(receiptMeta.path, SIGNED_URL_TTL_SECONDS);
      if (error || !data?.signedUrl) {
        throw new Error(error?.message || 'Kunne ikke hente midlertidig visningslenke.');
      }
      setSignedUrl(data.signedUrl);
      setSignedMime(receiptMeta.mimeType || 'image/jpeg');
      setStatusMsg('Viser privat kvittering med midlertidig lenke (utløper etter 5 minutter).');
      return data.signedUrl;
    } catch (err) {
      setErrorMsg(err?.message || 'Klarte ikke å vise kvitteringen.');
      return '';
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteReceipt = async () => {
    if (!ski) return;
    setErrorMsg('');
    setStatusMsg('');
    setBusy(true);
    try {
      if (receiptMeta?.path && isCloudMode && supabase && user?.id) {
        if (!isValidReceiptPathForUser(receiptMeta.path, user.id)) {
          throw new Error('Ugyldig lagringssti.');
        }
        const { error } = await supabase.storage.from(RECEIPT_BUCKET).remove([receiptMeta.path]);
        if (error) {
          throw new Error('Kunne ikke slette filen fra Supabase Storage: ' + error.message);
        }
      }

      onUpdateSki({
        ...ski,
        receipt: null,
        receiptUrl: null,
        updatedAt: new Date().toISOString()
      });
      setSignedUrl('');
      setSignedMime('');
      setTempFile(null);
      setTempObjectUrl((prev) => { if (prev) URL.revokeObjectURL(prev); return ''; });
      setConfirmDelete(false);
      setParseResult(null);
      setReviewDraft(null);
      clearPreview();
      setStatusMsg('Kvitteringen er slettet.');
    } catch (err) {
      setErrorMsg(err?.message || 'Sletting feilet.');
    } finally {
      setBusy(false);
    }
  };

  // Eksplisitt brukervalg: send kvittering til server-side Gemini med verifisert Supabase-sesjon
  const handleRunReceiptParse = async () => {
    setErrorMsg('');
    setStatusMsg('');

    if (!isCloudMode || !supabase || !user?.id) {
      setErrorMsg('Logg inn med Supabase-konto for å bruke automatisk kvitteringslesing.');
      return;
    }

    setParsing(true);
    try {
      const { data: sessionData, error: sessionErr } = await supabase.auth.getSession();
      const accessToken = sessionData?.session?.access_token;
      if (sessionErr || !accessToken) {
        throw new Error('Fant ingen gyldig innloggingssesjon. Logg inn på nytt.');
      }

      let fileToSend = tempFile;
      if (!fileToSend && receiptMeta?.path) {
        if (!isValidReceiptPathForUser(receiptMeta.path, user.id)) {
          throw new Error('Ugyldig lagringssti for kvittering.');
        }
        const { data: dlBlob, error: dlErr } = await supabase.storage
          .from(RECEIPT_BUCKET)
          .download(receiptMeta.path);
        if (dlErr || !dlBlob) {
          throw new Error('Kunne ikke hente kvitteringen for lesing.');
        }
        const mime = receiptMeta.mimeType || dlBlob.type || 'image/jpeg';
        fileToSend = new File([dlBlob], receiptMeta.fileName || 'kvittering', { type: mime });
      }

      if (!fileToSend) {
        throw new Error('Last opp eller velg en kvittering først.');
      }

      if (fileToSend.size > MAX_RECEIPT_BYTES) {
        throw new Error('Filen er for stor for automatisk lesing (maks 8 MB).');
      }

      const fd = new FormData();
      fd.append('file', fileToSend);

      const res = await fetch('/api/receipt/parse', {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}` },
        body: fd
      });

      const payload = await res.json().catch(() => ({}));
      if (!res.ok || !payload?.ok) {
        throw new Error(payload?.error || 'Kvitteringslesing feilet.');
      }

      setParseResult(payload);
      const f = payload.fields || {};
      setReviewDraft({
        purchaseDate: f.purchaseDate || '',
        purchaseStore: f.purchaseStore || '',
        purchasePrice: f.purchasePrice !== null && f.purchasePrice !== undefined ? String(f.purchasePrice) : '',
        season: f.season || ''
      });
      setReviewAccept({
        purchaseDate: Boolean(f.purchaseDate),
        purchaseStore: Boolean(f.purchaseStore),
        purchasePrice: f.purchasePrice !== null && f.purchasePrice !== undefined,
        season: Boolean(f.season)
      });

      resetResaleBoxes(payload.uncertain, payload.sensitiveBoxes, payload.priceBoxes, payload.isPdf);
      setStatusMsg(
        payload.uncertain
          ? 'Lesing fullført med usikkerhet. Kontroller forslagene nøye. For videresalg skjules alt som standard.'
          : 'Forslag klart for gjennomgang. Ingenting lagres før du godkjenner.'
      );
    } catch (err) {
      setErrorMsg(err?.message || 'Kunne ikke lese kvitteringen automatisk.');
    } finally {
      setParsing(false);
    }
  };

  const handleApplyReviewedFields = () => {
    if (!reviewDraft || !ski) return;
    const patch = {};
    if (reviewAccept.purchaseDate && reviewDraft.purchaseDate) {
      patch.purchaseDate = String(reviewDraft.purchaseDate).trim();
    }
    if (reviewAccept.purchaseStore && String(reviewDraft.purchaseStore).trim()) {
      patch.purchaseStore = String(reviewDraft.purchaseStore).trim().slice(0, 120);
    }
    if (reviewAccept.purchasePrice && String(reviewDraft.purchasePrice).trim() !== '') {
      const cleaned = Number(String(reviewDraft.purchasePrice).trim().replace(/\s+/g, '').replace(',', '.'));
      if (Number.isFinite(cleaned) && cleaned >= 0 && cleaned <= 1000000) {
        patch.purchasePrice = Math.round(cleaned * 100) / 100;
      }
    }
    if (reviewAccept.season && String(reviewDraft.season).trim()) {
      patch.season = String(reviewDraft.season).trim().slice(0, 40);
    }

    onUpdateSki({
      ...ski,
      ...patch,
      updatedAt: new Date().toISOString()
    });
    setReviewDraft(null);
    setStatusMsg('Valgte kjøpsfelt er fylt inn på skiparet.');
  };

  const handleOpenResaleTool = async () => {
    setErrorMsg('');
    if (!isPdfActive && !tempObjectUrl && receiptMeta?.path && isCloudMode && supabase && user?.id) {
      if (!isValidReceiptPathForUser(receiptMeta.path, user.id)) {
        setErrorMsg('Ugyldig lagringssti for kvittering.');
        return;
      }
      setBusy(true);
      try {
        const { data: dlBlob, error: dlErr } = await supabase.storage
          .from(RECEIPT_BUCKET)
          .download(receiptMeta.path);
        if (dlErr || !dlBlob) {
          throw new Error('Kunne ikke hente privat bilde for sladding.');
        }
        const mime = receiptMeta.mimeType || dlBlob.type || 'image/jpeg';
        const fileObj = new File([dlBlob], receiptMeta.fileName || 'kvittering', { type: mime });
        const objUrl = URL.createObjectURL(dlBlob);
        setTempFile(fileObj);
        setTempObjectUrl((prev) => { if (prev) URL.revokeObjectURL(prev); return objUrl; });
      } catch (err) {
        setErrorMsg(err?.message || 'Kunne ikke klargjøre kvitteringen for sladding.');
      } finally {
        setBusy(false);
      }
    }
    if (isPdfActive) {
      setResaleMode('summary');
      setHideAll(true);
    }
    setShowResaleTool(true);
    clearPreview();
  };

  // Tegn manuelle sladde-rektangler over bildet (støtter touch og mus)
  const getNormalizedPoint = (e) => {
    const rect = overlayRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return null;
    const x = ((e.clientX - rect.left) / rect.width) * 1000;
    const y = ((e.clientY - rect.top) / rect.height) * 1000;
    return {
      x: Math.max(0, Math.min(1000, x)),
      y: Math.max(0, Math.min(1000, y))
    };
  };

  const handlePointerDown = (e) => {
    if (hideAll || isPdfActive) return;
    const pt = getNormalizedPoint(e);
    if (!pt) return;
    if (overlayRef.current?.setPointerCapture) {
      try { overlayRef.current.setPointerCapture(e.pointerId); } catch {}
    }
    dragStartRef.current = pt;
    setActiveDragBox({ ymin: pt.y, xmin: pt.x, ymax: pt.y, xmax: pt.x });
  };

  const handlePointerMove = (e) => {
    if (!dragStartRef.current) return;
    const pt = getNormalizedPoint(e);
    if (!pt) return;
    const start = dragStartRef.current;
    setActiveDragBox({
      ymin: Math.min(start.y, pt.y),
      xmin: Math.min(start.x, pt.x),
      ymax: Math.max(start.y, pt.y),
      xmax: Math.max(start.x, pt.x)
    });
  };

  const handlePointerUp = () => {
    if (!dragStartRef.current) return;
    const box = activeDragBox;
    dragStartRef.current = null;
    setActiveDragBox(null);
    if (box && box.ymax - box.ymin > 8 && box.xmax - box.xmin > 8) {
      setManualBoxes((prev) => [...prev, box]);
      clearPreview();
    }
  };

  const handleGeneratePreview = async () => {
    setErrorMsg('');
    setResaleBusy(true);
    clearPreview();
    try {
      let blob;
      if (resaleMode === 'summary' || isPdfActive) {
        blob = await renderPurchaseSummaryPngBlob({
          ski,
          approvedFields: approvedSummaryFields,
          values: normalizePurchaseFields(ski)
        });
      } else {
        if (!redactionImgRef.current || !redactionImgRef.current.complete) {
          throw new Error('Bildet er ikke ferdig lastet ennå. Prøv igjen.');
        }
        blob = await renderRedactedImageBlob({
          imageElement: redactionImgRef.current,
          autoBoxes,
          manualBoxes,
          priceBoxes,
          hidePrice,
          hideAll
        });
      }
      const url = URL.createObjectURL(blob);
      setPreviewBlob(blob);
      setPreviewUrl(url);
    } catch (err) {
      setErrorMsg(err?.message || 'Kunne ikke lage forhåndsvisning.');
    } finally {
      setResaleBusy(false);
    }
  };

  const handleDownloadPreview = () => {
    if (!previewBlob || !previewUrl || !manualCheckConfirmed) return;
    const slug = `${ski.brand || 'ski'}-${ski.model || ''}`.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'skipar';
    const suffix = (resaleMode === 'summary' || isPdfActive) ? 'kjopsoversikt' : 'sladdet-kvittering';
    const a = document.createElement('a');
    a.href = previewUrl;
    a.download = `${slug}-${suffix}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '18px', padding: '18px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
        <div>
          <h3 style={{ margin: 0, fontSize: '15px', fontWeight: '800', color: '#0c2941', display: 'flex', alignItems: 'center', gap: '7px' }}>
            <Lock size={16} color="#0d9488" />
            <span>Privat kvittering</span>
          </h3>
          <p style={{ margin: '2px 0 0 0', fontSize: '12px', color: '#64748b' }}>
            Lagres privat kun for din konto (maks 8 MB, bilde eller PDF). Deles aldri automatisk.
          </p>
        </div>
      </div>

      {!isCloudMode && (
        <div style={{ background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '10px', padding: '10px 12px', fontSize: '12px', color: '#475569', display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
          <Info size={15} color="#0d9488" style={{ flexShrink: 0, marginTop: '1px' }} />
          <span>Du er i lokal/demo-modus. Kvitteringsfiler lagres ikke lokalt. Logg inn med Supabase-konto for privat lagring og automatisk lesing.</span>
        </div>
      )}

      {errorMsg && (
        <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', borderRadius: '10px', padding: '10px 12px', fontSize: '12px', fontWeight: '700', display: 'flex', alignItems: 'flex-start', gap: '7px' }}>
          <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: '1px' }} />
          <span>{errorMsg}</span>
        </div>
      )}

      {statusMsg && !errorMsg && (
        <div style={{ background: '#f0fdfa', border: '1px solid #99f6e4', color: '#115e59', borderRadius: '10px', padding: '10px 12px', fontSize: '12px', fontWeight: '600' }}>
          {statusMsg}
        </div>
      )}

      {/* Skjult filvelger */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,application/pdf"
        style={{ display: 'none' }}
        onChange={handleFileSelected}
      />

      {/* Statuskort for lagret/valgt kvittering */}
      {(receiptMeta || tempFile) ? (
        <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '12px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            {isPdfActive ? <FileText size={18} color="#0c2941" /> : <ImageIcon size={18} color="#0d9488" />}
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ fontSize: '13px', fontWeight: '800', color: '#0c2941', overflowWrap: 'anywhere' }}>
                {receiptMeta?.fileName || tempFile?.name || 'Kvittering'}
              </div>
              <div style={{ fontSize: '11px', color: '#64748b' }}>
                {receiptMeta
                  ? `Privat lagret • ${Math.max(1, Math.round((receiptMeta.sizeBytes || 0) / 1024))} KB`
                  : 'Midlertidig valgt (ikke lagret i skyen)'}
              </div>
            </div>
          </div>

          {/* Visning av privat kvittering via kortvarig signert URL */}
          {signedUrl && !isPdfActive && (
            <div style={{ borderRadius: '10px', overflow: 'hidden', border: '1px solid #cbd5e1', background: '#fff' }}>
              <img
                src={signedUrl}
                alt="Privat lagret kvittering"
                crossOrigin="anonymous"
                style={{ width: '100%', maxHeight: '320px', objectFit: 'contain', display: 'block' }}
              />
            </div>
          )}
          {signedUrl && isPdfActive && (
            <a
              href={signedUrl}
              target="_blank"
              rel="noopener noreferrer"
              style={{ minHeight: '44px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px', background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '10px', color: '#0c2941', fontWeight: '700', fontSize: '13px', textDecoration: 'none', padding: '10px 12px' }}
            >
              <Eye size={15} />
              <span>Åpne privat PDF (utløper om 5 min)</span>
            </a>
          )}

          {/* Handlingsknapper */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
            {receiptMeta && isCloudMode && (
              <button
                type="button"
                disabled={busy}
                onClick={handleLoadSignedReceipt}
                style={{ minHeight: '44px', background: '#ffffff', border: '1px solid #cbd5e1', color: '#0c2941', borderRadius: '10px', padding: '8px 12px', fontSize: '12px', fontWeight: '700', cursor: busy ? 'wait' : 'pointer', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
              >
                <Eye size={14} />
                <span>{signedUrl ? 'Forny visning' : 'Vis kvittering'}</span>
              </button>
            )}

            <button
              type="button"
              disabled={busy}
              onClick={() => fileInputRef.current?.click()}
              style={{ minHeight: '44px', background: '#ffffff', border: '1px solid #cbd5e1', color: '#0c2941', borderRadius: '10px', padding: '8px 12px', fontSize: '12px', fontWeight: '700', cursor: busy ? 'wait' : 'pointer', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
            >
              <Upload size={14} />
              <span>Bytt fil</span>
            </button>

            <button
              type="button"
              disabled={parsing || busy || !isCloudMode}
              onClick={handleRunReceiptParse}
              style={{ minHeight: '44px', background: isCloudMode ? '#0d9488' : '#cbd5e1', border: 'none', color: '#ffffff', borderRadius: '10px', padding: '8px 12px', fontSize: '12px', fontWeight: '700', cursor: (parsing || busy || !isCloudMode) ? 'not-allowed' : 'pointer', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
            >
              <RefreshCw size={14} />
              <span>{parsing ? 'Leser...' : 'Les kvittering automatisk'}</span>
            </button>

            {!confirmDelete ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirmDelete(true)}
                style={{ minHeight: '44px', background: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', borderRadius: '10px', padding: '8px 12px', fontSize: '12px', fontWeight: '700', cursor: busy ? 'wait' : 'pointer', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
              >
                <Trash2 size={14} />
                <span>Slett</span>
              </button>
            ) : (
              <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleDeleteReceipt}
                  style={{ minHeight: '44px', background: '#dc2626', border: 'none', color: '#ffffff', borderRadius: '10px', padding: '8px 12px', fontSize: '12px', fontWeight: '700', cursor: 'pointer' }}
                >
                  Bekreft sletting
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  style={{ minHeight: '44px', background: '#e2e8f0', border: 'none', color: '#334155', borderRadius: '10px', padding: '8px 12px', fontSize: '12px', fontWeight: '700', cursor: 'pointer' }}
                >
                  Avbryt
                </button>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
          <button
            type="button"
            disabled={busy}
            onClick={() => fileInputRef.current?.click()}
            style={{ minHeight: '44px', background: '#0c2941', border: 'none', color: '#ffffff', borderRadius: '10px', padding: '10px 14px', fontSize: '13px', fontWeight: '700', cursor: busy ? 'wait' : 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            <Upload size={15} color="#2dd4bf" />
            <span>{busy ? 'Laster opp...' : 'Last opp kvittering (bilde/PDF)'}</span>
          </button>
        </div>
      )}

      {/* GJENNOMGANG AV AUTOMATISK LESTE FELT FØR UTFYLLING */}
      {reviewDraft && (
        <div style={{ background: '#f0fdfa', border: '1.5px solid #5eead4', borderRadius: '14px', padding: '14px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
            <div style={{ fontSize: '13px', fontWeight: '800', color: '#0c2941' }}>
              Kontroller forslag før utfylling
            </div>
            <button
              type="button"
              onClick={() => setReviewDraft(null)}
              aria-label="Lukk forslag"
              style={{ minWidth: '40px', minHeight: '40px', border: 'none', background: '#ffffff', borderRadius: '8px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
            >
              <X size={16} color="#334155" />
            </button>
          </div>

          <div style={{ fontSize: '11px', color: '#115e59' }}>
            Sikkerhet: {Math.round((parseResult?.confidence || 0) * 100)}%
            {parseResult?.uncertain ? ' • Usikker tolkning – dobbeltsjekk alle felt.' : ''}
            {!reviewDraft.season ? ' • Sesong ble ikke funnet trykt på kvitteringen (gjettes aldri).' : ''}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '8px' }}>
            {[
              { key: 'purchaseDate', label: 'Kjøpsdato', type: 'date' },
              { key: 'purchaseStore', label: 'Butikk', type: 'text' },
              { key: 'purchasePrice', label: 'Pris (kr)', type: 'text', inputMode: 'decimal' },
              { key: 'season', label: 'Sesong (kun hvis trykt)', type: 'text' }
            ].map((field) => (
              <div key={field.key} style={{ background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '10px', padding: '8px' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px', fontWeight: '700', color: '#0c2941', marginBottom: '4px', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={Boolean(reviewAccept[field.key])}
                    onChange={(e) => setReviewAccept((prev) => ({ ...prev, [field.key]: e.target.checked }))}
                  />
                  <span>{field.label}</span>
                </label>
                <input
                  type={field.type}
                  inputMode={field.inputMode}
                  value={reviewDraft[field.key]}
                  placeholder={field.key === 'season' ? 'Ikke funnet' : 'Tom'}
                  onChange={(e) => setReviewDraft((prev) => ({ ...prev, [field.key]: e.target.value }))}
                  style={{ ...inputStyle, minHeight: '40px', padding: '7px 9px', fontSize: '13px' }}
                />
              </div>
            ))}
          </div>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={handleApplyReviewedFields}
              style={{ minHeight: '44px', background: '#0c2941', color: '#ffffff', border: 'none', borderRadius: '10px', padding: '10px 14px', fontSize: '13px', fontWeight: '700', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
            >
              <Check size={15} color="#2dd4bf" />
              <span>Bruk valgte felt</span>
            </button>
            <button
              type="button"
              onClick={() => setReviewDraft(null)}
              style={{ minHeight: '44px', background: '#ffffff', color: '#334155', border: '1px solid #cbd5e1', borderRadius: '10px', padding: '10px 14px', fontSize: '13px', fontWeight: '700', cursor: 'pointer' }}
            >
              Forkast
            </button>
          </div>
        </div>
      )}

      {/* SLADDET VIDERESALGSKOPI / SEPARAT KJØPSOVERSIKT */}
      <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: '12px' }}>
        <button
          type="button"
          onClick={() => showResaleTool ? setShowResaleTool(false) : handleOpenResaleTool()}
          style={{ minHeight: '44px', width: '100%', background: '#f8fafc', border: '1px solid #cbd5e1', color: '#0c2941', borderRadius: '12px', padding: '10px 14px', fontSize: '13px', fontWeight: '700', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '7px' }}>
            <ShieldCheck size={16} color="#0d9488" />
            <span>Lag sladdet kopi eller kjøpsoversikt for videresalg</span>
          </span>
          <span style={{ fontSize: '12px', color: '#0d9488' }}>{showResaleTool ? 'Lukk' : 'Åpne'}</span>
        </button>

        {showResaleTool && (
          <div style={{ marginTop: '12px', background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '14px', padding: '14px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '10px', fontSize: '12px', color: '#334155', display: 'flex', alignItems: 'flex-start', gap: '7px' }}>
              <ShieldCheck size={15} color="#0d9488" style={{ flexShrink: 0, marginTop: '1px' }} />
              <span>Originalkvitteringen deles aldri. Her lager du en ny, flat PNG-kopi uten metadata, eller en separat kjøpsoversikt med kun feltene du godkjenner.</span>
            </div>

            {/* Modusvalg */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '6px', background: '#e2e8f0', padding: '4px', borderRadius: '10px' }}>
              <button
                type="button"
                disabled={isPdfActive || !activeImageUrl}
                onClick={() => { setResaleMode('image'); clearPreview(); }}
                style={{
                  minHeight: '42px',
                  border: 'none',
                  borderRadius: '8px',
                  fontSize: '12px',
                  fontWeight: '700',
                  cursor: (isPdfActive || !activeImageUrl) ? 'not-allowed' : 'pointer',
                  background: resaleMode === 'image' && !isPdfActive && activeImageUrl ? '#0c2941' : 'transparent',
                  color: resaleMode === 'image' && !isPdfActive && activeImageUrl ? '#ffffff' : '#64748b'
                }}
              >
                Sladdet bilde (PNG)
              </button>
              <button
                type="button"
                onClick={() => { setResaleMode('summary'); clearPreview(); }}
                style={{
                  minHeight: '42px',
                  border: 'none',
                  borderRadius: '8px',
                  fontSize: '12px',
                  fontWeight: '700',
                  cursor: 'pointer',
                  background: (resaleMode === 'summary' || isPdfActive || !activeImageUrl) ? '#0c2941' : 'transparent',
                  color: (resaleMode === 'summary' || isPdfActive || !activeImageUrl) ? '#ffffff' : '#334155'
                }}
              >
                Kjøpsoversikt (PNG)
              </button>
            </div>

            {(isPdfActive || parseResult?.uncertain) && (
              <div style={{ background: '#fffbeb', border: '1px solid #fde68a', color: '#92400e', borderRadius: '10px', padding: '9px 11px', fontSize: '12px', display: 'flex', alignItems: 'flex-start', gap: '7px' }}>
                <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: '1px' }} />
                <span>
                  {isPdfActive
                    ? 'PDF kan inneholde skjult tekst/vektorlag som ikke kan sladdes trygt i nettleseren. Bruk separat kjøpsoversikt i stedet.'
                    : 'Usikker deteksjon: hele bildet er skjult som standard. Bruk kjøpsoversikt eller slå av «Skjul alt» kun hvis du sladder manuelt og sjekker alt nøye.'}
                </span>
              </div>
            )}

            {/* A) SLADDET RASTERBILDE */}
            {resaleMode === 'image' && !isPdfActive && activeImageUrl && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: '700', color: '#0c2941', minHeight: '40px', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={hideAll}
                      onChange={(e) => { setHideAll(e.target.checked); clearPreview(); }}
                    />
                    <span>Skjul alt (usikkerhet)</span>
                  </label>

                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: '700', color: '#0c2941', minHeight: '40px', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={hidePrice}
                      onChange={(e) => { setHidePrice(e.target.checked); clearPreview(); }}
                    />
                    <span>Skjul pris automatisk</span>
                  </label>

                  {manualBoxes.length > 0 && (
                    <button
                      type="button"
                      onClick={() => { setManualBoxes((prev) => prev.slice(0, -1)); clearPreview(); }}
                      style={{ minHeight: '40px', background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '8px', padding: '6px 10px', fontSize: '12px', fontWeight: '700', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px', color: '#0c2941' }}
                    >
                      <RotateCcw size={13} />
                      <span>Angre siste ({manualBoxes.length})</span>
                    </button>
                  )}
                </div>

                {!hideAll && (
                  <div style={{ fontSize: '11px', color: '#475569' }}>
                    Dra med finger eller mus over bildet for å tegne ekstra sorte/mørkeblå sladde-felt over navn, kortinfo, strekkoder eller andre varer.
                  </div>
                )}

                <div
                  ref={overlayRef}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerUp}
                  style={{
                    position: 'relative',
                    width: '100%',
                    borderRadius: '10px',
                    overflow: 'hidden',
                    border: '1.5px solid #0c2941',
                    background: '#0c2941',
                    touchAction: hideAll ? 'auto' : 'none',
                    userSelect: 'none'
                  }}
                >
                  <img
                    ref={redactionImgRef}
                    src={activeImageUrl}
                    alt="Redigering av sladdet kvittering"
                    crossOrigin="anonymous"
                    draggable={false}
                    style={{ width: '100%', display: 'block', opacity: hideAll ? 0.04 : 1 }}
                  />

                  {hideAll ? (
                    <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '16px', textAlign: 'center', color: '#f8fafc' }}>
                      <Lock size={28} color="#5eead4" />
                      <div style={{ fontSize: '14px', fontWeight: '800', marginTop: '8px' }}>Hele bildet er skjult av hensyn til personvern</div>
                      <div style={{ fontSize: '12px', color: '#cbd5e1', marginTop: '4px' }}>Bruk «Kjøpsoversikt (PNG)» eller slå av «Skjul alt» for manuell sladding.</div>
                    </div>
                  ) : (
                    <>
                      {autoBoxes.map((b, i) => (
                        <div
                          key={`a-${i}`}
                          style={{
                            position: 'absolute',
                            top: `${b.ymin / 10}%`,
                            left: `${b.xmin / 10}%`,
                            height: `${(b.ymax - b.ymin) / 10}%`,
                            width: `${(b.xmax - b.xmin) / 10}%`,
                            background: '#0c2941',
                            pointerEvents: 'none'
                          }}
                        />
                      ))}
                      {hidePrice && priceBoxes.map((b, i) => (
                        <div
                          key={`p-${i}`}
                          style={{
                            position: 'absolute',
                            top: `${b.ymin / 10}%`,
                            left: `${b.xmin / 10}%`,
                            height: `${(b.ymax - b.ymin) / 10}%`,
                            width: `${(b.xmax - b.xmin) / 10}%`,
                            background: '#0c2941',
                            pointerEvents: 'none'
                          }}
                        />
                      ))}
                      {manualBoxes.map((b, i) => (
                        <div
                          key={`m-${i}`}
                          style={{
                            position: 'absolute',
                            top: `${b.ymin / 10}%`,
                            left: `${b.xmin / 10}%`,
                            height: `${(b.ymax - b.ymin) / 10}%`,
                            width: `${(b.xmax - b.xmin) / 10}%`,
                            background: '#0c2941',
                            pointerEvents: 'none'
                          }}
                        />
                      ))}
                      {activeDragBox && (
                        <div
                          style={{
                            position: 'absolute',
                            top: `${activeDragBox.ymin / 10}%`,
                            left: `${activeDragBox.xmin / 10}%`,
                            height: `${(activeDragBox.ymax - activeDragBox.ymin) / 10}%`,
                            width: `${(activeDragBox.xmax - activeDragBox.xmin) / 10}%`,
                            background: 'rgba(12, 41, 65, 0.85)',
                            border: '1.5px dashed #5eead4',
                            pointerEvents: 'none'
                          }}
                        />
                      )}
                    </>
                  )}
                </div>
              </div>
            )}

            {/* B) SEPARAT KJØPSOVERSIKT (PNG) */}
            {(resaleMode === 'summary' || isPdfActive || !activeImageUrl) && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div style={{ fontSize: '12px', fontWeight: '700', color: '#0c2941' }}>
                  Velg hvilke godkjente felt som skal vises i kjøpsoversikten:
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '8px' }}>
                  {[
                    { key: 'season', label: `Sesong / årsmodell (${ski.season || 'tom'})` },
                    { key: 'usageCondition', label: `Bruk (${ski.usageCondition || 'Ukjent'})` },
                    { key: 'priorKm', label: `Tidligere km (${formatPriorKm(ski.priorKm)})` },
                    { key: 'purchaseDate', label: `Kjøpsdato (${formatPurchaseDateNb(ski.purchaseDate)})` },
                    { key: 'purchaseStore', label: `Butikk (${ski.purchaseStore || 'tom'})` },
                    { key: 'purchasePrice', label: `Pris (${formatPriceNok(ski.purchasePrice)})` }
                  ].map((opt) => (
                    <label
                      key={opt.key}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        minHeight: '44px',
                        background: '#ffffff',
                        border: '1px solid #cbd5e1',
                        borderRadius: '10px',
                        padding: '8px 10px',
                        fontSize: '12px',
                        fontWeight: '600',
                        color: '#0c2941',
                        cursor: 'pointer'
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(approvedSummaryFields[opt.key])}
                        onChange={(e) => {
                          setApprovedSummaryFields((prev) => ({ ...prev, [opt.key]: e.target.checked }));
                          clearPreview();
                        }}
                      />
                      <span>{opt.label}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            <button
              type="button"
              disabled={resaleBusy}
              onClick={handleGeneratePreview}
              style={{ minHeight: '44px', background: '#0c2941', color: '#ffffff', border: 'none', borderRadius: '10px', padding: '10px 14px', fontSize: '13px', fontWeight: '700', cursor: resaleBusy ? 'wait' : 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
            >
              <Eye size={15} color="#2dd4bf" />
              <span>{resaleBusy ? 'Lager forhåndsvisning...' : 'Lag forhåndsvisning (PNG)'}</span>
            </button>

            {previewUrl && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', background: '#ffffff', border: '1.5px solid #0d9488', borderRadius: '12px', padding: '12px' }}>
                <div style={{ fontSize: '12px', fontWeight: '800', color: '#0f766e' }}>
                  Forhåndsvisning av ferdig flat PNG-kopi (uten metadata)
                </div>
                <img
                  src={previewUrl}
                  alt="Forhåndsvisning av ferdig fil for videresalg"
                  style={{ width: '100%', maxHeight: '360px', objectFit: 'contain', borderRadius: '8px', border: '1px solid #e2e8f0', display: 'block' }}
                />

                <label style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', fontSize: '12px', fontWeight: '700', color: '#0c2941', cursor: 'pointer', lineHeight: 1.4 }}>
                  <input
                    type="checkbox"
                    checked={manualCheckConfirmed}
                    onChange={(e) => setManualCheckConfirmed(e.target.checked)}
                    style={{ marginTop: '2px' }}
                  />
                  <span>Jeg har kontrollert forhåndsvisningen og bekrefter at navn, kontaktinfo, betalingsdata, strekkoder og andre varer ikke er synlige.</span>
                </label>

                <button
                  type="button"
                  disabled={!manualCheckConfirmed}
                  onClick={handleDownloadPreview}
                  style={{
                    minHeight: '46px',
                    background: manualCheckConfirmed ? '#0d9488' : '#cbd5e1',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '10px',
                    padding: '10px 16px',
                    fontSize: '14px',
                    fontWeight: '700',
                    cursor: manualCheckConfirmed ? 'pointer' : 'not-allowed',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px'
                  }}
                >
                  <Download size={16} />
                  <span>Last ned godkjent PNG</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

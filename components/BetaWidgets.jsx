'use client';

import { useState, useRef, useEffect } from 'react';
import {
  APP_VERSION,
  INVITE_URL,
  INVITE_SHARE_TITLE,
  INVITE_SHARE_TEXT,
  FEEDBACK_BUCKET,
  FEEDBACK_CATEGORIES,
  buildFeedbackScreenshotPath,
  compressImageWithoutExif,
  sanitizePagePath,
  validateFeedbackForm,
  buildFeedbackPayload,
  getOrCreateFeedbackClientHash,
  checkLocalFeedbackCooldown,
  recordLocalFeedbackTimestamp
} from '../lib/betaFeatures';
import { makeUuid } from '../lib/supabaseSync';
import {
  Share2,
  Copy,
  Check,
  UserPlus,
  MessageSquare,
  X,
  Upload,
  Trash2,
  Lock,
  AlertTriangle
} from './Icons';

// Tydelig, rolig BETA-merke ved logo på både nettside og app
export function BetaBadge({ dark = false }) {
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        padding: '2px 6px',
        fontSize: '10px',
        fontWeight: '800',
        letterSpacing: '0.08em',
        lineHeight: 1.2,
        borderRadius: '5px',
        border: dark ? '1px solid rgba(125,211,252,0.5)' : '1px solid #bae6fd',
        background: dark ? 'rgba(14,165,233,0.18)' : '#f0f9ff',
        color: dark ? '#e0f2fe' : '#0369a1',
        textTransform: 'uppercase',
        verticalAlign: 'middle',
        flexShrink: 0
      }}
    >
      BETA
    </span>
  );
}

// Gjenbrukbar «Inviter en skiløper» med native deling + kopier lenke (ingen persondata)
export function InviteSkierControl({ variant = 'card', dark = false }) {
  const [copied, setCopied] = useState(false);
  const [shareNote, setShareNote] = useState('');
  const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const handleCopy = async () => {
    setShareNote('');
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(INVITE_URL);
      } else {
        throw new Error('no-clipboard');
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 2600);
    } catch {
      setShareNote('Klarte ikke å kopiere automatisk. Kopier lenken manuelt: ' + INVITE_URL);
    }
  };

  const handleNativeShare = async () => {
    setShareNote('');
    try {
      await navigator.share({
        title: INVITE_SHARE_TITLE,
        text: INVITE_SHARE_TEXT,
        url: INVITE_URL
      });
    } catch (err) {
      if (err?.name !== 'AbortError') {
        handleCopy();
      }
    }
  };

  if (variant === 'compact') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          {canNativeShare ? (
            <button
              type="button"
              onClick={handleNativeShare}
              style={{
                minHeight: '44px',
                background: dark ? 'rgba(255,255,255,0.12)' : '#f0f9ff',
                color: dark ? '#ffffff' : '#0c2941',
                border: dark ? '1px solid rgba(255,255,255,0.28)' : '1px solid #bae6fd',
                borderRadius: '11px',
                padding: '9px 14px',
                fontSize: '13px',
                fontWeight: '700',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '7px'
              }}
            >
              <UserPlus size={15} color={dark ? '#7dd3fc' : '#0284c7'} />
              <span>Inviter en skiløper</span>
            </button>
          ) : null}
          <button
            type="button"
            onClick={handleCopy}
            style={{
              minHeight: '44px',
              background: dark ? 'rgba(255,255,255,0.08)' : '#ffffff',
              color: dark ? '#e0f2fe' : '#0c2941',
              border: dark ? '1px solid rgba(255,255,255,0.22)' : '1px solid #cbd5e1',
              borderRadius: '11px',
              padding: '9px 14px',
              fontSize: '13px',
              fontWeight: '700',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '7px'
            }}
          >
            {copied ? <Check size={15} color="#0d9488" /> : (canNativeShare ? <Copy size={14} /> : <UserPlus size={15} color={dark ? '#7dd3fc' : '#0284c7'} />)}
            <span>{copied ? 'Lenke kopiert' : (canNativeShare ? 'Kopier lenke' : 'Inviter en skiløper')}</span>
          </button>
        </div>
        {shareNote && (
          <div style={{ fontSize: '12px', color: dark ? '#e0f2fe' : '#475569', wordBreak: 'break-all' }}>
            {shareNote}
          </div>
        )}
      </div>
    );
  }

  return (
    <section
      style={{
        background: '#ffffff',
        border: '1px solid #bae6fd',
        borderRadius: '18px',
        padding: '16px',
        display: 'flex',
        flexDirection: 'column',
        gap: '10px'
      }}
    >
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
        <div style={{ width: '38px', height: '38px', borderRadius: '11px', background: '#f0f9ff', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          <UserPlus size={18} color="#0284c7" />
        </div>
        <div style={{ minWidth: 0 }}>
          <h3 style={{ margin: 0, fontSize: '15px', fontWeight: '800', color: '#0c2941' }}>
            Inviter en skiløper
          </h3>
          <p style={{ margin: '3px 0 0 0', fontSize: '13px', color: '#475569', lineHeight: 1.45 }}>
            Del SkiPark Pro Beta med en skivenn eller familie. Lenken inneholder ingen persondata.
          </p>
        </div>
      </div>

      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
        {canNativeShare && (
          <button
            type="button"
            onClick={handleNativeShare}
            style={{
              flex: '1 1 150px',
              minHeight: '44px',
              background: '#0c2941',
              color: '#ffffff',
              border: 'none',
              borderRadius: '11px',
              padding: '10px 14px',
              fontSize: '13px',
              fontWeight: '700',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '7px'
            }}
          >
            <Share2 size={15} color="#5eead4" />
            <span>Del invitasjon</span>
          </button>
        )}
        <button
          type="button"
          onClick={handleCopy}
          style={{
            flex: '1 1 150px',
            minHeight: '44px',
            background: copied ? '#f0fdfa' : '#f8fafc',
            color: copied ? '#0f766e' : '#0c2941',
            border: '1px solid ' + (copied ? '#5eead4' : '#cbd5e1'),
            borderRadius: '11px',
            padding: '10px 14px',
            fontSize: '13px',
            fontWeight: '700',
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '7px'
          }}
        >
          {copied ? <Check size={15} color="#0d9488" /> : <Copy size={15} color="#0284c7" />}
          <span>{copied ? 'Lenke kopiert!' : 'Kopier lenke'}</span>
        </button>
      </div>

      {shareNote && (
        <div style={{ fontSize: '12px', color: '#475569', wordBreak: 'break-all' }}>
          {shareNote}
        </div>
      )}
    </section>
  );
}

// Mobilvennlig modal for «Gi tilbakemelding» (insert-only til public.beta_feedback)
export function FeedbackModal({ open, onClose, supabase, user, isCloudMode, pagePath }) {
  const fileInputRef = useRef(null);
  const descRef = useRef(null);

  const [category, setCategory] = useState('forbedring');
  const [description, setDescription] = useState('');
  const [email, setEmail] = useState('');
  const [honeypot, setHoneypot] = useState('');
  const [screenshot, setScreenshot] = useState(null); // { file, mimeType, fileName, previewUrl }
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const safePath = sanitizePagePath(
    pagePath || (typeof window !== 'undefined' ? window.location.pathname : '/')
  );

  useEffect(() => {
    if (!open) return;
    setErrorMsg('');
    setSubmitted(false);
    const t = setTimeout(() => descRef.current?.focus(), 40);
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(t);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  const clearScreenshot = () => {
    setScreenshot((prev) => {
      if (prev?.previewUrl) URL.revokeObjectURL(prev.previewUrl);
      return null;
    });
  };

  useEffect(() => {
    return () => {
      if (screenshot?.previewUrl) URL.revokeObjectURL(screenshot.previewUrl);
    };
  }, [screenshot]);

  const handleClose = () => {
    clearScreenshot();
    setErrorMsg('');
    setSubmitted(false);
    onClose();
  };

  const handlePickScreenshot = async (e) => {
    const file = e.target.files?.[0];
    if (e.target) e.target.value = '';
    if (!file) return;
    setErrorMsg('');

    if (!isCloudMode || !supabase || !user?.id) {
      setErrorMsg('Skjermbilde krever innlogget konto.');
      return;
    }

    try {
      const compressed = await compressImageWithoutExif(file, { maxDimension: 1400, quality: 0.8 });
      const previewUrl = URL.createObjectURL(compressed.file);
      setScreenshot((prev) => {
        if (prev?.previewUrl) URL.revokeObjectURL(prev.previewUrl);
        return { ...compressed, previewUrl };
      });
    } catch (err) {
      setErrorMsg(err?.message || 'Kunne ikke bruke bildet.');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    const validationError = validateFeedbackForm({ category, description, email, honeypot });
    if (validationError) {
      setErrorMsg(validationError);
      return;
    }

    const cooldown = checkLocalFeedbackCooldown();
    if (!cooldown.ok) {
      setErrorMsg(`Vent ${cooldown.waitSeconds} sekunder før du sender en ny tilbakemelding.`);
      return;
    }

    if (!supabase) {
      setErrorMsg('Tilbakemelding krever tilkobling til Supabase (ikke konfigurert i dette miljøet).');
      return;
    }

    setSubmitting(true);
    try {
      let screenshotPath = null;
      const canAttach = Boolean(screenshot?.file && isCloudMode && user?.id);

      if (canAttach) {
        const candidatePath = buildFeedbackScreenshotPath(user.id, screenshot.mimeType, makeUuid());
        const { error: upErr } = await supabase.storage
          .from(FEEDBACK_BUCKET)
          .upload(candidatePath, screenshot.file, {
            contentType: screenshot.mimeType,
            upsert: false,
            cacheControl: '0'
          });
        if (upErr) {
          const msg = String(upErr.message || '');
          if (/bucket/i.test(msg) || /not found/i.test(msg)) {
            throw new Error('Lagringsbøtte for skjermbilder er ikke satt opp ennå. Fjern skjermbildet eller kjør SQL-migrasjonen først.');
          }
          throw new Error('Kunne ikke laste opp skjermbildet: ' + msg);
        }
        screenshotPath = candidatePath;
      }

      const payload = buildFeedbackPayload({
        category,
        description,
        email,
        screenshotPath,
        pagePath: safePath,
        appVersion: APP_VERSION,
        userId: isCloudMode && user?.id ? user.id : null,
        clientHash: getOrCreateFeedbackClientHash(),
        honeypot,
        clientTimestamp: new Date().toISOString()
      });

      // Strengt insert-only (ingen .select() siden klienter ikke har SELECT-rettighet)
      const { error: insErr } = await supabase
        .from('beta_feedback')
        .insert(payload);

      if (insErr) {
        const msg = String(insErr.message || '');
        if (/relation .*beta_feedback.* does not exist/i.test(msg)) {
          throw new Error('Tilbakemeldingstabellen er ikke opprettet ennå. Kjør migrasjonen 20261225_ski_beta.sql først.');
        }
        if (/for mange/i.test(msg) || /travlt/i.test(msg)) {
          throw new Error(msg);
        }
        throw new Error('Kunne ikke sende tilbakemelding akkurat nå. Prøv igjen senere.');
      }

      recordLocalFeedbackTimestamp();
      setSubmitted(true);
      setDescription('');
      setEmail('');
      setHoneypot('');
      clearScreenshot();
    } catch (err) {
      setErrorMsg(err?.message || 'Kunne ikke sende tilbakemelding.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!open) return null;

  return (
    <div
      onClick={(e) => { if (e.target === e.currentTarget) handleClose(); }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="beta-feedback-title"
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(12,41,65,0.62)',
        zIndex: 100001,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '14px'
      }}
    >
      <div
        style={{
          background: '#ffffff',
          borderRadius: '20px',
          padding: '20px',
          maxWidth: '520px',
          width: '100%',
          maxHeight: '92vh',
          overflowY: 'auto',
          border: '1px solid #cbd5e1',
          boxShadow: '0 20px 50px rgba(12,41,65,0.28)'
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', marginBottom: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <MessageSquare size={18} color="#0284c7" />
            <h2 id="beta-feedback-title" style={{ margin: 0, fontSize: '18px', fontWeight: '800', color: '#0c2941' }}>
              Gi tilbakemelding
            </h2>
            <BetaBadge />
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Lukk tilbakemelding"
            style={{ minWidth: '44px', minHeight: '44px', background: '#f1f5f9', border: 'none', borderRadius: '10px', color: '#334155', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
          >
            <X size={18} />
          </button>
        </div>

        {submitted ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', padding: '8px 0' }}>
            <div style={{ background: '#f0fdfa', border: '1px solid #5eead4', borderRadius: '14px', padding: '16px', display: 'flex', alignItems: 'flex-start', gap: '10px', color: '#0c2941' }}>
              <Check size={20} color="#0d9488" style={{ flexShrink: 0, marginTop: '1px' }} />
              <div>
                <div style={{ fontWeight: '800', fontSize: '15px' }}>Takk for tilbakemeldingen!</div>
                <div style={{ fontSize: '13px', color: '#334155', marginTop: '4px', lineHeight: 1.45 }}>
                  Meldingen er lagret privat og brukes til å gjøre SkiPark Pro bedre i beta.
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={handleClose}
              style={{ minHeight: '46px', background: '#0c2941', color: '#ffffff', border: 'none', borderRadius: '12px', fontSize: '14px', fontWeight: '700', cursor: 'pointer' }}
            >
              Lukk
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {/* Skjult honeypot-felt mot automatiske boter */}
            <input
              type="text"
              name="website"
              tabIndex={-1}
              autoComplete="off"
              value={honeypot}
              onChange={(e) => setHoneypot(e.target.value)}
              style={{ position: 'absolute', left: '-9999px', opacity: 0, height: 0, width: 0 }}
              aria-hidden="true"
            />

            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#0c2941', marginBottom: '6px' }}>
                Kategori
              </label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                {FEEDBACK_CATEGORIES.map((c) => {
                  const active = category === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setCategory(c.id)}
                      aria-pressed={active}
                      style={{
                        minHeight: '44px',
                        padding: '8px 12px',
                        borderRadius: '10px',
                        fontSize: '13px',
                        fontWeight: '700',
                        cursor: 'pointer',
                        border: active ? '1.5px solid #0c2941' : '1px solid #cbd5e1',
                        background: active ? '#0c2941' : '#f8fafc',
                        color: active ? '#ffffff' : '#334155'
                      }}
                    >
                      {c.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                <label htmlFor="beta-feedback-desc" style={{ fontSize: '12px', fontWeight: '700', color: '#0c2941' }}>
                  Beskrivelse *
                </label>
                <span style={{ fontSize: '11px', color: '#64748b' }}>
                  {description.trim().length}/2000
                </span>
              </div>
              <textarea
                id="beta-feedback-desc"
                ref={descRef}
                rows="4"
                required
                minLength={10}
                maxLength={2000}
                value={description}
                onChange={(e) => { setDescription(e.target.value); if (errorMsg) setErrorMsg(''); }}
                placeholder="Beskriv kort hva som skjedde, eller hva vi bør forbedre..."
                style={{ width: '100%', border: '1px solid #cbd5e1', borderRadius: '11px', padding: '10px 12px', fontSize: '14px', lineHeight: 1.45, boxSizing: 'border-box', color: '#0c2941' }}
              />
            </div>

            <div>
              <label htmlFor="beta-feedback-email" style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#0c2941', marginBottom: '4px' }}>
                E-post (frivillig – hvis du ønsker svar)
              </label>
              <input
                id="beta-feedback-email"
                type="email"
                maxLength={254}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="navn@eksempel.no"
                style={{ width: '100%', minHeight: '44px', border: '1px solid #cbd5e1', borderRadius: '11px', padding: '10px 12px', fontSize: '14px', boxSizing: 'border-box', color: '#0c2941' }}
              />
            </div>

            <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '11px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '12px', fontWeight: '700', color: '#0c2941' }}>
                  Skjermbilde (frivillig)
                </span>
                {isCloudMode && user?.id ? (
                  <>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      style={{ display: 'none' }}
                      onChange={handlePickScreenshot}
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      style={{ minHeight: '44px', background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '9px', padding: '6px 12px', fontSize: '12px', fontWeight: '700', color: '#0c2941', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                    >
                      <Upload size={14} color="#0284c7" />
                      <span>{screenshot ? 'Bytt bilde' : 'Legg ved bilde'}</span>
                    </button>
                  </>
                ) : (
                  <span style={{ fontSize: '11px', color: '#64748b', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                    <Lock size={12} />
                    <span>Krever innlogging</span>
                  </span>
                )}
              </div>

              {screenshot && (
                <div style={{ marginTop: '8px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '9px', padding: '8px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                    <img
                      src={screenshot.previewUrl}
                      alt="Vedlagt skjermbilde"
                      style={{ width: '44px', height: '44px', objectFit: 'cover', borderRadius: '6px', flexShrink: 0 }}
                    />
                    <span style={{ fontSize: '12px', fontWeight: '600', color: '#0c2941', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {screenshot.fileName}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={clearScreenshot}
                    aria-label="Fjern skjermbilde"
                    style={{ minWidth: '44px', minHeight: '44px', background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '8px', color: '#b91c1c', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              )}
              <div style={{ fontSize: '11px', color: '#64748b', marginTop: '6px' }}>
                {isCloudMode && user?.id
                  ? 'Skjermbilder komprimeres uten EXIF og lagres privat.'
                  : 'Logg inn hvis du vil legge ved et privat skjermbilde.'}
              </div>
            </div>

            <div style={{ fontSize: '11px', color: '#64748b', background: '#f8fafc', borderRadius: '10px', padding: '8px 10px', lineHeight: 1.45 }}>
              Ved innsending lagres kun: side <strong>{safePath}</strong> (uten parametere), versjon <strong>{APP_VERSION}</strong> og tidspunkt. Ingen andre brukere kan lese tilbakemeldinger.
            </div>

            {errorMsg && (
              <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '10px', padding: '9px 11px', fontSize: '12px', color: '#991b1b', fontWeight: '700', display: 'flex', alignItems: 'flex-start', gap: '6px' }}>
                <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: '1px' }} />
                <span>{errorMsg}</span>
              </div>
            )}

            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                type="submit"
                disabled={submitting}
                style={{ flex: 1, minHeight: '46px', background: '#0c2941', color: '#ffffff', border: 'none', borderRadius: '11px', fontSize: '14px', fontWeight: '700', cursor: submitting ? 'wait' : 'pointer', opacity: submitting ? 0.75 : 1 }}
              >
                {submitting ? 'Sender...' : 'Send tilbakemelding'}
              </button>
              <button
                type="button"
                onClick={handleClose}
                style={{ minHeight: '46px', background: '#f1f5f9', color: '#334155', border: '1px solid #cbd5e1', borderRadius: '11px', padding: '0 14px', fontSize: '13px', fontWeight: '700', cursor: 'pointer' }}
              >
                Avbryt
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

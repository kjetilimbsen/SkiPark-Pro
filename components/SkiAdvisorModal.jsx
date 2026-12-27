'use client';

import { useState, useEffect, useRef } from 'react';
import {
  X,
  Send,
  Trash2,
  Sparkles,
  Calendar,
  MapPin,
  Info,
  AlertCircle,
  MessageSquare,
  ChevronRight,
  ShieldCheck,
  Loader2,
  BookOpen
} from 'lucide-react';
import {
  ADVISOR_SUGGESTIONS,
  ADVISOR_PRIVACY_NOTE,
  MAX_QUESTION_LENGTH,
  sanitizeQuestionText,
  sanitizeAdvisorFilter,
  parseQuestionLocally,
  mergeFollowUpFilter,
  runAdvisorQuery
} from '../lib/skiAdvisor';
import { getOsloTodayIso } from '../lib/experienceLog';
import { getActiveCloudSession, isRealCloudUser } from '../lib/supabaseSync';
import { BetaBadge } from './BetaWidgets';

export default function SkiAdvisorModal({
  open,
  onClose,
  skis = [],
  activeMemberId = null,
  memberName = 'Meg',
  initialSelectedSkiId = null,
  initialScope = 'all_active',
  dataRevision = '',
  todayContext = null,
  supabase = null,
  user = null,
  isCloudMode = false,
  onOpenSki = null
}) {
  const [scope, setScope] = useState(initialSelectedSkiId ? initialScope : 'all_active');
  const [messages, setMessages] = useState([]);
  const [lastFilter, setLastFilter] = useState(null);
  const [inputText, setInputText] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [statusNotice, setStatusNotice] = useState('');
  const [showPrivacyInfo, setShowPrivacyInfo] = useState(false);

  const abortRef = useRef(null);
  const requestSeqRef = useRef(0);
  const epochRef = useRef(0);
  const openRef = useRef(open);
  const listEndRef = useRef(null);
  const inputRef = useRef(null);

  openRef.current = open;

  const abortInFlight = () => {
    if (abortRef.current) {
      try {
        abortRef.current.abort();
      } catch {
        // Ignorer avbruddsfeil
      }
      abortRef.current = null;
    }
    requestSeqRef.current += 1;
    setAiLoading(false);
  };

  const resetAllState = (nextScope = initialSelectedSkiId ? initialScope : 'all_active') => {
    abortInFlight();
    epochRef.current += 1;
    setMessages([]);
    setLastFilter(null);
    setInputText('');
    setStatusNotice('');
    setShowPrivacyInfo(false);
    setScope(nextScope);
  };

  // Nullstill og avbryt pågående kall når modal lukkes/åpnes, eller når konto/løper/valgt par/data endres
  useEffect(() => {
    if (!open) {
      resetAllState(initialSelectedSkiId ? initialScope : 'all_active');
      return;
    }
    resetAllState(initialSelectedSkiId ? initialScope : 'all_active');
    const timer = setTimeout(() => {
      inputRef.current?.focus();
    }, 60);
    return () => {
      clearTimeout(timer);
      abortInFlight();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, user?.id, activeMemberId, initialSelectedSkiId, initialScope, dataRevision]);

  // Esc lukker dialogen trygt
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        handleClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Hold nyeste svar synlig uten å tvinge urolig hopping
  useEffect(() => {
    if (messages.length > 0) {
      listEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [messages.length]);

  if (!open) return null;

  const activeMemberSkis = Array.isArray(skis)
    ? skis.filter((s) => s && !s.deleted && (!activeMemberId || !s.memberId || s.memberId === activeMemberId || s.memberId === 'all'))
    : [];
  const selectedSki = initialSelectedSkiId
    ? activeMemberSkis.find((s) => s.id === initialSelectedSkiId) || null
    : null;
  const effectiveScope = selectedSki ? scope : 'all_active';
  const isAuthenticatedCloud = Boolean(isCloudMode && supabase && isRealCloudUser(user));

  const handleClose = () => {
    resetAllState(initialSelectedSkiId ? initialScope : 'all_active');
    if (onClose) onClose();
  };

  const handleClear = () => {
    resetAllState(effectiveScope);
    inputRef.current?.focus();
  };

  const executeLocalFilter = (questionText, rawFilter, modeLabel, noticeText = '') => {
    const todayIso = getOsloTodayIso();
    const withScope = sanitizeAdvisorFilter({ ...rawFilter, scope: effectiveScope }, { defaultScope: effectiveScope });
    const merged = mergeFollowUpFilter(lastFilter, withScope, questionText);
    const result = runAdvisorQuery(merged, {
      skis: activeMemberSkis,
      activeMemberId,
      selectedSkiId: selectedSki?.id || null,
      todayIso,
      todayContext
    });

    setLastFilter(merged.intent === 'unknown' ? null : merged);
    setMessages((prev) => [
      ...prev,
      {
        id: `u-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        role: 'user',
        text: questionText
      },
      {
        id: `a-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        role: 'assistant',
        modeLabel,
        notice: noticeText,
        ...result
      }
    ]);
  };

  const runLocalQuestion = (rawQuestion) => {
    const cleanQ = sanitizeQuestionText(rawQuestion);
    if (!cleanQ) {
      setStatusNotice('Skriv et kort spørsmål eller velg et av forslagene.');
      return;
    }
    // Avbryt evt. gammel ventende AI-forespørsel slik at sent svar ikke overstyrer dette
    abortInFlight();
    setStatusNotice('');
    setInputText('');

    const parsed = parseQuestionLocally(cleanQ, {
      defaultScope: effectiveScope,
      todayIso: getOsloTodayIso(),
      availableSkis: activeMemberSkis
    });
    executeLocalFilter(cleanQ, parsed, 'Lokal tolkning');
  };

  const runAiAssistedQuestion = async (rawQuestion) => {
    const cleanQ = sanitizeQuestionText(rawQuestion);
    if (!cleanQ || cleanQ.length < 2) {
      setStatusNotice('Skriv et spørsmål først før du velger AI-tolking.');
      return;
    }
    if (!isAuthenticatedCloud) {
      setStatusNotice('Valgfri AI-tolking krever innlogging med konto. Trykk «Spør lokalt» – det virker alltid, også i demo.');
      return;
    }

    abortInFlight();
    const controller = new AbortController();
    abortRef.current = controller;
    const seq = ++requestSeqRef.current;
    const epoch = epochRef.current;

    setAiLoading(true);
    setStatusNotice('Tolker kun selve spørsmålet med AI (ingen logger eller notater sendes)...');

    const isStale = () =>
      !openRef.current ||
      controller.signal.aborted ||
      seq !== requestSeqRef.current ||
      epoch !== epochRef.current;

    try {
      const session = await getActiveCloudSession(supabase, user);
      const accessToken = session?.access_token || '';
      if (isStale()) return;

      if (!accessToken) {
        setAiLoading(false);
        setStatusNotice('Kunne ikke bekrefte aktiv innlogging – brukte lokalt søk i stedet.');
        setInputText('');
        const localParsed = parseQuestionLocally(cleanQ, {
          defaultScope: effectiveScope,
          todayIso: getOsloTodayIso(),
          availableSkis: activeMemberSkis
        });
        executeLocalFilter(cleanQ, localParsed, 'Lokal tolkning (fallback)', 'Innlogging manglet for AI-tolking.');
        return;
      }

      const timeoutId = setTimeout(() => controller.abort(), 9500);
      let res;
      let data = null;
      try {
        // Sender KUN { question } — aldri logger, notater, skidata, profil eller posisjon!
        res = await fetch('/api/advisor/parse', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${accessToken}`
          },
          body: JSON.stringify({ question: cleanQ }),
          signal: controller.signal,
          cache: 'no-store'
        });
        data = await res.json().catch(() => null);
      } finally {
        clearTimeout(timeoutId);
      }

      if (isStale()) return;

      if (!res?.ok || !data?.ok || !data?.filter) {
        const fallbackMsg = data?.error || 'AI-tolking var utilgjengelig – brukte lokalt søk i stedet.';
        setAiLoading(false);
        setStatusNotice(fallbackMsg);
        setInputText('');
        const localParsed = parseQuestionLocally(cleanQ, {
          defaultScope: effectiveScope,
          todayIso: getOsloTodayIso(),
          availableSkis: activeMemberSkis
        });
        executeLocalFilter(cleanQ, localParsed, 'Lokal tolkning (fallback)', fallbackMsg);
        return;
      }

      setAiLoading(false);
      setStatusNotice('');
      setInputText('');
      const safeAiFilter = sanitizeAdvisorFilter(data.filter, { defaultScope: effectiveScope });
      executeLocalFilter(cleanQ, safeAiFilter, 'AI-filter · lokalt svar');
    } catch {
      if (isStale()) return;
      const fallbackMsg = 'AI-tolking svarte ikke i tide – brukte lokalt søk i stedet.';
      setAiLoading(false);
      setStatusNotice(fallbackMsg);
      setInputText('');
      const localParsed = parseQuestionLocally(cleanQ, {
        defaultScope: effectiveScope,
        todayIso: getOsloTodayIso(),
        availableSkis: activeMemberSkis
      });
      executeLocalFilter(cleanQ, localParsed, 'Lokal tolkning (fallback)', fallbackMsg);
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    runLocalQuestion(inputText);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Skirådgiveren beta"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1200,
        background: 'rgba(12, 41, 65, 0.56)',
        display: 'flex',
        alignItems: 'flex-end',
        justifyContent: 'center',
        padding: '12px'
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '540px',
          maxHeight: '90vh',
          background: '#ffffff',
          borderRadius: '20px',
          border: '1px solid #cbd5e1',
          boxShadow: '0 20px 48px rgba(12, 41, 65, 0.25)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden'
        }}
      >
        {/* TOPP */}
        <div
          style={{
            background: '#0c2941',
            color: '#ffffff',
            padding: '14px 16px',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px'
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
              <MessageSquare size={18} color="#5eead4" style={{ flexShrink: 0 }} />
              <span style={{ fontSize: '16px', fontWeight: '800', letterSpacing: '-0.01em' }}>
                Skirådgiveren
              </span>
              <BetaBadge />
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <button
                type="button"
                onClick={handleClear}
                aria-label="Tøm samtale"
                style={{
                  minHeight: '44px',
                  minWidth: '44px',
                  padding: '0 10px',
                  borderRadius: '10px',
                  border: '1px solid rgba(255,255,255,0.22)',
                  background: 'rgba(255,255,255,0.08)',
                  color: '#ffffff',
                  fontSize: '12px',
                  fontWeight: '700',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px'
                }}
              >
                <Trash2 size={14} />
                <span>Tøm</span>
              </button>
              <button
                type="button"
                onClick={handleClose}
                aria-label="Lukk Skirådgiveren"
                style={{
                  minHeight: '44px',
                  minWidth: '44px',
                  borderRadius: '10px',
                  border: '1px solid rgba(255,255,255,0.22)',
                  background: 'rgba(255,255,255,0.12)',
                  color: '#ffffff',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
              >
                <X size={18} />
              </button>
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px', fontSize: '12px', color: '#bae6fd' }}>
            <span>
              Løper: <strong style={{ color: '#ffffff' }}>{memberName}</strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {effectiveScope === 'selected' && selectedSki
                ? `Par: ${selectedSki.skiNumber ? `${selectedSki.skiNumber} ` : ''}${selectedSki.brand} ${selectedSki.model}`
                : `Alle aktive ski (${activeMemberSkis.length})`}
            </span>
          </div>

          {selectedSki && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '6px' }}>
              <button
                type="button"
                aria-pressed={effectiveScope === 'selected'}
                onClick={() => {
                  abortInFlight();
                  setScope('selected');
                  setLastFilter((prev) => (prev ? { ...prev, scope: 'selected' } : null));
                }}
                style={{
                  minHeight: '40px',
                  borderRadius: '10px',
                  border: effectiveScope === 'selected' ? '1px solid #5eead4' : '1px solid rgba(255,255,255,0.2)',
                  background: effectiveScope === 'selected' ? 'rgba(94,234,212,0.18)' : 'rgba(255,255,255,0.06)',
                  color: effectiveScope === 'selected' ? '#ffffff' : '#cbd5e1',
                  fontSize: '12px',
                  fontWeight: '700',
                  cursor: 'pointer'
                }}
              >
                Valgt par
              </button>
              <button
                type="button"
                aria-pressed={effectiveScope === 'all_active'}
                onClick={() => {
                  abortInFlight();
                  setScope('all_active');
                  setLastFilter((prev) => (prev ? { ...prev, scope: 'all_active' } : null));
                }}
                style={{
                  minHeight: '40px',
                  borderRadius: '10px',
                  border: effectiveScope === 'all_active' ? '1px solid #5eead4' : '1px solid rgba(255,255,255,0.2)',
                  background: effectiveScope === 'all_active' ? 'rgba(94,234,212,0.18)' : 'rgba(255,255,255,0.06)',
                  color: effectiveScope === 'all_active' ? '#ffffff' : '#cbd5e1',
                  fontSize: '12px',
                  fontWeight: '700',
                  cursor: 'pointer'
                }}
              >
                Alle aktive ski ({activeMemberSkis.length})
              </button>
            </div>
          )}
        </div>

        {/* PERSONVERN-LINJE */}
        <div
          style={{
            background: '#f0f9ff',
            borderBottom: '1px solid #bae6fd',
            padding: '8px 14px',
            display: 'flex',
            flexDirection: 'column',
            gap: '6px'
          }}
        >
          <button
            type="button"
            aria-expanded={showPrivacyInfo}
            onClick={() => setShowPrivacyInfo((v) => !v)}
            style={{
              background: 'transparent',
              border: 'none',
              padding: 0,
              textAlign: 'left',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
              cursor: 'pointer',
              color: '#0c2941',
              fontSize: '11px',
              fontWeight: '700',
              minHeight: '28px'
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <ShieldCheck size={14} color="#0369a1" style={{ flexShrink: 0 }} />
              <span>Lokalt søk · Samtalen lagres eller deles ikke</span>
            </span>
            <span style={{ color: '#0369a1', flexShrink: 0 }}>{showPrivacyInfo ? 'Skjul' : 'Personvern'}</span>
          </button>
          {showPrivacyInfo && (
            <p style={{ margin: 0, fontSize: '11px', color: '#334155', lineHeight: 1.45 }}>
              {ADVISOR_PRIVACY_NOTE}
            </p>
          )}
        </div>

        {/* SAMTALEOMRÅDE */}
        <div
          style={{
            flex: 1,
            overflowY: 'auto',
            padding: '14px',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px',
            background: '#f8fafc',
            minHeight: '220px'
          }}
        >
          {messages.length === 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div
                style={{
                  background: '#ffffff',
                  border: '1px solid #e2e8f0',
                  borderRadius: '14px',
                  padding: '12px 14px',
                  fontSize: '13px',
                  color: '#334155',
                  lineHeight: 1.45
                }}
              >
                <div style={{ fontWeight: '800', color: '#0c2941', marginBottom: '4px' }}>
                  Spør om dine egne ski og erfaringer
                </div>
                <div>
                  Jeg svarer kun ut fra dine registrerte erfaringer, notater, prepp og rangeringen på I dag.
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <div style={{ fontSize: '11px', fontWeight: '800', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                  Forslag til spørsmål
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {ADVISOR_SUGGESTIONS.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => runLocalQuestion(s)}
                      style={{
                        minHeight: '44px',
                        textAlign: 'left',
                        background: '#ffffff',
                        border: '1px solid #cbd5e1',
                        borderRadius: '12px',
                        padding: '10px 12px',
                        fontSize: '13px',
                        fontWeight: '700',
                        color: '#0c2941',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '8px'
                      }}
                    >
                      <span>{s}</span>
                      <ChevronRight size={16} color="#64748b" style={{ flexShrink: 0 }} />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: msg.role === 'user' ? 'flex-end' : 'flex-start',
                  gap: '6px'
                }}
              >
                {msg.role === 'user' ? (
                  <div
                    style={{
                      background: '#0c2941',
                      color: '#ffffff',
                      borderRadius: '16px 16px 4px 16px',
                      padding: '10px 13px',
                      fontSize: '13px',
                      fontWeight: '600',
                      maxWidth: '88%',
                      lineHeight: 1.4,
                      overflowWrap: 'anywhere'
                    }}
                  >
                    {msg.text}
                  </div>
                ) : (
                  <div
                    style={{
                      width: '100%',
                      background: msg.insufficientData ? '#fffbeb' : '#ffffff',
                      border: `1px solid ${msg.insufficientData ? '#fde68a' : '#dbe5eb'}`,
                      borderRadius: '16px 16px 16px 4px',
                      padding: '12px 13px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '10px'
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <span style={{ fontSize: '11px', fontWeight: '800', color: '#0369a1', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <BookOpen size={12} />
                        <span>{msg.modeLabel || 'Lokal tolkning'}</span>
                      </span>
                      {msg.insufficientData && (
                        <span style={{ fontSize: '11px', fontWeight: '700', color: '#92400e', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                          <AlertCircle size={12} />
                          <span>Begrenset grunnlag</span>
                        </span>
                      )}
                    </div>

                    <p style={{ margin: 0, fontSize: '13px', color: '#0c2941', fontWeight: '600', lineHeight: 1.45, overflowWrap: 'anywhere' }}>
                      {msg.answerText}
                    </p>

                    {msg.notice && (
                      <div style={{ fontSize: '11px', color: '#475569', background: '#f1f5f9', borderRadius: '8px', padding: '6px 8px', display: 'flex', alignItems: 'center', gap: '5px' }}>
                        <Info size={12} style={{ flexShrink: 0 }} />
                        <span>{msg.notice}</span>
                      </div>
                    )}

                    {Array.isArray(msg.sourceCards) && msg.sourceCards.length > 0 && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        {msg.sourceCards.map((card) => (
                          <div
                            key={card.id}
                            style={{
                              background: '#f8fafc',
                              border: '1px solid #e2e8f0',
                              borderRadius: '12px',
                              padding: '10px 11px',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: '5px',
                              fontSize: '12px'
                            }}
                          >
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px', flexWrap: 'wrap' }}>
                              <div style={{ fontWeight: '800', color: '#0c2941', overflowWrap: 'anywhere' }}>
                                {card.skiLabel}
                              </div>
                              <span style={{ fontSize: '11px', fontWeight: '700', color: '#0f766e', background: '#f0fdfa', border: '1px solid #99f6e4', borderRadius: '6px', padding: '2px 6px' }}>
                                {card.type}
                              </span>
                            </div>

                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', fontSize: '11px', color: '#475569' }}>
                              {card.date && (
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', fontWeight: '600' }}>
                                  <Calendar size={11} />
                                  <span>{card.date}</span>
                                </span>
                              )}
                              {card.location && (
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                                  <MapPin size={11} />
                                  <span>{card.location}</span>
                                </span>
                              )}
                              {card.scoreLabel && (
                                <span style={{ fontWeight: '800', color: '#0c2941' }}>
                                  {card.scoreLabel}
                                </span>
                              )}
                              {card.coverageLabel && (
                                <span style={{ fontWeight: '700', color: card.coverageKind === 'full' ? '#0f766e' : '#92400e' }}>
                                  {card.coverageLabel}
                                </span>
                              )}
                            </div>

                            {card.conditionLabels?.length > 0 && (
                              <div style={{ fontSize: '11px', color: '#334155' }}>
                                {card.conditionLabels.join(' · ')}
                              </div>
                            )}

                            {card.matchedLabels?.length > 0 && (
                              <div style={{ fontSize: '11px', color: '#0f766e' }}>
                                <strong>Matchet:</strong> {card.matchedLabels.join(' · ')}
                              </div>
                            )}

                            {card.missingLabels?.length > 0 && (
                              <div style={{ fontSize: '11px', color: '#64748b' }}>
                                <strong>Mangler:</strong> {card.missingLabels.join(', ')}
                              </div>
                            )}

                            {card.ratings?.length > 0 && (
                              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                                {card.ratings.map((r) => (
                                  <span
                                    key={r.key}
                                    style={{
                                      fontSize: '11px',
                                      fontWeight: '700',
                                      color: r.value <= 2 ? '#991b1b' : '#0f766e',
                                      background: r.value <= 2 ? '#fef2f2' : '#f0fdfa',
                                      border: `1px solid ${r.value <= 2 ? '#fecaca' : '#99f6e4'}`,
                                      borderRadius: '6px',
                                      padding: '2px 6px'
                                    }}
                                  >
                                    {r.label} {r.value}/5
                                  </span>
                                ))}
                              </div>
                            )}

                            {card.excerpt && (
                              <div style={{ fontSize: '12px', color: '#334155', lineHeight: 1.4, overflowWrap: 'anywhere' }}>
                                {card.excerpt}
                              </div>
                            )}

                            {card.prep && (
                              <div style={{ fontSize: '11px', color: '#475569', overflowWrap: 'anywhere' }}>
                                Prepp: {card.prep}
                              </div>
                            )}

                            {card.warnings?.length > 0 && (
                              <div style={{ fontSize: '11px', color: '#991b1b' }}>
                                Merk: {card.warnings.join(' · ')}
                              </div>
                            )}

                            {onOpenSki && card.skiId && (
                              <button
                                type="button"
                                onClick={() => {
                                  handleClose();
                                  onOpenSki(card.skiId);
                                }}
                                style={{
                                  alignSelf: 'flex-start',
                                  minHeight: '36px',
                                  marginTop: '2px',
                                  padding: '4px 10px',
                                  borderRadius: '8px',
                                  border: '1px solid #cbd5e1',
                                  background: '#ffffff',
                                  color: '#0c2941',
                                  fontSize: '11px',
                                  fontWeight: '700',
                                  cursor: 'pointer',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px'
                                }}
                              >
                                <span>Åpne skikort</span>
                                <ChevronRight size={13} />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))
          )}
          <div ref={listEndRef} />
        </div>

        {/* SKJEMA & VALGFRI AI-KNAPP */}
        <form
          onSubmit={handleSubmit}
          style={{
            background: '#ffffff',
            borderTop: '1px solid #e2e8f0',
            padding: '12px 14px',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px'
          }}
        >
          {lastFilter && (
            <div style={{ fontSize: '11px', color: '#0369a1', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '5px' }}>
              <Info size={12} style={{ flexShrink: 0 }} />
              <span>Oppfølging aktiv – spør f.eks. «og ved -5 til 0?» eller «bare klassisk».</span>
            </div>
          )}

          {statusNotice && (
            <div
              role="status"
              style={{
                fontSize: '12px',
                color: '#0c2941',
                background: '#f0f9ff',
                border: '1px solid #bae6fd',
                borderRadius: '10px',
                padding: '7px 10px',
                lineHeight: 1.4
              }}
            >
              {statusNotice}
            </div>
          )}

          <div style={{ display: 'flex', gap: '8px', alignItems: 'stretch' }}>
            <input
              ref={inputRef}
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              maxLength={MAX_QUESTION_LENGTH}
              placeholder="Skriv spørsmål om ski, føre eller temp..."
              aria-label="Spørsmål til Skirådgiveren"
              style={{
                flex: 1,
                minHeight: '44px',
                padding: '10px 12px',
                borderRadius: '12px',
                border: '1px solid #cbd5e1',
                fontSize: '14px',
                color: '#0c2941',
                background: '#f8fafc',
                minWidth: 0
              }}
            />
            <button
              type="submit"
              disabled={!inputText.trim() || aiLoading}
              aria-label="Spør lokalt"
              style={{
                minHeight: '44px',
                padding: '0 14px',
                borderRadius: '12px',
                border: 'none',
                background: inputText.trim() && !aiLoading ? '#0c2941' : '#94a3b8',
                color: '#ffffff',
                fontSize: '13px',
                fontWeight: '800',
                cursor: inputText.trim() && !aiLoading ? 'pointer' : 'not-allowed',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                flexShrink: 0
              }}
            >
              <Send size={15} />
              <span>Spør</span>
            </button>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              disabled={!inputText.trim() || aiLoading}
              onClick={() => runAiAssistedQuestion(inputText)}
              style={{
                minHeight: '44px',
                padding: '8px 12px',
                borderRadius: '10px',
                border: '1px solid #bae6fd',
                background: '#f0f9ff',
                color: isAuthenticatedCloud ? '#0369a1' : '#64748b',
                fontSize: '12px',
                fontWeight: '700',
                cursor: inputText.trim() && !aiLoading ? 'pointer' : 'not-allowed',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                opacity: !inputText.trim() || aiLoading ? 0.65 : 1
              }}
            >
              {aiLoading ? <Loader2 size={14} /> : <Sparkles size={14} />}
              <span>{aiLoading ? 'Tolker...' : 'Tolk spørsmål med AI'}</span>
            </button>
            <span style={{ fontSize: '11px', color: '#64748b', lineHeight: 1.3 }}>
              {isAuthenticatedCloud
                ? 'Valgfritt: kun spørsmålet sendes til Google Gemini'
                : 'AI-tolking krever innlogging (lokalt søk virker alltid)'}
            </span>
          </div>
        </form>
      </div>
    </div>
  );
}

'use client';

import { useState } from 'react';
import { BookOpen, ChevronDown, ChevronUp, Calendar, MapPin, AlertCircle } from 'lucide-react';
import { getDisciplineRatingFields } from '../lib/experienceLog';

export default function ExperienceInsightCard({ insight, ski, variant = 'light' }) {
  const [expanded, setExpanded] = useState(false);

  if (!insight || insight.matchCount === 0) return null;

  const isDark = variant === 'dark';
  const isPositive = insight.delta > 0;
  const isNegative = insight.delta < 0;
  const isIncomplete = insight.overallCoverage !== 'full';
  const ratingFields = getDisciplineRatingFields(ski);

  const containerStyle = isDark
    ? {
        background: 'rgba(20, 184, 166, 0.12)',
        border: '1px solid rgba(94, 234, 212, 0.32)',
        borderRadius: '12px',
        padding: '9px 11px',
        color: '#f0fdfa',
        marginTop: '8px'
      }
    : {
        background: isPositive ? '#f0fdfa' : (isNegative ? '#fef2f2' : '#f8fafc'),
        border: `1px solid ${isPositive ? '#99f6e4' : (isNegative ? '#fecaca' : '#e2e8f0')}`,
        borderRadius: '12px',
        padding: '8px 10px',
        color: '#0c2941',
        marginTop: '6px'
      };

  const accentColor = isDark
    ? (isNegative ? '#fde047' : '#5eead4')
    : (isNegative ? '#991b1b' : (isPositive ? '#0f766e' : '#475569'));

  const mutedColor = isDark ? '#cbd5e1' : '#475569';

  return (
    <div style={containerStyle} onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        aria-expanded={expanded}
        onClick={(e) => {
          e.stopPropagation();
          setExpanded((v) => !v);
        }}
        style={{
          width: '100%',
          minHeight: '36px',
          background: 'transparent',
          border: 'none',
          padding: 0,
          margin: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
          cursor: 'pointer',
          textAlign: 'left',
          color: 'inherit'
        }}
      >
        <span style={{ display: 'flex', alignItems: 'flex-start', gap: '6px', minWidth: 0, flex: 1 }}>
          <BookOpen size={14} color={accentColor} style={{ flexShrink: 0, marginTop: '2px' }} />
          <span style={{ fontSize: '12px', fontWeight: '700', lineHeight: 1.35, overflowWrap: 'anywhere' }}>
            <span style={{ color: accentColor }}>Erfaring:</span>{' '}
            <span>{insight.summary}</span>
          </span>
        </span>
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '3px',
            fontSize: '11px',
            fontWeight: '700',
            color: mutedColor,
            flexShrink: 0
          }}
        >
          <span>{expanded ? 'Skjul' : 'Vis'}</span>
          {expanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        </span>
      </button>

      {expanded && (
        <div
          style={{
            marginTop: '8px',
            paddingTop: '8px',
            borderTop: `1px solid ${isDark ? 'rgba(255,255,255,0.14)' : '#e2e8f0'}`,
            display: 'flex',
            flexDirection: 'column',
            gap: '8px'
          }}
        >
          {isIncomplete && (
            <div style={{ fontSize: '11px', color: mutedColor, display: 'flex', alignItems: 'flex-start', gap: '5px', lineHeight: 1.35 }}>
              <AlertCircle size={12} color={accentColor} style={{ flexShrink: 0, marginTop: '1px' }} />
              <span>
                {insight.overallCoverage === 'weather_only'
                  ? 'Kun værdata kunne sammenlignes fordi føre mangler. Effekten er dempet og prosent skjules.'
                  : 'Ufullstendig datadekning for ett eller flere treff. Prosent skjules til alle relevante felt kan sammenlignes.'}
              </span>
            </div>
          )}

          {insight.prepDamped && (
            <div style={{ fontSize: '11px', color: isDark ? '#fde047' : '#92400e', display: 'flex', alignItems: 'center', gap: '5px' }}>
              <AlertCircle size={12} style={{ flexShrink: 0 }} />
              <span>Effekten er dempet fordi registrert prepp avviker fra dagens råd.</span>
            </div>
          )}
          {insight.weightSafetyCapped && (
            <div style={{ fontSize: '11px', color: isDark ? '#fde047' : '#991b1b', display: 'flex', alignItems: 'center', gap: '5px' }}>
              <AlertCircle size={12} style={{ flexShrink: 0 }} />
              <span>Positiv justering er holdt tilbake fordi paret avviker fra registrert vekt.</span>
            </div>
          )}

          {insight.matches.map((m) => {
            const ratingText = ratingFields
              .filter((f) => Number.isInteger(m.ratings?.[f.key]))
              .map((f) => `${f.label} ${m.ratings[f.key]}/5`)
              .join(' · ');

            const matchBadge =
              m.coverageKind === 'full' && m.similarityPct !== null
                ? `${m.similarityPct} % likhet · ${String(m.tripRating).replace('.', ',')}/5`
                : (m.coverageKind === 'weather_only'
                  ? `Kun værdata · ${String(m.tripRating).replace('.', ',')}/5`
                  : `Delvis grunnlag · ${String(m.tripRating).replace('.', ',')}/5`);

            return (
              <div
                key={m.id}
                style={{
                  background: isDark ? 'rgba(255,255,255,0.06)' : '#ffffff',
                  border: `1px solid ${isDark ? 'rgba(255,255,255,0.12)' : '#e2e8f0'}`,
                  borderRadius: '10px',
                  padding: '8px 10px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '4px',
                  fontSize: '12px'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: '700', color: isDark ? '#ffffff' : '#0c2941' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                      <Calendar size={11} color={accentColor} />
                      <span>{m.date}</span>
                    </span>
                    {m.location && (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '2px', fontWeight: '600', color: mutedColor }}>
                        <MapPin size={11} />
                        <span>{m.location}</span>
                      </span>
                    )}
                  </span>
                  <span style={{ fontSize: '11px', fontWeight: '800', color: accentColor }}>
                    {matchBadge}
                  </span>
                </div>

                {m.matchedLabels?.length > 0 && (
                  <div style={{ fontSize: '11px', color: isDark ? '#e2e8f0' : '#334155' }}>
                    <strong>Matchet:</strong> {m.matchedLabels.join(' · ')}
                  </div>
                )}

                {m.missingLabels?.length > 0 && (
                  <div style={{ fontSize: '11px', color: mutedColor }}>
                    <strong>Mangler:</strong> {m.missingLabels.join(', ')}
                  </div>
                )}

                {ratingText && (
                  <div style={{ fontSize: '11px', fontWeight: '700', color: isDark ? '#99f6e4' : '#0f766e' }}>
                    {ratingText}
                  </div>
                )}

                {m.comment && (
                  <div style={{ fontSize: '12px', color: isDark ? '#e2e8f0' : '#334155', lineHeight: 1.4, overflowWrap: 'anywhere' }}>
                    {m.comment}
                  </div>
                )}

                {m.prep && (
                  <div style={{ fontSize: '11px', color: mutedColor, overflowWrap: 'anywhere' }}>
                    Prepp: {m.prep}{m.prepMismatch ? ' (ulik)' : ''}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

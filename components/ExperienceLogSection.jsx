'use client';

import { useState, useEffect, useMemo } from 'react';
import {
  BookOpen,
  Plus,
  Pencil,
  Trash2,
  X,
  Calendar,
  MapPin,
  Filter,
  Lock,
  Link2,
  Star,
  AlertCircle,
  Check
} from 'lucide-react';
import {
  SNOW_OPTIONS,
  HUMIDITY_OPTIONS,
  getSurfaceOptionsForDiscipline,
  getConditionOptionLabel,
  getDisciplineRatingFields,
  getOsloTodayIso,
  getSuggestedConditionsForDate,
  getExperienceEntriesForSki
} from '../lib/experienceLog';
import { getSkiDiscipline } from '../lib/disciplines';

const NAVY = '#0c2941';
const TEAL = '#0f766e';
const TEAL_BRIGHT = '#0d9488';

const inputBase = {
  width: '100%',
  minHeight: '44px',
  padding: '10px 12px',
  borderRadius: '10px',
  border: '1px solid #cbd5e1',
  fontSize: '14px',
  color: NAVY,
  background: '#ffffff',
  boxSizing: 'border-box'
};

const labelBase = {
  display: 'block',
  fontSize: '12px',
  fontWeight: '700',
  color: '#334155',
  marginBottom: '5px'
};

export function RatingBadges({ ski, ratings }) {
  if (!ratings || typeof ratings !== 'object') return null;
  const fields = getDisciplineRatingFields(ski);
  const shown = fields.filter((f) => Number.isInteger(ratings[f.key]) && ratings[f.key] >= 1 && ratings[f.key] <= 5);
  if (shown.length === 0) return null;
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
      {shown.map((f) => (
        <span
          key={f.key}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            fontSize: '12px',
            fontWeight: '700',
            background: '#f0fdfa',
            color: TEAL,
            border: '1px solid #99f6e4',
            borderRadius: '8px',
            padding: '3px 8px'
          }}
        >
          <Star size={12} color={TEAL_BRIGHT} />
          <span>{f.label}: {ratings[f.key]}/5</span>
        </span>
      ))}
    </div>
  );
}

export function ConditionChips({ entry }) {
  const chips = [];
  if (entry.snowType) chips.push(getConditionOptionLabel('snow', entry.snowType));
  if (entry.humidity) chips.push(getConditionOptionLabel('humidity', entry.humidity));
  if (entry.track) chips.push(getConditionOptionLabel('track', entry.track));
  if (entry.airTempC !== undefined && entry.airTempC !== null) chips.push(`Luft ${entry.airTempC}°C`);
  if (entry.snowTempC !== undefined && entry.snowTempC !== null) chips.push(`Snø ${entry.snowTempC}°C`);
  if (chips.length === 0) return null;
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
      {chips.map((txt, idx) => (
        <span
          key={`${txt}-${idx}`}
          style={{
            fontSize: '11px',
            fontWeight: '700',
            color: '#334155',
            background: '#f1f5f9',
            border: '1px solid #e2e8f0',
            borderRadius: '7px',
            padding: '3px 8px'
          }}
        >
          {txt}
        </span>
      ))}
    </div>
  );
}

export function InlineDeleteConfirm({ label = 'Slett denne posten?', onConfirm, onCancel }) {
  return (
    <div
      role="alertdialog"
      aria-label="Bekreft sletting"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '8px',
        background: '#fef2f2',
        border: '1px solid #fecaca',
        borderRadius: '10px',
        padding: '10px 12px',
        marginTop: '6px'
      }}
    >
      <div style={{ fontSize: '13px', fontWeight: '700', color: '#991b1b', display: 'flex', alignItems: 'center', gap: '6px' }}>
        <AlertCircle size={15} color="#b91c1c" style={{ flexShrink: 0 }} />
        <span>{label}</span>
      </div>
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
        <button
          type="button"
          onClick={onConfirm}
          style={{
            minHeight: '44px',
            flex: 1,
            minWidth: '110px',
            background: '#b91c1c',
            color: '#ffffff',
            border: 'none',
            borderRadius: '10px',
            padding: '8px 14px',
            fontSize: '13px',
            fontWeight: '800',
            cursor: 'pointer'
          }}
        >
          Bekreft slett
        </button>
        <button
          type="button"
          onClick={onCancel}
          style={{
            minHeight: '44px',
            flex: 1,
            minWidth: '90px',
            background: '#ffffff',
            color: NAVY,
            border: '1px solid #cbd5e1',
            borderRadius: '10px',
            padding: '8px 14px',
            fontSize: '13px',
            fontWeight: '700',
            cursor: 'pointer'
          }}
        >
          Avbryt
        </button>
      </div>
    </div>
  );
}

export function ExperienceFormModal({
  ski,
  initialEntry = null,
  linkedTrip = null,
  todayConditions = null,
  onSave,
  onClose
}) {
  const isEditing = Boolean(initialEntry);
  const todayIso = useMemo(() => getOsloTodayIso(), []);
  const disc = getSkiDiscipline(ski);
  const surfaceOptions = useMemo(() => getSurfaceOptionsForDiscipline(disc), [disc]);
  const ratingFields = useMemo(() => getDisciplineRatingFields(ski), [ski]);

  const initialDate = isEditing
    ? String(initialEntry.date || todayIso)
    : (linkedTrip?.date && /^\d{4}-\d{2}-\d{2}$/.test(String(linkedTrip.date)) ? String(linkedTrip.date) : todayIso);

  const initialSuggested = !isEditing && !linkedTrip
    ? getSuggestedConditionsForDate(initialDate, todayIso, todayConditions)
    : { matched: false, suggestions: {} };

  const [date, setDate] = useState(initialDate);
  const [comment, setComment] = useState(isEditing ? String(initialEntry.comment ?? initialEntry.title ?? '') : '');
  const [location, setLocation] = useState(isEditing ? String(initialEntry.location || '') : String(initialSuggested.suggestions.location || ''));
  const [airTempC, setAirTempC] = useState(
    isEditing
      ? (initialEntry.airTempC !== undefined && initialEntry.airTempC !== null ? String(initialEntry.airTempC) : '')
      : (initialSuggested.suggestions.airTempC !== undefined ? String(initialSuggested.suggestions.airTempC) : '')
  );
  const [snowTempC, setSnowTempC] = useState(
    isEditing
      ? (initialEntry.snowTempC !== undefined && initialEntry.snowTempC !== null ? String(initialEntry.snowTempC) : '')
      : (initialSuggested.suggestions.snowTempC !== undefined ? String(initialSuggested.suggestions.snowTempC) : '')
  );
  const [snowType, setSnowType] = useState(isEditing ? String(initialEntry.snowType || '') : String(initialSuggested.suggestions.snowType || ''));
  const [humidity, setHumidity] = useState(isEditing ? String(initialEntry.humidity || '') : String(initialSuggested.suggestions.humidity || ''));
  const [track, setTrack] = useState(isEditing ? String(initialEntry.track || '') : String(initialSuggested.suggestions.track || ''));
  const [prep, setPrep] = useState(isEditing ? String(initialEntry.prep || '') : '');
  const [ratings, setRatings] = useState(() => (isEditing && initialEntry.ratings ? { ...initialEntry.ratings } : {}));
  const [touchedFields, setTouchedFields] = useState({});
  const [error, setError] = useState('');
  const [prefillActive, setPrefillActive] = useState(initialSuggested.matched);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  // Kun foreslå kjente forhold for dagens Oslo-dato; fjern automatiske forslag når bruker endrer til historisk dato.
  const handleDateChange = (nextDate) => {
    setDate(nextDate);
    if (isEditing) return;

    const sugg = getSuggestedConditionsForDate(nextDate, todayIso, todayConditions);
    if (sugg.matched) {
      if (!touchedFields.location && !location && sugg.suggestions.location) setLocation(sugg.suggestions.location);
      if (!touchedFields.airTempC && !airTempC && sugg.suggestions.airTempC !== undefined) setAirTempC(String(sugg.suggestions.airTempC));
      if (!touchedFields.snowTempC && !snowTempC && sugg.suggestions.snowTempC !== undefined) setSnowTempC(String(sugg.suggestions.snowTempC));
      if (!touchedFields.snowType && !snowType && sugg.suggestions.snowType) setSnowType(sugg.suggestions.snowType);
      if (!touchedFields.humidity && !humidity && sugg.suggestions.humidity) setHumidity(sugg.suggestions.humidity);
      if (!touchedFields.track && !track && sugg.suggestions.track) setTrack(sugg.suggestions.track);
      setPrefillActive(true);
    } else if (prefillActive) {
      if (!touchedFields.location) setLocation('');
      if (!touchedFields.airTempC) setAirTempC('');
      if (!touchedFields.snowTempC) setSnowTempC('');
      if (!touchedFields.snowType) setSnowType('');
      if (!touchedFields.humidity) setHumidity('');
      if (!touchedFields.track) setTrack('');
      setPrefillActive(false);
    }
  };

  const handleToggleRating = (key, val) => {
    setRatings((prev) => {
      const next = { ...prev };
      if (next[key] === val) {
        delete next[key];
      } else {
        next[key] = val;
      }
      return next;
    });
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    setError('');
    const res = onSave({
      date,
      comment,
      location,
      airTempC,
      snowTempC,
      snowType,
      humidity,
      track,
      prep,
      ratings,
      linkedLogId: linkedTrip?.logId || initialEntry?.linkedLogId || undefined,
      linkedStravaActivityId: linkedTrip?.stravaActivityId ?? initialEntry?.linkedStravaActivityId ?? undefined,
      linkedTripLabel: linkedTrip?.title || initialEntry?.linkedTripLabel || undefined
    });
    if (res && !res.ok) {
      setError(res.error || 'Kunne ikke lagre erfaringen.');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isEditing ? 'Rediger erfaring' : 'Legg til erfaring'}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1000,
        background: 'rgba(12, 41, 65, 0.52)',
        display: 'flex',
        alignItems: 'flex-end',
        justifyContent: 'center',
        padding: '0'
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        style={{
          width: '100%',
          maxWidth: '580px',
          maxHeight: '92vh',
          overflowY: 'auto',
          background: '#ffffff',
          borderRadius: '20px 20px 0 0',
          padding: '18px 16px 24px 16px',
          display: 'flex',
          flexDirection: 'column',
          gap: '14px',
          boxSizing: 'border-box'
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '18px', fontWeight: '800', color: NAVY }}>
              {isEditing ? 'Rediger erfaring' : (linkedTrip ? 'Egen erfaring for tur' : 'Legg til erfaring')}
            </h3>
            <div style={{ fontSize: '12px', color: '#64748b', marginTop: '2px' }}>
              {ski?.skiNumber ? `${ski.skiNumber} ` : ''}{ski?.brand} {ski?.model}
            </div>
          </div>
          <button
            type="button"
            aria-label="Lukk"
            onClick={onClose}
            style={{
              minWidth: '44px',
              minHeight: '44px',
              borderRadius: '12px',
              border: '1px solid #cbd5e1',
              background: '#f8fafc',
              color: NAVY,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer'
            }}
          >
            <X size={18} />
          </button>
        </div>

        {(linkedTrip || initialEntry?.linkedTripLabel) && (
          <div
            style={{
              background: '#f0f9ff',
              border: '1px solid #bae6fd',
              borderRadius: '12px',
              padding: '10px 12px',
              fontSize: '12px',
              color: '#0369a1',
              display: 'flex',
              alignItems: 'center',
              gap: '7px'
            }}
          >
            <Link2 size={14} style={{ flexShrink: 0 }} />
            <span style={{ overflowWrap: 'anywhere' }}>
              Koblet til: <strong>{linkedTrip?.title || initialEntry?.linkedTripLabel}</strong> (originalposten endres ikke)
            </span>
          </div>
        )}

        {!isEditing && prefillActive && (
          <div
            style={{
              background: '#f0fdfa',
              border: '1px solid #99f6e4',
              borderRadius: '10px',
              padding: '9px 11px',
              fontSize: '12px',
              color: TEAL,
              display: 'flex',
              alignItems: 'center',
              gap: '6px'
            }}
          >
            <Check size={14} style={{ flexShrink: 0 }} />
            <span>Kjente forhold fra «I dag» er foreslått for i dag ({todayIso}). Alt kan endres.</span>
          </div>
        )}

        {!isEditing && date !== todayIso && (
          <div
            style={{
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: '10px',
              padding: '8px 11px',
              fontSize: '12px',
              color: '#475569'
            }}
          >
            Eldre eller annen dato enn i dag: dagens vær og føre fylles ikke inn automatisk.
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: '10px' }}>
          <div>
            <label htmlFor="exp-date" style={labelBase}>Dato (Oslo)</label>
            <input
              id="exp-date"
              type="date"
              required
              value={date}
              onChange={(e) => handleDateChange(e.target.value)}
              style={inputBase}
            />
          </div>
          <div>
            <label htmlFor="exp-location" style={labelBase}>Sted (valgfritt)</label>
            <input
              id="exp-location"
              type="text"
              placeholder="F.eks. Sjusjøen"
              value={location}
              onChange={(e) => {
                setTouchedFields((p) => ({ ...p, location: true }));
                setLocation(e.target.value);
              }}
              style={inputBase}
            />
          </div>
        </div>

        <div>
          <label htmlFor="exp-comment" style={labelBase}>Kommentar (hva fungerte / fungerte ikke)</label>
          <textarea
            id="exp-comment"
            rows={3}
            placeholder="F.eks. Veldig fin glid i flate partier, litt glatt i bratte motbakker..."
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            style={{ ...inputBase, minHeight: '88px', resize: 'vertical', lineHeight: 1.45 }}
          />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '10px' }}>
          <div>
            <label htmlFor="exp-air-temp" style={labelBase}>Lufttemp °C (valgfritt)</label>
            <input
              id="exp-air-temp"
              type="text"
              inputMode="decimal"
              placeholder="F.eks. -5"
              value={airTempC}
              onChange={(e) => {
                setTouchedFields((p) => ({ ...p, airTempC: true }));
                setAirTempC(e.target.value);
              }}
              style={inputBase}
            />
          </div>
          <div>
            <label htmlFor="exp-snow-temp" style={labelBase}>Snøtemp °C (valgfritt)</label>
            <input
              id="exp-snow-temp"
              type="text"
              inputMode="decimal"
              placeholder="F.eks. -7"
              value={snowTempC}
              onChange={(e) => {
                setTouchedFields((p) => ({ ...p, snowTempC: true }));
                setSnowTempC(e.target.value);
              }}
              style={inputBase}
            />
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '10px' }}>
          <div>
            <label htmlFor="exp-snow-type" style={labelBase}>Snøtype</label>
            <select
              id="exp-snow-type"
              value={snowType}
              onChange={(e) => {
                setTouchedFields((p) => ({ ...p, snowType: true }));
                setSnowType(e.target.value);
              }}
              style={inputBase}
            >
              <option value="">Ikke oppgitt</option>
              {SNOW_OPTIONS.map((o) => (
                <option key={o.id} value={o.id}>{o.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="exp-humidity" style={labelBase}>Fuktighet</label>
            <select
              id="exp-humidity"
              value={humidity}
              onChange={(e) => {
                setTouchedFields((p) => ({ ...p, humidity: true }));
                setHumidity(e.target.value);
              }}
              style={inputBase}
            >
              <option value="">Ikke oppgitt</option>
              {HUMIDITY_OPTIONS.map((o) => (
                <option key={o.id} value={o.id}>{o.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="exp-track" style={labelBase}>{disc === 'langrenn' ? 'Spor' : 'Underlag'}</label>
            <select
              id="exp-track"
              value={track}
              onChange={(e) => {
                setTouchedFields((p) => ({ ...p, track: true }));
                setTrack(e.target.value);
              }}
              style={inputBase}
            >
              <option value="">Ikke oppgitt</option>
              {surfaceOptions.map((o) => (
                <option key={o.id} value={o.id}>{o.label}</option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="exp-prep" style={labelBase}>
            {disc === 'langrenn' ? 'Prepp / voks / struktur (valgfritt)' : 'Prepp / voks / kant (valgfritt)'}
          </label>
          <input
            id="exp-prep"
            type="text"
            placeholder={disc === 'langrenn' ? 'F.eks. Marathon + VP45, 1 mm rett' : 'F.eks. Universalvoks, fil 88°'}
            value={prep}
            onChange={(e) => setPrep(e.target.value)}
            style={inputBase}
          />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '14px', padding: '12px' }}>
          <div style={{ fontSize: '12px', fontWeight: '800', color: NAVY }}>Vurdering 1–5 (valgfritt, trykk igjen for å fjerne)</div>
          {ratingFields.map((field) => {
            const current = ratings[field.key] || 0;
            return (
              <div key={field.key} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '13px', fontWeight: '700', color: '#334155', minWidth: '100px' }}>{field.label}</span>
                <div style={{ display: 'flex', gap: '6px' }}>
                  {[1, 2, 3, 4, 5].map((val) => {
                    const active = current === val;
                    return (
                      <button
                        key={val}
                        type="button"
                        aria-label={`${field.label} ${val} av 5`}
                        aria-pressed={active}
                        onClick={() => handleToggleRating(field.key, val)}
                        style={{
                          minWidth: '44px',
                          minHeight: '44px',
                          borderRadius: '10px',
                          border: active ? `1.5px solid ${NAVY}` : '1px solid #cbd5e1',
                          background: active ? NAVY : '#ffffff',
                          color: active ? '#5eead4' : '#334155',
                          fontSize: '14px',
                          fontWeight: '800',
                          cursor: 'pointer'
                        }}
                      >
                        {val}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {error && (
          <div
            role="alert"
            style={{
              background: '#fef2f2',
              border: '1px solid #fecaca',
              color: '#991b1b',
              borderRadius: '10px',
              padding: '10px 12px',
              fontSize: '13px',
              fontWeight: '600'
            }}
          >
            {error}
          </div>
        )}

        <div style={{ display: 'flex', gap: '8px', paddingTop: '4px' }}>
          <button
            type="button"
            onClick={onClose}
            style={{
              flex: 1,
              minHeight: '48px',
              background: '#f8fafc',
              border: '1px solid #cbd5e1',
              color: NAVY,
              borderRadius: '12px',
              fontSize: '14px',
              fontWeight: '700',
              cursor: 'pointer'
            }}
          >
            Avbryt
          </button>
          <button
            type="submit"
            style={{
              flex: 1.6,
              minHeight: '48px',
              background: NAVY,
              border: 'none',
              color: '#ffffff',
              borderRadius: '12px',
              fontSize: '14px',
              fontWeight: '800',
              cursor: 'pointer'
            }}
          >
            {isEditing ? 'Lagre endringer' : 'Lagre erfaring'}
          </button>
        </div>
      </form>
    </div>
  );
}

export function ManualLogEditModal({ entry, ski, onSave, onClose }) {
  const isGrind = entry?.type === 'Slip';
  const titleParts = (() => {
    const raw = String(entry?.title || '');
    const sep = raw.indexOf(' – ');
    if (entry?.grindCode) return { code: entry.grindCode, note: entry.grindNote || '' };
    if (sep > 0) return { code: raw.slice(0, sep), note: raw.slice(sep + 3) };
    return { code: raw, note: '' };
  })();

  const [date, setDate] = useState(String(entry?.date || getOsloTodayIso()));
  const [title, setTitle] = useState(String(entry?.title || ''));
  const [grindCode, setGrindCode] = useState(isGrind ? titleParts.code : '');
  const [grindNote, setGrindNote] = useState(isGrind ? titleParts.note : '');
  const [airTempC, setAirTempC] = useState(entry?.airTempC !== undefined && entry?.airTempC !== null ? String(entry.airTempC) : '');
  const [snowTempC, setSnowTempC] = useState(entry?.snowTempC !== undefined && entry?.snowTempC !== null ? String(entry.snowTempC) : '');
  const [error, setError] = useState('');

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleSubmit = (e) => {
    e.preventDefault();
    setError('');
    const payload = isGrind
      ? { date, type: entry.type, grindCode, grindNote, title: `${grindCode.trim()}${grindNote.trim() ? ' – ' + grindNote.trim() : ''}`, airTempC, snowTempC }
      : { date, type: entry.type, title, airTempC, snowTempC };
    const res = onSave(payload);
    if (res && !res.ok) {
      setError(res.error || 'Kunne ikke lagre endringene.');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Rediger loggpost"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1000,
        background: 'rgba(12, 41, 65, 0.52)',
        display: 'flex',
        alignItems: 'flex-end',
        justifyContent: 'center'
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        style={{
          width: '100%',
          maxWidth: '520px',
          background: '#ffffff',
          borderRadius: '20px 20px 0 0',
          padding: '18px 16px 24px 16px',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
          boxSizing: 'border-box'
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '18px', fontWeight: '800', color: NAVY }}>Rediger {entry?.type || 'loggpost'}</h3>
            <div style={{ fontSize: '12px', color: '#64748b' }}>
              {ski?.skiNumber ? `${ski.skiNumber} ` : ''}{ski?.brand} {ski?.model}
            </div>
          </div>
          <button
            type="button"
            aria-label="Lukk"
            onClick={onClose}
            style={{
              minWidth: '44px',
              minHeight: '44px',
              borderRadius: '12px',
              border: '1px solid #cbd5e1',
              background: '#f8fafc',
              color: NAVY,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer'
            }}
          >
            <X size={18} />
          </button>
        </div>

        <div>
          <label htmlFor="man-date" style={labelBase}>Dato</label>
          <input id="man-date" type="date" required value={date} onChange={(e) => setDate(e.target.value)} style={inputBase} />
        </div>

        {isGrind ? (
          <>
            <div>
              <label htmlFor="man-grind-code" style={labelBase}>Slipkode</label>
              <input id="man-grind-code" type="text" required value={grindCode} onChange={(e) => setGrindCode(e.target.value)} style={inputBase} />
            </div>
            <div>
              <label htmlFor="man-grind-note" style={labelBase}>Merknad (valgfritt)</label>
              <input id="man-grind-note" type="text" value={grindNote} onChange={(e) => setGrindNote(e.target.value)} style={inputBase} />
            </div>
          </>
        ) : (
          <div>
            <label htmlFor="man-title" style={labelBase}>Beskrivelse / kommentar</label>
            <textarea
              id="man-title"
              rows={3}
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              style={{ ...inputBase, minHeight: '80px', resize: 'vertical' }}
            />
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '10px' }}>
          <div>
            <label htmlFor="man-air" style={labelBase}>Luft °C (valgfritt)</label>
            <input id="man-air" type="text" inputMode="decimal" value={airTempC} onChange={(e) => setAirTempC(e.target.value)} style={inputBase} />
          </div>
          <div>
            <label htmlFor="man-snow" style={labelBase}>Snø °C (valgfritt)</label>
            <input id="man-snow" type="text" inputMode="decimal" value={snowTempC} onChange={(e) => setSnowTempC(e.target.value)} style={inputBase} />
          </div>
        </div>

        {error && (
          <div role="alert" style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', borderRadius: '10px', padding: '10px 12px', fontSize: '13px' }}>
            {error}
          </div>
        )}

        <div style={{ display: 'flex', gap: '8px' }}>
          <button
            type="button"
            onClick={onClose}
            style={{ flex: 1, minHeight: '48px', background: '#f8fafc', border: '1px solid #cbd5e1', color: NAVY, borderRadius: '12px', fontSize: '14px', fontWeight: '700', cursor: 'pointer' }}
          >
            Avbryt
          </button>
          <button
            type="submit"
            style={{ flex: 1.5, minHeight: '48px', background: NAVY, border: 'none', color: '#ffffff', borderRadius: '12px', fontSize: '14px', fontWeight: '800', cursor: 'pointer' }}
          >
            Lagre endringer
          </button>
        </div>
      </form>
    </div>
  );
}

export default function ExperienceLogSection({
  ski,
  onAddExperience,
  onEditExperience,
  onDeleteExperience,
  confirmDeleteId,
  setConfirmDeleteId
}) {
  const [filterSnow, setFilterSnow] = useState('');
  const [filterTrack, setFilterTrack] = useState('');

  const disc = getSkiDiscipline(ski);
  const surfaceOptions = useMemo(() => getSurfaceOptionsForDiscipline(disc), [disc]);

  // Nullstill filter når bruker bytter skipar
  useEffect(() => {
    setFilterSnow('');
    setFilterTrack('');
  }, [ski?.id]);

  const allEntries = useMemo(() => getExperienceEntriesForSki(ski), [ski]);
  const visibleEntries = useMemo(
    () => getExperienceEntriesForSki(ski, { snowType: filterSnow, track: filterTrack }),
    [ski, filterSnow, filterTrack]
  );

  const hasFilters = Boolean(filterSnow || filterTrack);

  return (
    <section
      aria-label="Erfaringslogg"
      style={{
        background: '#ffffff',
        border: '1.5px solid #99f6e4',
        borderRadius: '18px',
        padding: '18px 16px',
        display: 'flex',
        flexDirection: 'column',
        gap: '12px'
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <BookOpen size={18} color={TEAL_BRIGHT} />
          <h3 style={{ margin: 0, fontSize: '17px', fontWeight: '800', color: NAVY }}>
            Erfaringslogg
          </h3>
          <span style={{ fontSize: '12px', fontWeight: '700', color: TEAL, background: '#f0fdfa', border: '1px solid #99f6e4', borderRadius: '8px', padding: '2px 7px' }}>
            {allEntries.length}
          </span>
        </div>

        <button
          type="button"
          onClick={() => onAddExperience(null)}
          style={{
            minHeight: '44px',
            background: NAVY,
            color: '#ffffff',
            border: 'none',
            borderRadius: '12px',
            padding: '10px 14px',
            fontSize: '13px',
            fontWeight: '800',
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px'
          }}
        >
          <Plus size={15} color="#5eead4" />
          <span>Legg til erfaring</span>
        </button>
      </div>

      {allEntries.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(135px, 1fr))', gap: '8px', alignItems: 'end' }}>
          <div>
            <label htmlFor="exp-filter-snow" style={{ ...labelBase, fontSize: '11px', color: '#64748b', display: 'flex', alignItems: 'center', gap: '4px' }}>
              <Filter size={11} />
              <span>Snøtype</span>
            </label>
            <select
              id="exp-filter-snow"
              value={filterSnow}
              onChange={(e) => setFilterSnow(e.target.value)}
              style={{ ...inputBase, fontSize: '13px', background: '#f8fafc' }}
            >
              <option value="">Alle snøtyper</option>
              {SNOW_OPTIONS.map((o) => (
                <option key={o.id} value={o.id}>{o.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="exp-filter-track" style={{ ...labelBase, fontSize: '11px', color: '#64748b' }}>
              {disc === 'langrenn' ? 'Spor' : 'Underlag'}
            </label>
            <select
              id="exp-filter-track"
              value={filterTrack}
              onChange={(e) => setFilterTrack(e.target.value)}
              style={{ ...inputBase, fontSize: '13px', background: '#f8fafc' }}
            >
              <option value="">{disc === 'langrenn' ? 'Alle spor' : 'Alle underlag'}</option>
              {surfaceOptions.map((o) => (
                <option key={o.id} value={o.id}>{o.label}</option>
              ))}
            </select>
          </div>
          {hasFilters && (
            <button
              type="button"
              onClick={() => { setFilterSnow(''); setFilterTrack(''); }}
              style={{
                minHeight: '44px',
                background: '#f1f5f9',
                border: '1px solid #cbd5e1',
                color: '#334155',
                borderRadius: '10px',
                padding: '8px 12px',
                fontSize: '12px',
                fontWeight: '700',
                cursor: 'pointer'
              }}
            >
              Nullstill filter
            </button>
          )}
        </div>
      )}

      {allEntries.length === 0 ? (
        <div
          style={{
            background: '#f8fafc',
            border: '1px dashed #cbd5e1',
            borderRadius: '14px',
            padding: '18px 14px',
            textAlign: 'center',
            color: '#475569',
            fontSize: '13px',
            lineHeight: 1.5
          }}
        >
          Ingen erfaringer loggført ennå. Noter hva som fungerte på dagens føre så bygger du din egen private historikk for paret.
        </div>
      ) : visibleEntries.length === 0 ? (
        <div
          style={{
            background: '#f8fafc',
            border: '1px solid #e2e8f0',
            borderRadius: '14px',
            padding: '16px',
            textAlign: 'center',
            color: '#64748b',
            fontSize: '13px'
          }}
        >
          Ingen erfaringer matcher valgt førefilter.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {visibleEntries.map((entry) => {
            const isDeleting = confirmDeleteId === entry._entryId;
            return (
              <article
                key={entry._entryId}
                style={{
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: '14px',
                  padding: '12px 13px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', fontSize: '12px', color: '#475569', fontWeight: '700' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: NAVY }}>
                      <Calendar size={13} color={TEAL_BRIGHT} />
                      <span>{entry.date || 'Uten dato'}</span>
                    </span>
                    {entry.location && (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                        <MapPin size={12} color="#64748b" />
                        <span>{entry.location}</span>
                      </span>
                    )}
                  </div>
                  <span style={{ fontSize: '10px', fontWeight: '700', color: '#64748b', display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                    <Lock size={11} />
                    <span>Privat</span>
                  </span>
                </div>

                {entry.linkedTripLabel && (
                  <div style={{ fontSize: '11px', fontWeight: '700', color: '#0369a1', display: 'inline-flex', alignItems: 'center', gap: '5px', overflowWrap: 'anywhere' }}>
                    <Link2 size={12} style={{ flexShrink: 0 }} />
                    <span>Tur: {entry.linkedTripLabel}</span>
                  </div>
                )}

                <RatingBadges ski={ski} ratings={entry.ratings} />
                <ConditionChips entry={entry} />

                {(entry.comment || entry.title) && (
                  <p style={{ margin: 0, fontSize: '14px', color: NAVY, lineHeight: 1.48, whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>
                    {entry.comment || entry.title}
                  </p>
                )}

                {entry.prep && (
                  <div style={{ fontSize: '12px', color: '#475569', overflowWrap: 'anywhere' }}>
                    <strong style={{ color: NAVY }}>Prepp:</strong> {entry.prep}
                  </div>
                )}

                {isDeleting ? (
                  <InlineDeleteConfirm
                    label="Vil du slette denne erfaringen?"
                    onConfirm={() => onDeleteExperience(entry._entryId)}
                    onCancel={() => setConfirmDeleteId(null)}
                  />
                ) : (
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', paddingTop: '2px' }}>
                    <button
                      type="button"
                      onClick={() => onEditExperience(entry)}
                      style={{
                        minHeight: '40px',
                        background: '#ffffff',
                        border: '1px solid #cbd5e1',
                        color: NAVY,
                        borderRadius: '9px',
                        padding: '6px 12px',
                        fontSize: '12px',
                        fontWeight: '700',
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px'
                      }}
                    >
                      <Pencil size={13} />
                      <span>Rediger</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(entry._entryId)}
                      style={{
                        minHeight: '40px',
                        background: '#ffffff',
                        border: '1px solid #fecaca',
                        color: '#b91c1c',
                        borderRadius: '9px',
                        padding: '6px 12px',
                        fontSize: '12px',
                        fontWeight: '700',
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px'
                      }}
                    >
                      <Trash2 size={13} />
                      <span>Slett</span>
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

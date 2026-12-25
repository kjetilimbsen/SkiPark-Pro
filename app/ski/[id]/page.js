'use client';

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { sanitizeSkiForShare, mergeTechnicalHistory } from '../../../lib/catalog';
import { getSkiDiscipline, getDisciplineLabel, getLatestAlpinePrep } from '../../../lib/disciplines';
import { formatPriorKm } from '../../../lib/purchaseHistory';
import {
  SkiIcon,
  GrindIcon,
  Search,
  Link2,
  Check,
  X,
  Lock,
  Unlock,
  KeyRound,
  FileText,
  Wrench,
  Activity,
  CheckCircle2,
  ArrowLeft,
  Info,
} from '../../../components/Icons';

export default function PublicSkiPage() {
  const params = useParams();
  const router = useRouter();
  const skiId = params?.id;

  const [ski, setSki] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [showClaimModal, setShowClaimModal] = useState(false);
  const [claimCode, setClaimCode] = useState('');
  const [claimLoading, setClaimLoading] = useState(false);
  const [claimSuccess, setClaimSuccess] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    if (!skiId) return;

    async function loadSki() {
      setLoading(true);
      setError(null);
      try {
        const currentUrl = typeof window !== 'undefined' ? new URL(window.location.href) : null;
        const dParam = currentUrl ? currentUrl.searchParams.get('d') : null;
        let apiUrl = `/api/ski/${encodeURIComponent(skiId)}`;
        if (dParam) apiUrl += `?d=${encodeURIComponent(dParam)}`;

        const res = await fetch(apiUrl);
        if (!res.ok) {
          if (typeof window !== 'undefined') {
            const activeScope = localStorage.getItem('skipark_current_scope');
            if (activeScope) {
              const localSkis = localStorage.getItem(`skipark_scope_${activeScope}_skis`);
              if (localSkis) {
                const parsed = JSON.parse(localSkis);
                const found = Array.isArray(parsed) ? parsed.find((s) => s.id === skiId) : null;
                if (found) {
                  setSki(sanitizeSkiForShare(found));
                  setLoading(false);
                  return;
                }
              }
            }
          }
          throw new Error('Fant ikke dette skiparet. Kontroller lenken.');
        }
        const data = await res.json();
        setSki(sanitizeSkiForShare(data.ski));
      } catch (err) {
        setError(err.message || 'Kunne ikke laste skikortet');
      } finally {
        setLoading(false);
      }
    }

    loadSki();
  }, [skiId]);

  const handleCopyLink = () => {
    if (typeof window !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    }
  };

  const handleClaimSki = async (e) => {
    e.preventDefault();
    if (!claimCode.trim()) {
      alert('Vennligst skriv inn den 4-sifrede koden du fikk fra selger.');
      return;
    }

    const activeScope = typeof window !== 'undefined' ? localStorage.getItem('skipark_current_scope') : null;
    if (!activeScope) {
      alert('Logg inn i SkiPark Pro først for å overta dette skiparet til din egen konto.');
      return;
    }

    setClaimLoading(true);
    try {
      const res = await fetch('/api/ski/transfer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          skiId: ski.id,
          code: claimCode.trim(),
        }),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Overføringen feilet. Sjekk koden.');
      }

      if (typeof window !== 'undefined') {
        const skisKey = `skipark_scope_${activeScope}_skis`;
        const activeMemberKey = `skipark_scope_${activeScope}_active_member`;
        const existingSkisRaw = localStorage.getItem(skisKey);
        let existingSkis = [];
        if (existingSkisRaw) {
          try {
            existingSkis = JSON.parse(existingSkisRaw);
          } catch (e) {}
        }
        if (!Array.isArray(existingSkis)) existingSkis = [];

        const targetMemberId = localStorage.getItem(activeMemberKey) || null;
        const cleanIncoming = sanitizeSkiForShare(data.ski);
        const claimedId = cleanIncoming.id || 'ski-' + Date.now();
        const existingSame = existingSkis.find((s) => s.id === claimedId);
        const transferEntry = {
          date: new Date().toISOString().split('T')[0],
          title: 'Eierskifte: Overtatt via SkiPark Pro digitalt skikort',
          type: 'Overtakelse',
        };
        const merged = mergeTechnicalHistory(existingSame || null, {
          grindHistory: cleanIncoming.grindHistory,
          maintenanceLog: [transferEntry, ...(cleanIncoming.maintenanceLog || [])],
        });

        const claimedSki = {
          ...cleanIncoming,
          id: claimedId,
          memberId: targetMemberId || 'main',
          discipline: getSkiDiscipline(cleanIncoming),
          importKind: 'transfer',
          isDemo: false,
          transferActive: false,
          transferCode: null,
          grindHistory: merged.grindHistory,
          maintenanceLog: merged.maintenanceLog,
        };

        const updatedSkis = [claimedSki, ...existingSkis.filter((s) => s.id !== claimedSki.id)];
        localStorage.setItem(skisKey, JSON.stringify(updatedSkis));
      }

      setClaimSuccess(true);
    } catch (err) {
      alert(err.message);
    } finally {
      setClaimLoading(false);
    }
  };

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', background: '#f8fafc', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px', fontFamily: 'system-ui, sans-serif' }}>
        <div style={{ textAlign: 'center', background: '#ffffff', padding: '32px', borderRadius: '20px', border: '1px solid #e2e8f0', maxWidth: '360px', width: '100%' }}>
          <div style={{ width: '48px', height: '48px', borderRadius: '14px', background: '#f0fdfa', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 12px' }}>
            <SkiIcon size={24} color="#0d9488" />
          </div>
          <h2 style={{ margin: '0 0 6px 0', fontSize: '18px', fontWeight: '800', color: '#0c2941' }}>Laster digitalt skikort...</h2>
          <p style={{ margin: 0, color: '#64748b', fontSize: '13px' }}>Henter tekniske data og historikk</p>
        </div>
      </div>
    );
  }

  if (error || !ski) {
    return (
      <div style={{ minHeight: '100vh', background: '#f8fafc', padding: '32px 16px', fontFamily: 'system-ui, sans-serif' }}>
        <div style={{ maxWidth: '480px', margin: '40px auto', background: '#ffffff', padding: '32px 24px', borderRadius: '20px', textAlign: 'center', border: '1px solid #e2e8f0' }}>
          <div style={{ width: '48px', height: '48px', borderRadius: '14px', background: '#f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 12px' }}>
            <Search size={22} color="#475569" />
          </div>
          <h2 style={{ margin: '0 0 8px 0', fontSize: '19px', fontWeight: '800', color: '#0c2941' }}>Fant ikke skiparet</h2>
          <p style={{ margin: '0 0 20px 0', color: '#64748b', fontSize: '14px', lineHeight: 1.5 }}>{error || 'Skikortet kan ha blitt slettet eller lenken er feil.'}</p>
          <Link
            href="/"
            style={{ minHeight: '44px', background: '#0c2941', color: '#ffffff', textDecoration: 'none', padding: '12px 20px', borderRadius: '12px', fontWeight: '700', display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '14px' }}
          >
            <ArrowLeft size={16} />
            <span>Gå til SkiPark Pro</span>
          </Link>
        </div>
      </div>
    );
  }

  const discipline = getSkiDiscipline(ski);
  const isXC = discipline === 'langrenn';
  const latestAlpinePrep = isXC ? null : getLatestAlpinePrep(ski);

  return (
    <div style={{ minHeight: '100vh', background: '#f8fafc', color: '#0f172a', padding: '16px 12px 32px', fontFamily: 'system-ui, sans-serif' }}>
      <div style={{ maxWidth: '780px', margin: '0 auto' }}>

        {/* TOPP-BAR */}
        <header style={{ background: '#0c2941', color: '#f8fafc', borderRadius: '18px', padding: '14px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{ width: '36px', height: '36px', borderRadius: '10px', background: 'rgba(45, 212, 191, 0.16)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              <SkiIcon size={20} color="#2dd4bf" />
            </div>
            <div>
              <div style={{ fontSize: '10px', fontWeight: '700', color: '#5eead4', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Digitalt skikort</div>
              <h1 style={{ fontSize: '16px', fontWeight: '800', margin: 0, color: '#ffffff' }}>SkiPark <span style={{ color: '#2dd4bf' }}>Pro</span></h1>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={handleCopyLink}
              style={{ minHeight: '44px', background: copiedLink ? '#0d9488' : 'rgba(255,255,255,0.1)', color: '#ffffff', border: '1px solid rgba(255,255,255,0.18)', padding: '8px 12px', borderRadius: '10px', fontSize: '12px', fontWeight: '700', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
            >
              {copiedLink ? <Check size={15} /> : <Link2 size={15} />}
              <span>{copiedLink ? 'Kopiert' : 'Kopier lenke'}</span>
            </button>
            <Link
              href="/"
              style={{ minHeight: '44px', background: '#ffffff', color: '#0c2941', textDecoration: 'none', padding: '8px 14px', borderRadius: '10px', fontSize: '12px', fontWeight: '800', display: 'inline-flex', alignItems: 'center' }}
            >
              Åpne appen
            </Link>
          </div>
        </header>

        {/* HOVEDKORT */}
        <div style={{ background: '#ffffff', borderRadius: '20px', padding: '20px', border: '1px solid #e2e8f0', marginBottom: '16px' }}>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px', borderBottom: '1px solid #f1f5f9', paddingBottom: '16px', marginBottom: '18px' }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '6px' }}>
                <span style={{ background: '#0c2941', color: '#5eead4', padding: '3px 9px', borderRadius: '7px', fontWeight: '800', fontSize: '12px' }}>
                  {ski.skiNumber || '#01'}
                </span>
                <span style={{ background: isXC ? '#f0fdfa' : '#f1f5f9', color: isXC ? '#0f766e' : '#334155', border: `1px solid ${isXC ? '#99f6e4' : '#cbd5e1'}`, padding: '3px 9px', borderRadius: '7px', fontWeight: '700', fontSize: '11px' }}>
                  {getDisciplineLabel(discipline)}
                </span>
              </div>
              <h2 style={{ fontSize: '22px', fontWeight: '800', margin: '0 0 4px 0', color: '#0c2941', overflowWrap: 'anywhere' }}>
                {ski.brand} {ski.model}
              </h2>
              <p style={{ margin: 0, fontSize: '14px', color: '#64748b', fontWeight: '600' }}>
                {isXC
                  ? `${ski.type || 'Klassisk'} • ${ski.lengthCm ? `${ski.lengthCm} cm` : 'Lengde ikke oppgitt'}${ski.camberType ? ` • ${ski.camberType}` : ''}`
                  : `${ski.alpineCategory || getDisciplineLabel(discipline)} • ${ski.lengthCm ? `${ski.lengthCm} cm` : 'Lengde ikke oppgitt'}`}
              </p>
            </div>

            {isXC && (
              <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', padding: '10px 14px', borderRadius: '12px', textAlign: 'center' }}>
                <div style={{ fontSize: '10px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Løpervekt</div>
                <div style={{ fontSize: '16px', fontWeight: '800', color: '#0c2941', marginTop: '2px' }}>
                  {ski.weightKgMin !== null && ski.weightKgMin !== undefined && ski.weightKgMin !== '' && ski.weightKgMax !== null && ski.weightKgMax !== undefined && ski.weightKgMax !== ''
                    ? `${ski.weightKgMin}–${ski.weightKgMax} kg`
                    : (ski.weightKgMin !== null && ski.weightKgMin !== undefined && ski.weightKgMin !== ''
                        ? `fra ${ski.weightKgMin} kg`
                        : (ski.weightKgMax !== null && ski.weightKgMax !== undefined && ski.weightKgMax !== ''
                            ? `opptil ${ski.weightKgMax} kg`
                            : 'Ikke oppgitt'))}
                </div>
              </div>
            )}
          </div>

          {isXC ? (
            <>
              {/* LANGRENN SPESIFIKASJONER */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '10px', marginBottom: '20px' }}>
                <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '12px' }}>
                  <div style={{ fontSize: '10px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase', marginBottom: '4px' }}>HBW (Halvvekt)</div>
                  <div style={{ fontSize: '17px', fontWeight: '800', color: '#0c2941' }}>{ski.hbw !== null && ski.hbw !== undefined && ski.hbw !== '' ? `${ski.hbw} mm` : 'Ikke målt'}</div>
                </div>

                <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '12px' }}>
                  <div style={{ fontSize: '10px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase', marginBottom: '4px' }}>FBW (Fullvekt)</div>
                  <div style={{ fontSize: '17px', fontWeight: '800', color: '#0c2941' }}>{ski.fbw !== null && ski.fbw !== undefined && ski.fbw !== '' ? `${ski.fbw} mm` : 'Ikke målt'}</div>
                </div>

                <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '12px' }}>
                  <div style={{ fontSize: '10px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase', marginBottom: '4px' }}>Slip / struktur</div>
                  <div style={{ fontSize: '15px', fontWeight: '800', color: '#0c2941' }}>{ski.grind || 'Ikke oppgitt'}</div>
                </div>

                <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '12px' }}>
                  <div style={{ fontSize: '10px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase', marginBottom: '4px' }}>Smørelomme</div>
                  <div style={{ fontSize: '15px', fontWeight: '800', color: '#0f766e' }}>
                    {(ski.pocketFrontCm !== null && ski.pocketFrontCm !== undefined && ski.pocketFrontCm !== '') || (ski.pocketRearCm !== null && ski.pocketRearCm !== undefined && ski.pocketRearCm !== '')
                      ? `${ski.pocketFrontCm ?? '-'} / ${ski.pocketRearCm ?? '-'} cm`
                      : 'Ikke målt'}
                  </div>
                </div>

                <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '12px' }}>
                  <div style={{ fontSize: '10px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase', marginBottom: '4px' }}>Temperatur</div>
                  <div style={{ fontSize: '15px', fontWeight: '800', color: '#0c2941' }}>
                    {ski.tempOptimalMin !== null && ski.tempOptimalMin !== undefined && ski.tempOptimalMin !== '' && ski.tempOptimalMax !== null && ski.tempOptimalMax !== undefined && ski.tempOptimalMax !== ''
                      ? `${ski.tempOptimalMin}–${ski.tempOptimalMax} °C`
                      : 'Ikke oppgitt'}
                  </div>
                </div>

                <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '12px' }}>
                  <div style={{ fontSize: '10px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase', marginBottom: '4px' }}>Strava distanse</div>
                  <div style={{ fontSize: '15px', fontWeight: '800', color: '#0c2941' }}>{ski.stravaKm ? `${ski.stravaKm} km` : '0 km'}</div>
                </div>
              </div>

              {/* SPENNPROFIL KURVE */}
              <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '16px', padding: '16px', marginBottom: '20px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', gap: '8px', flexWrap: 'wrap' }}>
                  <div style={{ fontSize: '13px', fontWeight: '800', color: '#0c2941', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Activity size={16} color="#0d9488" />
                    <span>Skiselector spennkurve</span>
                  </div>
                  <div style={{ fontSize: '12px', color: '#64748b' }}>Lengde: {ski.lengthCm ? `${ski.lengthCm} cm` : 'Ikke oppgitt'}</div>
                </div>
                {(ski.hbw !== null && ski.hbw !== undefined && ski.hbw !== '') || (ski.fbw !== null && ski.fbw !== undefined && ski.fbw !== '') ? (
                  <svg viewBox="0 0 800 130" style={{ width: '100%', height: '100px' }}>
                    <line x1="20" y1="105" x2="780" y2="105" stroke="#cbd5e1" strokeWidth="2.5" strokeDasharray="4" />
                    {ski.hbw !== null && ski.hbw !== undefined && ski.hbw !== '' && <path d="M 60 102 Q 400 24 740 102" fill="none" stroke="#0c2941" strokeWidth="3.5" />}
                    {ski.fbw !== null && ski.fbw !== undefined && ski.fbw !== '' && <path d="M 120 104 Q 400 80 680 104" fill="none" stroke="#0d9488" strokeWidth="3" />}
                  </svg>
                ) : (
                  <div style={{ textAlign: 'center', padding: '16px 8px', color: '#64748b', fontSize: '13px' }}>
                    Spenn ikke målt ennå.
                  </div>
                )}
                <div style={{ display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: '20px', paddingTop: '8px', fontSize: '12px', fontWeight: '700' }}>
                  <span style={{ color: '#0c2941' }}>HBW: {ski.hbw !== null && ski.hbw !== undefined && ski.hbw !== '' ? `${ski.hbw} mm` : 'Ikke målt'}</span>
                  <span style={{ color: '#0f766e' }}>FBW: {ski.fbw !== null && ski.fbw !== undefined && ski.fbw !== '' ? `${ski.fbw} mm` : 'Ikke målt'}</span>
                </div>
              </div>

              {/* BRA PÅ / DÅRLIG PÅ */}
              {(() => {
                const labels = {
                  veldig_kald: 'Under -10°C', kald: '-10 til -4°C', mild: '-4 til -1°C', null: 'Rundt 0°C', pluss: 'Plussgrader',
                  nysno: 'Nysnø', finkornet: 'Finkornet / tørr', omdannet: 'Omdannet / kornet', kunstsno: 'Kunstsnø', vat: 'Våt / slaps', is: 'Is / skare',
                  torr: 'Tørr (<65%)', normal: 'Normal (65–85%)', fuktig: 'Fuktig (>85%)',
                  hardt: 'Hardt / fast', los: 'Løst / mykt', trikkeskinner: 'Faste trikkeskinner', oppkjort: 'Oppkjørt / sukkersnø',
                };
                const flatten = (map) => ['temp', 'snow', 'humidity', 'track'].flatMap((k) => (Array.isArray(map?.[k]) ? map[k].map((id) => labels[id] || id) : []));
                const gList = flatten(ski.goodOn);
                const bList = flatten(ski.badOn);
                if (gList.length === 0 && bList.length === 0) return null;
                return (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '20px' }}>
                    {gList.map((lbl, i) => (
                      <span key={`g-${i}`} style={{ fontSize: '12px', fontWeight: '700', background: '#f0fdfa', color: '#0f766e', border: '1px solid #99f6e4', padding: '4px 10px', borderRadius: '8px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <Check size={12} />
                        <span>Bra på: {lbl}</span>
                      </span>
                    ))}
                    {bList.map((lbl, i) => (
                      <span key={`b-${i}`} style={{ fontSize: '12px', fontWeight: '700', background: '#fef2f2', color: '#991b1b', border: '1px solid #fecaca', padding: '4px 10px', borderRadius: '8px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <X size={12} />
                        <span>Dårlig på: {lbl}</span>
                      </span>
                    ))}
                  </div>
                );
              })()}
            </>
          ) : (
            <>
              {/* ALPINT / TOPPTUR SPESIFIKASJONER */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '10px', marginBottom: '16px' }}>
                <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '12px' }}>
                  <div style={{ fontSize: '10px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase', marginBottom: '4px' }}>Kategori</div>
                  <div style={{ fontSize: '15px', fontWeight: '800', color: '#0c2941' }}>{ski.alpineCategory || getDisciplineLabel(discipline)}</div>
                </div>

                <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '12px' }}>
                  <div style={{ fontSize: '10px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase', marginBottom: '4px' }}>Midtbredde</div>
                  <div style={{ fontSize: '15px', fontWeight: '800', color: '#0c2941' }}>{ski.waistMm ? `${ski.waistMm} mm` : 'Ikke oppgitt'}</div>
                </div>

                <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '12px' }}>
                  <div style={{ fontSize: '10px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase', marginBottom: '4px' }}>Radius</div>
                  <div style={{ fontSize: '15px', fontWeight: '800', color: '#0c2941' }}>{ski.radiusM ? `${ski.radiusM} m` : 'Ikke oppgitt'}</div>
                </div>

                <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '12px' }}>
                  <div style={{ fontSize: '10px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase', marginBottom: '4px' }}>Kant / sålevinkel</div>
                  <div style={{ fontSize: '15px', fontWeight: '800', color: '#0c2941' }}>
                    {ski.edgeAngleDeg || ski.baseAngleDeg
                      ? `${ski.edgeAngleDeg ?? '-'}° / ${ski.baseAngleDeg ?? '-'}°`
                      : 'Ikke oppgitt'}
                  </div>
                </div>

                <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '12px' }}>
                  <div style={{ fontSize: '10px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase', marginBottom: '4px' }}>Binding</div>
                  <div style={{ fontSize: '14px', fontWeight: '800', color: '#0c2941' }}>{ski.bindingType || 'Ikke oppgitt'}</div>
                </div>

                <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '12px' }}>
                  <div style={{ fontSize: '10px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase', marginBottom: '4px' }}>Skidager</div>
                  <div style={{ fontSize: '15px', fontWeight: '800', color: '#0c2941' }}>{ski.skiDays ?? 0}</div>
                </div>

                <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '12px' }}>
                  <div style={{ fontSize: '10px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase', marginBottom: '4px' }}>Underlag</div>
                  <div style={{ fontSize: '14px', fontWeight: '800', color: '#0c2941' }}>{ski.preferredSurface || 'Ikke oppgitt'}</div>
                </div>

                <div style={{ background: '#f0fdfa', border: '1px solid #99f6e4', borderRadius: '12px', padding: '12px' }}>
                  <div style={{ fontSize: '10px', fontWeight: '700', color: '#0f766e', textTransform: 'uppercase', marginBottom: '4px' }}>Siste prepp</div>
                  <div style={{ fontSize: '14px', fontWeight: '800', color: '#0c2941' }}>
                    {latestAlpinePrep ? `${latestAlpinePrep.type} (${latestAlpinePrep.date || '-'})` : 'Ikke loggført'}
                  </div>
                </div>
              </div>

              <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '10px 12px', marginBottom: '20px', fontSize: '12px', color: '#475569', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Info size={15} color="#64748b" style={{ flexShrink: 0 }} />
                <span>Appen gir ingen råd om bindingsinnstilling eller utløserverdier. Få alltid dette kontrollert av fagverksted.</span>
              </div>
            </>
          )}

          {/* UTSTYRSHISTORIKK (IKKE-PRIVAT) */}
          {(() => {
            const hasSeason = Boolean(ski.season && String(ski.season).trim());
            const hasUsage = Boolean(ski.usageCondition && ski.usageCondition !== 'Ukjent');
            const hasPriorKm = ski.priorKm !== null && ski.priorKm !== undefined && ski.priorKm !== '';
            if (!hasSeason && !hasUsage && !hasPriorKm) return null;
            return (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '10px', marginBottom: '18px' }}>
                {hasSeason && (
                  <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '12px' }}>
                    <div style={{ fontSize: '10px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase', marginBottom: '4px' }}>Sesong / årsmodell</div>
                    <div style={{ fontSize: '15px', fontWeight: '800', color: '#0c2941' }}>{ski.season}</div>
                  </div>
                )}
                {hasUsage && (
                  <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '12px' }}>
                    <div style={{ fontSize: '10px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase', marginBottom: '4px' }}>Brukstilstand</div>
                    <div style={{ fontSize: '15px', fontWeight: '800', color: '#0c2941' }}>{ski.usageCondition}</div>
                  </div>
                )}
                {hasPriorKm && (
                  <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '12px' }}>
                    <div style={{ fontSize: '10px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase', marginBottom: '4px' }}>Tidligere km</div>
                    <div style={{ fontSize: '14px', fontWeight: '800', color: '#0c2941' }}>{formatPriorKm(ski.priorKm)}</div>
                  </div>
                )}
              </div>
            );
          })()}

          {/* NOTATER */}
          <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '14px', padding: '16px', marginBottom: '20px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: '800', color: '#0c2941', textTransform: 'uppercase', letterSpacing: '0.03em', marginBottom: '6px' }}>
              <FileText size={15} color="#0d9488" />
              <span>Kommentar / notater / tilstand</span>
            </div>
            <p style={{ margin: 0, fontSize: '14px', color: '#334155', lineHeight: 1.6, whiteSpace: 'pre-line' }}>
              {ski.notes || 'Ingen spesifikke notater registrert for dette paret.'}
            </p>
          </div>

          {/* SLIPHISTORIKK */}
          {Array.isArray(ski.grindHistory) && ski.grindHistory.length > 0 && (
            <div style={{ marginBottom: '18px' }}>
              <div style={{ fontSize: '14px', fontWeight: '800', color: '#0c2941', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <GrindIcon size={16} color="#0d9488" />
                <span>Slip-historikk</span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {ski.grindHistory.map((g, idx) => (
                  <div key={idx} style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '9px 12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '13px', gap: '10px' }}>
                    <span><strong>{g.code}</strong>{g.note ? ` – ${g.note}` : ''}</span>
                    <span style={{ color: '#64748b', fontSize: '12px', flexShrink: 0 }}>{g.date}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* VEDLIKEHOLDSLOGG */}
          {(ski.maintenanceLog || []).length > 0 && (
            <div style={{ marginBottom: '20px' }}>
              <div style={{ fontSize: '14px', fontWeight: '800', color: '#0c2941', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Wrench size={16} color="#0d9488" />
                <span>Vedlikehold og historikk</span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {(ski.maintenanceLog || []).slice(0, 12).map((log, idx) => (
                  <div key={idx} style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '10px 12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '13px', gap: '10px', flexWrap: 'wrap' }}>
                    <span>
                      {log.type && <span style={{ fontSize: '10px', fontWeight: '700', background: '#f0fdfa', color: '#0f766e', border: '1px solid #99f6e4', padding: '2px 6px', borderRadius: '5px', marginRight: '6px' }}>{log.type}</span>}
                      <span style={{ fontWeight: '600', color: '#0c2941' }}>{log.title}</span>
                      {(log.airTempC !== undefined || log.snowTempC !== undefined) && (
                        <span style={{ fontSize: '11px', color: '#64748b', marginLeft: '6px' }}>
                          {log.airTempC !== undefined ? `Luft ${log.airTempC}°C` : ''}{log.airTempC !== undefined && log.snowTempC !== undefined ? ' / ' : ''}{log.snowTempC !== undefined ? `Snø ${log.snowTempC}°C` : ''}
                        </span>
                      )}
                    </span>
                    <span style={{ color: '#64748b', fontSize: '12px', flexShrink: 0 }}>{log.date}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* EIERSKIFTE */}
          <div style={{ background: ski.transferActive ? '#f0fdfa' : '#f8fafc', border: '1.5px solid ' + (ski.transferActive ? '#5eead4' : '#e2e8f0'), borderRadius: '18px', padding: '18px' }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
              <div style={{ flex: '1 1 240px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                  {ski.transferActive ? <Unlock size={18} color="#0f766e" /> : <Lock size={18} color="#475569" />}
                  <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '800', color: '#0c2941' }}>
                    {ski.transferActive ? 'Klar for eierskifte' : 'Sikker overføring av eierskap'}
                  </h3>
                </div>
                <p style={{ margin: 0, fontSize: '13px', color: '#475569', lineHeight: 1.5 }}>
                  {ski.transferActive
                    ? 'Selger har aktivert overføring. Tast inn den 4-sifrede koden fra selger for å importere paret til din stall.'
                    : 'Selger må først aktivere overføring fra sin SkiPark Pro-konto og dele en engangskode med kjøper.'}
                </p>
              </div>

              {ski.transferActive && (
                <button
                  type="button"
                  onClick={() => setShowClaimModal(true)}
                  style={{ minHeight: '44px', background: '#0d9488', color: '#ffffff', border: 'none', padding: '10px 18px', borderRadius: '12px', fontWeight: '700', fontSize: '13px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                >
                  <KeyRound size={16} />
                  <span>Overta ski</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* MODAL */}
        {showClaimModal && (
          <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(12,41,65,0.6)', zIndex: 99999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}>
            <div style={{ background: '#ffffff', borderRadius: '20px', padding: '24px', maxWidth: '420px', width: '100%', border: '1px solid #e2e8f0' }}>
              {!claimSuccess ? (
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <KeyRound size={20} color="#0d9488" />
                      <h3 style={{ margin: 0, fontSize: '17px', fontWeight: '800', color: '#0c2941' }}>
                        Bekreft overtagelse
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowClaimModal(false)}
                      aria-label="Lukk"
                      style={{ background: '#f1f5f9', border: 'none', borderRadius: '10px', minWidth: '44px', minHeight: '44px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: '#334155' }}
                    >
                      <X size={18} />
                    </button>
                  </div>

                  <p style={{ margin: '0 0 14px 0', fontSize: '13px', color: '#475569', lineHeight: 1.5 }}>
                    Oppgi den <strong>4-sifrede koden</strong> fra selger for å overføre <strong>{ski.brand} {ski.model}</strong> ({ski.skiNumber}) til din skipark.
                  </p>

                  <form onSubmit={handleClaimSki} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#334155', marginBottom: '4px' }}>
                        Overføringskode
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={6}
                        placeholder="F.eks. 4829"
                        value={claimCode}
                        onChange={(e) => setClaimCode(e.target.value)}
                        style={{ width: '100%', minHeight: '48px', padding: '10px 14px', borderRadius: '12px', border: '1.5px solid #0d9488', fontSize: '20px', fontWeight: '800', textAlign: 'center', letterSpacing: '0.2em', boxSizing: 'border-box', color: '#0c2941' }}
                      />
                    </div>

                    <div style={{ display: 'flex', gap: '8px', marginTop: '4px' }}>
                      <button
                        type="submit"
                        disabled={claimLoading}
                        style={{ flex: 1, minHeight: '44px', background: '#0c2941', color: '#ffffff', border: 'none', padding: '12px', borderRadius: '12px', fontWeight: '700', fontSize: '14px', cursor: claimLoading ? 'wait' : 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
                      >
                        <Check size={16} color="#2dd4bf" />
                        <span>{claimLoading ? 'Verifiserer...' : 'Fullfør eierskifte'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowClaimModal(false)}
                        style={{ minHeight: '44px', background: '#f1f5f9', color: '#334155', border: 'none', padding: '12px 16px', borderRadius: '12px', fontWeight: '700', fontSize: '13px', cursor: 'pointer' }}
                      >
                        Avbryt
                      </button>
                    </div>
                  </form>
                </div>
              ) : (
                <div style={{ textAlign: 'center', padding: '8px 0' }}>
                  <div style={{ width: '52px', height: '52px', borderRadius: '999px', background: '#f0fdfa', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 12px' }}>
                    <CheckCircle2 size={28} color="#0d9488" />
                  </div>
                  <h3 style={{ margin: '0 0 8px 0', fontSize: '19px', fontWeight: '800', color: '#0c2941' }}>Overtagelse fullført</h3>
                  <p style={{ margin: '0 0 18px 0', fontSize: '13px', color: '#475569', lineHeight: 1.5 }}>
                    <strong>{ski.brand} {ski.model}</strong> er nå lagret i din stall med teknisk historikk (uten selgers persondata). Selger sletter selv paret fra sin lokale stall.
                  </p>
                  <button
                    type="button"
                    onClick={() => router.push('/')}
                    style={{ minHeight: '44px', background: '#0c2941', color: '#ffffff', border: 'none', padding: '12px 20px', borderRadius: '12px', fontWeight: '700', fontSize: '14px', cursor: 'pointer', width: '100%' }}
                  >
                    Åpne min skipark
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

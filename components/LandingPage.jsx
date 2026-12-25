'use client';

import { useState, useEffect, useRef } from 'react';
import LandingHeroIllustration from './LandingHeroIllustration';
import { OfflineStatusBanner, PWAInstallTip } from './PWAControls';
import {
  SkiIcon,
  GrindIcon,
  WaxIcon,
  WeatherIcon,
  Lock,
  ArrowLeft,
  X,
  Check,
  Smartphone,
  Share2,
  Users,
  Activity,
  ChevronRight,
  ShieldCheck,
  MapPin,
  MessageSquare
} from './Icons';
import { BetaBadge, InviteSkierControl, FeedbackModal } from './BetaWidgets';

// Kun demodata — ingen persondata, ingen eksterne bildekall
const DEMO_PREVIEW_SKIS = [
  {
    id: 'demo-1',
    number: '#01',
    tag: '#speedmax',
    brand: 'Fischer',
    model: 'Speedmax 3D Skate Plus',
    style: 'Skate',
    length: '191 cm',
    temp: '-8 til -2 °C',
    grind: 'P5-1 Allround Minus',
    hbw: '1,35 mm',
    fbw: '0,30 mm',
    km: '142,5 km',
    lastPrep: 'Swix Marathon · 15. jan',
    note: 'Stabil og rask på fast underlag.'
  },
  {
    id: 'demo-2',
    number: '#02',
    tag: '#redline',
    brand: 'Madshus',
    model: 'Redline 3.0 Classic Cold',
    style: 'Klassisk',
    length: '207 cm',
    temp: '-15 til -2 °C',
    grind: 'M61 Kald',
    hbw: '1,16 mm',
    fbw: '0,19 mm',
    km: '88,0 km',
    lastPrep: 'Rode B17 + Swix VP45 · 2. feb',
    note: 'Tørrvoksski med godt slipp.'
  }
];

function GoogleGlyph() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
    </svg>
  );
}

function MobileAppPreview() {
  const [tab, setTab] = useState('today'); // 'today' | 'park' | 'card'
  const activeSki = DEMO_PREVIEW_SKIS[0];

  return (
    <div>
      <div className="sp-phone-shell" aria-label="Eksempelvisning av SkiPark Pro på mobil med demodata">
        <div className="sp-phone-screen">
          {/* App-topplinje */}
          <div style={{ background: '#0c2941', color: '#ffffff', padding: '14px 16px 12px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
              <span style={{ fontSize: '14px', fontWeight: '800', letterSpacing: '-0.02em' }}>
                SkiPark <span style={{ color: '#7dd3fc' }}>Pro</span>
              </span>
              <span style={{ fontSize: '11px', color: '#b9d6ee', fontWeight: '600' }}>
                Demoløper
              </span>
            </div>

            <div style={{ display: 'flex', gap: '4px', background: 'rgba(255,255,255,0.1)', padding: '3px', borderRadius: '9px' }} role="tablist" aria-label="Velg eksempelvisning">
              {[
                { id: 'today', label: 'I dag' },
                { id: 'park', label: 'Mine ski' },
                { id: 'card', label: 'Skikort' }
              ].map((item) => {
                const selected = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setTab(item.id)}
                    style={{
                      flex: 1,
                      minHeight: '34px',
                      border: 'none',
                      borderRadius: '7px',
                      fontSize: '12px',
                      fontWeight: '700',
                      cursor: 'pointer',
                      background: selected ? '#ffffff' : 'transparent',
                      color: selected ? '#0c2941' : '#e2eef8',
                      transition: 'background-color 150ms ease, color 150ms ease'
                    }}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Skjerminnhold */}
          <div style={{ padding: '14px', display: 'flex', flexDirection: 'column', gap: '10px', flex: 1 }}>
            {tab === 'today' && (
              <>
                <div style={{ background: '#ffffff', border: '1px solid #d9e7f2', borderRadius: '14px', padding: '12px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
                  <div>
                    <div style={{ fontSize: '11px', color: '#476075', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <MapPin size={12} color="#0284c7" />
                      <span>Sjusjøen · eksempel</span>
                    </div>
                    <div style={{ fontSize: '20px', fontWeight: '800', color: '#0c2941', marginTop: '2px', fontVariantNumeric: 'tabular-nums' }}>
                      -5 °C
                    </div>
                    <div style={{ fontSize: '12px', color: '#476075' }}>Lett skyet · Tørt og fast</div>
                  </div>
                  <div style={{ width: '42px', height: '42px', borderRadius: '12px', background: '#e8f2fa', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <WeatherIcon symbolCode="partlycloudy_day" size={22} color="#0c2941" />
                  </div>
                </div>

                <div style={{ background: '#ffffff', border: '1px solid #d9e7f2', borderRadius: '14px', padding: '13px' }}>
                  <div style={{ fontSize: '11px', fontWeight: '700', color: '#0f766e', marginBottom: '4px' }}>
                    Anbefalt par · Skate
                  </div>
                  <div style={{ fontSize: '15px', fontWeight: '800', color: '#0c2941' }}>
                    {activeSki.brand} {activeSki.model}
                  </div>
                  <div style={{ fontSize: '12px', color: '#476075', marginTop: '3px', fontVariantNumeric: 'tabular-nums' }}>
                    {activeSki.number} · {activeSki.length} · Slip {activeSki.grind}
                  </div>
                  <div style={{ fontSize: '12px', color: '#365066', marginTop: '8px', paddingTop: '8px', borderTop: '1px solid #e6eff6' }}>
                    Passer ved -5 °C ({activeSki.temp}) og fast underlag.
                  </div>
                </div>

                <div style={{ background: '#ffffff', border: '1px solid #d9e7f2', borderRadius: '14px', padding: '13px' }}>
                  <div style={{ fontSize: '12px', fontWeight: '800', color: '#0c2941', display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
                    <WaxIcon size={15} color="#0284c7" />
                    <span>Smøring og glid</span>
                  </div>
                  <div style={{ fontSize: '12px', color: '#365066', lineHeight: 1.5 }}>
                    Siste loggførte prepp: {activeSki.lastPrep}. Gliderforslag tilpasses temperatur og luftfuktighet.
                  </div>
                </div>
              </>
            )}

            {tab === 'park' && (
              <>
                <div style={{ fontSize: '12px', fontWeight: '700', color: '#476075' }}>
                  2 par i demoparken · Langrenn
                </div>
                {DEMO_PREVIEW_SKIS.map((ski) => (
                  <div key={ski.id} style={{ background: '#ffffff', border: '1px solid #d9e7f2', borderRadius: '14px', padding: '12px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '8px' }}>
                      <span style={{ fontSize: '11px', fontWeight: '700', color: '#0284c7', fontVariantNumeric: 'tabular-nums' }}>
                        {ski.number} · {ski.style}
                      </span>
                      <span style={{ fontSize: '11px', color: '#476075', fontVariantNumeric: 'tabular-nums' }}>
                        {ski.km}
                      </span>
                    </div>
                    <div style={{ fontSize: '14px', fontWeight: '800', color: '#0c2941', marginTop: '3px' }}>
                      {ski.brand} {ski.model}
                    </div>
                    <div style={{ fontSize: '12px', color: '#476075', marginTop: '4px' }}>
                      {ski.length} · Slip {ski.grind}
                    </div>
                  </div>
                ))}
                <div style={{ fontSize: '11px', color: '#476075', padding: '2px 4px', lineHeight: 1.45 }}>
                  Alpint og topptur vises med egne felt som midtbredde, radius, kantvinkel og skidager.
                </div>
              </>
            )}

            {tab === 'card' && (
              <>
                <div style={{ background: '#ffffff', border: '1px solid #d9e7f2', borderRadius: '14px', padding: '13px' }}>
                  <div style={{ fontSize: '11px', fontWeight: '700', color: '#476075' }}>
                    Digitalt skikort · {activeSki.number}
                  </div>
                  <div style={{ fontSize: '15px', fontWeight: '800', color: '#0c2941', marginTop: '2px' }}>
                    {activeSki.brand} {activeSki.model}
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginTop: '10px', fontSize: '12px', fontVariantNumeric: 'tabular-nums' }}>
                    <div style={{ background: '#f2f7fc', padding: '8px', borderRadius: '8px' }}>
                      <div style={{ fontSize: '10px', color: '#476075' }}>HBW</div>
                      <strong style={{ color: '#0c2941' }}>{activeSki.hbw}</strong>
                    </div>
                    <div style={{ background: '#f2f7fc', padding: '8px', borderRadius: '8px' }}>
                      <div style={{ fontSize: '10px', color: '#476075' }}>FBW</div>
                      <strong style={{ color: '#0c2941' }}>{activeSki.fbw}</strong>
                    </div>
                    <div style={{ background: '#f2f7fc', padding: '8px', borderRadius: '8px' }}>
                      <div style={{ fontSize: '10px', color: '#476075' }}>Slip</div>
                      <strong style={{ color: '#0c2941' }}>{activeSki.grind}</strong>
                    </div>
                    <div style={{ background: '#f2f7fc', padding: '8px', borderRadius: '8px' }}>
                      <div style={{ fontSize: '10px', color: '#476075' }}>Strava-km</div>
                      <strong style={{ color: '#0c2941' }}>{activeSki.km}</strong>
                    </div>
                  </div>
                </div>
                <div style={{ background: '#ffffff', border: '1px solid #d9e7f2', borderRadius: '14px', padding: '12px', fontSize: '12px', color: '#365066' }}>
                  <div style={{ fontWeight: '700', color: '#0c2941', display: 'flex', alignItems: 'center', gap: '5px', marginBottom: '4px' }}>
                    <Lock size={13} color="#0f766e" />
                    <span>Privat kjøpsinformasjon skjules</span>
                  </div>
                  Pris, butikk, dato og kvittering utelates automatisk ved deling og eierskifte.
                </div>
              </>
            )}
          </div>

          {/* Bunnlinje */}
          <div style={{ borderTop: '1px solid #dde8f2', background: '#ffffff', padding: '9px 14px', display: 'flex', justifyContent: 'space-around', fontSize: '11px', fontWeight: '700', color: '#476075' }}>
            <span style={{ color: tab === 'today' ? '#0c2941' : '#64748b' }}>I dag</span>
            <span style={{ color: tab === 'park' ? '#0c2941' : '#64748b' }}>Mine ski</span>
            <span style={{ color: tab === 'card' ? '#0c2941' : '#64748b' }}>Historikk</span>
            <span style={{ color: '#64748b' }}>Profil</span>
          </div>
        </div>
      </div>
      <p style={{ textAlign: 'center', fontSize: '12px', color: '#476075', margin: '12px 0 0 0' }}>
        Eksempelvisning med demodata · Ingen private opplysninger
      </p>
    </div>
  );
}

export default function LandingPage({
  Logo,
  pwa,
  supabase,
  authMode,
  setAuthMode,
  email,
  setEmail,
  password,
  setPassword,
  authLoading,
  authMessage,
  setAuthMessage,
  handleGoogleLogin,
  handleEmailAuth,
  onTryDemo
}) {
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const emailInputRef = useRef(null);
  const lastTriggerRef = useRef(null);

  const openAuthModal = (mode) => {
    lastTriggerRef.current = document.activeElement;
    setAuthMode(mode);
    if (setAuthMessage) setAuthMessage({ text: '', type: '' });
    setAuthModalOpen(true);
  };

  const closeAuthModal = () => {
    setAuthModalOpen(false);
    if (lastTriggerRef.current && typeof lastTriggerRef.current.focus === 'function') {
      setTimeout(() => lastTriggerRef.current?.focus(), 0);
    }
  };

  const switchAuthMode = (nextMode) => {
    setAuthMode(nextMode);
    if (setAuthMessage) setAuthMessage({ text: '', type: '' });
  };

  useEffect(() => {
    if (!authModalOpen) return;
    const timer = setTimeout(() => {
      emailInputRef.current?.focus();
    }, 30);
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeAuthModal();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [authModalOpen]);

  return (
    <div className="sp-landing">
      <a href="#hovedinnhold" className="sp-skip-link">
        Hopp til hovedinnhold
      </a>

      {/* TOPPNAV */}
      <header className="sp-header">
        <div className="sp-container sp-header-inner">
          <a href="#topp" className="sp-brand-link" aria-label="SkiPark Pro, Powered by Club7sjøen">
            {Logo ? <Logo size={34} /> : <SkiIcon size={24} color="#0c2941" />}
            <span style={{ display: 'flex', flexDirection: 'column', lineHeight: 1.15 }}>
              <span style={{ fontSize: '17px', fontWeight: '800', letterSpacing: '-0.025em', whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                <span>SkiPark <span style={{ color: '#0284c7' }}>Pro</span></span>
                <BetaBadge />
              </span>
              <span style={{ fontSize: '11px', fontWeight: '500', color: '#476075', whiteSpace: 'nowrap' }}>
                Powered by <strong style={{ fontWeight: '700', color: '#27435c' }}>Club7sjøen</strong>
              </span>
            </span>
          </a>

          <nav className="sp-nav-links" aria-label="Hovednavigasjon">
            <a href="#funksjoner">Funksjoner</a>
            <a href="#malgrupper">For hvem</a>
            <a href="#kom-i-gang">Slik virker det</a>
            <a href="#hjemskjerm">Hjemskjerm</a>
          </nav>

          <button
            type="button"
            className="sp-btn-nav"
            onClick={() => openAuthModal('signin')}
          >
            Logg inn
          </button>
        </div>
      </header>

      <main id="hovedinnhold">
        {/* OFFLINE / INSTALLASJONSTIPS (eksisterende PWA-komponenter) */}
        {pwa && (!pwa.isOnline || (pwa.isMobile && !pwa.isStandalone && !pwa.tipDismissed)) && (
          <div className="sp-container" style={{ paddingTop: '12px' }}>
            <OfflineStatusBanner isOnline={pwa.isOnline} hasVerifiedLocalBackup={false} />
            <PWAInstallTip pwa={pwa} />
          </div>
        )}

        {/* HERO */}
        <section id="topp" className="sp-hero">
          <div className="sp-container">
            <div className="sp-hero-copy">
              <p className="sp-kicker">Langrenn · Alpint · Topptur</p>
              <h1 className="sp-hero-title">Hele skiparken på ett sted</h1>
              <p className="sp-hero-lead">
                Hold oversikt over familiens ski, føreforhold og vedlikehold. Velg riktig par før turen, loggfør slip og smøring, og ta vare på historikken fra første dag.
              </p>
              <div className="sp-hero-actions">
                <button
                  type="button"
                  className="sp-btn-primary"
                  onClick={() => openAuthModal('signup')}
                >
                  <span>Opprett gratis konto</span>
                  <ChevronRight size={17} />
                </button>
                <button
                  type="button"
                  className="sp-btn-secondary"
                  onClick={onTryDemo}
                >
                  <SkiIcon size={17} color="#0284c7" />
                  <span>Prøv uten konto</span>
                </button>
              </div>
            </div>
          </div>

          <div className="sp-hero-visual">
            <LandingHeroIllustration />
          </div>
        </section>

        {/* APP-VISNING MED DEMODATA + KORT INTRODUKSJON */}
        <section className="sp-section" id="malgrupper">
          <div className="sp-container sp-split">
            <div>
              <h2 className="sp-section-heading">Laget for skifamilier, mosjonister og aktive</h2>
              <p className="sp-section-sub">
                SkiPark Pro gir hver løper sin egen oversikt, enten du har to par i boden eller en hel familie med racing-, tur- og alpinski.
              </p>

              <div className="sp-audience-grid">
                <div className="sp-audience-row">
                  <div style={{ fontSize: '15px', fontWeight: '800', color: '#0c2941', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Users size={17} color="#0284c7" />
                    <span>Skifamilier</span>
                  </div>
                  <p style={{ margin: 0, fontSize: '15px', color: '#365066', lineHeight: 1.55 }}>
                    Egen profil per løper med navn, vekt og høyde. Når ski går i arv til neste barn, følger mål og historikk med.
                  </p>
                </div>

                <div className="sp-audience-row">
                  <div style={{ fontSize: '15px', fontWeight: '800', color: '#0c2941', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <SkiIcon size={17} color="#0284c7" />
                    <span>Mosjonister</span>
                  </div>
                  <p style={{ margin: 0, fontSize: '15px', color: '#365066', lineHeight: 1.55 }}>
                    Slutt på gjetting før helgeturen. Se hva du smurte sist, hvilket par som fungerte best og hvor mange turer det er siden siste prepp.
                  </p>
                </div>

                <div className="sp-audience-row">
                  <div style={{ fontSize: '15px', fontWeight: '800', color: '#0c2941', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Activity size={17} color="#0284c7" />
                    <span>Aktive løpere</span>
                  </div>
                  <p style={{ margin: 0, fontSize: '15px', color: '#365066', lineHeight: 1.55 }}>
                    Datert sliphistorikk, HBW/FBW, smørelommer og erfaring per tur for langrenn — samt egne vinkler, binding og skidager for alpint og topptur.
                  </p>
                </div>
              </div>
            </div>

            <MobileAppPreview />
          </div>
        </section>

        {/* REDAKSJONELLE FUNKSJONSSEKSJONER */}
        <section className="sp-section sp-section-ice" id="funksjoner">
          <div className="sp-container">
            <h2 className="sp-section-heading">Alt du trenger før, under og etter sesongen</h2>
            <p className="sp-section-sub">
              Korte, nyttige verktøy samlet i én app — uten støy og uten oppdiktede måledata.
            </p>

            <div className="sp-feature-grid">
              <article className="sp-feature-card">
                <div style={{ width: '40px', height: '40px', borderRadius: '11px', background: '#e8f2fa', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <WeatherIcon symbolCode="partlycloudy_day" size={20} color="#0c2941" />
                </div>
                <h3 style={{ margin: '4px 0 0 0', fontSize: '18px', fontWeight: '800', color: '#0c2941' }}>
                  Føreforhold og anbefalinger
                </h3>
                <p style={{ margin: 0, fontSize: '15px', color: '#365066', lineHeight: 1.55 }}>
                  Hent lokalt vær fra Yr og velg dagens føre manuelt. Har du flere par, begrunnes forslaget ut fra temperatur, måledata og hva du har merket som «Bra på» og «Dårlig på».
                </p>
              </article>

              <article className="sp-feature-card">
                <div style={{ width: '40px', height: '40px', borderRadius: '11px', background: '#e8f2fa', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <WaxIcon size={20} color="#0c2941" />
                </div>
                <h3 style={{ margin: '4px 0 0 0', fontSize: '18px', fontWeight: '800', color: '#0c2941' }}>
                  Smørebod og prepp-logg
                </h3>
                <p style={{ margin: 0, fontSize: '15px', color: '#365066', lineHeight: 1.55 }}>
                  Søk i glidere, festevokser, klister, struktur og slip for din egen beholdning. Loggfør glider, feste, håndstruktur og erfaring per par med separate felt for luft- og snøtemperatur.
                </p>
              </article>

              <article className="sp-feature-card">
                <div style={{ width: '40px', height: '40px', borderRadius: '11px', background: '#e8f2fa', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <GrindIcon size={20} color="#0c2941" />
                </div>
                <h3 style={{ margin: '4px 0 0 0', fontSize: '18px', fontWeight: '800', color: '#0c2941' }}>
                  Skipass og trygt eierskifte
                </h3>
                <p style={{ margin: 0, fontSize: '15px', color: '#365066', lineHeight: 1.55 }}>
                  Hvert par har et digitalt skikort med tekniske data og vedlikeholdshistorikk. Ved salg overfører du skikortet med engangskode uten persondata eller privat beholdning.
                </p>
              </article>

              <article className="sp-feature-card">
                <div style={{ width: '40px', height: '40px', borderRadius: '11px', background: '#e8f2fa', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <ShieldCheck size={20} color="#0c2941" />
                </div>
                <h3 style={{ margin: '4px 0 0 0', fontSize: '18px', fontWeight: '800', color: '#0c2941' }}>
                  Private kvitteringer og videresalg
                </h3>
                <p style={{ margin: 0, fontSize: '15px', color: '#365066', lineHeight: 1.55 }}>
                  Ta vare på kjøpsdato, butikk, pris og kvittering privat på din konto. Når du skal selge, kan du lage en sladdet PNG-kopi eller en kjøpsoversikt med bare godkjente felt.
                </p>
              </article>
            </div>
          </div>
        </section>

        {/* TRE STEG INKL. VALGFRI STRAVA */}
        <section className="sp-section" id="kom-i-gang">
          <div className="sp-container">
            <h2 className="sp-section-heading">Kom i gang på tre steg</h2>
            <p className="sp-section-sub">
              Du trenger ikke målerapporter eller ekstra tjenester for å ha nytte av appen.
            </p>

            <div className="sp-steps-grid">
              <div className="sp-step-item">
                <div style={{ fontSize: '13px', fontWeight: '800', color: '#0284c7', fontVariantNumeric: 'tabular-nums', marginBottom: '8px' }}>
                  01
                </div>
                <h3 style={{ margin: '0 0 8px 0', fontSize: '18px', fontWeight: '800', color: '#0c2941' }}>
                  Legg inn løpere og ski
                </h3>
                <p style={{ margin: 0, fontSize: '15px', color: '#365066', lineHeight: 1.55 }}>
                  Opprett løperprofil og legg til ski for langrenn, alpint eller topptur — via modellsøk, strekkode eller rask manuell registrering.
                </p>
              </div>

              <div className="sp-step-item">
                <div style={{ fontSize: '13px', fontWeight: '800', color: '#0284c7', fontVariantNumeric: 'tabular-nums', marginBottom: '8px' }}>
                  02
                </div>
                <h3 style={{ margin: '0 0 8px 0', fontSize: '18px', fontWeight: '800', color: '#0c2941' }}>
                  Sjekk føre og logg prepp
                </h3>
                <p style={{ margin: 0, fontSize: '15px', color: '#365066', lineHeight: 1.55 }}>
                  Velg sted og føre før økten. Loggfør slip, gliding, kantarbeid eller skidager så du alltid vet når utstyret sist fikk stell.
                </p>
              </div>

              <div className="sp-step-item">
                <div style={{ fontSize: '13px', fontWeight: '800', color: '#0f766e', fontVariantNumeric: 'tabular-nums', marginBottom: '8px' }}>
                  03 · Valgfritt
                </div>
                <h3 style={{ margin: '0 0 8px 0', fontSize: '18px', fontWeight: '800', color: '#0c2941' }}>
                  Koble til Strava
                </h3>
                <p style={{ margin: 0, fontSize: '15px', color: '#365066', lineHeight: 1.55 }}>
                  Vil du ha automatisk kilometertelling på skiene, kan du koble til Strava senere og merke økter med skiens <strong style={{ fontWeight: '700', color: '#0c2941' }}>#tag</strong>.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* KORT HJEMSKJERMGUIDE */}
        <section className="sp-section sp-section-ice" id="hjemskjerm">
          <div className="sp-container">
            <h2 className="sp-section-heading">Legg SkiPark Pro på hjemskjermen</h2>
            <p className="sp-section-sub">
              Appen fungerer direkte i nettleseren og kan lagres som eget app-ikon uten appbutikk.
            </p>

            <div className="sp-guide-grid">
              <div className="sp-guide-card">
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
                  <Share2 size={18} color="#0284c7" />
                  <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '800', color: '#0c2941' }}>
                    iPhone (Safari)
                  </h3>
                </div>
                <ol style={{ margin: 0, paddingLeft: '20px', color: '#365066', fontSize: '14px', lineHeight: 1.75 }}>
                  <li>Åpne SkiPark Pro i Safari.</li>
                  <li>Trykk på delingsknappen nederst i skjermen.</li>
                  <li>Velg «Legg til på Hjem-skjerm» og bekreft.</li>
                </ol>
              </div>

              <div className="sp-guide-card">
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
                  <Smartphone size={18} color="#0284c7" />
                  <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '800', color: '#0c2941' }}>
                    Android (Chrome)
                  </h3>
                </div>
                <ol style={{ margin: 0, paddingLeft: '20px', color: '#365066', fontSize: '14px', lineHeight: 1.75 }}>
                  <li>Åpne SkiPark Pro i Chrome.</li>
                  <li>Trykk på menyknappen (tre prikker) øverst til høyre.</li>
                  <li>Velg «Installer app» eller «Legg til på startsiden».</li>
                </ol>
              </div>
            </div>
          </div>
        </section>

        {/* AVSLUTTENDE KONTO-CTA */}
        <section className="sp-section">
          <div className="sp-container">
            <div className="sp-cta-band">
              <h2 style={{ margin: '0 0 12px 0', fontSize: 'clamp(1.6rem, 3.2vw, 2.4rem)', fontWeight: '800', letterSpacing: '-0.025em', lineHeight: 1.15, textWrap: 'balance' }}>
                Klar til å samle skiparken?
              </h2>
              <p style={{ margin: '0 auto 24px auto', maxWidth: '520px', fontSize: '16px', lineHeight: 1.6, color: '#cfe3f4' }}>
                Opprett en gratis konto for å synkronisere ski, smørebod og kvitteringer på tvers av enheter — eller test hele appen først uten innlogging.
              </p>
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '12px' }}>
                <button
                  type="button"
                  className="sp-btn-light"
                  onClick={() => openAuthModal('signup')}
                >
                  <span>Opprett gratis konto</span>
                  <ChevronRight size={17} />
                </button>
                <button
                  type="button"
                  className="sp-btn-ghost-light"
                  onClick={onTryDemo}
                >
                  Prøv uten konto
                </button>
              </div>
              <div style={{ marginTop: '20px', display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '10px', alignItems: 'center' }}>
                <InviteSkierControl variant="compact" dark />
                <button
                  type="button"
                  onClick={() => setFeedbackOpen(true)}
                  style={{
                    minHeight: '44px',
                    background: 'rgba(255,255,255,0.08)',
                    color: '#e0f2fe',
                    border: '1px solid rgba(255,255,255,0.22)',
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
                  <MessageSquare size={15} color="#7dd3fc" />
                  <span>Gi tilbakemelding</span>
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* BUNNTEKST */}
      <footer className="sp-footer">
        <div className="sp-container sp-footer-inner">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <strong style={{ color: '#0c2941', fontWeight: '800' }}>SkiPark Pro</strong>
            <BetaBadge />
            {' · '}
            <span>Powered by <strong style={{ color: '#27435c', fontWeight: '700' }}>Club7sjøen</strong></span>
            {' · '}
            <span>Langrenn · Alpint · Topptur</span>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '16px', alignItems: 'center' }}>
            <a href="#funksjoner" style={{ color: '#365066', textDecoration: 'none', fontWeight: '600' }}>Funksjoner</a>
            <a href="#kom-i-gang" style={{ color: '#365066', textDecoration: 'none', fontWeight: '600' }}>Slik virker det</a>
            <a href="#hjemskjerm" style={{ color: '#365066', textDecoration: 'none', fontWeight: '600' }}>Hjemskjerm</a>
            <button
              type="button"
              onClick={() => setFeedbackOpen(true)}
              style={{ background: 'none', border: 'none', padding: 0, color: '#0369a1', fontWeight: '700', cursor: 'pointer', fontSize: '13px', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
            >
              <MessageSquare size={14} />
              <span>Gi tilbakemelding</span>
            </button>
            <button
              type="button"
              onClick={() => openAuthModal('signin')}
              style={{ background: 'none', border: 'none', padding: 0, color: '#0c2941', fontWeight: '700', cursor: 'pointer', fontSize: '13px' }}
            >
              Logg inn
            </button>
          </div>
        </div>
      </footer>

      {/* INNLOGGING / OPPRETT KONTO-DIALOG (gjenbruker eksisterende auth-logikk) */}
      {authModalOpen && (
        <div
          className="sp-modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeAuthModal();
          }}
        >
          <div
            className="sp-modal-panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="sp-auth-title"
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', marginBottom: '16px' }}>
              <button
                type="button"
                onClick={closeAuthModal}
                style={{ minHeight: '44px', background: '#f2f7fc', border: '1px solid #d7e5f0', color: '#0c2941', borderRadius: '10px', padding: '8px 12px', fontSize: '13px', fontWeight: '700', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
              >
                <ArrowLeft size={15} />
                <span>Tilbake</span>
              </button>

              <button
                type="button"
                onClick={closeAuthModal}
                aria-label="Lukk vindu"
                style={{ minWidth: '44px', minHeight: '44px', background: 'transparent', border: 'none', color: '#476075', borderRadius: '10px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
              >
                <X size={20} />
              </button>
            </div>

            <div style={{ textAlign: 'center', marginBottom: '18px' }}>
              <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '10px' }}>
                {Logo ? <Logo size={54} /> : <SkiIcon size={34} color="#0c2941" />}
              </div>
              <h2 id="sp-auth-title" style={{ margin: '0 0 6px 0', fontSize: '22px', fontWeight: '800', color: '#0c2941', letterSpacing: '-0.02em' }}>
                {authMode === 'signin' ? 'Logg inn i SkiPark Pro' : 'Opprett gratis konto'}
              </h2>
              <p style={{ margin: 0, fontSize: '14px', color: '#476075', lineHeight: 1.5 }}>
                {authMode === 'signin'
                  ? 'Velg Google eller e-post og passord for å åpne skiparken din.'
                  : 'Lag en konto for å samle familiens ski og synkronisere mellom enheter.'}
              </p>
            </div>

            {/* Tydelig modusvelger */}
            <div
              role="tablist"
              aria-label="Velg innlogging eller registrering"
              style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px', background: '#e8f2fa', padding: '4px', borderRadius: '12px', marginBottom: '16px' }}
            >
              <button
                type="button"
                role="tab"
                aria-selected={authMode === 'signin'}
                onClick={() => switchAuthMode('signin')}
                style={{
                  minHeight: '42px',
                  border: 'none',
                  borderRadius: '9px',
                  fontSize: '13px',
                  fontWeight: '700',
                  cursor: 'pointer',
                  background: authMode === 'signin' ? '#ffffff' : 'transparent',
                  color: authMode === 'signin' ? '#0c2941' : '#365066'
                }}
              >
                Logg inn
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={authMode === 'signup'}
                onClick={() => switchAuthMode('signup')}
                style={{
                  minHeight: '42px',
                  border: 'none',
                  borderRadius: '9px',
                  fontSize: '13px',
                  fontWeight: '700',
                  cursor: 'pointer',
                  background: authMode === 'signup' ? '#ffffff' : 'transparent',
                  color: authMode === 'signup' ? '#0c2941' : '#365066'
                }}
              >
                Opprett konto
              </button>
            </div>

            <button
              type="button"
              onClick={handleGoogleLogin}
              disabled={authLoading}
              style={{
                width: '100%',
                minHeight: '48px',
                background: '#0c2941',
                color: '#ffffff',
                fontWeight: '700',
                border: 'none',
                padding: '12px 18px',
                borderRadius: '12px',
                cursor: authLoading ? 'wait' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '10px',
                fontSize: '15px',
                marginBottom: '14px'
              }}
            >
              <GoogleGlyph />
              <span>{authMode === 'signin' ? 'Fortsett med Google' : 'Opprett med Google'}</span>
            </button>

            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '14px', fontSize: '12px', color: '#476075' }}>
              <span style={{ flex: 1, height: '1px', background: '#d7e5f0' }} />
              <span>eller med e-post</span>
              <span style={{ flex: 1, height: '1px', background: '#d7e5f0' }} />
            </div>

            <form onSubmit={handleEmailAuth} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div>
                <label htmlFor="sp-auth-email" style={{ fontSize: '12px', fontWeight: '700', color: '#0c2941', display: 'block', marginBottom: '4px' }}>
                  E-postadresse
                </label>
                <input
                  ref={emailInputRef}
                  id="sp-auth-email"
                  type="email"
                  autoComplete="email"
                  required
                  placeholder="deg@eksempel.no"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  style={{ width: '100%', minHeight: '46px', background: '#f8fbfe', border: '1px solid #bfd3e4', padding: '10px 13px', borderRadius: '11px', fontSize: '15px', color: '#0c2941' }}
                />
              </div>

              <div>
                <label htmlFor="sp-auth-password" style={{ fontSize: '12px', fontWeight: '700', color: '#0c2941', display: 'block', marginBottom: '4px' }}>
                  Passord
                </label>
                <input
                  id="sp-auth-password"
                  type="password"
                  autoComplete={authMode === 'signin' ? 'current-password' : 'new-password'}
                  required
                  minLength={6}
                  placeholder="Minst 6 tegn"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  style={{ width: '100%', minHeight: '46px', background: '#f8fbfe', border: '1px solid #bfd3e4', padding: '10px 13px', borderRadius: '11px', fontSize: '15px', color: '#0c2941' }}
                />
              </div>

              {authMessage?.text && (
                <div
                  role={authMessage.type === 'error' ? 'alert' : 'status'}
                  aria-live="polite"
                  style={{
                    background: authMessage.type === 'error' ? '#fef2f2' : '#f0fdfa',
                    border: `1px solid ${authMessage.type === 'error' ? '#fecaca' : '#99f6e4'}`,
                    color: authMessage.type === 'error' ? '#991b1b' : '#115e59',
                    padding: '10px 12px',
                    borderRadius: '10px',
                    fontSize: '13px',
                    fontWeight: '600',
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '7px'
                  }}
                >
                  {authMessage.type === 'error' ? null : <Check size={15} style={{ flexShrink: 0, marginTop: '2px' }} />}
                  <span>{authMessage.text}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={authLoading}
                style={{
                  width: '100%',
                  minHeight: '48px',
                  background: '#0284c7',
                  color: '#ffffff',
                  fontWeight: '700',
                  border: 'none',
                  padding: '12px 16px',
                  borderRadius: '12px',
                  cursor: authLoading ? 'wait' : 'pointer',
                  fontSize: '15px',
                  marginTop: '2px'
                }}
              >
                {authLoading
                  ? 'Behandler...'
                  : (authMode === 'signin' ? 'Logg inn med e-post' : 'Opprett gratis konto')}
              </button>
            </form>

            <div style={{ marginTop: '14px', paddingTop: '14px', borderTop: '1px solid #e6eff6', display: 'flex', flexDirection: 'column', gap: '8px', textAlign: 'center' }}>
              <button
                type="button"
                onClick={() => switchAuthMode(authMode === 'signin' ? 'signup' : 'signin')}
                style={{ minHeight: '40px', background: 'none', border: 'none', color: '#0369a1', fontWeight: '700', fontSize: '13px', cursor: 'pointer' }}
              >
                {authMode === 'signin' ? 'Ny bruker? Opprett gratis konto' : 'Har du allerede konto? Logg inn'}
              </button>
              <button
                type="button"
                onClick={() => {
                  closeAuthModal();
                  onTryDemo();
                }}
                style={{ minHeight: '40px', background: 'none', border: 'none', color: '#476075', fontWeight: '600', fontSize: '13px', cursor: 'pointer' }}
              >
                Prøv uten konto (demomodus)
              </button>
            </div>
          </div>
        </div>
      )}

      <FeedbackModal
        open={feedbackOpen}
        onClose={() => setFeedbackOpen(false)}
        supabase={supabase}
        user={null}
        isCloudMode={false}
        pagePath="/"
      />
    </div>
  );
}

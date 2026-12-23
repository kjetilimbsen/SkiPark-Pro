'use client';

import { useEffect, useState } from 'react';
import { X } from './Icons';

const TIP_DISMISSED_KEY = 'skipark_pwa_tip_dismissed';

export function usePWAState() {
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [isStandalone, setIsStandalone] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [isAndroid, setIsAndroid] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [isOnline, setIsOnline] = useState(true);
  const [tipDismissed, setTipDismissed] = useState(true);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      window.navigator.standalone === true;
    setIsStandalone(standalone);

    const ua = (window.navigator.userAgent || '').toLowerCase();
    const ios = /iphone|ipad|ipod/.test(ua);
    const android = /android/.test(ua);
    const mobile = ios || android || window.matchMedia('(max-width: 767px)').matches;
    setIsIOS(ios);
    setIsAndroid(android);
    setIsMobile(mobile);

    setIsOnline(window.navigator.onLine);

    try {
      setTipDismissed(localStorage.getItem(TIP_DISMISSED_KEY) === '1');
    } catch (e) {
      setTipDismissed(false);
    }

    // Registrer service worker kun i HTTPS produksjon (aldri i lokal/dev HTTP)
    if (
      'serviceWorker' in navigator &&
      window.location.protocol === 'https:' &&
      process.env.NODE_ENV === 'production'
    ) {
      navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {});
    }

    const onBeforeInstall = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    const onAppInstalled = () => {
      setIsStandalone(true);
      setDeferredPrompt(null);
    };
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const install = async () => {
    if (!deferredPrompt) return false;
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice?.outcome === 'accepted') {
        setIsStandalone(true);
        setDeferredPrompt(null);
        return true;
      }
    } catch (e) {}
    return false;
  };

  const dismissTip = () => {
    setTipDismissed(true);
    try {
      localStorage.setItem(TIP_DISMISSED_KEY, '1');
    } catch (e) {}
  };

  return {
    isInstallable: Boolean(deferredPrompt),
    isStandalone,
    isIOS,
    isAndroid,
    isMobile,
    isOnline,
    tipDismissed,
    install,
    dismissTip,
  };
}

export function PWASplash() {
  return (
    <div
      style={{
        minHeight: '100dvh',
        background: '#0c2941',
        color: '#f8fafc',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '14px',
        padding:
          'max(24px, env(safe-area-inset-top)) max(24px, env(safe-area-inset-right)) max(24px, env(safe-area-inset-bottom)) max(24px, env(safe-area-inset-left))',
        fontFamily: 'system-ui, -apple-system, sans-serif',
      }}
    >
      <img
        src="/pwa-192x192.png"
        alt="SkiPark Pro"
        width={96}
        height={96}
        style={{ width: '96px', height: '96px', borderRadius: '22px' }}
      />
      <div style={{ fontSize: '22px', fontWeight: '800', letterSpacing: '-0.02em' }}>
        SkiPark <span style={{ color: '#2dd4bf' }}>Pro</span>
      </div>
      <div
        aria-label="Laster"
        style={{
          width: '88px',
          height: '3px',
          borderRadius: '999px',
          background: 'rgba(255,255,255,0.18)',
          overflow: 'hidden',
        }}
      >
        <div style={{ width: '48%', height: '100%', background: '#2dd4bf', borderRadius: '999px' }} />
      </div>
    </div>
  );
}

export function OfflineStatusBanner({ isOnline, hasVerifiedLocalBackup }) {
  if (isOnline) return null;
  return (
    <div
      role="status"
      style={{
        marginTop: '10px',
        background: '#fef3c7',
        border: '1px solid #f59e0b',
        color: '#78350f',
        borderRadius: '12px',
        padding: '10px 12px',
        fontSize: '12px',
        fontWeight: '700',
        lineHeight: 1.4,
      }}
    >
      {hasVerifiedLocalBackup
        ? 'Frakoblet: Du har lesetilgang til siste lokale kopi av egne ski. Endringer, innlogging og sky-synk krever nett.'
        : 'Frakoblet: Nettforbindelse kreves for innlogging, synkronisering og lasting av nye sider.'}
    </div>
  );
}

export function PWAInstallTip({ pwa }) {
  const [showSteps, setShowSteps] = useState(false);

  if (!pwa || pwa.isStandalone || !pwa.isMobile || pwa.tipDismissed) {
    return null;
  }

  return (
    <div
      style={{
        marginTop: '10px',
        background: '#0c2941',
        color: '#f8fafc',
        borderRadius: '14px',
        padding: '12px',
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
        border: '1px solid rgba(45, 212, 191, 0.35)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
        <img
          src="/pwa-192x192.png"
          alt="SkiPark Pro"
          width={40}
          height={40}
          style={{ width: '40px', height: '40px', borderRadius: '10px', flexShrink: 0 }}
        />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: '13px', fontWeight: '800' }}>Installer SkiPark Pro</div>
          <div style={{ fontSize: '11px', color: '#cbd5e1', lineHeight: 1.3 }}>
            Rask tilgang fra hjemskjermen i fullskjerm.
          </div>
        </div>
        <button
          type="button"
          onClick={pwa.dismissTip}
          aria-label="Lukk installasjonstips"
          style={{
            minWidth: '44px',
            minHeight: '44px',
            background: 'rgba(255,255,255,0.1)',
            color: '#f8fafc',
            border: 'none',
            borderRadius: '10px',
            fontSize: '16px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            flexShrink: 0,
          }}
        >
          <X size={18} strokeWidth={2.2} />
        </button>
      </div>

      {showSteps ? (
        <div
          style={{
            background: 'rgba(255,255,255,0.08)',
            borderRadius: '10px',
            padding: '10px 12px',
            fontSize: '12px',
            lineHeight: 1.45,
            color: '#e2e8f0',
          }}
        >
          {pwa.isIOS ? (
            <>
              <strong>iPhone / iPad (Safari):</strong> Trykk <strong>Del</strong>-ikonet nederst, velg{' '}
              <strong>Legg til på Hjem-skjerm</strong> og trykk <strong>Legg til</strong>.
            </>
          ) : (
            <>
              <strong>Android (Chrome):</strong> Trykk menyknappen <strong>⋮</strong> øverst til høyre og velg{' '}
              <strong>Installer app</strong> eller <strong>Legg til på startskjerm</strong>.
            </>
          )}
        </div>
      ) : null}

      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
        {pwa.isInstallable ? (
          <button
            type="button"
            onClick={pwa.install}
            style={{
              flex: 1,
              minHeight: '44px',
              background: '#14b8a6',
              color: '#06202b',
              border: 'none',
              borderRadius: '10px',
              padding: '8px 14px',
              fontSize: '13px',
              fontWeight: '800',
              cursor: 'pointer',
            }}
          >
            Installer nå
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setShowSteps((v) => !v)}
            style={{
              flex: 1,
              minHeight: '44px',
              background: '#14b8a6',
              color: '#06202b',
              border: 'none',
              borderRadius: '10px',
              padding: '8px 14px',
              fontSize: '13px',
              fontWeight: '800',
              cursor: 'pointer',
            }}
          >
            {showSteps ? 'Skjul veiledning' : pwa.isIOS ? 'Slik installerer du (iOS)' : 'Slik installerer du'}
          </button>
        )}
        <button
          type="button"
          onClick={pwa.dismissTip}
          style={{
            minHeight: '44px',
            background: 'transparent',
            color: '#cbd5e1',
            border: '1px solid rgba(203, 213, 225, 0.35)',
            borderRadius: '10px',
            padding: '8px 14px',
            fontSize: '12px',
            fontWeight: '700',
            cursor: 'pointer',
          }}
        >
          Ikke nå
        </button>
      </div>
    </div>
  );
}

export function PWAProfileInstallCard({ pwa }) {
  if (!pwa || pwa.isStandalone) return null;

  return (
    <section
      style={{
        background: '#ffffff',
        border: '1px solid #e2e8f0',
        borderRadius: '18px',
        padding: '16px',
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
        <img
          src="/pwa-192x192.png"
          alt="SkiPark Pro"
          width={44}
          height={44}
          style={{ width: '44px', height: '44px', borderRadius: '12px', flexShrink: 0 }}
        />
        <div>
          <h2 style={{ margin: 0, fontSize: '17px', fontWeight: '800', color: '#0f172a' }}>
            Installer som app
          </h2>
          <p style={{ margin: '2px 0 0', fontSize: '12px', color: '#64748b' }}>
            Åpne SkiPark Pro direkte fra hjemskjermen.
          </p>
        </div>
      </div>

      {pwa.isInstallable && (
        <button
          type="button"
          onClick={pwa.install}
          style={{
            minHeight: '48px',
            width: '100%',
            background: '#0c2941',
            color: '#ffffff',
            border: 'none',
            borderRadius: '12px',
            padding: '12px 14px',
            fontSize: '14px',
            fontWeight: '800',
            cursor: 'pointer',
          }}
        >
          Installer SkiPark Pro nå
        </button>
      )}

      <div
        style={{
          background: '#f8fafc',
          border: '1px solid #e2e8f0',
          borderRadius: '12px',
          padding: '12px',
          fontSize: '12px',
          lineHeight: 1.5,
          color: '#334155',
          display: 'flex',
          flexDirection: 'column',
          gap: '8px',
        }}
      >
        <div>
          <strong>iPhone / iPad (Safari):</strong> Trykk <strong>Del</strong> →{' '}
          <strong>Legg til på Hjem-skjerm</strong> → <strong>Legg til</strong>.
        </div>
        <div>
          <strong>Android (Chrome):</strong> Trykk <strong>⋮</strong> øverst →{' '}
          <strong>Installer app</strong> / <strong>Legg til på startskjerm</strong>.
        </div>
      </div>
    </section>
  );
}

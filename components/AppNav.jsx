'use client';

import { Sparkles, List, Clock, User } from 'lucide-react';

const NAV_ITEMS = [
  { id: 'recommender', label: 'I dag', Icon: Sparkles },
  { id: 'park', label: 'Mine ski', Icon: List },
  { id: 'history', label: 'Historikk', Icon: Clock },
  { id: 'profile', label: 'Profil', Icon: User },
];

export function resolveActiveTab(view, prevTab) {
  if (view === 'recommender') return 'recommender';
  if (view === 'park' || view === 'detail' || view === 'manual') return 'park';
  if (view === 'history') return 'history';
  if (view === 'profile') return 'profile';
  if (view === 'prepp') return prevTab === 'profile' ? 'profile' : 'recommender';
  return 'recommender';
}

export default function AppNav({ activeTab, onSelect, placement = 'both', skiCount = null }) {
  return (
    <>
      <style>{`
        *, *::before, *::after { box-sizing: border-box; }
        html, body { max-width: 100%; overflow-x: hidden; }
        .sp-main {
          min-height: 100vh;
          background: #f8fafc;
          color: #0f172a;
          font-family: system-ui, -apple-system, sans-serif;
          padding: 10px 10px calc(84px + env(safe-area-inset-bottom, 0px)) 10px;
          overflow-x: hidden;
        }
        .sp-container {
          max-width: 1040px;
          margin: 0 auto;
          width: 100%;
          min-width: 0;
        }
        .sp-desktop-nav {
          display: none;
        }
        .sp-bottom-nav {
          position: fixed;
          left: 0;
          right: 0;
          bottom: 0;
          z-index: 9000;
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          background: rgba(255, 255, 255, 0.98);
          backdrop-filter: blur(10px);
          border-top: 1px solid #e2e8f0;
          padding: 4px 4px calc(4px + env(safe-area-inset-bottom, 0px)) 4px;
          box-shadow: 0 -4px 16px rgba(15, 23, 42, 0.06);
        }
        .sp-bottom-btn {
          position: relative;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 3px;
          min-height: 52px;
          padding: 6px 4px;
          border: none;
          background: transparent;
          color: #64748b;
          font-size: 11px;
          font-weight: 700;
          line-height: 1.1;
          cursor: pointer;
          border-radius: 12px;
          min-width: 0;
          width: 100%;
          -webkit-tap-highlight-color: transparent;
        }
        .sp-bottom-btn[data-active="true"] {
          color: #0284c7;
          background: #f0f9ff;
        }
        .sp-bottom-btn[data-active="true"]::before {
          content: "";
          position: absolute;
          top: 0;
          left: 22%;
          right: 22%;
          height: 3px;
          background: #0284c7;
          border-radius: 0 0 3px 3px;
        }
        .sp-tap {
          min-height: 44px;
        }
        .sp-header-select {
          max-width: 155px;
          min-height: 44px;
        }
        @media (min-width: 768px) {
          .sp-main {
            padding: 20px 20px 36px 20px;
          }
          .sp-desktop-nav {
            display: flex;
            gap: 8px;
            margin: 16px 0 18px 0;
            background: #ffffff;
            border: 1px solid #e2e8f0;
            border-radius: 16px;
            padding: 6px;
          }
          .sp-desktop-btn {
            flex: 1;
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 8px;
            min-height: 44px;
            padding: 10px 16px;
            border: none;
            border-radius: 12px;
            background: transparent;
            color: #475569;
            font-size: 14px;
            font-weight: 800;
            cursor: pointer;
            transition: background 0.15s ease, color 0.15s ease;
          }
          .sp-desktop-btn:hover {
            background: #f1f5f9;
            color: #0f172a;
          }
          .sp-desktop-btn[data-active="true"] {
            background: #0284c7;
            color: #ffffff;
            box-shadow: 0 2px 8px rgba(2, 132, 199, 0.25);
          }
          .sp-bottom-nav {
            display: none;
          }
          .sp-header-select {
            max-width: 240px;
          }
        }
      `}</style>

      {(placement === 'both' || placement === 'top') && (
        <nav className="sp-desktop-nav" aria-label="Hovedmeny">
          {NAV_ITEMS.map(({ id, label, Icon }) => {
            const isActive = activeTab === id;
            const text = id === 'park' && typeof skiCount === 'number' && skiCount > 0 ? `${label} (${skiCount})` : label;
            return (
              <button
                key={id}
                type="button"
                className="sp-desktop-btn"
                data-active={isActive ? 'true' : 'false'}
                aria-current={isActive ? 'page' : undefined}
                onClick={() => onSelect(id)}
              >
                <Icon size={18} strokeWidth={isActive ? 2.4 : 2} />
                <span>{text}</span>
              </button>
            );
          })}
        </nav>
      )}

      {(placement === 'both' || placement === 'bottom') && (
        <nav className="sp-bottom-nav" aria-label="Bunnmeny">
          {NAV_ITEMS.map(({ id, label, Icon }) => {
            const isActive = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                className="sp-bottom-btn"
                data-active={isActive ? 'true' : 'false'}
                aria-current={isActive ? 'page' : undefined}
                onClick={() => onSelect(id)}
              >
                <Icon size={20} strokeWidth={isActive ? 2.4 : 2} />
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '100%' }}>
                  {label}
                </span>
              </button>
            );
          })}
        </nav>
      )}
    </>
  );
}

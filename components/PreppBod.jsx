'use client';

import { useState, useMemo } from 'react';
import {
  PREPP_CATEGORIES,
  CATEGORY_LABELS,
  searchPreppCatalog,
  matchPreppTemperature,
  formatPreppTempBadge
} from '../lib/catalog';

export default function PreppBod({
  items,
  loading,
  error,
  inventory,
  onUpdateInventory,
  weatherAirTemp,
  onOpenScanner,
  initialQuery = ""
}) {
  const [query, setQuery] = useState(initialQuery);
  const [category, setCategory] = useState("all");
  const [onlyOwned, setOnlyOwned] = useState(false);
  const [snowTempInput, setSnowTempInput] = useState("");
  const [useYrAirTemp, setUseYrAirTemp] = useState(true);
  const [manualAirTemp, setManualAirTemp] = useState("");
  const [showLimit, setShowLimit] = useState(60);

  const airTempC = useMemo(() => {
    if (useYrAirTemp && typeof weatherAirTemp === "number" && Number.isFinite(weatherAirTemp)) {
      return weatherAirTemp;
    }
    const n = parseFloat(String(manualAirTemp).replace(",", "."));
    return Number.isFinite(n) ? n : null;
  }, [useYrAirTemp, weatherAirTemp, manualAirTemp]);

  const snowTempC = useMemo(() => {
    const n = parseFloat(String(snowTempInput).replace(",", "."));
    return Number.isFinite(n) ? n : null;
  }, [snowTempInput]);

  const hits = useMemo(() => {
    let list = searchPreppCatalog(items, query, category);
    if (onlyOwned) {
      list = list.filter(h => inventory?.[h.item.id]?.owned);
    }
    return list;
  }, [items, query, category, onlyOwned, inventory]);

  const exactCodeCount = useMemo(() => {
    if (!query.trim()) return 0;
    return hits.filter(h => h.matchedExactCode).length;
  }, [hits, query]);

  const ownedCount = useMemo(
    () => Object.values(inventory || {}).filter(v => v && v.owned).length,
    [inventory]
  );

  const visibleHits = hits.slice(0, showLimit);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
      <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '20px', padding: '18px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '10px' }}>
          <div>
            <h2 style={{ margin: 0, fontSize: '20px', fontWeight: '900', color: '#0f172a' }}>
              🧴 Min smørebod
            </h2>
            <p style={{ margin: '2px 0 0 0', fontSize: '12px', color: '#64748b' }}>
              {loading ? 'Laster preppdatabase...' : `${items.length} oppføringer • ${ownedCount} i din private bod (deles aldri på skikort)`}
            </p>
          </div>
          {onOpenScanner && (
            <button
              type="button"
              onClick={onOpenScanner}
              style={{ background: '#eff6ff', border: '1.5px solid #0284c7', color: '#0369a1', borderRadius: '10px', padding: '8px 12px', fontSize: '12px', fontWeight: '800', cursor: 'pointer' }}
            >
              📷 Skann strekkode
            </button>
          )}
        </div>

        {error && (
          <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', padding: '10px 12px', borderRadius: '10px', fontSize: '13px', marginBottom: '10px' }}>
            {error}
          </div>
        )}

        {/* SØK & FILTER */}
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '10px' }}>
          <input
            type="text"
            value={query}
            onChange={(e) => { setQuery(e.target.value); setShowLimit(60); }}
            placeholder="🔍 Søk navn, merke, SKU, kode eller EAN-13 (f.eks. 8022937432190)..."
            style={{ flex: 1, minWidth: '200px', border: '1.5px solid #cbd5e1', borderRadius: '10px', padding: '10px 12px', fontSize: '14px', boxSizing: 'border-box' }}
          />
          <button
            type="button"
            onClick={() => setOnlyOwned(!onlyOwned)}
            style={{
              background: onlyOwned ? '#059669' : '#f1f5f9',
              color: onlyOwned ? '#ffffff' : '#334155',
              border: '1px solid ' + (onlyOwned ? '#059669' : '#cbd5e1'),
              borderRadius: '10px',
              padding: '9px 12px',
              fontSize: '12px',
              fontWeight: '800',
              cursor: 'pointer'
            }}
          >
            {onlyOwned ? `✓ Kun i min bod (${ownedCount})` : `Kun i min bod (${ownedCount})`}
          </button>
        </div>

        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '10px' }}>
          {PREPP_CATEGORIES.map(c => (
            <button
              key={c.id}
              type="button"
              onClick={() => { setCategory(c.id); setShowLimit(60); }}
              style={{
                background: category === c.id ? '#0284c7' : '#f8fafc',
                color: category === c.id ? '#fff' : '#334155',
                border: '1px solid ' + (category === c.id ? '#0284c7' : '#cbd5e1'),
                borderRadius: '8px',
                padding: '5px 10px',
                fontSize: '12px',
                fontWeight: '700',
                cursor: 'pointer'
              }}
            >
              {c.label}
            </button>
          ))}
        </div>

        {/* TEMPERATURFILTER: LUFT VS SNØ (STRENGT SEPARERT) */}
        <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '10px 12px', display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center', fontSize: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
            <strong style={{ color: '#0f172a' }}>Luft (°C):</strong>
            <label style={{ display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer' }}>
              <input type="checkbox" checked={useYrAirTemp} onChange={(e) => setUseYrAirTemp(e.target.checked)} />
              Yr ({typeof weatherAirTemp === 'number' ? `${weatherAirTemp}°C` : 'ikke klar'})
            </label>
            {!useYrAirTemp && (
              <input
                type="text"
                inputMode="decimal"
                placeholder="F.eks. -6"
                value={manualAirTemp}
                onChange={(e) => setManualAirTemp(e.target.value)}
                style={{ width: '72px', padding: '4px 6px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px' }}
              />
            )}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <strong style={{ color: '#0f172a' }}>Snø (°C, manuelt):</strong>
            <input
              type="text"
              inputMode="decimal"
              placeholder="Ikke oppgitt"
              value={snowTempInput}
              onChange={(e) => setSnowTempInput(e.target.value)}
              style={{ width: '90px', padding: '4px 6px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px' }}
            />
          </div>
          <span style={{ color: '#64748b', fontSize: '11px' }}>
            Auto-match gjelder kun <code>specified</code>. Snøtemp gjettes aldri fra luft.
          </span>
        </div>

        {query.trim() && exactCodeCount > 1 && (
          <div style={{ marginTop: '10px', background: '#fef3c7', border: '1.5px solid #f59e0b', color: '#92400e', padding: '10px 12px', borderRadius: '10px', fontSize: '13px', fontWeight: '700' }}>
            Tvetydig treff: «{query.trim()}» matcher {exactCodeCount} produkter. Alle treff vises nedenfor.
          </div>
        )}
      </div>

      {/* TREFFLISTE */}
      <div style={{ fontSize: '12px', color: '#64748b', padding: '0 4px' }}>
        Viser {visibleHits.length} av {hits.length} treff
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '12px' }}>
        {visibleHits.map(({ item, matchedViaAmbiguousEan }) => {
          const inv = inventory?.[item.id] || { owned: false, qty: 1, note: "" };
          const tMatch = matchPreppTemperature(item, airTempC, snowTempC);
          const hasAmbig = Array.isArray(item.ambiguousEan13) && item.ambiguousEan13.length > 0;
          const title = item._cat === "grinds" ? `${item.provider || ''} ${item.code || ''}`.trim() : `${item.brand || ''} ${item.name || ''}`.trim();

          return (
            <div
              key={item.id}
              style={{
                background: inv.owned ? '#f0fdf4' : '#ffffff',
                border: matchedViaAmbiguousEan ? '2px solid #f59e0b' : (inv.owned ? '1.5px solid #86efac' : '1px solid #e2e8f0'),
                borderRadius: '14px',
                padding: '12px',
                display: 'flex',
                flexDirection: 'column',
                gap: '6px'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '6px' }}>
                <div style={{ fontWeight: '800', fontSize: '14px', color: '#0f172a', minWidth: 0 }}>
                  {title}
                </div>
                <span style={{ fontSize: '10px', fontWeight: '800', background: '#e2e8f0', color: '#334155', padding: '2px 6px', borderRadius: '6px', whiteSpace: 'nowrap' }}>
                  {CATEGORY_LABELS[item._cat] || item._cat}
                </span>
              </div>

              <div style={{ fontSize: '11px', color: '#475569', display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                {item.sku && <span>SKU: <strong>{item.sku}</strong></span>}
                {Array.isArray(item.ean13) && item.ean13.length > 0 && (
                  <span>EAN-13: <strong>{item.ean13.join(', ')}</strong></span>
                )}
                {hasAmbig && (
                  <span style={{ background: '#fef3c7', color: '#92400e', padding: '1px 5px', borderRadius: '5px', fontWeight: '700' }}>
                    Tvetydig EAN-13: {item.ambiguousEan13.join(', ')}
                  </span>
                )}
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px', alignItems: 'center' }}>
                <span style={{
                  fontSize: '11px',
                  fontWeight: '700',
                  padding: '2px 6px',
                  borderRadius: '6px',
                  background: tMatch.matched ? '#dcfce7' : (item.temperatureStatus === 'specified' ? '#e0f2fe' : '#f1f5f9'),
                  color: tMatch.matched ? '#166534' : (item.temperatureStatus === 'specified' ? '#0369a1' : '#64748b')
                }}>
                  {tMatch.matched ? `✓ Match (${tMatch.reason})` : formatPreppTempBadge(item)}
                </span>
                {item.pattern && <span style={{ fontSize: '11px', color: '#475569' }}>Mønster: {item.pattern}</span>}
                {item.widthMm && <span style={{ fontSize: '11px', color: '#475569' }}>{item.widthMm} mm</span>}
              </div>

              {item._cat === "grinds" && item.note && (
                <div style={{ fontSize: '11px', color: '#64748b' }}>{item.note}</div>
              )}

              <div style={{ display: 'flex', gap: '6px', alignItems: 'center', marginTop: '4px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={() => onUpdateInventory(item.id, { ...inv, owned: !inv.owned, qty: inv.qty || 1 })}
                  style={{
                    background: inv.owned ? '#059669' : '#f1f5f9',
                    color: inv.owned ? '#ffffff' : '#0f172a',
                    border: '1px solid ' + (inv.owned ? '#059669' : '#cbd5e1'),
                    borderRadius: '8px',
                    padding: '5px 10px',
                    fontSize: '11px',
                    fontWeight: '800',
                    cursor: 'pointer'
                  }}
                >
                  {inv.owned ? '✓ I min bod' : '+ Legg i bod'}
                </button>
                {inv.owned && (
                  <input
                    type="number"
                    min="0"
                    value={inv.qty ?? 1}
                    onChange={(e) => onUpdateInventory(item.id, { ...inv, qty: Math.max(0, parseInt(e.target.value || '0', 10) || 0) })}
                    aria-label="Antall"
                    style={{ width: '54px', padding: '4px 6px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px' }}
                  />
                )}
                {inv.owned && (
                  <input
                    type="text"
                    placeholder="Privat notat..."
                    value={inv.note || ''}
                    onChange={(e) => onUpdateInventory(item.id, { ...inv, note: e.target.value })}
                    style={{ flex: 1, minWidth: '100px', padding: '4px 8px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '11px' }}
                  />
                )}
              </div>
            </div>
          );
        })}
      </div>

      {hits.length > showLimit && (
        <button
          type="button"
          onClick={() => setShowLimit(s => s + 60)}
          style={{ background: '#f1f5f9', border: '1px solid #cbd5e1', borderRadius: '10px', padding: '10px', fontWeight: '700', fontSize: '13px', cursor: 'pointer' }}
        >
          Vis flere ({hits.length - showLimit} gjenstår)
        </button>
      )}
    </div>
  );
}

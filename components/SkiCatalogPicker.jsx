'use client';

import { useState, useMemo } from 'react';
import { searchSkisCatalog } from '../lib/catalog';
import { Check, ArrowLeft } from './Icons';

export default function SkiCatalogPicker({ catalog, loading, error, onConfirmVariant, onSwitchToManual }) {
  const [brandFilter, setBrandFilter] = useState("Alle");
  const [styleFilter, setStyleFilter] = useState("Alle");
  const [query, setQuery] = useState("");
  const [visibleLimit, setVisibleLimit] = useState(8);
  const [selectedModel, setSelectedModel] = useState(null);
  const [selectedVariantIdx, setSelectedVariantIdx] = useState(null);

  const brands = useMemo(() => {
    const set = new Set((catalog || []).map(s => s.brand).filter(Boolean));
    return ["Alle", ...Array.from(set).sort()];
  }, [catalog]);

  const hasActiveSearch = query.trim().length > 0 || brandFilter !== "Alle" || styleFilter !== "Alle";

  const results = useMemo(
    () => (hasActiveSearch ? searchSkisCatalog(catalog, query, brandFilter, styleFilter) : []),
    [catalog, query, brandFilter, styleFilter, hasActiveSearch]
  );

  const exactMatches = useMemo(
    () => (query.trim() ? results.filter(r => r.exactBarcodeMatch || r.directVariantMatch) : []),
    [results, query]
  );

  const totalVariantsMatched = useMemo(
    () => results.reduce((sum, r) => sum + (r.directVariantMatch ? r.matchedVariants.length : 0), 0),
    [results]
  );

  const resetPaging = () => setVisibleLimit(8);

  const handleSelectModel = (entry) => {
    // Hopp over variantsteg dersom modellen har 0 varianter
    if (!entry.matchedVariants || entry.matchedVariants.length === 0) {
      onConfirmVariant(entry.ski, null);
      setSelectedModel(null);
      setSelectedVariantIdx(null);
      return;
    }
    setSelectedModel(entry);
    setSelectedVariantIdx(entry.matchedVariants.length === 1 ? 0 : null);
  };

  const handleConfirm = () => {
    if (!selectedModel) return;
    const { ski, matchedVariants } = selectedModel;
    const variant = selectedVariantIdx !== null ? matchedVariants[selectedVariantIdx] : null;
    onConfirmVariant(ski, variant);
    setSelectedModel(null);
    setSelectedVariantIdx(null);
  };

  const visibleResults = results.slice(0, visibleLimit);
  const remainingCount = Math.max(0, results.length - visibleResults.length);

  return (
    <div style={{ background: '#f8fafc', border: '1.5px solid #cbd5e1', borderRadius: '16px', padding: '14px', marginBottom: '12px' }}>
      <div style={{ fontSize: '12px', color: '#64748b', marginBottom: '10px' }}>
        {loading
          ? 'Laster skikatalog...'
          : `Søk blant ${catalog.length} modeller på navn, SKU, art.nr. eller strekkode.`}
      </div>

      {error && (
        <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', padding: '8px 10px', borderRadius: '8px', fontSize: '12px', marginBottom: '8px' }}>
          {error}
        </div>
      )}

      {/* TRINN 1: MODELLSØK */}
      {!selectedModel ? (
        <>
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '8px' }}>
            <input
              type="text"
              placeholder="Søk modell, SKU, art.nr. eller strekkode..."
              value={query}
              onChange={(e) => { setQuery(e.target.value); resetPaging(); }}
              style={{ flex: '1 1 180px', minWidth: 0, minHeight: '44px', background: '#ffffff', border: '1.5px solid #cbd5e1', borderRadius: '10px', padding: '9px 11px', fontSize: '14px', boxSizing: 'border-box' }}
            />
            <select
              aria-label="Filtrer stilart"
              value={styleFilter}
              onChange={(e) => { setStyleFilter(e.target.value); resetPaging(); }}
              style={{ minHeight: '44px', background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '10px', padding: '8px 10px', fontSize: '13px', fontWeight: '700' }}
            >
              <option value="Alle">Alle stilarter</option>
              <option value="Klassisk">Klassisk</option>
              <option value="Skate">Skate</option>
              <option value="Felleski">Felleski</option>
            </select>
          </div>

          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '10px' }}>
            {brands.map(b => (
              <button
                key={b}
                type="button"
                onClick={() => { setBrandFilter(b); resetPaging(); }}
                style={{
                  minHeight: '36px',
                  background: brandFilter === b ? '#0c2941' : '#ffffff',
                  color: brandFilter === b ? '#ffffff' : '#334155',
                  border: `1px solid ${brandFilter === b ? '#0c2941' : '#cbd5e1'}`,
                  padding: '6px 10px',
                  borderRadius: '8px',
                  fontSize: '12px',
                  fontWeight: '700',
                  cursor: 'pointer'
                }}
              >
                {b}
              </button>
            ))}
          </div>

          {!hasActiveSearch ? (
            <div style={{ background: '#ffffff', border: '1px dashed #cbd5e1', borderRadius: '12px', padding: '16px', textAlign: 'center', fontSize: '13px', color: '#475569' }}>
              <div style={{ marginBottom: '10px' }}>Skriv i søkefeltet eller velg merke/stilart for å se treff.</div>
              {onSwitchToManual && (
                <button
                  type="button"
                  onClick={onSwitchToManual}
                  style={{ minHeight: '44px', background: '#f1f5f9', border: '1px solid #cbd5e1', color: '#0f172a', borderRadius: '10px', padding: '8px 14px', fontSize: '13px', fontWeight: '700', cursor: 'pointer' }}
                >
                  Legg inn manuelt i stedet
                </button>
              )}
            </div>
          ) : (
            <>
              {query.trim() && (exactMatches.length > 1 || totalVariantsMatched > 1) && (
                <div style={{ background: '#fef3c7', border: '1px solid #f59e0b', color: '#92400e', padding: '8px 10px', borderRadius: '8px', fontSize: '12px', fontWeight: '700', marginBottom: '8px' }}>
                  Flere treff ({results.length} modeller{totalVariantsMatched ? `, ${totalVariantsMatched} varianter` : ''}) – velg riktig par manuelt.
                </div>
              )}

              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {visibleResults.map((entry) => {
                  const { ski, matchedVariants, exactBarcodeMatch } = entry;
                  return (
                    <button
                      key={ski.id}
                      type="button"
                      onClick={() => handleSelectModel(entry)}
                      style={{
                        minHeight: '48px',
                        background: '#ffffff',
                        border: exactBarcodeMatch ? '1.5px solid #f59e0b' : '1px solid #e2e8f0',
                        borderRadius: '10px',
                        padding: '10px 12px',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '8px',
                        textAlign: 'left',
                        cursor: 'pointer'
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: '13px', fontWeight: '800', color: '#0f172a', overflowWrap: 'anywhere' }}>
                          {ski.brand} {ski.model}
                        </div>
                        <div style={{ fontSize: '11px', color: '#64748b' }}>
                          {matchedVariants.length > 0
                            ? `${matchedVariants.length} variant${matchedVariants.length === 1 ? '' : 'er'}`
                            : 'Ingen varianter – bekreftes direkte'}
                          {Array.isArray(ski.articleCodes) && ski.articleCodes.length > 0 ? ` • Art: ${ski.articleCodes.join(', ')}` : ''}
                          {exactBarcodeMatch ? ' • Kode-treff' : ''}
                        </div>
                      </div>
                      <span style={{
                        background: ski.style === 'Skate' ? '#e0e7ff' : ski.style === 'Felleski' ? '#dcfce7' : '#fef3c7',
                        color: ski.style === 'Skate' ? '#3730a3' : ski.style === 'Felleski' ? '#166534' : '#92400e',
                        fontSize: '10px',
                        fontWeight: '800',
                        padding: '3px 7px',
                        borderRadius: '6px',
                        whiteSpace: 'nowrap',
                        flexShrink: 0
                      }}>
                        {ski.style}
                      </span>
                    </button>
                  );
                })}

                {remainingCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setVisibleLimit(prev => prev + 8)}
                    style={{ minHeight: '44px', background: '#f0fdfa', border: '1px solid #99f6e4', color: '#0f766e', borderRadius: '10px', padding: '8px 12px', fontSize: '13px', fontWeight: '700', cursor: 'pointer' }}
                  >
                    Vis flere ({remainingCount} gjenstår)
                  </button>
                )}

                {!loading && results.length === 0 && (
                  <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px', fontSize: '13px', color: '#64748b', textAlign: 'center', padding: '14px' }}>
                    <div style={{ marginBottom: '8px' }}>Ingen treff i katalogen.</div>
                    {onSwitchToManual && (
                      <button
                        type="button"
                        onClick={onSwitchToManual}
                        style={{ minHeight: '44px', background: '#0f172a', color: '#ffffff', border: 'none', borderRadius: '10px', padding: '8px 14px', fontSize: '13px', fontWeight: '700', cursor: 'pointer' }}
                      >
                        Registrer manuelt
                      </button>
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </>
      ) : (
        /* TRINN 2 & 3: VARIANT -> BEKREFT */
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <div>
              <div style={{ fontSize: '14px', fontWeight: '900', color: '#0f172a' }}>
                {selectedModel.ski.brand} {selectedModel.ski.model}
              </div>
              <div style={{ fontSize: '11px', color: '#64748b' }}>
                Velg variant (eller fortsett uten variant) og bekreft
              </div>
            </div>
            <button
              type="button"
              onClick={() => { setSelectedModel(null); setSelectedVariantIdx(null); }}
              style={{ minHeight: '44px', background: '#ffffff', border: '1px solid #cbd5e1', color: '#0c2941', borderRadius: '10px', padding: '6px 12px', fontSize: '12px', fontWeight: '700', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
            >
              <ArrowLeft size={14} />
              <span>Tilbake</span>
            </button>
          </div>

          <div style={{ maxHeight: '240px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {selectedModel.matchedVariants.map((v, idx) => {
              const active = selectedVariantIdx === idx;
              return (
                <button
                  key={`${v.sku || v.barcode || v.label}-${idx}`}
                  type="button"
                  onClick={() => setSelectedVariantIdx(idx)}
                  style={{
                    minHeight: '48px',
                    background: active ? '#f0fdfa' : '#ffffff',
                    border: active ? '2px solid #0d9488' : '1px solid #cbd5e1',
                    borderRadius: '10px',
                    padding: '9px 11px',
                    textAlign: 'left',
                    cursor: 'pointer'
                  }}
                >
                  <div style={{ fontSize: '13px', fontWeight: '700', color: '#0c2941', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    {active && <Check size={14} color="#0d9488" />}
                    <span>{v.label || (v.lengthCm ? `${v.lengthCm} cm` : 'Variant')} {v.style ? `(${v.style})` : ''}</span>
                  </div>
                  <div style={{ fontSize: '11px', color: '#475569' }}>
                    {v.lengthCm ? `Lengde: ${v.lengthCm} cm` : 'Lengde ikke oppgitt'}
                    {v.sku ? ` • SKU: ${v.sku}` : ''}
                    {v.barcode ? ` • Strekkode: ${v.barcode}` : ''}
                    {v.multipleMatches ? ' • Tvetydig treff' : ''}
                  </div>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={handleConfirm}
            style={{ minHeight: '46px', background: '#0c2941', color: '#ffffff', border: 'none', borderRadius: '10px', padding: '11px', fontSize: '14px', fontWeight: '700', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
          >
            <Check size={16} color="#2dd4bf" />
            <span>Bekreft {selectedVariantIdx !== null ? 'valgt variant' : 'modell uten variant'}</span>
          </button>
        </div>
      )}
    </div>
  );
}

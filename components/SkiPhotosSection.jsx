'use client';

import { useState, useRef, useEffect } from 'react';
import {
  SKI_PHOTOS_BUCKET,
  MAX_SKI_PHOTOS,
  PHOTO_SIGNED_URL_TTL,
  normalizeSkiPhotos,
  getPrimarySkiPhoto,
  buildSkiPhotoStoragePath,
  isValidSkiPhotoPathForUser,
  setPrimarySkiPhoto,
  removeSkiPhoto,
  compressImageWithoutExif
} from '../lib/betaFeatures';
import { makeUuid } from '../lib/supabaseSync';
import {
  Camera,
  ImagePlus,
  Star,
  Trash2,
  Lock,
  X,
  AlertTriangle,
  Check,
  SkiIcon,
  RefreshCw
} from './Icons';

// Enkel minne-cache for kortvarige signerte URL-er i aktiv økt (aldri i localStorage)
const signedUrlCache = new Map();
const CACHE_TTL_MS = 4 * 60 * 1000;

async function fetchSignedPhotoUrl(supabase, userId, path) {
  if (!supabase || !userId || !path || !isValidSkiPhotoPathForUser(path, userId)) {
    return '';
  }
  const cacheKey = `${userId}:${path}`;
  const hit = signedUrlCache.get(cacheKey);
  if (hit && Date.now() < hit.expiresAt) {
    return hit.url;
  }
  const { data, error } = await supabase.storage
    .from(SKI_PHOTOS_BUCKET)
    .createSignedUrl(path, PHOTO_SIGNED_URL_TTL);
  if (error || !data?.signedUrl) return '';
  signedUrlCache.set(cacheKey, { url: data.signedUrl, expiresAt: Date.now() + CACHE_TTL_MS });
  return data.signedUrl;
}

export function clearSkiPhotoUrlCache() {
  signedUrlCache.clear();
}

// Miniatyrbilde for «Mine ski» (privat signert URL eller rolig plassholderikon)
export function SkiThumbnail({ ski, supabase, user, isCloudMode, size = 56 }) {
  const primary = getPrimarySkiPhoto(ski);
  const [url, setUrl] = useState('');

  useEffect(() => {
    let active = true;
    if (!isCloudMode || !supabase || !user?.id || !primary?.path) {
      setUrl('');
      return () => { active = false; };
    }
    fetchSignedPhotoUrl(supabase, user.id, primary.path)
      .then((res) => { if (active) setUrl(res); })
      .catch(() => { if (active) setUrl(''); });
    return () => { active = false; };
  }, [isCloudMode, supabase, user?.id, primary?.path]);

  return (
    <div
      style={{
        width: `${size}px`,
        height: `${size}px`,
        borderRadius: '12px',
        overflow: 'hidden',
        background: '#f0fdfa',
        border: '1px solid #d5e5e8',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0
      }}
      aria-hidden={!url}
    >
      {url ? (
        <img
          src={url}
          alt={`Bilde av ${ski?.brand || ''} ${ski?.model || 'skipar'}`.trim()}
          style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
        />
      ) : (
        <SkiIcon size={Math.round(size * 0.46)} color="#0d9488" />
      )}
    </div>
  );
}

// Privat bildegalleri på skikort (kamera/galleri, maks 5 bilder uten EXIF, hovedbilde, slett med bekreftelse)
export function SkiPhotoGallery({ ski, supabase, user, isCloudMode, onUpdateSki }) {
  const cameraRef = useRef(null);
  const galleryRef = useRef(null);

  const photos = normalizeSkiPhotos(ski?.photos);
  const primaryPhoto = getPrimarySkiPhoto(ski);
  const canAdd = photos.length < MAX_SKI_PHOTOS;

  const [urls, setUrls] = useState({});
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [previewPhoto, setPreviewPhoto] = useState(null);

  useEffect(() => {
    setConfirmDeleteId(null);
    setPreviewPhoto(null);
    setErrorMsg('');
    setStatusMsg('');
  }, [ski?.id]);

  // Hent private kortvarige URL-er for bildene til aktivt par
  useEffect(() => {
    let active = true;
    if (!isCloudMode || !supabase || !user?.id || photos.length === 0) {
      setUrls({});
      return () => { active = false; };
    }
    Promise.all(
      photos.map(async (p) => {
        const u = await fetchSignedPhotoUrl(supabase, user.id, p.path);
        return [p.id, u];
      })
    ).then((pairs) => {
      if (!active) return;
      const next = {};
      for (const [id, u] of pairs) {
        if (u) next[id] = u;
      }
      setUrls(next);
    }).catch(() => {});
    return () => { active = false; };
  }, [isCloudMode, supabase, user?.id, ski?.id, photos.map((p) => p.id + ':' + p.path).join('|')]);

  const handlePickPhoto = async (e) => {
    const file = e.target.files?.[0];
    if (e.target) e.target.value = '';
    if (!file || !ski) return;

    setErrorMsg('');
    setStatusMsg('');

    if (!isCloudMode || !supabase || !user?.id) {
      setErrorMsg('Logg inn med en konto for å laste opp private skibilder.');
      return;
    }

    if (photos.length >= MAX_SKI_PHOTOS) {
      setErrorMsg(`Maks ${MAX_SKI_PHOTOS} bilder per skipar.`);
      return;
    }

    setBusy(true);
    try {
      const compressed = await compressImageWithoutExif(file, { maxDimension: 1600, quality: 0.82 });
      const photoId = makeUuid();
      const storagePath = buildSkiPhotoStoragePath(user.id, ski.id, compressed.mimeType, photoId);

      const { error: uploadErr } = await supabase.storage
        .from(SKI_PHOTOS_BUCKET)
        .upload(storagePath, compressed.file, {
          contentType: compressed.mimeType,
          upsert: false,
          cacheControl: '0'
        });

      if (uploadErr) {
        const msg = String(uploadErr.message || '');
        if (/bucket/i.test(msg) || /not found/i.test(msg)) {
          throw new Error('Privat bildebøtte «ski-photos» er ikke opprettet i Supabase ennå. Kjør migrasjonen 20261225_ski_beta.sql først.');
        }
        throw new Error('Kunne ikke laste opp bildet: ' + msg);
      }

      const newPhoto = {
        id: photoId,
        path: storagePath,
        mimeType: compressed.mimeType,
        fileName: compressed.fileName,
        sizeBytes: compressed.sizeBytes,
        uploadedAt: new Date().toISOString(),
        isPrimary: photos.length === 0
      };

      const nextPhotos = normalizeSkiPhotos([...photos, newPhoto]);
      const nextPrimaryId = nextPhotos.find((p) => p.isPrimary)?.id || nextPhotos[0]?.id || null;
      onUpdateSki({
        ...ski,
        photos: nextPhotos,
        primaryPhotoId: nextPrimaryId,
        updatedAt: new Date().toISOString()
      });

      setStatusMsg('Bilde komprimert uten EXIF og lagret privat.');
    } catch (err) {
      setErrorMsg(err?.message || 'Kunne ikke lagre bildet.');
    } finally {
      setBusy(false);
    }
  };

  const handleSetPrimary = (photoId) => {
    const nextPhotos = setPrimarySkiPhoto(photos, photoId);
    onUpdateSki({
      ...ski,
      photos: nextPhotos,
      primaryPhotoId: photoId,
      updatedAt: new Date().toISOString()
    });
    setStatusMsg('Hovedbilde oppdatert.');
    setErrorMsg('');
  };

  const handleDeletePhoto = async (photo) => {
    if (!photo || !ski) return;
    setErrorMsg('');
    setStatusMsg('');
    setBusy(true);
    try {
      if (isCloudMode && supabase && user?.id && isValidSkiPhotoPathForUser(photo.path, user.id)) {
        const { error: rmErr } = await supabase.storage
          .from(SKI_PHOTOS_BUCKET)
          .remove([photo.path]);
        if (rmErr) {
          throw new Error('Kunne ikke slette bildet fra lagring: ' + rmErr.message);
        }
        signedUrlCache.delete(`${user.id}:${photo.path}`);
      }

      const nextPhotos = removeSkiPhoto(photos, photo.id);
      const nextPrimaryId = nextPhotos.find((p) => p.isPrimary)?.id || nextPhotos[0]?.id || null;
      onUpdateSki({
        ...ski,
        photos: nextPhotos,
        primaryPhotoId: nextPrimaryId,
        updatedAt: new Date().toISOString()
      });
      setConfirmDeleteId(null);
      if (previewPhoto?.id === photo.id) setPreviewPhoto(null);
      setStatusMsg('Bildet er slettet.');
    } catch (err) {
      setErrorMsg(err?.message || 'Sletting feilet.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '18px', padding: '18px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '10px' }}>
        <h3 style={{ margin: 0, fontSize: '15px', fontWeight: '800', color: '#0c2941', display: 'flex', alignItems: 'center', gap: '7px' }}>
          <Camera size={16} color="#0d9488" />
          <span>Private bilder ({photos.length}/{MAX_SKI_PHOTOS})</span>
        </h3>
        <span style={{ fontSize: '11px', fontWeight: '700', color: '#475569', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
          <Lock size={12} color="#0d9488" />
          <span>Deles aldri</span>
        </span>
      </div>

      {!isCloudMode ? (
        <div style={{ background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '12px', padding: '12px', fontSize: '13px', color: '#334155', display: 'flex', alignItems: 'flex-start', gap: '8px', lineHeight: 1.45 }}>
          <Lock size={15} color="#0d9488" style={{ flexShrink: 0, marginTop: '2px' }} />
          <span>Private skibilder krever innlogget konto. Bilder lagres aldri i demo- eller lokal nettlesermodus.</span>
        </div>
      ) : (
        <>
          <input
            ref={cameraRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            capture="environment"
            style={{ display: 'none' }}
            onChange={handlePickPhoto}
          />
          <input
            ref={galleryRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            style={{ display: 'none' }}
            onChange={handlePickPhoto}
          />

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '10px' }}>
            <button
              type="button"
              disabled={busy || !canAdd}
              onClick={() => cameraRef.current?.click()}
              style={{
                flex: '1 1 130px',
                minHeight: '44px',
                background: canAdd ? '#0c2941' : '#e2e8f0',
                color: canAdd ? '#ffffff' : '#64748b',
                border: 'none',
                borderRadius: '10px',
                padding: '9px 12px',
                fontSize: '13px',
                fontWeight: '700',
                cursor: (busy || !canAdd) ? 'not-allowed' : 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px'
              }}
            >
              {busy ? <RefreshCw size={15} /> : <Camera size={15} color={canAdd ? '#2dd4bf' : '#64748b'} />}
              <span>{busy ? 'Lagrer...' : 'Ta bilde'}</span>
            </button>
            <button
              type="button"
              disabled={busy || !canAdd}
              onClick={() => galleryRef.current?.click()}
              style={{
                flex: '1 1 130px',
                minHeight: '44px',
                background: canAdd ? '#f8fafc' : '#e2e8f0',
                color: canAdd ? '#0c2941' : '#64748b',
                border: '1px solid #cbd5e1',
                borderRadius: '10px',
                padding: '9px 12px',
                fontSize: '13px',
                fontWeight: '700',
                cursor: (busy || !canAdd) ? 'not-allowed' : 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px'
              }}
            >
              <ImagePlus size={15} color={canAdd ? '#0d9488' : '#64748b'} />
              <span>Velg bilde</span>
            </button>
          </div>

          <div style={{ fontSize: '11px', color: '#64748b', marginBottom: photos.length > 0 ? '12px' : '0', lineHeight: 1.4 }}>
            Bilder komprimeres i nettleseren uten EXIF/GPS-data før opplasting. Maks {MAX_SKI_PHOTOS} bilder per par. Bildene utelates alltid ved deling og eierskifte.
          </div>

          {errorMsg && (
            <div style={{ marginTop: '10px', background: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', padding: '9px 11px', borderRadius: '10px', fontSize: '12px', fontWeight: '700', display: 'flex', alignItems: 'flex-start', gap: '6px' }}>
              <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: '1px' }} />
              <span>{errorMsg}</span>
            </div>
          )}

          {statusMsg && (
            <div style={{ marginTop: '10px', background: '#f0fdfa', border: '1px solid #99f6e4', color: '#0f766e', padding: '8px 11px', borderRadius: '10px', fontSize: '12px', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Check size={14} />
              <span>{statusMsg}</span>
            </div>
          )}

          {photos.length > 0 && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(128px, 1fr))', gap: '10px', marginTop: '12px' }}>
              {photos.map((photo) => {
                const isPrimary = primaryPhoto?.id === photo.id;
                const imgUrl = urls[photo.id] || '';
                const confirming = confirmDeleteId === photo.id;
                return (
                  <div
                    key={photo.id}
                    style={{
                      border: isPrimary ? '2px solid #0d9488' : '1px solid #cbd5e1',
                      borderRadius: '12px',
                      overflow: 'hidden',
                      background: '#f8fafc',
                      display: 'flex',
                      flexDirection: 'column'
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => imgUrl && setPreviewPhoto({ ...photo, url: imgUrl })}
                      aria-label={isPrimary ? 'Vis hovedbilde' : 'Vis bilde'}
                      style={{
                        border: 'none',
                        padding: 0,
                        background: '#e2e8f0',
                        height: '106px',
                        width: '100%',
                        cursor: imgUrl ? 'pointer' : 'default',
                        position: 'relative',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center'
                      }}
                    >
                      {imgUrl ? (
                        <img
                          src={imgUrl}
                          alt={`Skibilde${isPrimary ? ' (hovedbilde)' : ''}`}
                          style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                        />
                      ) : (
                        <SkiIcon size={26} color="#64748b" />
                      )}
                      {isPrimary && (
                        <span style={{ position: 'absolute', top: '6px', left: '6px', background: '#0c2941', color: '#5eead4', fontSize: '10px', fontWeight: '800', padding: '2px 6px', borderRadius: '6px', display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                          <Star size={10} />
                          Hoved
                        </span>
                      )}
                    </button>

                    {confirming ? (
                      <div style={{ padding: '6px', display: 'flex', flexDirection: 'column', gap: '4px', background: '#fef2f2' }}>
                        <div style={{ fontSize: '11px', fontWeight: '700', color: '#991b1b', textAlign: 'center' }}>
                          Slette bildet?
                        </div>
                        <div style={{ display: 'flex', gap: '4px' }}>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleDeletePhoto(photo)}
                            style={{ flex: 1, minHeight: '44px', background: '#dc2626', color: '#ffffff', border: 'none', borderRadius: '8px', fontSize: '11px', fontWeight: '800', cursor: 'pointer' }}
                          >
                            Slett
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => setConfirmDeleteId(null)}
                            style={{ flex: 1, minHeight: '44px', background: '#ffffff', color: '#334155', border: '1px solid #cbd5e1', borderRadius: '8px', fontSize: '11px', fontWeight: '700', cursor: 'pointer' }}
                          >
                            Avbryt
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div style={{ padding: '6px', display: 'flex', gap: '4px' }}>
                        <button
                          type="button"
                          disabled={busy || isPrimary}
                          onClick={() => handleSetPrimary(photo.id)}
                          aria-label="Velg som hovedbilde"
                          title={isPrimary ? 'Valgt som hovedbilde' : 'Velg som hovedbilde'}
                          style={{
                            flex: 1,
                            minHeight: '44px',
                            background: isPrimary ? '#f0fdfa' : '#ffffff',
                            color: isPrimary ? '#0f766e' : '#0c2941',
                            border: '1px solid ' + (isPrimary ? '#99f6e4' : '#cbd5e1'),
                            borderRadius: '8px',
                            fontSize: '11px',
                            fontWeight: '700',
                            cursor: isPrimary ? 'default' : 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '3px'
                          }}
                        >
                          <Star size={12} />
                          <span>{isPrimary ? 'Hoved' : 'Velg'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setConfirmDeleteId(photo.id)}
                          aria-label="Slett bilde"
                          title="Slett bilde"
                          style={{
                            minWidth: '44px',
                            minHeight: '44px',
                            background: '#ffffff',
                            color: '#b91c1c',
                            border: '1px solid #fecaca',
                            borderRadius: '8px',
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center'
                          }}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {previewPhoto && (
            <div
              onClick={(e) => { if (e.target === e.currentTarget) setPreviewPhoto(null); }}
              style={{ position: 'fixed', inset: 0, background: 'rgba(12,41,65,0.85)', zIndex: 100000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}
              role="dialog"
              aria-modal="true"
              aria-label="Forhåndsvisning av skibilde"
            >
              <div style={{ maxWidth: '720px', width: '100%', display: 'flex', flexDirection: 'column', gap: '10px', alignItems: 'center' }}>
                <div style={{ width: '100%', display: 'flex', justifyContent: 'flex-end' }}>
                  <button
                    type="button"
                    onClick={() => setPreviewPhoto(null)}
                    aria-label="Lukk bildevisning"
                    style={{ minWidth: '44px', minHeight: '44px', background: '#ffffff', color: '#0c2941', border: 'none', borderRadius: '10px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
                  >
                    <X size={18} />
                  </button>
                </div>
                <img
                  src={previewPhoto.url}
                  alt="Forstørret privat skibilde"
                  style={{ maxWidth: '100%', maxHeight: '78vh', objectFit: 'contain', borderRadius: '14px', background: '#0f172a' }}
                />
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

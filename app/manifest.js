export default function manifest() {
  return {
    id: '/',
    name: 'SkiPark Pro',
    short_name: 'SkiPark',
    description: 'Digital skipark med måledata, sliphistorikk, smørebod og anbefalinger for langrenn.',
    lang: 'nb-NO',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#0c2941',
    theme_color: '#0c2941',
    icons: [
      {
        src: '/pwa-192x192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/pwa-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/pwa-maskable-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };
}

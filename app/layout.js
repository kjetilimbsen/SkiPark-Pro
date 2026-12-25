import './globals.css';

export const metadata = {
  title: 'SkiPark Pro – Hele skiparken på ett sted',
  description:
    'Samle familiens ski for langrenn, alpint og topptur. Få forslag etter føreforhold, logg smøring og slip, lagre kvitteringer og del digitalt skikort.',
  applicationName: 'SkiPark Pro',
  keywords: [
    'skipark',
    'langrenn',
    'alpint',
    'topptur',
    'smørebod',
    'skikort',
    'slip',
    'skivedlikehold',
  ],
  openGraph: {
    type: 'website',
    locale: 'nb_NO',
    siteName: 'SkiPark Pro',
    title: 'SkiPark Pro – Hele skiparken på ett sted',
    description:
      'Samle familiens ski for langrenn, alpint og topptur. Få forslag etter føreforhold, logg smøring og slip, lagre kvitteringer og del digitalt skikort.',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'SkiPark Pro – Hele skiparken på ett sted',
    description:
      'Samle familiens ski for langrenn, alpint og topptur. Få forslag etter føreforhold, logg smøring og slip, lagre kvitteringer og del digitalt skikort.',
  },
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'SkiPark',
  },
  icons: {
    icon: [
      { url: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' },
      { url: '/pwa-512x512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [
      { url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
    ],
  },
};

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#0c2941',
};

const jsonLd = {
  '@context': 'https://schema.org',
  '@type': 'WebApplication',
  name: 'SkiPark Pro',
  applicationCategory: 'SportsApplication',
  operatingSystem: 'All',
  inLanguage: 'nb',
  description:
    'Digital skipark for langrenn, alpint og topptur med føreforhold, anbefalinger, smørebod, kvitteringslagring og trygt eierskifte.',
  offers: {
    '@type': 'Offer',
    price: '0',
    priceCurrency: 'NOK',
  },
};

export default function RootLayout({ children }) {
  return (
    <html lang="nb">
      <body>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        {children}
      </body>
    </html>
  );
}

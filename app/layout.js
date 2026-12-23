export const metadata = {
  title: 'SkiPark Pro',
  description: 'Digital skipark med måledata, sliphistorikk, smørebod og anbefalinger for langrenn.',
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

export default function RootLayout({ children }) {
  return (
    <html lang="nb">
      <body style={{ margin: 0, padding: 0, backgroundColor: '#f8fafc', color: '#0f172a', overflowX: 'hidden' }}>
        {children}
      </body>
    </html>
  );
}

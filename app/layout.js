export const metadata = {
  title: 'SkiPark Pro',
  description: 'Digital skipark, spennkurver og måledata',
};

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({ children }) {
  return (
    <html lang="no">
      <body style={{ margin: 0, padding: 0, backgroundColor: '#f8fafc', color: '#0f172a', overflowX: 'hidden' }}>
        {children}
      </body>
    </html>
  );
}

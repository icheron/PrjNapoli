import './globals.css';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'NAPOLI — Psychological Assessment Platform',
  description: 'Enterprise centralized platform for standardized psychological assessments, dynamic testing engine, and clinical scoring management.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen flex flex-col bg-slate-50 text-slate-900 antialiased">
        {children}
      </body>
    </html>
  );
}

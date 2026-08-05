import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Script from "next/script";
import "./globals.css";

// Resolves the theme and stamps `data-theme` on <html> before the browser
// paints anything — must run this early to avoid a flash of the wrong
// theme. Kept in exact sync with the resolution logic in
// src/components/theme-toggle.tsx (dark if explicitly chosen, or if
// "system"/unset and the OS prefers dark).
const THEME_BOOTSTRAP = `
  try {
    var t = localStorage.getItem('theme');
    var d = t === 'dark' || (t !== 'light' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.setAttribute('data-theme', d ? 'dark' : 'light');
  } catch (e) {}
`;

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Job Tracker",
  description:
    "Track job applications through every stage, and see which channels actually get replies.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      // The bootstrap script sets this before hydration, so the server-
      // rendered markup (which has no data-theme) will always "mismatch"
      // the live DOM here — that's expected, not a bug to fix.
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        {children}
        {/* beforeInteractive scripts are hoisted into the real <head> by
            Next itself — they must be a child of <body> in the JSX, not
            wrapped in a hand-authored <head> (that fights Next's own head
            management and made React warn about an inert script tag). */}
        <Script id="theme-bootstrap" strategy="beforeInteractive">
          {THEME_BOOTSTRAP}
        </Script>
      </body>
    </html>
  );
}

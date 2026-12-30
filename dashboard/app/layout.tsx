import { THEME_BOOTSTRAP_SCRIPT } from "@/lib/local-preferences";
import { CLIENT_LOAD_RECOVERY_SCRIPT } from "@/lib/client-load-recovery";
import type { Metadata } from "next";
import "@fontsource/archivo-black/400.css";
import "@fontsource-variable/inter";
import "@fontsource-variable/source-serif-4";
import "./globals.css";
import "./native-history.css";

const siteUrl = "https://cyberdailylog.jimblogic.chatgpt.site";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "CyberDailyLog — Daily Blue Team intelligence",
    template: "%s | CyberDailyLog",
  },
  description:
    "Daily defensive vulnerability review with CISA KEV, EPSS, source health and verifiable context to help you decide what to review first.",
  applicationName: "CyberDailyLog",
  authors: [{ name: "JimBLogic", url: "https://github.com/JimBLogic" }],
  creator: "JimBLogic",
  publisher: "JimBLogic",
  keywords: [
    "inteligencia de amenazas",
    "Blue Team",
    "ciberseguridad",
    "vulnerabilidades",
    "CISA KEV",
    "EPSS",
    "SOC",
    "threat intelligence",
  ],
  alternates: {
    canonical: "/",
    languages: {
      "en-GB": "/",
      "es-ES": "/?lang=es",
      "x-default": "/",
    },
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
  other: {
    "theme-color": "#f3f0e8",
    "color-scheme": "light",
  },
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
  openGraph: {
    title: "CyberDailyLog — Daily Blue Team intelligence",
    description:
      "Prioritized vulnerabilities, CISA KEV, EPSS, source health and verifiable context from an open and reproducible system.",
    url: siteUrl,
    siteName: "CyberDailyLog",
    locale: "en_GB",
    alternateLocale: ["es_ES"],
    type: "website",
  },
  twitter: {
    card: "summary",
    title: "CyberDailyLog — Daily Blue Team intelligence",
    description:
      "Daily defensive priorities supported by sources and a reproducible methodology.",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: THEME_BOOTSTRAP_SCRIPT }} /><script dangerouslySetInnerHTML={{ __html: CLIENT_LOAD_RECOVERY_SCRIPT }} /></head>
      <body>{children}</body>
    </html>
  );
}

import type { Metadata } from "next";
import { Dashboard } from "./components/dashboard";
import { getDashboardRenderInput } from "@/lib/dashboard-render-input";

export const dynamic = "force-dynamic";

type PageProps = { searchParams?: Promise<Record<string, string | string[] | undefined>> };

const siteUrl = "https://cyberdailylog.jimblogic.chatgpt.site";

export async function generateMetadata({ searchParams }: PageProps): Promise<Metadata> {
  const params = await searchParams;
  if (params?.lang !== "es") return {};
  const title = "CyberDailyLog — Inteligencia Blue Team diaria";
  const description = "Revisión diaria de vulnerabilidades con CISA KEV, EPSS, salud de fuentes y contexto verificable para decidir qué revisar primero.";
  return {
    title: { absolute: title }, description,
    alternates: { canonical: "/?lang=es", languages: { "en-GB": "/", "es-ES": "/?lang=es", "x-default": "/" } },
    openGraph: { title, description, url: siteUrl + "/?lang=es", siteName: "CyberDailyLog", locale: "es_ES", alternateLocale: ["en_GB"], type: "website" },
    twitter: { card: "summary", title, description },
  };
}

export default async function Home({ searchParams }: PageProps) {
  const params = await searchParams;
  const initialLanguage = params?.lang === "es" ? "es" : "en";
  const { data, renderedAt } = await getDashboardRenderInput();
  const structuredData = {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: "CyberDailyLog",
    url: siteUrl,
    description:
      initialLanguage === "es"
        ? "Panel diario de inteligencia Blue Team con vulnerabilidades priorizadas y fuentes verificables."
        : "Daily Blue Team intelligence with prioritized vulnerabilities and verifiable sources.",
    applicationCategory: "SecurityApplication",
    operatingSystem: "Web",
    inLanguage: ["en", "es"],
    dateModified: data.generatedAt,
    isBasedOn: data.repositoryUrl,
    author: {
      "@type": "Person",
      name: "JimBLogic",
      url: "https://github.com/JimBLogic",
    },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(structuredData).replace(/</g, "\\u003c"),
        }}
      />
      <Dashboard initialData={data} renderedAt={renderedAt} initialLanguage={initialLanguage} />
    </>
  );
}

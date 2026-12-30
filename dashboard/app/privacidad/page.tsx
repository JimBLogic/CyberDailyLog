import type { Metadata } from "next";
import { ThemeToggle } from "../components/theme-toggle";
import Link from "next/link";
import { ClearLocalPreferencesButton } from "./ClearLocalPreferencesButton";

const OPENAI_SITES_GUIDE =
  "https://help.openai.com/en/articles/20001339-creating-and-managing-chatgpt-sites";
const OPENAI_PRIVACY_POLICY = "https://openai.com/policies/eu-privacy-policy/";
const OPENAI_COOKIE_POLICY = "https://openai.com/policies/cookie-policy/";
const OPENAI_PRIVACY_PORTAL = "https://privacy.openai.com/";

type PageProps = { searchParams?: Promise<Record<string, string | string[] | undefined>> };

export const dynamic = "force-dynamic";

export async function generateMetadata({ searchParams }: PageProps): Promise<Metadata> {
  const es = (await searchParams)?.lang === "es";
  const title = es ? "Privacidad y almacenamiento local" : "Privacy and local storage";
  const description = es ? "Consulta las preferencias locales y las políticas del proveedor de CyberDailyLog." : "Read about CyberDailyLog local preferences and the hosting provider's policies.";
  return {
    title, description,
    alternates: { canonical: es ? "/privacidad?lang=es" : "/privacidad", languages: { "en-GB": "/privacidad", "es-ES": "/privacidad?lang=es", "x-default": "/privacidad" } },
    openGraph: { title, description, url: es ? "/privacidad?lang=es" : "/privacidad", siteName: "CyberDailyLog", locale: es ? "es_ES" : "en_GB", alternateLocale: [es ? "en_GB" : "es_ES"], type: "website" },
    twitter: { card: "summary", title, description },
  };
}

export default async function PrivacyPage({ searchParams }: PageProps) {
  const language = (await searchParams)?.lang === "es" ? "es" : "en";
  const es = language === "es";
  return (
    <main className="privacy-shell" lang={language}>
      <header className="privacy-header">
        <Link href={`/?lang=${language}`} aria-label={es ? "Volver a CyberDailyLog" : "Back to CyberDailyLog"}>
          ← CyberDailyLog
        </Link>
        <nav className="privacy-language-links" aria-label={es ? "Idioma" : "Language"}>
          <a href="/privacidad?lang=en" lang="en" aria-current={!es ? "page" : undefined}>English</a>{" · "}
          <a href="/privacidad?lang=es" lang="es" aria-current={es ? "page" : undefined}>Español</a>
        </nav>
        <ThemeToggle language={language} />
        <span>{es ? "Última revisión · 26 octubre 2026" : "Last reviewed · 26 October 2026"}</span>
      </header>

      <section className="privacy-intro">
        <span className="eyebrow">{es ? "Privacidad por diseño" : "Privacy by design"}</span>
        <h1>{es ? "Privacidad y almacenamiento local" : "Privacy and local storage"}</h1>
        <p>{es ? "No añadimos analítica publicitaria, publicidad ni tecnologías de seguimiento. ChatGPT Sites, como proveedor de alojamiento, puede tratar datos técnicos necesarios para prestar, medir y proteger el servicio. Esta página separa con claridad ambas capas." : "We do not add advertising analytics, advertising or tracking technology. ChatGPT Sites, the hosting provider, may process technical data needed to provide, measure and protect the service. This page clearly separates the two layers."}</p>
        <p>{es ? "Si compartes una dirección con ?lang=en o ?lang=es, el idioma forma parte de esa dirección y el proveedor puede recibirlo como parte de una solicitud normal. No se envían tu lista de seguimiento ni el modo de color guardados localmente." : "If you share a URL with ?lang=en or ?lang=es, the language is part of that address and the provider may receive it as part of a normal request. Your locally stored watchlist and colour mode are not sent."}</p>
      </section>

      <div className="privacy-grid">
        {es ? <><PrivacySpanish /><PrivacyEnglish /></> : <><PrivacyEnglish /><PrivacySpanish /></>}
      </div>

      <ClearLocalPreferencesButton language={language} />

      <nav className="privacy-provider-links" aria-label={es ? "Políticas del proveedor" : "Provider policies"}>
        <a href={OPENAI_SITES_GUIDE} target="_blank" rel="noreferrer">
          {es ? "Guía oficial de ChatGPT Sites" : "Official ChatGPT Sites guide"}
        </a>
        <a href={OPENAI_PRIVACY_POLICY} target="_blank" rel="noreferrer">
          {es ? "Política de privacidad de OpenAI (Europa)" : "OpenAI privacy policy (Europe)"}
        </a>
        <a href={OPENAI_COOKIE_POLICY} target="_blank" rel="noreferrer">
          {es ? "Política de cookies de OpenAI" : "OpenAI cookie policy"}
        </a>
        <a href={OPENAI_PRIVACY_PORTAL} target="_blank" rel="noreferrer">
          {es ? "Portal de privacidad de OpenAI" : "OpenAI Privacy Portal"}
        </a>
      </nav>
    </main>
  );
}

function PrivacySpanish() {
  return (
    <article className="privacy-language" lang="es">
          <h2>Información en español</h2>

          <section>
            <h3>Responsable editorial y contacto</h3>
            <p>
              CyberDailyLog está editado por <strong>Jaime Ramsden de Frutos</strong>.
              Para consultas de privacidad relacionadas con el contenido o las
              funciones de esta web: <a href="mailto:jrf91@pm.me">jrf91@pm.me</a>.
            </p>
          </section>

          <section>
            <h3>Preferencias guardadas en este dispositivo</h3>
            <ul>
              <li>
                <code>cyberdailylog-language</code>: guarda únicamente
                <code> es </code> o <code> en </code> cuando eliges un idioma.
              </li>
              <li>
                <code>cyberdailylog-watchlist</code>: guarda solo los identificadores
                públicos de los avisos que añades a seguimiento.
              </li>
              <li><code>cyberdailylog-theme</code>: guarda <code>light</code> o <code>dark</code> cuando eliges un modo de color.</li>
            </ul>
            <p>
              Las tres preferencias permanecen en <code>localStorage</code> hasta que
              las borres con el control inferior o desde la configuración del
              navegador. La aplicación no transmite el contenido de <code>localStorage</code>,
              tu lista de seguimiento ni el modo de color; no añade un identificador
              del visitante. Si eliges o compartes un idioma, este sí forma parte
              de la dirección <code>?lang=</code>, visible para el proveedor durante
              una solicitud normal.
            </p>
            <p>
              El runtime Vinext generado durante la build usa además
              <code> __vinext_rsc_initial_reload__ </code> en
              <code> sessionStorage</code> como salvaguarda técnica frente a un
              bucle de recarga. Dura solo durante la sesión de la pestaña, no es
              una preferencia, no identifica al visitante y CyberDailyLog no la
              envía a sus APIs.
            </p>
          </section>

          <section>
            <h3>Métricas automáticas de Sites</h3>
            <p>
              ChatGPT Sites registra automáticamente recuentos de visitantes únicos
              y páginas vistas aunque esta aplicación no instale un SDK de
              analítica. CyberDailyLog no añade esa medición ni recibe en su código
              una copia individualizada de sus datos.
            </p>
            <p>
              A fecha de esta revisión no existe en la configuración documentada de
              este proyecto, en su manifiesto ni en las herramientas publicadas de
              Sites un ajuste para desactivar esa medición. Es una limitación del
              proveedor: no se presenta como opcional y ningún botón de esta web
              promete rechazarla.
            </p>
          </section>

          <section>
            <h3>Hosting, fuentes y finalidad</h3>
            <p>
              OpenAI y sus proveedores de infraestructura pueden tratar registros
              técnicos —por ejemplo, dirección IP, navegador, fecha y hora de la
              solicitud e interacción con el servicio— para prestar, mantener,
              medir, depurar y proteger Sites. Consulta la documentación y las
              políticas del proveedor enlazadas más abajo.
            </p>
            <p>
              Las navegaciones internas del runtime se solicitan al mismo origen de
              Sites y pueden incluir cookies técnicas establecidas por el proveedor.
              CyberDailyLog no crea, lee ni modifica esas cookies.
            </p>
            <p>
              El servidor de CyberDailyLog consulta datos públicos esenciales de
              NVD, CISA, FIRST, SANS ISC y Hacker News mediante Algolia. La etapa actual no obtiene informes de GitHub ni
              jsDelivr. Esas peticiones salen desde el
              servidor de Sites y no incluyen las preferencias locales ni un
              identificador creado por CyberDailyLog. Los enlaces a otras fuentes
              solo se abren cuando decides pulsarlos. Sites conserva el último informe
              público, los metadatos de recopilación y hasta 30 resúmenes diarios
              observados en R2, además de un archivo por cierre diario confirmado y sus intentos de recuperación. No se guardan ahí preferencias ni inventarios de visitantes.
            </p>
          </section>

          <section>
            <h3>Formularios, cuentas y tecnologías no esenciales</h3>
            <p>
              El panel público principal no incluye formularios, cuentas, autenticación,
              publicidad, píxeles, fingerprinting, embeds, iframes, IndexedDB ni
              service workers. No se ha encontrado tecnología no esencial
              controlable por la aplicación que deba bloquearse antes de una
              elección; por eso no se muestra un banner o panel de consentimiento
              ficticio.
            </p>
          </section>

          <section>
            <h3>Guard: prueba pública retirada</h3>
            <p>La prueba de Guard se ha retirado de este Site. Su desarrollo continúa
              en un entorno privado de acceso restringido. Este panel público no
              recoge inventarios, cuentas ni alertas personales de Guard.</p>
            <p>Si utilizaste la prueba, pueden permanecer las preferencias
              <code> guard.language</code> y <code>guard.theme</code> en este navegador.
              Puedes eliminarlas desde sus ajustes de datos del sitio.
              La prueba no guardaba inventarios en el navegador.</p>
          </section>

          <section>
            <h3>Derechos</h3>
            <p>
              Puedes solicitar información, acceso, rectificación, supresión,
              limitación u oposición cuando proceda escribiendo al contacto
              editorial. Para el tratamiento realizado por OpenAI como proveedor,
              utiliza su Portal de Privacidad y consulta su política aplicable.
            </p>
          </section>
        </article>
  );
}

function PrivacyEnglish() {
  return (
    <article className="privacy-language" lang="en">
          <h2>Information in English</h2>

          <section>
            <h3>Publisher and contact</h3>
            <p>
              CyberDailyLog is published by <strong>Jaime Ramsden de Frutos</strong>.
              For privacy questions about this website&apos;s content or features,
              contact <a href="mailto:jrf91@pm.me">jrf91@pm.me</a>.
            </p>
          </section>

          <section>
            <h3>Preferences stored on this device</h3>
            <ul>
              <li>
                <code>cyberdailylog-language</code> stores only <code>es</code> or
                <code> en</code> after you choose a language.
              </li>
              <li>
                <code>cyberdailylog-watchlist</code> stores only the public IDs of
                advisories you add to your watchlist.
              </li>
              <li><code>cyberdailylog-theme</code> stores <code>light</code> or <code>dark</code> when you choose a color mode.</li>
            </ul>
            <p>
              All three stay in <code>localStorage</code> until you use the control below
              or clear this site&apos;s browser data. The application does not transmit the
              contents of <code>localStorage</code>, your watchlist or colour mode,
              and does not add a visitor identifier. If you choose or share a
              language, it is part of the <code>?lang=</code> URL, visible to the
              hosting provider during a normal request.
            </p>
            <p>
              The Vinext runtime generated during the build also uses
              <code> __vinext_rsc_initial_reload__ </code> in
              <code> sessionStorage</code> as a technical reload-loop safeguard. It
              lasts only for the tab session, is not a preference, does not identify
              the visitor, and CyberDailyLog does not send it to its APIs.
            </p>
          </section>

          <section>
            <h3>Automatic Sites metrics</h3>
            <p>
              ChatGPT Sites automatically records unique-visitor and page-view
              counts even when this application installs no analytics SDK.
              CyberDailyLog does not add that measurement and its code receives no
              visitor-level copy of those metrics.
            </p>
            <p>
              At the review date, this project&apos;s documented settings, manifest
              and published Sites tools expose no switch to disable that
              measurement. This is a provider limitation, not an optional feature,
              and no control on this website claims to reject it.
            </p>
          </section>

          <section>
            <h3>Hosting, data sources and purpose</h3>
            <p>
              OpenAI and its infrastructure providers may process technical logs,
              such as IP address, browser, request date and time, and service
              interaction, to provide, maintain, measure, debug and protect Sites.
            </p>
            <p>
              Internal runtime navigation requests stay on the Sites origin and may
              include technical cookies set by the provider. CyberDailyLog does not
              create, read or modify those cookies.
            </p>
            <p>
              The CyberDailyLog server fetches essential public data from NVD, CISA,
              FIRST, SANS ISC and Hacker News through Algolia. The current phase does not retrieve reports from GitHub or
              jsDelivr. Those requests originate from the
              Sites server and contain neither local preferences nor a CyberDailyLog
              visitor identifier. Other source links open only when you choose them.
              Sites retains the latest public report, collection metadata and up to
              30 observed daily summaries in R2, plus a verified daily-close archive and recovery attempts. Visitor preferences and inventories
              are not stored there.
            </p>
          </section>

          <section>
            <h3>Forms, accounts and non-essential technology</h3>
            <p>
              The main public dashboard has no forms, accounts, authentication, advertising,
              pixels, fingerprinting, embeds, iframes, IndexedDB or service workers.
              The audit found no app-controlled non-essential technology that must
              be blocked before a choice, so no misleading consent banner or panel
              is shown.
            </p>
          </section>

          <section>
            <h3>Guard: public test edition retired</h3>
            <p>The Guard test edition has been retired from this Site. Development
              continues in a restricted private environment. This public dashboard
              does not collect Guard inventories, accounts or personal alerts.</p>
            <p>If you used the test edition, <code>guard.language</code> and
              <code> guard.theme</code> preferences may remain in this browser.
              Remove them through your browser&apos;s site data settings.
              The test edition did not store inventories in the browser.</p>
          </section>

          <section>
            <h3>Your rights</h3>
            <p>
              You may request information, access, correction, deletion,
              restriction or objection where applicable by contacting the
              publisher. For processing carried out by OpenAI as provider, use its
              Privacy Portal and consult the applicable policy.
            </p>
          </section>
        </article>
  );
}

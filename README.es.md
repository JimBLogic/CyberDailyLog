# CyberDailyLog

[Español](README.es.md) · [English](README.md) · [Portfolio de JimBLogic](https://jimblogic.github.io/)

**Investigación de inteligencia defensiva · triaje CVE · evidencia reproducible**

CyberDailyLog permite priorizar avisos públicos de vulnerabilidades, consultar la procedencia de los datos y comprobar la fiabilidad de los cierres diarios. No es un SIEM, un escáner de equipos ni una plataforma de explotación.

[Atribución y condiciones de reutilización](docs/privacy-and-copyright.es.md) · [Avisos de terceros](docs/third-party-notices.md)

## Empieza aquí

### Lectura simple · 1 minuto

1. [Hoy / Revisión diaria de vulnerabilidades](https://cyberdailylog.jimblogic.chatgpt.site/?lang=es) — la vista inicial muestra la fecha de recopilación, confirmación del archivo y salud de las fuentes. Los enlaces fijan el idioma; elige **EN** para inglés.
2. [Prioridades](https://cyberdailylog.jimblogic.chatgpt.site/?lang=es#vulnerabilities) — revisa la explotación conocida y contrasta los productos y versiones afectados con tu inventario.
3. Abre un aviso, consulta su fuente oficial y decide si te afecta.

[Comparte una sección · evidencia v73](docs/sites-release-2026-12-30-v73.es.md) · [Lectura sencilla · evidencia v74](docs/sites-release-2026-12-30-v74.es.md) · [Compatibilidad entre versiones · evidencia v75](docs/sites-release-2026-12-30-v75.es.md).

**Interpreta con cuidado:** una evidencia ausente significa desconocido, no cero ni seguridad. Los cambios comparan muestras archivadas, no todas las vulnerabilidades. Una salida de la muestra no implica resolución.

<picture>
  <source media="(max-width: 979px)" srcset="docs/media/simple-advanced.compact.es.svg">
  <img src="docs/media/simple-advanced.es.svg" alt="1 · Fecha, cierre y fuentes. 2 · Prioridades que revisar. 3 · Cambios de la selección. Gráficos e histórico. Método, fuentes y límites. Consulta de evidencia">
</picture>

*Guía conceptual original, no una captura ni medición real.*

### Avanzado · verifica la evidencia

Abre **Avanzado · gráficos, histórico y mediciones** en la portada para explorar las evidencias detalladas o accede directamente a estas vistas:

- [Fuentes y cobertura](https://cyberdailylog.jimblogic.chatgpt.site/?lang=es#sources) · [Metodología](https://cyberdailylog.jimblogic.chatgpt.site/?lang=es#methodology) · [Histórico y proyecto](https://cyberdailylog.jimblogic.chatgpt.site/?lang=es#engineering).
- [Salud de las fuentes](https://cyberdailylog.jimblogic.chatgpt.site/api/health) · [Evidencia archivada de 28 días](https://cyberdailylog.jimblogic.chatgpt.site/api/reliability) · [Contrato longitudinal (EN)](dashboard/docs/NATIVE_LONGITUDINAL.md).
- [Edición actual](#edición-actual-nativa-de-sites) · [Arquitectura](docs/DASHBOARD.es.md) · [Contrato nativo (EN)](dashboard/README.md) · [Catálogo de fuentes](docs/SOURCE_CATALOG.es.md) · [Histórico Python](#utilizar-los-datos-archivados-de-python) · [Pruebas offline](#ejecución-local) · [Contribuir](CONTRIBUTING.es.md).

[Estándar de diseño y validación UX](docs/UX_STANDARD.es.md) · [Evidencia de publicación v72](docs/sites-release-2026-12-30-v72.es.md)

## Dos vías de evidencia distintas

```mermaid
flowchart TD
    subgraph Native["EN DIRECTO — Sites"]
        N["CISA KEV y NVD"] --> C["Recogida diaria y validación"]
        E["EPSS disponible"] --> C
        C --> A["Archivo verificado / panel nativo"]
        A --> T["Triaje y salud de fuentes"]
    end
    subgraph Python["HISTÓRICO — Python"]
        S["Fuentes estructuradas y contexto seleccionado"] --> P["Recogida y puntuación Python"]
        P --> R["Informes archivados y feeds JSON"]
    end
    R -. "primeras fechas históricas; sin importar puntuaciones" .-> T
```

**Cómo leerlo:** Sites publica la edición actual de forma autónoma. El repositorio conserva el pipeline Python original, reproducible de manera independiente, y los informes archivados. Las primeras fechas históricas aportan contexto longitudinal; las puntuaciones y observaciones ausentes no son intercambiables.

## Interpretar bien la evidencia

| Evidencia | Significado |
| --- | --- |
| Inclusión en KEV | CISA ha registrado explotación conocida; comprueba el inventario propio. |
| CVSS y EPSS | Severidad y probabilidad estimada de explotación son señales distintas. |
| Muestra seleccionada | Hasta 160 CVE visibles; no representa todos los datos recibidos. |
| Puntuación o archivo ausente | Desconocido o no disponible, no cero. |
| Salida o reentrada en la muestra | Cambio de pertenencia observada; no demuestra remediación ni redescubrimiento. |

El objetivo diario es **05:00 Europe/Madrid**, con control y recuperación a las 06:00. El cierre verificado acredita un archivo válido; no identifica por sí solo qué ejecutor lo inició. Un fallo de fuente no elimina evidencia previa confirmada.

## Edición actual nativa de Sites

[Arquitectura](docs/DASHBOARD.es.md) · [Migración y paridad (EN)](docs/sites-release-2026-12-28-v65.md) · [Evidencia longitudinal v66 (EN)](docs/sites-release-2026-12-28-v66.md) · [Revisión de fiabilidad (EN)](dashboard/docs/NATIVE_RELIABILITY_REVIEW_20261228.md)

La web utiliza CISA KEV y NVD paginado a diario, enriquece una muestra acotada con EPSS de FIRST y separa el contexto de SANS ISC y de la comunidad de la evidencia estructurada. No depende de GitHub Actions ni de que el visitante abra la página.

Consulta primero las vulnerabilidades con explotación conocida en KEV y contrástalas con el inventario propio. Revisa después las severidades críticas fuera de KEV y los cambios de evidencia entre muestras fechadas. Las primeras observaciones históricas de Python, las muestras archivadas nativas y las futuras observaciones completas recibidas no son equivalentes.

## Qué puedes comprobar en directo

- [Puerta de publicación semántica y mobile-first](dashboard/docs/SEMANTIC_RELEASE_GATE.es.md)
- [Datos del panel](https://cyberdailylog.jimblogic.chatgpt.site/api/dashboard)
- [Consulta longitudinal de solo lectura](https://cyberdailylog.jimblogic.chatgpt.site/api/longitudinal) · [Continuidad CTI y huecos de verificación](dashboard/docs/CTI_CONTINUITY.es.md) · [Compromiso de contenido e integridad](dashboard/docs/CTI_CONTENT_PROOF.es.md)
- [Fiabilidad de los archivos](https://cyberdailylog.jimblogic.chatgpt.site/api/reliability)
- [Contrato de operación nativo](dashboard/README.md)

Las lecturas de estos resultados no lanzan una nueva recogida. No uses el endpoint de inteligencia como comprobación de salud: puede recopilar y persistir datos.

## Informe histórico y reproducción

El [informe Python de última publicación del repositorio](README.md#latest-automated-brief) es **histórico**, no la edición actual de Sites. Conservamos su bloque generado sin traducir ni reescribir para evitar alterar la evidencia.

[Informe humano](reports/latest.md) · [JSON completo](reports/latest.json) · [Estado de fuentes](reports/source-health.json) · [Histórico completo](reports/archive/) · [Guía de integración (EN)](docs/INTEGRATION.md).

Para reproducir el pipeline Python localmente, utiliza las instrucciones de la sección [Ejecución local](#ejecución-local). El modo offline no necesita claves. Para el panel local, utiliza los requisitos y comandos de [dashboard/README.md (EN)](dashboard/README.md) y conserva la paridad con Sites.

## Utilizar los datos archivados de Python

- **Informe para lectores:** [`reports/latest.md`](reports/latest.md)
- **Feed compacto para integraciones:** [`reports/portfolio-feed.json`](reports/portfolio-feed.json)
- **Contrato del feed compacto:** [`schemas/portfolio-feed.schema.json`](schemas/portfolio-feed.schema.json)
- **Feed histórico del panel:** [`reports/dashboard-feed.json`](reports/dashboard-feed.json)
- **Contrato del feed del panel:** [`schemas/dashboard-feed.schema.json`](schemas/dashboard-feed.schema.json)
- **JSON completo de evidencias:** [`reports/latest.json`](reports/latest.json)
- **Estado de las fuentes:** [`reports/source-health.json`](reports/source-health.json)
- **Catálogo de fuentes, aprendizaje y decisiones de reutilización:** [`docs/SOURCE_CATALOG.es.md`](docs/SOURCE_CATALOG.es.md)
- **Tiempos de publicación y objetivo de nivel de servicio (SLO):** [`reports/publication-timing.json`](reports/publication-timing.json)
- **Diseño del estado CTI y su fiabilidad:** [`docs/cti-reliability.es.md`](docs/cti-reliability.es.md)
- **Archivo diario:** [`reports/archive/`](reports/archive/)
- **Ejemplos de integración (EN):** [`docs/INTEGRATION.md`](docs/INTEGRATION.md)
- **Panel completo:** [`dashboard/`](dashboard/)
- **Arquitectura y preparación local del panel:** [`docs/DASHBOARD.es.md`](docs/DASHBOARD.es.md)

El feed compacto está pensado para portfolios, webs estáticas, paneles y otros repositorios. Muestra vulnerabilidades priorizadas y, cuando hay información disponible, un elemento de contexto experto y uno de conversación comunitaria. El JSON completo es la fuente de referencia.

La versión Python se puede ejecutar de forma independiente y sus resultados conservan el esquema original. Sites recopila directamente y lee sus propios archivos diarios inmutables de R2. El transporte histórico sigue disponible para pruebas de compatibilidad; los historiales y sus modelos de puntuación no son intercambiables.

## Qué recopila el pipeline Python original

- Fuentes estructuradas de primer nivel: CISA KEV, NVD CVE API 2.0, FIRST EPSS y avisos públicos revisados de GitHub.
- Contexto RSS seleccionado de expertos y analistas, como Krebs on Security y SANS Internet Storm Center Handler's Diary.
- Señales comunitarias de Hacker News filtradas mediante la API oficial, umbrales de participación y coincidencia temática de seguridad.
- Publicaciones defensivas de GitHub incluidas en una lista permitida, como SigmaHQ, reglas de detección de Elastic y Wazuh.

## Límites de confianza

La inteligencia de amenazas, los comentarios de expertos y el interés de la comunidad se mantienen separados:

- Los CVE, KEV, EPSS y avisos oficiales constituyen datos de seguridad con evidencias.
- Los extractos RSS son breves, atribuidos y proporcionados por el editor; no se extrae el cuerpo de los artículos.
- Los elementos de Hacker News se identifican como señales de comunidad y se deben contrastar con fuentes primarias.

## Qué excluye

Ambas vías tienen una finalidad defensiva. El pipeline Python original excluye resultados arbitrarios de búsqueda, fuentes de pruebas de concepto de explotación, descargas de malware, afirmaciones generadas por modelos de lenguaje, fuentes exclusivamente comerciales, extracción del cuerpo de artículos y redes sociales sin revisar.

## Ejecución local

Antes de empezar, comprueba que tienes Python y pip instalados. Los siguientes comandos de la guía inglesa corresponden a Linux/WSL con Bash. Ejecuta las pruebas desde la raíz del repositorio. La instalación puede descargar dependencias; la prueba con fixtures no consulta fuentes de inteligencia en directo ni necesita secretos.

```bash
python -m venv .venv
. .venv/bin/activate
python -m pip install .
python -m cyberdailylog run --offline-fixtures --output-dir tmp/reports
python -m cyberdailylog validate --output-dir tmp/reports
python -m cyberdailylog.portfolio_feed \
  --report tmp/reports/latest.json \
  --output tmp/reports/portfolio-feed.json
```

En Windows con PowerShell, utiliza el Python del entorno virtual mediante `.venv\Scripts\python.exe` en lugar de activar el entorno Bash. No ejecutes una recopilación real para una comprobación offline. Consulta las instrucciones de recopilación manual de la [guía inglesa](README.md#run-locally) solo cuando corresponda. Los secretos opcionales se documentan en `.env.example`.

## Puntuación y selección

El proceso mantiene dos señales transparentes:

- `selection_score`: clasificación determinista original de las fuentes y evidencias.
- `priority_score`: puntuación editorial normalizada de 0 a 10 para el triaje humano y el feed compacto.

El informe aplica límites configurables y un umbral de prioridad mínimo. Los registros respaldados por fuentes con menor prioridad siguen disponibles en el JSON completo. Los comentarios de expertos y la actividad de Hacker News aparecen en apartados propios y no constituyen puntuaciones de riesgo verificadas.

## Procedencia y salud de las fuentes

Los registros canónicos conservan la procedencia de los campos cuando las fuentes proporcionan valores relevantes. Cada ejecución registra tiempos, registros aceptados y rechazados, errores saneados y si las fuentes son obligatorias u opcionales.

## Automatización y seguridad

La edición en directo se ejecuta en [CyberDailyLog Sites](https://cyberdailylog.jimblogic.chatgpt.site/?lang=es) a las 05:00 Europe/Madrid, con comprobación y recuperación a las 06:00. Abrir el panel o exportar una edición no inicia la recopilación de proveedores. Consulta el [estado de salud de Sites](https://cyberdailylog.jimblogic.chatgpt.site/api/health) para verificar la publicación.

El flujo del repositorio `.github/workflows/daily-intelligence.yml` solo se ejecuta por activación explícita. Las ejecuciones manuales publican por defecto en el archivo de GitHub; `dry_run=true` prepara una vista previa. La publicación exige el cuórum de fuentes. No se debe activar este flujo para comprobar la edición de Sites.

El registro persistente por CVE del pipeline Python conserva observaciones y transiciones relevantes sin presentar como novedades diarias los CVE que no cambian. Las evidencias desconocidas se mantienen como desconocidas y el fallo de una fuente opcional no borra evidencia previa confirmada. Consulta [estado y fiabilidad CTI](docs/cti-reliability.es.md) para conocer los límites y la metodología.

## Límites y seguridad

GHSA y el SLO histórico Python no forman parte del alcance de cierre nativo actual. Las observaciones longitudinales de Python, muestras archivadas nativas y registros completos recibidos de nuevas ediciones son estratos de evidencia distintos.

CyberDailyLog mantiene separados los datos estructurados, el contexto de analistas y la conversación comunitaria. No ejecuta exploits, descarga malware, elude controles de acceso ni imprime credenciales.

[Metodología CTI](docs/cti-reliability.es.md) · [Metodología de puntuación](docs/scoring-methodology.es.md) · [Privacidad y derechos](docs/privacy-and-copyright.es.md) · [Contribuir](CONTRIBUTING.es.md).

## Proyectos de aprendizaje relacionados

Estos proyectos cumplen funciones distintas; CyberDailyLog no los escanea ni monitoriza directamente.

- [Windows Personal Security](https://github.com/JimBLogic/windows-personal-security) — comprobaciones cotidianas de seguridad del dispositivo.
- [Defensive Homelab Blue Team](https://github.com/JimBLogic/defensive-homelab-blue-team) — monitorización local y práctica de respuesta, con pruebas operativas pendientes.
- [Portfolio de JimBLogic](https://jimblogic.github.io/) — proyectos y evidencias en un contexto profesional.

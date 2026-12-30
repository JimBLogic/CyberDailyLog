# Privacidad, derechos de autor y atribución de fuentes

[Español](privacy-and-copyright.es.md) · [English](privacy-and-copyright.md) · [Inicio](../README.es.md)

Revisión: 30 de diciembre de 2026. CyberDailyLog es un proyecto independiente de investigación de inteligencia defensiva. Esta página documenta atribuciones y límites de reutilización por fuente; no constituye una autorización jurídica de todo el material del archivo histórico ni un permiso para ampliar su redistribución.

## Privacidad

El [aviso de privacidad y almacenamiento local de la web](https://cyberdailylog.jimblogic.chatgpt.site/privacidad) distingue las preferencias de la aplicación del tratamiento realizado por el proveedor de alojamiento. Este documento trata los derechos sobre contenidos, no el tratamiento de datos de visitantes.

## Fuentes primarias y condiciones

| Fuente | Alcance y atribución | Condiciones / documentación primaria |
| --- | --- | --- |
| Catálogo Known Exploited Vulnerabilities (KEV) de CISA | Edición nativa e histórico Python: entradas del catálogo, explotación conocida y campos aplicables del catálogo. Atribuir a CISA y conservar el enlace original. | [Catálogo oficial](https://www.cisa.gov/known-exploited-vulnerabilities-catalog) · [Licencia del repositorio espejo oficial de CISA (CC0)](https://github.com/cisagov/kev-data/blob/develop/LICENSE). No concede derechos sobre el material de terceros enlazado desde el catálogo. |
| National Vulnerability Database (NVD) de NIST | Edición nativa e histórico Python: registros CVE, severidad y fechas de publicación/modificación. Algunos registros incorporan información de otros editores. | [NVD](https://nvd.nist.gov/) · [Condiciones de la API](https://nvd.nist.gov/developers/terms-of-use) · [Aviso legal](https://nvd.nist.gov/general/legal-disclaimer). NIST publica sus propias publicaciones en el dominio público; no extiendas esa afirmación al material de terceros. |
| Common Vulnerability Scoring System (CVSS) de FIRST | Severidad aportada por NVD o fuentes de avisos; identificar el estándar por separado de la clasificación del proyecto. | [Estándar CVSS de FIRST](https://www.first.org/cvss/). La prioridad de CyberDailyLog es una puntuación editorial, no una puntuación CVSS o una evaluación de riesgo. |
| Exploit Prediction Scoring System (EPSS) de FIRST | Ambas vías: puntuaciones disponibles, percentiles y fechas. Atribuir al grupo de interés especial EPSS de FIRST y a Empirical Security, que genera las puntuaciones. | [Guía de datos EPSS de FIRST](https://www.first.org/epss/data) · [Condiciones de FIRST](https://www.first.org/about/policies/terms) · [Repositorio oficial de puntuaciones históricas](https://github.com/empiricalsec/epss_scores). Las puntuaciones se publican gratuitamente; no se ha verificado una licencia abierta general de los contenidos. No debe inferirse el derecho a redistribuir copias masivas ni los datos de entrenamiento subyacentes. |
| GitHub Advisory Database (GHSA) | Solo vía histórica Python; no forma parte del cálculo nativo actual de Sites. Atribuir a la base y enlazar los avisos individuales cuando proceda. La selección normalizada y la puntuación son modificaciones de CyberDailyLog. | [Base oficial](https://github.com/github/advisory-database) · [Licencia de la base](https://github.com/github/advisory-database/blob/main/LICENSE.md) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). El resto del material enlazado conserva sus condiciones aplicables. |

NVD solicita mostrar de forma destacada este aviso:

> This product uses the NVD API but is not endorsed or certified by the NVD.

Traducción: este producto utiliza la API de NVD, pero no cuenta con su aval ni certificación.

El nombre de una fuente no implica afiliación, colaboración ni aval. Consulta el [catálogo de fuentes (EN)](SOURCE_CATALOG.md), el [alcance nativo (EN)](../dashboard/docs/SITES_NATIVE.md) y la [metodología de puntuación (EN)](scoring-methodology.md) para los límites de recogida e interpretación.

## Material editorial y comunitario

El panel en directo separa el contexto de analistas de [SANS Internet Storm Center](https://isc.sans.edu/) y las señales comunitarias de [Hacker News](https://news.ycombinator.com/) de la evidencia puntuada. El flujo histórico también incluía [Krebs on Security](https://krebsonsecurity.com/) y otros canales con condiciones propias. Conserva el editor y los enlaces originales, identifica los extractos editoriales y no asumas que el acceso público concede derechos de reutilización o licencia sobre artículos completos, ilustraciones o publicaciones de la comunidad. La [documentación de la API de Hacker News](https://github.com/HackerNews/API) y las [condiciones de Y Combinator](https://www.ycombinator.com/legal/) son distintas de las del material de terceros enlazado. Consulta el [catálogo (EN)](SOURCE_CATALOG.md) para la atribución existente de CERT-EU y la distinción entre fuentes habilitadas y recursos de lectura.

No amplíes la republicación de fragmentos, datos en bruto, adjuntos ni logotipos sin revisar los derechos de cada fuente. La atribución no sustituye al permiso cuando este sea necesario.

## Software, imágenes y marcas

- La [licencia MIT](../LICENSE) del repositorio se aplica al software y la documentación originales del proyecto según sus condiciones; no cambia la licencia de los datos de origen, los medios de terceros ni las marcas.
- Los [avisos de terceros (EN/ES)](third-party-notices.md) identifican tres gráficos de plantilla Next.js conservados y reproducen su aviso MIT aplicable.
- El [registro de publicación de interfaz (EN)](../dashboard/docs/UI_RELEASE.md) describe las diez ilustraciones editoriales locales en `dashboard/public/illustrations/` como arte original generado. No se inspeccionó independientemente el paquete de diseño separado en esta revisión; conserva el registro de generación y procedencia y no atribuyas derechos exclusivos que el registro no acredite.
- La [inspiración arquitectónica](../dashboard/INSPIRATION.md) atribuye a World Monitor y recoge la afirmación del proyecto de que no incorporó su código, activos ni API alojada. Esta revisión no realizó una auditoría exhaustiva de similitud de código.
- Utiliza los nombres de proveedores y tecnologías de forma descriptiva. Las licencias de datos o software no conceden derechos sobre logotipos y marcas de terceros; la [política del logotipo de GitHub](https://docs.github.com/es/site-policy/other-site-policies/github-logo-policy) y las [políticas de FIRST](https://www.first.org/about/policies/) se aplican a sus respectivas marcas.

Ninguna fuente ni editor avala el proyecto. Verifica los registros individuales con el editor original antes de tomar decisiones operativas.

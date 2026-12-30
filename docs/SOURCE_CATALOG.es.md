# Catálogo de fuentes y reutilización responsable

[English](SOURCE_CATALOG.md)

> Este catálogo de octubre recoge el flujo de trabajo original en Python y las posibles fuentes futuras. El alcance actual de la edición en directo, nativa de Sites, comprende CISA KEV, NVD con paginación, FIRST EPSS, SANS ISC y Hacker News; las demás líneas históricas no se presentan como fuentes recopiladas. Consulta el [alcance de las fuentes nativas](../dashboard/docs/SITES_NATIVE.md).

Fecha de revisión: 26 de octubre de 2026. Este catálogo distingue los conectores activos de los recursos de consulta y las fuentes candidatas. El acceso público o una finalidad educativa no conceden por sí solos derechos de redistribución. No se implica afiliación ni respaldo alguno.

## Incorporaciones opcionales en este cambio

| Editor | Fuente RSS | Qué conserva CyberDailyLog |
| --- | --- | --- |
| CERT-EU | [Avisos de seguridad](https://cert.europa.eu/publications/security-advisories-rss) | Título, editor/autor, fecha y hora del RSS, enlace original y enlaces de atribución |
| CERT-EU | [Orientaciones de seguridad](https://cert.europa.eu/publications/security-guidance-rss) | Los mismos metadatos, para el aprendizaje defensivo |

El [aviso legal](https://cert.europa.eu/legal-notice) del editor establece la licencia CC BY 4.0, salvo indicación contraria, con atribución e identificación de los cambios.
El conector omite deliberadamente descripciones, resúmenes, el cuerpo de los artículos, imágenes, archivos adjuntos y logotipos. Su configuración registra el aviso legal y la [licencia](https://creativecommons.org/licenses/by/4.0/); estos enlaces se conservan en las referencias de cada elemento. Los títulos mostrados se atribuyen a CERT-EU y enlazan con el original. Ningún texto del editor se presenta como si fuera una explicación de CyberDailyLog.

Estas son **fuentes opcionales de contexto y referencia**, que utilizan la línea existente de contexto de analistas. Los titulares RSS no permiten establecer las versiones afectadas, el CVSS, la explotación activa ni la exposición confirmada de activos. No se infieren estos campos ni se incorporan al registro de CVE. Para conocer las medidas de mitigación, consulta el original y sus referencias a los fabricantes.
No se afirma que la fecha y hora del RSS sean las de la divulgación original del CVE.
Los espacios literales en las URL antiguas de artículos se codifican mediante porcentajes antes de la validación estricta del origen HTTPS; se siguen rechazando otros caracteres de control y los enlaces ajenos al origen.

Cada RSS se consulta una vez por cada recopilación existente, mediante el cliente HTTPS habitual, identificado y con límites establecidos. No se introduce ningún nuevo programador de tareas, rastreador de artículos, credencial ni consulta privada. Los enlaces a artículos se restringen a HTTPS en cert.europa.eu.
Cada RSS conservó diez entradas durante las comprobaciones. Se trata de una ventana de referencias recientes, no de un archivo completo ni de una garantía de entrega de cada aviso.
Las orientaciones de seguridad pueden publicarse legítimamente con poca frecuencia; la salud del transporte se mide por separado de la existencia de un nuevo artículo en la ventana de hoy.

El informe JSON existente expone todos los elementos de contexto conservados; el panel actual muestra hasta cuatro informes de analistas y el resumen en Markdown selecciona uno.
Estos límites editoriales no suponen afirmar que no existan otras entradas de la fuente.

## Directorio de recursos de aprendizaje y verificación accesibles

Los enlaces siguientes son **recursos de consulta o fuentes candidatas, no conectores recién activados**. Las descripciones siguientes se han redactado para este proyecto.

| Recurso | Uso | Decisión de integración |
| --- | --- | --- |
| [Avisos de INCIBE-CERT](https://www.incibe.es/incibe-cert/alerta-temprana/avisos) | Avisos en español y referencias de remediación | Solo enlace; su [aviso legal](https://www.incibe.es/incibe/aviso-legal) restringe la distribución; no se ha habilitado la redistribución de texto |
| [Boletines de seguridad de AWS](https://aws.amazon.com/security/security-bulletins/) | Comunicados del proveedor y actuación específica para cada servicio | No activado: el RSS probado devolvió cero entradas. Las [condiciones del sitio](https://aws.amazon.com/terms/) y los permisos específicos del RSS deben conciliarse antes de la redistribución |
| [Avisos de seguridad de Ubuntu](https://ubuntu.com/security/notices) | Correcciones de paquetes e información sobre versiones con soporte | RSS analizado correctamente; mantener como recurso de consulta hasta establecer las condiciones de reutilización específicas del RSS. No se presupone que las licencias generales del software o la documentación cubran todos los RSS |
| [OSV API](https://google.github.io/osv.dev/api/) | Futura correlación de paquetes, versiones y commits | Candidato; validar nombres de ecosistemas, correspondencia de versiones, paginación y licencias de datos de cada fuente antes de activarlo |
| [CVEProject/cvelistV5](https://github.com/CVEProject/cvelistV5) | Registros JSON originales de CVE | Candidato; sin copia espejo completa automática ni puntuación adicional por evidencias duplicadas de fuentes derivadas |
| [CISA Vulnrichment](https://github.com/cisagov/vulnrichment) | SSVC y enriquecimiento estructurado | Candidato; conservar la procedencia de cada campo y distinguir una evaluación de la explotación observada |
| [CIRCL Vulnerability-Lookup](https://www.vulnerability-lookup.org/documentation/) | Correlación y consulta alternativa | Candidato; utilizar la vía de sincronización documentada de la API para la ingesta completa, no una ventana RSS breve |
| [Microsoft MSRC API](https://github.com/microsoft/MSRC-Microsoft-Security-Updates-API) | Detalles de productos y actualizaciones de seguridad de Microsoft | Candidato; validar el contrato de la API y las condiciones de redistribución |
| [Datos de seguridad de Red Hat](https://access.redhat.com/security/data) | Estado de productos y correcciones en CSAF/VEX | Candidato; requiere un analizador independiente; la fuente OVAL existente permanece desactivada |
| [Openwall oss-security](https://www.openwall.com/lists/oss-security/) | Divulgaciones de los responsables de mantenimiento y debate técnico | Descubrimiento y referencia; conservar el autor y el aviso original al verificar las afirmaciones |
| [The DFIR Report](https://thedfirreport.com/) | Cronologías de incidentes y aprendizaje sobre detección | Recurso de consulta; sin copia de texto íntegro ni incorporación de un rastreador |
| [Cisco Talos](https://blog.talosintelligence.com/) | Investigación de amenazas y contexto de detección | Recurso de consulta; sin copia ni activación de un nuevo RSS |
| [Unit 42](https://unit42.paloaltonetworks.com/) | Investigación de campañas e incidentes | Recurso de consulta; sin copia ni activación de un nuevo RSS |

Krebs, SANS ISC, Hacker News y las publicaciones defensivas ya existentes se conservan sin ampliar sus permisos de reproducción de extractos. Este cambio no supone una autorización legal general de todas las fuentes históricas.
Los foros aportan señales para descubrir información; consulta la investigación original o el comunicado del fabricante antes de aceptar una afirmación. Un exploit público o una publicación popular no son prueba de explotación real.

## Evidencia de fiabilidad y despliegue

- Base: `0e1732a8e8c96ae9eafa02e202b85462fcf60029`.
- Comprobaciones directas de solo lectura con el recopilador real: 10/10 avisos aceptados.
  La fuente de orientaciones rechazó inicialmente una URL antigua que contenía espacios; esa incompatibilidad observada se corrige codificando los espacios mediante porcentajes, con una prueba de regresión.
  Los datos de prueba son sintéticos, no artículos copiados. De una comprobación satisfactoria no se infiere que el archivo esté completo ni que el proveedor vaya a estar disponible en el futuro.
- Los nuevos casos de regresión comprueban que no se copia el cuerpo del artículo, los enlaces de atribución, que no se infiere el estado de los CVE, la conversión CET/CEST, el rechazo de orígenes no seguros, el rechazo de DTD/entidades, las respuestas vacías, HTML o con errores, y la publicación satisfactoria de las fuentes principales durante las interrupciones del RSS.
- Los recopiladores obligatorios CISA KEV/NVD/GHSA, el cuórum, el SLO de cierres completos, el flujo de publicación, los informes históricos y el registro persistente permanecen sin cambios.
- El código fuente del frontend no tiene cambios; Sites permanece en la versión 27. GitHub versiona por separado este cambio del flujo de trabajo/configuración. Los nuevos datos circularán a través de los contratos de informe/API existentes tras una fusión autorizada y una recopilación posterior.

Mantén cada nuevo conector como opcional hasta haber observado su comportamiento real en producción. No contabilices las pruebas locales como una medición de disponibilidad del proveedor ni como una publicación programada satisfactoria. Guard permanece en pausa.

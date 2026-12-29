# CyberDailyLog

[Español](README.es.md) · [English](README.md) · [Portfolio de JimBLogic](https://jimblogic.github.io/)

**Investigación de inteligencia defensiva · triaje CVE · evidencia reproducible**

CyberDailyLog permite priorizar avisos públicos de vulnerabilidades, consultar la procedencia de los datos y comprobar la fiabilidad de los cierres diarios. No es un SIEM, un escáner de equipos ni una plataforma de explotación.

## Empieza aquí

| Quiero… | Dónde empezar |
| --- | --- |
| Revisar la evidencia de hoy | [Panel en directo](https://cyberdailylog.jimblogic.chatgpt.site/) |
| Comprobar el cierre diario | [Salud de las fuentes](https://cyberdailylog.jimblogic.chatgpt.site/api/health) · [Fiabilidad de 28 días](https://cyberdailylog.jimblogic.chatgpt.site/api/reliability) |
| Entender la arquitectura | [Panel y arquitectura (EN)](docs/DASHBOARD.md) · [Contrato nativo](dashboard/README.md) |
| Reproducir el histórico Python | [Datos archivados (EN)](README.md#use-the-archived-python-data) · [Pruebas offline (EN)](README.md#run-locally) |
| Consultar metodología y límites | [Contrato longitudinal (EN)](dashboard/docs/NATIVE_LONGITUDINAL.md) · [Catálogo de fuentes (EN)](docs/SOURCE_CATALOG.md) |
| Contribuir | [Guía de contribución (EN)](CONTRIBUTING.md) |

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

## Qué puedes comprobar en directo

- [Datos del panel](https://cyberdailylog.jimblogic.chatgpt.site/api/dashboard)
- [Consulta longitudinal de solo lectura](https://cyberdailylog.jimblogic.chatgpt.site/api/longitudinal)
- [Fiabilidad de los archivos](https://cyberdailylog.jimblogic.chatgpt.site/api/reliability)
- [Contrato de operación nativo](dashboard/README.md)

Las lecturas de estos resultados no lanzan una nueva recogida. No uses el endpoint de inteligencia como comprobación de salud: puede recopilar y persistir datos.

## Informe histórico y reproducción

El [informe Python de última publicación del repositorio](README.md#latest-automated-brief) es **histórico**, no la edición actual de Sites. Conservamos su bloque generado sin traducir ni reescribir para evitar alterar la evidencia.

[Informe humano](reports/latest.md) · [JSON completo](reports/latest.json) · [Estado de fuentes](reports/source-health.json) · [Histórico completo](reports/archive/) · [Guía de integración (EN)](docs/INTEGRATION.md).

Para reproducir el pipeline Python localmente, utiliza las instrucciones y fixtures offline de la [guía principal (EN)](README.md#run-locally). El modo offline no necesita claves. Para el panel local, utiliza los requisitos y comandos de [dashboard/README.md](dashboard/README.md) y conserva la paridad de archivos con Sites.

## Límites y seguridad

GHSA y el SLO histórico Python no forman parte del alcance de cierre nativo actual. Las observaciones longitudinales de Python, muestras archivadas nativas y registros completos recibidos de nuevas ediciones son estratos de evidencia distintos.

CyberDailyLog mantiene separados los datos estructurados, el contexto de analistas y la conversación comunitaria. No ejecuta exploits, descarga malware, elude controles de acceso ni imprime credenciales.

[Metodología CTI (EN)](docs/cti-reliability.md) · [Metodología de puntuación (EN)](docs/scoring-methodology.md) · [Privacidad y derechos (EN)](docs/privacy-and-copyright.md) · [Contribuir (EN)](CONTRIBUTING.md).

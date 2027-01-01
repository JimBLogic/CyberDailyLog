# Panel de control full-stack

[English](DASHBOARD.md) · [Candidata de integridad de evidencia CTI](../dashboard/docs/CTI_RELEASE_INTEGRITY.es.md)

**[Abrir el panel de CyberDailyLog en directo](https://cyberdailylog.jimblogic.chatgpt.site/)** · [Contrato operativo nativo](../dashboard/docs/SITES_NATIVE.md) · [Evidencia de publicación UX v72](sites-release-2026-12-30-v72.es.md) · [Verificación de la migración v65 (EN)](sites-release-2026-12-28-v65.md)

CyberDailyLog dispone de dos vías independientes y reproducibles. El panel público actual se ejecuta en Sites y recopila directamente información de fuentes oficiales. El generador original de Python y sus archivos históricos de GitHub siguen disponibles como una implementación separada que solo se ejecuta bajo demanda. Sus contratos de cobertura de fuentes, puntuación y plazos son distintos.

## Arquitectura nativa

```mermaid
flowchart LR
  task["Tarea diaria de Sites · 05:00 Madrid"] --> collect["Recopilador nativo controlado"]
  feeds["NVD + CISA KEV<br/>EPSS / SANS / HN"] --> collect
  collect --> stored["Último estado en R2 +<br/>archivos diarios inmutables"]
  stored --> read["Rutas del Worker de solo lectura"]
  read --> ui["Panel bilingüe<br/>triaje / histórico / fiabilidad"]
  read --> export["Exportaciones JSON / CSV"]
  py["Proceso original de Python<br/>ejecución manual / datos de prueba sin conexión"] --> gh["Informes históricos de GitHub"]
  gh -. "solo compatibilidad con el sistema anterior" .-> ui
```

El punto de control de recuperación del programador de tareas es a las 06:00, hora de Madrid. Solo un archivo verificado con el núcleo NVD/CISA completo demuestra un cierre diario. Una petición HTTP observada por sí sola no demuestra que se haya ejecutado el disparador automático. El panel lee los datos conservados sin iniciar una recopilación de los proveedores.

- **Cobertura de fuentes:** ventana de publicación de NVD de 48 horas y catálogo CISA KEV; muestra limitada a 160 candidatos. La probabilidad de EPSS aporta contexto adicional, no constituye evidencia de explotación. SANS y Hacker News aportan contexto.
- **Fiabilidad:** archivos por fecha, calendario de 28 días, plazo estricto de 05:00–06:00 y distinción de la evidencia ausente. El botón de comprobación manual de horarios solo lee archivos almacenados.
- **Comparación:** dos muestras diarias verificadas muestran entradas, salidas, elementos que permanecen y cambios; no se trata de un registro completo del estado de los CVE.
- **Límites:** GHSA, el modelo original de puntuación y CTI de Python, y el SLO de GitHub no forman parte del núcleo nativo actual.

## Rutas públicas de solo lectura

| Ruta | Finalidad |
| --- | --- |
| [`/api/health`](https://cyberdailylog.jimblogic.chatgpt.site/api/health) | Cierre diario verificado de hoy y salud de las fuentes |
| [`/api/dashboard`](https://cyberdailylog.jimblogic.chatgpt.site/api/dashboard) | Último informe guardado y proyección del histórico |
| `/api/daily?date=YYYY-MM-DD` | Archivo verificado individualmente; 404 si no está disponible o no es válido |
| [`/api/reliability`](https://cyberdailylog.jimblogic.chatgpt.site/api/reliability) | Lectura explícita y acotada de la evidencia de plazos de 28 días |
| `/api/export?format=json` / `csv` | Exportación de datos públicos guardados |

El contrato existente de `/api/intelligence` se utiliza en la integración de recopilación programada; no es el punto de acceso recomendado para consumir datos. Las visitas ordinarias y las exportaciones no consultan a proveedores de origen.

## Reproducir el panel

```bash
cd dashboard
npm ci
npm test
npm run typecheck
npm run lint
```

Consulta el [README del panel](../dashboard/README.md) para conocer los requisitos de Node y la configuración local. La [portabilidad del despliegue](../dashboard/docs/SELF_HOSTING.md) explica por qué la persistencia nativa necesita una vinculación R2 compatible. Las pruebas locales de Miniflare utilizan datos de prueba aislados, no una recopilación en directo de terceros. La correspondencia entre el Site publicado y su espejo de código fuente en GitHub se comprueba mediante los hashes de los archivos; esto no implica un despliegue en GitHub Pages.

## Proceso original de Python

La [guía operativa](operations.md), los [contratos de integración](INTEGRATION.md) y el [registro CTI](cti-reliability.es.md) existentes describen el proceso independiente y las fuentes de datos archivadas en GitHub. Siguen siendo útiles para la reproducibilidad y la investigación histórica; no constituyen una afirmación de que el Site nativo en directo disponga de toda la funcionalidad de seguimiento de estados del CTI de Python.

La privacidad sigue siendo explícita: [página pública de privacidad](https://cyberdailylog.jimblogic.chatgpt.site/privacidad). Los trabajos de fiabilidad no introdujeron seguimiento a nivel de aplicación, inventario de visitantes ni recopilación de datos privados.

## Regresión de la migración corregida

El 2026-11-06, la migración al recopilador independiente hizo que Metodología e Ingeniería mostrasen el mismo componente. La v63 restablece una guía bilingüe específica de puntuación nativa y modifica el gráfico nativo para priorizar el recuento por encima del umbral; el límite de 160 candidatos sigue visible como contexto de la muestra, no como recuento global. La puntuación histórica de CTI, GHSA y el histórico de publicación nativo se mantienen separados.

## Comparación y verificación nativas

El Worker proyecta los dos archivos fechados y verificados sobre la intersección de los identificadores CVE normalizados. La matriz opcional comparison.changes conserva los valores anteriores y posteriores. El cliente presenta los cambios por separado de las entradas y salidas de la muestra y limita los enlaces a las ediciones correspondientes. No se necesita una segunda recopilación, un cambio del esquema persistente ni una conversión de puntuaciones entre modelos.

1. Instala el paquete de Python y los requisitos de desarrollo. Ejecuta pytest, Ruff y mypy.
2. En dashboard ejecuta npm ci, npm test, npm run typecheck, npm run lint y npm run validate:artifact. Ejecuta npm run verify:mirror -- /absolute/path/to/Sites/checkout sobre la versión exacta.
3. Captura las respuestas de solo lectura utilizando las rutas que figuran al principio del [verificador sin conexión](../qa/verify_native.py). Ejecuta python qa/verify_native.py YYYY-MM-DD --evidence /path/to/capture --require-changes.
4. Comprueba la correspondencia de los identificadores de ejecución y publicación en el despliegue. Verifica las 28 lecturas por fecha aplicando la política original de cada archivo. Examina el historial de tareas por separado para atribuir las ejecuciones programadas.

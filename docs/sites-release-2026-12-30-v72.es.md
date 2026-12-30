# CyberDailyLog v72 · Evidencia de publicación: lectura simple primero

[English](sites-release-2026-12-30-v72.md) · [Panel público](https://cyberdailylog.jimblogic.chatgpt.site/) · [PR #100](https://github.com/JimBLogic/CyberDailyLog/pull/100)

**Publicada:** Sites v72 y rama `main` de GitHub en [`e9850a3`](https://github.com/JimBLogic/CyberDailyLog/commit/e9850a3124313bd95de18b0390b9339ce8c3a457). Esta versión reorganiza la presentación; no modifica la recogida, puntuación ni conservación de las evidencias de vulnerabilidades.

## Qué ve la persona visitante

- **Lectura simple por defecto:** fecha de recopilación, confirmación del archivo y salud de las fuentes por separado, junto a las colas de prioridades y los cambios entre selecciones archivadas verificadas. La evidencia ausente es desconocida; salir de una muestra no equivale a remediación.
- **Avanzado a petición:** abre «Avanzado · gráficos, histórico y mediciones» para consultar los detalles técnicos o accede a Fuentes y cobertura, Metodología o Histórico y proyecto. Cada expediente enlaza a sus evidencias y permite acceder a su historial diferenciado de observaciones cuando está disponible.
- Los README inglés y español ofrecen ahora una ruta de lectura de un minuto, diagramas conceptuales adaptables y enlaces al [estándar de diseño y validación UX](https://github.com/JimBLogic/CyberDailyLog/blob/e9850a3124313bd95de18b0390b9339ce8c3a457/docs/UX_STANDARD.es.md).

## Qué se ha verificado

| Comprobación | Resultado |
| --- | --- |
| Validación local del panel | 211 pruebas superadas |
| [CI previa al merge #315](https://github.com/JimBLogic/CyberDailyLog/actions/runs/52767193215) | 4 trabajos correctos |
| Espejo de fuentes de Sites | 145/145 archivos compartidos coincidentes |
| Rutas protegidas e informes históricos | 427 rutas intactas, incluidos 336 informes |
| Navegador público | EN/ES, temas, panel avanzado, navegación por colas y detalles de avisos comprobados |
| Consultas públicas de solo lectura | Cuatro endpoints en cada uno de dos dominios; estructuras comparadas equivalentes antes y después del despliegue |

La instantánea observada conserva 160 elementos seleccionados, 26 entradas de histórico, 24 cierres verificados de 28 días, un recuento longitudinal de 6.123 y ningún registro auxiliar (sidecar) inválido. Estas cifras corresponden al momento de verificación, no son una lectura permanentemente actualizada ni el catálogo completo de vulnerabilidades.

## Comprobaciones de publicación completadas

[CI posterior a la fusión #316](https://github.com/JimBLogic/CyberDailyLog/actions/runs/52768293269): **4/4 trabajos superados**. [Pruebas Chromium del Site publicado](https://github.com/JimBLogic/CyberDailyLog/actions/runs/52768293153): **20/20 recorridos superados** (12 existentes y 8 de lectura simple; 360, 390, 768 y 1440 píxeles CSS en ambos temas e idiomas para la nueva matriz). El flujo conservó las capturas e informes. La comprobación manual de escritorio incluyó Atrás/Adelante, las tres rutas de profundización y la devolución del foco al cerrar el expediente. El contraste mínimo de las parejas muestreadas de texto/control sobre fondo opaco de la portada fue 4,89:1 en claro y 7,52:1 en oscuro; es una comprobación limitada de colores calculados, no una auditoría de accesibilidad.

## Conservación de datos y tamaño

Las compilaciones v71 y v72 con el mismo archivo de dependencias fijadas generaron 11 archivos JS/CSS de cliente: **630.633 → 646.406 bytes** (+2,50 %), o **183.193 → 186.640 bytes** (+1,88 %) usando `gzip.compress(..., compresslevel=9, mtime=0)` de Python por separado para cada archivo. Mide los archivos generados en conjunto, no la descarga particular de cada visitante ni el tiempo de carga.

La comparación de API anterior/posterior empleó dos alias públicos, cuatro rutas documentadas de solo lectura y la misma generación. Solo se excluyó la marca temporal `checkedAt` de nivel superior en salud y fiabilidad; todos los demás valores JSON normalizados fueron idénticos. Las respuestas brutas del panel y el registro longitudinal también coincidieron byte por byte. Los SHA-256 canónicos fueron:

| Ruta | SHA-256 del JSON canónico |
| --- | --- |
| dashboard | `00edf2281ab94072edbad8118a17962e74a60ffaaad2aa0bebd27bb4462646ac` |
| health | `bedebfb210843a038644376f269316f5924894b25ecd15b21d7953f9d7a0c7c9` |
| reliability | `06c64eacb1afcef1f46e026e4a9ad0c82b93c55a932b06084a9deb443cf47328` |
| longitudinal | `4c4dde39e4712d40da01782b04a77b7d923009fb370256a431a963acd99ec92c` |

JSON canónico: UTF-8, claves ordenadas, separadores compactos y rechazo de números no finitos. Consulta el [verificador v72](../qa/verify_ui_release.py) para la comparación sin conexión, de solo lectura, y su autoprueba de diferencias.

### Reproducir la comprobación en una futura publicación de interfaz

Necesita Python 3.12 o posterior (comprueba `python3 --version`, o `py -3.12 --version` en Windows). Ejecuta desde la raíz del repositorio. Sustituye `python3` por `py -3.12` en Windows y utiliza siempre un directorio de evidencias nuevo fuera de Git. El capturador realiza ocho capturas lógicas GET por fase y restringe las redirecciones a la misma ruta en los dos alias públicos documentados; ni actualiza el informe ni consulta a los proveedores de datos.

```bash
# Antes del despliegue de interfaz autorizado
python3 qa/capture_ui_release.py --phase before --evidence ../cdl-ui-evidence
python3 qa/verify_ui_release.py --baseline-only --self-test --evidence ../cdl-ui-evidence
# Después del despliegue
python3 qa/capture_ui_release.py --phase after --evidence ../cdl-ui-evidence
python3 qa/verify_ui_release.py --self-test --evidence ../cdl-ui-evidence
```

El código de salida 0 confirma evidencias idénticas de la misma generación (solo la referencia inicial no demuestra el despliegue); 1 indica evidencias no válidas o diferentes; 2 exige investigar una generación concurrente. Si una captura se interrumpe, conserva su directorio parcial; no sobrescribas ni fuerces la recopilación. No publiques las respuestas brutas en Git. La comparación corresponde al contrato nativo v72; revisa sus comprobaciones de esquema deliberadamente si cambian otros componentes aparte de la interfaz. El capturador y el verificador incorporados después superaron 13 comprobaciones sintéticas de regresión sin conexión y reprodujeron la misma generación pública en una consulta posterior.

## Controles de ingeniería pendientes

Las pruebas en iOS/Android físicos, con tecnologías de asistencia y los tiempos de carga reales quedan fuera de esta comprobación. Observar el siguiente cierre natural, mantener los accesos directos y la identificación del idioma original de las fuentes, y traducir progresivamente el material técnico restante en inglés. La documentación prioriza el inglés y la web tiene un selector de idioma (la primera visita muestra español); las URL compartibles por idioma son una futura mejora. La [nota histórica de interfaz (EN)](../dashboard/docs/UI_RELEASE.md) describe la edición anterior de 80 elementos, no la selección nativa actual de 160. No se forzó ninguna recopilación para probar la presentación.

# Emulación móvil y navegación bilingüe

[English](README.md)

## 1. Comprobación de la web publicada

Comprueba Node y npm e instala las dependencias fijadas:

```bash
node --version
npm --version
npm ci --ignore-scripts
npx --no-install playwright install --with-deps chromium
npm test
```

Ejecuta estos comandos desde `qa/mobile`, en Linux o WSL2 configurado. El flujo existente de GitHub ejecuta 12 recorridos Chromium: 360/390/412 píxeles, vertical/horizontal y tema claro/oscuro. Comprueba navegación táctil, búsquedas, detalle de avisos, intentos diarios y su identificador de publicación frente a la respuesta guardada de `/api/dashboard`, la anchura, las imágenes y errores de aplicación. Registra la primera navegación y la carga de CSS/JS del sitio. No recarga una página fallida para convertirla en correcta.

La web publicada no es necesariamente la candidata de un PR. Registra la revisión o versión desplegada, URL, momento y resultado. Un cambio concurrente de edición debe investigarse. No se pulsa actualizar ni se recopilan fuentes; no se modifican datos ni despliegues.

## 2. Lectura simple y avanzada (comprobación opcional)

```bash
npx --no-install playwright test --config playwright.simple-first.config.mjs
```

Ocho recorridos: 360/390/768/1440, ambos temas, movimiento reducido, EN/ES, teclado y emulación táctil hasta 768. Verifica la vista inicial simple, detalles avanzados, botones y enlaces de al menos 44 píxeles CSS, estado de los datos, cierre, comparación, leyenda, anchura, navegación, foco y lista de seguimiento local reversible. Contrasta las filas de la selección con la API guardada de solo lectura y acepta una selección realmente vacía o no disponible. El flujo se activa de forma explícita con su entrada `simple_first` o su marcador de publicación. Para una vista local aislada ya configurada: `CDL_QA_LOCAL=1` antes del mismo comando.

## 3. Regresión de idioma y navegación en una candidata aislada

Desde la raíz del repositorio, con Node >= 22.19, npm, Bash y curl:

```bash
node --version
npm --version
curl --version
(cd dashboard && npm ci && npm run build)
(cd qa/mobile && npm ci --ignore-scripts && npx --no-install playwright install --with-deps chromium)
bash qa/mobile/run-local-locale-qa.sh
```

Si Chromium ya está instalado para esta versión fijada de Playwright, omite ese paso. En Windows utiliza una distribución WSL2 configurada; no se ha verificado el arranque y cierre nativo Windows del servidor de prueba.

La matriz ejecuta 32 recorridos (320/360/768/1440 × claro/oscuro × cuatro escenarios): inglés inicial, prioridad de idioma explícito, idioma guardado, parámetros duplicados o inválidos, fragmentos, Atrás/Adelante, título localizado, enlaces reales y apertura con Control en escritorio, enlace copiado en otro contexto, encabezado simple localizado, teclado, salto al contenido, almacenamiento bloqueado, restablecimiento de preferencias, privacidad y ajuste de página. Cuando la muestra ficticia incluye GitHub Advisories fuera del alcance se contrasta su etiqueta en ambos idiomas; se registra si se comprobó esta rama. El flujo Mobile QA existente añade una tarea aislada para cambios correspondientes o activación manual, sin añadir automatizaciones programadas.

El servidor escucha exclusivamente en `127.0.0.1:4173` y usa el Worker compilado y sus recursos estáticos, dos ediciones ficticias y un registro en un almacenamiento Miniflare R2 desechable. La ruta de recopilación y todas las llamadas externas están bloqueadas. El navegador aplica una segunda restricción a solicitudes locales de solo lectura. El script comprueba antes y después los tres objetos y que no hubo intentos de conexión externa; detiene el servidor al terminar, incluso si hay un fallo. Nunca utiliza credenciales ni datos de producción.

Puedes limitar una comprobación de desarrollo con `bash qa/mobile/run-local-locale-qa.sh --project=locale-navigation-360-light`. Por defecto ejecuta todos los perfiles.

## Evidencia y límites

Los resultados y trazas se guardan en `test-results/` y `playwright-report/` con subdirectorios separados para las matrices opcionales. No publiques registros que contengan información privada. Conserva los fallos para diagnóstico. Emulación de navegador no equivale a dispositivos físicos, Safari/iOS, certificación WCAG, medidas de INP/LCP o prueba del rendimiento en hardware lento. La validación aislada tampoco demuestra la salud de datos de producción.

## Recuperación de módulo solo local (fixture sintético)

```bash
CDL_LOCAL_QA_MATRIX=module-recovery bash qa/mobile/run-local-locale-qa.sh
```

Esta matriz independiente ejecuta ocho recorridos (320 y 1440 píxeles CSS × claro/oscuro × EN/ES). Una página funcional del fixture carga primero un módulo real `/assets/dashboard-<hash>.js` del candidato compilado. En un contexto nuevo del navegador se bloquea deliberadamente solo esa URL exacta; no se modifica el archivo, los objetos R2 sintéticos ni ninguna respuesta de producción. Se comprueba el aviso de recuperación manual en cada idioma, el control visible de 44 píxeles CSS, la conservación del tema y URL completa, la ausencia de recarga durante una observación acotada de tres segundos y la ausencia de nuevas claves de almacenamiento para la recuperación. Después se desbloquea el módulo; pulsar Intro en el botón manual debe recargar una única vez y recuperar la navegación interactiva. Se mantienen los controles de red local y de lectura del almacén sintético. Las páginas normales y recuperadas no deben mostrar el aviso de fallo. Los resultados se guardan en `test-results/module-recovery/` y `playwright-report/module-recovery/`. No se prueba ni promete ningún reintento automático: se simula la falta de un solo recurso cliente, no todos los fallos de caché, conexiones lentas ni navegadores físicos.

## Comprobación de recursos retenidos de dos versiones (fixture aislado)

Con el candidato actual compilado y con los recursos de su predecesor verificado retenidos, indica el artefacto anterior compilado y verificado por separado, nunca una ubicación de producción:

```bash
CDL_QA_PREVIOUS_SERVER=/ruta/absoluta/verificada/anterior/dist/server CDL_LOCAL_QA_MATRIX=retained-assets bash qa/mobile/run-local-locale-qa.sh
```

Un recorrido Chromium de escritorio solicita exactamente un documento SSR anterior con el marcador exclusivo del fixture, comprueba la cabecera del Worker anterior y carga los módulos index y dashboard exactos identificados desde su manifiesto. Verifica los bytes recibidos y SHA-256 frente al artefacto local anterior mientras se sirven los recursos estáticos retenidos del candidato actual. Comprueba la hidratación del cliente anterior y la navegación/cambio de idioma dentro del documento, sin solicitudes RSC entre versiones ni sustitución del documento. El panel de lectura continúa en el Worker sintético actual, con la misma CVE ficticia e identidad de edición; se verifican ambos almacenes aislados y sus contadores de red saliente. La prueba se detiene si falta el artefacto explícito, su manifiesto o los recursos retenidos. Los resultados se guardan en `test-results/retained-assets/` y `playwright-report/retained-assets/`. No certifica todos los casos de caché del navegador, navegación RSC entre versiones, dispositivos físicos ni producción.

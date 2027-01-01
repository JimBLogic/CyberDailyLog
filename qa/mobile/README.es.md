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

Ejecuta estos comandos desde `qa/mobile`, en Linux o WSL2 configurado. La tarea de comprobación de la web publicada solo se ejecuta tras activación manual. Ejecuta 12 recorridos Chromium: 360/390/412 píxeles, vertical/horizontal y tema claro/oscuro. Comprueba navegación táctil, búsquedas, detalle de avisos, intentos diarios y su identificador de publicación frente a la respuesta guardada de `/api/dashboard`, la anchura, las imágenes y errores de aplicación. Registra la primera navegación y la carga de CSS/JS del sitio. No recarga una página fallida para convertirla en correcta.

La web publicada no es necesariamente la candidata de un PR. Registra la revisión o versión desplegada, URL, momento y resultado. Un cambio concurrente de edición debe investigarse. No se pulsa actualizar ni se recopilan fuentes; no se modifican datos ni despliegues.

## 2. Lectura simple y avanzada (comprobación opcional)

```bash
npx --no-install playwright test --config playwright.simple-first.config.mjs
```

Ocho recorridos: 360/390/768/1440, ambos temas, movimiento reducido, EN/ES, teclado y emulación táctil hasta 768. Verifica la vista inicial simple, detalles avanzados, botones y enlaces de al menos 44 píxeles CSS, estado de los datos, cierre, comparación, leyenda, anchura, navegación, foco y lista de seguimiento local reversible. Contrasta las filas de la selección con la API guardada de solo lectura y acepta una selección realmente vacía o no disponible. El flujo se activa de forma explícita con su entrada manual `simple_first`. Para una vista local aislada ya configurada: `CDL_QA_LOCAL=1` antes del mismo comando.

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

La matriz ejecuta 32 recorridos (320/360/768/1440 × claro/oscuro × cuatro escenarios): inglés inicial, prioridad de idioma explícito, idioma guardado, parámetros duplicados o inválidos, fragmentos, Atrás/Adelante, título localizado, enlaces reales y apertura con Control en escritorio, enlace copiado en otro contexto, encabezado simple localizado, teclado, salto al contenido, almacenamiento bloqueado, restablecimiento de preferencias, privacidad y ajuste de página. Cuando la muestra ficticia incluye GitHub Advisories fuera del alcance se contrasta su etiqueta en ambos idiomas; se registra si se comprobó esta rama. El flujo Mobile QA existente añade una tarea aislada para cambios en dashboard, QA, controles de puntuación, flujo o activación manual; la web publicada se prueba manualmente, sin añadir automatizaciones programadas.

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

## Matriz semántica y mobile-first de candidata

Tras la compilación bloqueada e instalación de Playwright indicadas arriba, desde la raíz:

```bash
CDL_LOCAL_QA_MATRIX=score-evidence bash qa/mobile/run-local-locale-qa.sh
```

La matriz completa comprueba 320/390/768/1440 px CSS, claro/oscuro, EN/ES y respuesta nativa e histórica simulada. Utiliza el dashboard compilado real, no una pantalla recreada: separación CVSS/prioridad, versión y categoría contradictoria, cero y desconocido, unidades EPSS, vector de origen en detalle, filtros/ordenación, tacto, teclado, primer control accionable dentro de la pantalla inicial e historial del navegador. Se bloquea la recopilación, se permiten únicamente rutas locales de lectura (incluidas las rutas RSC exactas) y se comprueba que los objetos sintéticos R2 mantienen sus bytes. Un fallo de interfaz bloquea la promoción. Véase la [puerta semántica](../../dashboard/docs/SEMANTIC_RELEASE_GATE.es.md). Móvil físico NOT TESTED. Se puede seleccionar explícitamente un ejecutable Chromium local con CDL_QA_CHROMIUM_PATH y registrar su versión efectiva. CI alojado utiliza la distribución fijada por Playwright.

## Deslizar y tocar por coordenadas en móvil (candidata aislada)

```bash
CDL_LOCAL_QA_MATRIX=touch-journey bash qa/mobile/run-local-locale-qa.sh
```

Ocho recorridos adicionales comprueban 320/390 × claro/oscuro × EN/ES en Chromium con emulación táctil. La prueba toca por coordenadas la cola de la primera pantalla, verifica su lista filtrada, utiliza `Input.dispatchTouchEvent` para deslizar manualmente, espera que la inercia observada se estabilice, comprueba el objetivo táctil con `elementFromPoint`, abre el expediente, desliza su desplazamiento interno independiente, verifica que el fondo no avance y cierra tocando un control visible de 44 píxeles CSS. No utiliza desplazamiento automático de Playwright para esos toques clave. Registra capturas y desplazamientos medidos. No acredita móvil físico, Safari iOS ni tecnologías de asistencia. Las matrices semántica y de idioma siguen separadas; esta usa solo el fixture nativo ficticio.

## Reproducción opcional de una muestra pública guardada (local, solo lectura)

```bash
python qa/verify_score_semantics.py /ruta/absoluta/muestra-publica-guardada.json
CDL_QA_SAVED_SNAPSHOT=/ruta/absoluta/muestra-publica-guardada.json \
CDL_QA_SAVED_SNAPSHOT_SHA256="SUSTITUIR_POR_SHA256_EXACTO" \
CDL_LOCAL_QA_MATRIX=saved-snapshot bash qa/mobile/run-local-locale-qa.sh
```

Proporciona una respuesta nativa pública del dashboard capturada anteriormente y su SHA-256 comprobado. Esta matriz voluntaria no consulta datos públicos por sí misma. Cuatro anchos (320/390/768/1440) y ambos idiomas comprueban todas las filas visibles guardadas, valores CVSS y prioridad localizados, EPSS, recuento de la cola numérica CVSS, un vector en detalle y filtros. Solo se devuelve la respuesta guardada al cliente del fixture local; recopilación y escrituras en producción siguen excluidas. No es una integración real en producción ni certifica procedencia de la fuente. No copiar al repositorio muestras públicas en bruto, datos personales ni evidencias de terceros. La matriz sintética fija de CI es independiente de la disponibilidad pública de hoy.

Tras conservar recursos, ejecuta desde la raíz `node qa/verify_retained_client.mjs dashboard/dist/client /ruta/absoluta/informe-retencion.json`. Este control de solo lectura verifica manifiesto actual, hashes y tamaños anteriores declarados, límites de retención y marcadores estáticos de privacidad en módulos actuales y retenidos. Las pruebas ordinarias de privacidad sobre compilación limpia deben pasar por separado; ninguna acredita el comportamiento del proveedor de alojamiento. El fixture CI de la candidata v78 fija commits y hashes de manifiesto v77 y v75, con informes distintos para ambos recorridos del navegador.

## Contraste calculado del texto de puntuación (alcance acotado)

```bash
CDL_LOCAL_QA_MATRIX=score-contrast bash qa/mobile/run-local-locale-qa.sh
```

Ocho recorridos adicionales con fixture nativo (320/1440, claro/oscuro, EN/ES) miden colores renderizados de etiqueta, valor, unidad, categoría y nota en el listado y los diálogos de detalle reales. Todo el texto de puntuación muestreado utiliza fondo opaco, con una relación conservadora **4,5:1 o superior** incluso para números grandes, sin redondear. La [explicación W3C de contraste WCAG 2.2](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) establece el umbral de referencia. Se mide el primer plano computado y el fondo opaco más próximo; se rechazan capas transparentes/texturadas no identificadas o relaciones inferiores al umbral. Alcance limitado a texto de puntuación: no acredita conformidad WCAG AA de la página completa, contraste no textual, pantalla física ni todos los estados interactivos. Para una copia local separada del código/compilación de Sites preparada explícitamente, establece `CDL_QA_CHECKOUT=/ruta/absoluta/checkout-local` y usa el mismo control de red local.

Con las dependencias fijadas del dashboard instaladas, `node --test qa/test_native_priority_reference.mjs` contrasta el cálculo puro de prioridad nativa del recolector con una tabla independiente en centésimas enteras: 324 combinaciones ficticias de puntuación, EPSS y banderas. Las combinaciones ransomware sin KEV cubren deliberadamente la aritmética aislada; siguen siendo inválidas como evidencia nativa aceptada por la puerta separada de muestra guardada. No se invoca la recopilación.

## Integridad del cierre adversarial (aislada)

Tras compilar el panel, compara el control válido con un plazo incorrecto,
archivo ausente y recuentos imposibles. Dos perfiles Chromium móviles (320px
claro y 390px oscuro) inspeccionan las vistas Simple/Avanzada en inglés y
español y la ruta de salud local. Los escenarios negativos conservan la
observación, pero no fabrican un archivo canónico ni un cierre puntual.
El cotejo de bytes antes y después exige conservar los datos R2 de prueba
sin cambios y cero intentos de consulta a proveedores externos. La matriz
forma parte del CI de candidatas, sin consultar Sites publicado ni recopilar
fuentes.

```bash
for scenario in valid wrong-deadline missing-archive invalid-counts; do
  CDL_QA_CLOSE_FIXTURE="$scenario" CDL_LOCAL_QA_MATRIX=adversarial-close bash run-local-locale-qa.sh
done
```

Consulta [el contrato de evidencia](../../dashboard/docs/CTI_RELEASE_INTEGRITY.es.md).

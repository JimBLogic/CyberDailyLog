# CyberDailyLog · v73 · Idioma y navegación

[English](sites-release-2026-12-30-v73.md) · [Panel en directo](https://cyberdailylog.jimblogic.chatgpt.site/?lang=es) · [Estándar de experiencia de usuario](UX_STANDARD.es.md)

## Qué cambia para quien visita la web

- El inglés es el idioma predeterminado si no hay un idioma explícito válido ni una preferencia guardada. Un `lang=en` o `lang=es` válido en la dirección tiene prioridad sobre la preferencia local; los parámetros de idioma no válidos o repetidos no se aceptan como elección explícita.
- Comparte un enlace al idioma y a la sección que desees, por ejemplo [metodología en inglés](https://cyberdailylog.jimblogic.chatgpt.site/?lang=en#methodology) o [fuentes en español](https://cyberdailylog.jimblogic.chatgpt.site/?lang=es#sources). La navegación sustituye o añade entradas al historial de forma deliberada; Atrás y Adelante recuperan los estados compatibles de sección e idioma. Si no se indica una sección válida, se muestra Hoy.
- La página de privacidad presenta primero el idioma seleccionado, conserva ambos textos informativos y aclara que el idioma explícito viaja en la dirección y ofrece enlaces de idioma y un control localizado para borrar preferencias; el enlace de regreso al panel incluye el idioma seleccionado. El parámetro de idioma forma parte de la dirección y puede ser visible para el proveedor de alojamiento en una solicitud normal. La lista de seguimiento y el modo de color permanecen en el dispositivo.

![Navegación conceptual: idioma en la URL, idioma guardado, inglés predeterminado; enlaces de sección e historial del navegador](media/locale-navigation.es.svg)

*Guía conceptual, no es una captura ni una medición.*

## Evidencia verificada de publicación

Publicado el 30 de diciembre de 2026 a las 21:33:48 UTC. Fuente de Sites v73 `0c564c2cedf12ed49a13dee43d66b5d3e9d3663f`; [PR #103 de GitHub](https://github.com/JimBLogic/CyberDailyLog/pull/103), fusionado `599d2a2d4d1e3294058910d4b661ce2cbd7a2543`.

| Comprobación | Resultado |
|---|---|
| Pruebas locales Node/Worker | 220/220; lint, tipos, compilación y validación del artefacto correctos |
| CI del repositorio | [4/4 tareas correctas](https://github.com/JimBLogic/CyberDailyLog/actions/runs/52844013429) |
| Primera candidata Chromium | [28/32 correctos](https://github.com/JimBLogic/CyberDailyLog/actions/runs/52843406861); desbordamiento de privacidad a 320 y 360 píxeles CSS en ambos temas |
| Tras la corrección | [32/32 correctos](https://github.com/JimBLogic/CyberDailyLog/actions/runs/52844013452), cuatro anchos × dos temas × cuatro recorridos independientes; también 12/12 recorridos existentes de la web publicada contra v72 |
| Datos sintéticos del navegador | 3 objetos guardados iguales byte a byte; cero intentos de conexión externa antes/después |
| Código Sites/GitHub | 147 archivos compartidos iguales byte a byte; 442 rutas existentes protegidas y los 336 informes conservados |
| Lectura de producción | Cuatro API documentadas de solo lectura en ambos alias antes/después: misma generación y contenido semántico idéntico; panel y longitudinal iguales byte a byte; diferencias de salud/fiabilidad limitadas a campos de reloj/serialización permitidos |

El fallo de privacidad en pantallas estrechas se corrigió mediante mínimos explícitos en la cuadrícula, ajuste de claves largas de almacenamiento y tipografía adaptable, sin ocultar el desbordamiento. La repetición mantuvo las aserciones originales de anchura y añadió el orden de navegación móvil y Atrás/Adelante en privacidad.

No se modificaron el recopilador, puntuación, archivo, esquema ni programación. La comparación de código y respuestas corresponde a la misma edición (2026-12-30T05:00:24.917Z); los futuros cierres diarios naturales se verifican por separado. La emulación no certifica dispositivos físicos, conformidad WCAG ni rendimiento. El inglés es el idioma predeterminado del documento. Las URL explícitas en español ofrecen contenido y metadatos de servidor en español, un contenedor localizado y el idioma raíz actualizado tras la hidratación. La raíz compartida declara inicialmente inglés; no se acredita la conformidad del idioma raíz en español sin JavaScript ni el uso de tecnologías de asistencia.

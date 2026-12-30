# CyberDailyLog v75 · Resiliencia de la entrega al navegador

[English](sites-release-2026-12-30-v75.md) · [Evidencia v74](sites-release-2026-12-30-v74.es.md) · [Panel en directo](https://cyberdailylog.jimblogic.chatgpt.site/?lang=es)

Publicado el 30 de diciembre de 2026 a las 21:52:19 UTC. Fuente de Sites `a465568921be2f7ec83fcb46ab789143cb04c921`; [PR #105](https://github.com/JimBLogic/CyberDailyLog/pull/105), GitHub main `b833c487315cce42c32fd1daf632570a594094ce` en la publicación.

![Incidencia observada después de v74 y mitigación acotada de v75](media/client-release-recovery.es.svg)

Esta corrección de presentación y publicación aborda un fallo de primera carga real. Después de v74 un módulo antiguo de v73 intentó cargar una dependencia del panel que ya no se servía. Una recarga manual recuperó la interfaz; no se identificó qué capa proporcionó el módulo antiguo. La nueva versión conserva un conjunto acotado de recursos públicos de cliente de versiones v73 y v74 revisadas, y muestra un aviso bilingüe de recuperación manual ante fallos confirmados de módulos locales con nombre basado en su hash. No añade bucles de recarga, claves de almacenamiento, recopilación ni seguimiento.

| Comprobación | Resultado |
|---|---|
| Pruebas locales Node/Worker | 237/237; lint, tipos, compilación y validación del artefacto correctos |
| CI candidata | [4/4 tareas](https://github.com/JimBLogic/CyberDailyLog/actions/runs/52846831115) |
| Navegador candidata | [32/32 recorridos de idioma/navegación + 8/8 fallos de módulo provocados](https://github.com/JimBLogic/CyberDailyLog/actions/runs/52846831134), además de 12/12 recorridos existentes contra v74 publicada |
| Datos sintéticos | 3 objetos guardados iguales byte a byte; cero intentos de conexión externa antes/después de cada matriz |
| Espejo de código | 151/151 archivos de Sites coinciden con GitHub main publicado; solo tres archivos de compatibilidad específicos de GitHub; 336 informes históricos intactos |
| Compatibilidad del artefacto | Seis archivos, 426.831 bytes; SHA-256 exacto de versiones anteriores; segunda ejecución sin escrituras; los 32 archivos de servidor archivados son los de la compilación actual |
| Lectura de recursos en producción | Los seis recursos HTTP 200 en ambos alias y SHA-256 exacto: 12/12 comparaciones |
| Lectura de datos en producción | Cuatro API de solo lectura, ambos alias, antes/después con la misma edición y contenido semántico idéntico; panel y longitudinal iguales byte a byte |
| Navegador en directo | Primera apertura de metodología en español sin recarga. Cambio a EN actualizó título y sección; Hoy mostró la lectura sencilla sin aviso de recuperación |
| Navegador de producción tras fusión | [12/12 recorridos móviles y 8/8 de lectura simple](https://github.com/JimBLogic/CyberDailyLog/actions/runs/52847635452), sin reintentos; [CI posterior 4/4](https://github.com/JimBLogic/CyberDailyLog/actions/runs/52847635443) |
| Prueba aislada con dos versiones | [1/1 recorrido Chromium de escritorio](https://github.com/JimBLogic/CyberDailyLog/actions/runs/52848186665), reconstruyendo la fuente fijada de v73 de GitHub `599d2a2d` y la compilación v75 actual. Un documento SSR antiguo, bytes exactos de los módulos antiguos servidos desde los archivos actuales retenidos; navegación a Fuentes y cambio a ES sin RSC entre versiones, dos almacenes ficticios de tres objetos intactos y cero intentos de conexión externa. El archivo v73 original también se comprobó localmente mediante SHA-256 y una prueba HTTP independiente. |

[Registro SHA-256 de retención](client-retention-v75.json) · [Incidencia, exclusiones y reproducción](client-release-compatibility.es.md) · [Instrucciones de pruebas en navegador](../qa/mobile/README.es.md).

Las nuevas pruebas abortan deliberadamente el módulo exacto del panel en un navegador local desechable, esperan tres segundos para descartar una recarga automática durante la observación, desbloquean el fichero y comprueban que una sola recarga manual por teclado recupera la navegación. No se prueban todas las cachés, todos los recursos ausentes ni todos los navegadores físicos. Conservar los bytes exactos no garantiza todas las combinaciones antiguas de RSC y estado del cliente. En futuras versiones deben excluirse recursos anteriores tras cambios de seguridad o incompatibles y repetirse las comprobaciones; no se debe activar una retención indiscriminada.

No se modificaron intencionadamente recopilación, puntuación, derechos de fuentes, archivo, programación ni estado de producción. Misma generación: 2026-12-30T05:00:24.917Z. El próximo cierre diario natural es una observación separada; no se añadió una tarea programada.

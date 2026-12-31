# CyberDailyLog v76 · Continuidad de la evidencia longitudinal

[English](sites-release-2026-12-31-v76.md) · [Panel en directo](https://cyberdailylog.jimblogic.chatgpt.site/?lang=es) · [Contrato de evidencia](../dashboard/docs/CTI_CONTINUITY.es.md)

Verificado en producción el 31 de diciembre de 2026 a las 09:35 UTC (10:35 CET). Código de Sites `e7ffd2bcdef58dffd5937f361c63441f6b7faafe`; [PR #107 del espejo](https://github.com/JimBLogic/CyberDailyLog/pull/107), commit de código de GitHub main `127248f8cda9dad1a029729d14f755a0513707ab`.

**Un hueco no significa que una vulnerabilidad esté resuelta.** La versión anterior podía mostrar como completo un punto de control histórico incompleto. La nueva versión conserva las últimas observaciones respaldadas por la evidencia, indica los huecos y evita que un nuevo punto de control omita silenciosamente un archivo verificado o un registro completo esperado. La cobertura histórica sin conciliar sigue señalada como incompleta, sin impedir la incorporación de días posteriores contiguos y verificados.

| Verificación | Resultado |
|---|---|
| Pruebas locales de la candidata | 267/267 superadas; 23/23 casos de continuidad e interrupción (en v75: 3/23 de esos mismos casos); siete pruebas del panel |
| Worker compilado | Fallo por interrupción reproducido en v75 y escenario corregido superado con datos de prueba locales de Worker/R2; sin consultas a proveedores |
| CI de GitHub antes de fusionar | [4/4 trabajos superados](https://github.com/JimBLogic/CyberDailyLog/actions/runs/52940809067) |
| Espejo de código | 156/156 archivos idénticos en contenido Git y modo; únicamente tres archivos de compatibilidad específicos de GitHub; los 336 informes históricos mantienen contenido y modo |
| API públicas de solo lectura | 8/8 HTTP 200 en salud, cierre diario fechado, histórico longitudinal y fiabilidad entre el dominio canónico y el alternativo; bytes del cierre diario idénticos a la versión anterior |
| Continuidad en directo | `complete: false`, cuatro huecos, conciliación requerida; se conservan los 28 cierres observados (3 completos recibidos, 25 solo de muestra), 6.634 CVE distintos observados, 8.313 cambios, 2.768 salidas de muestra y 10 reentradas |
| Recursos del cliente conservados | 14/14 comparaciones de SHA-256 exactas con HTTP 200: siete recursos en dos dominios, 535.372 bytes por dominio |
| Navegador en directo | Cuatro recorridos EN/ES de CVE individuales y vista de ingeniería agregada, avisos, contadores, porcentaje EPSS, foco de teclado y controles de 44px; sin desbordamiento de escritorio ni errores de consola observados del origen de la aplicación |

El cierre original del 31 de diciembre se mantiene: 04:05:41 UTC (05:05 Madrid). Las cuatro fechas sin cierre verificado son 18, 19, 24 y 25 de diciembre; no se ha inventado observación histórica alguna ni reclasificado una ausencia como remediación. Los 80.525 registros independientes de primera observación del sistema anterior no constituyen un libro mayor completo nativo.

[Evidencia previa al despliegue y límites](evidence/cti-continuity-v76-candidate.json) · [Manifiesto de recursos conservados](client-retention-v76.json) · [Resumen de lecturas públicas tras el despliegue](evidence/cti-continuity-v76-post-release.json).

Alcance y límites: respuestas públicas GET observadas, pruebas sintéticas locales y cuatro recorridos de navegador; no inventario completo del almacenamiento de producción ni prueba con dispositivos móviles físicos. La prueba de compatibilidad de recursos conservados fue únicamente HTTP, no una navegación completa entre dos versiones. El marcador tampoco demuestra criptográficamente todos los registros ajenos a la muestra: conciliar los huecos históricos y almacenar previamente los datos completos mediante un resumen criptográfico siguen siendo trabajos separados. No se ha forzado la ingesta, reescrito el archivo canónico, cambiado el algoritmo ni añadido automatizaciones. El siguiente cierre natural constituye otra observación.

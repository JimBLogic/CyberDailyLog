# CyberDailyLog v77 · Compromisos de contenido para la evidencia CTI

[English](sites-release-2026-12-31-v77.md) · [Panel en directo](https://cyberdailylog.jimblogic.chatgpt.site/?lang=es) · [Contrato de integridad](../dashboard/docs/CTI_CONTENT_PROOF.es.md) · [v76](sites-release-2026-12-31-v76.es.md)

Publicado en Sites el 31 de diciembre de 2026 a las 10:14:09 UTC (11:14:09 CET), código `f42344748afb5a759dc93165a075917fa88741d4`. [PR #109 del espejo GitHub](https://github.com/JimBLogic/CyberDailyLog/pull/109), commit de código de main `9da240db5fe103055b141f27ef68ed1d4e510a93`.

**El nuevo compromiso detecta una sustitución de contenido, no si una vulnerabilidad es verdadera o está resuelta.** Los futuros archivos de cierre seleccionan un espacio de almacenamiento previo inmutable y acotado y un compromiso SHA-256 de todas las observaciones normalizadas aceptadas, incluidas las ajenas a la muestra visible. La ausencia o alteración del contenido nunca certifica evidencia completa recibida. El cierre válido del núcleo es independiente de esa evidencia adicional. El marcador de evidencia esperada mantiene la compatibilidad: el lector v76 compilado indica evidencia ausente y continuidad incompleta, incluso con un punto de control conservado por v77, en vez de certificar erróneamente la cobertura de muestra del nuevo archivo. No se realizó una reversión en producción.

| Verificación | Resultado |
|---|---|
| Pruebas locales de la candidata | 297/297 sin fallos ni omisiones; 53/53 comprobaciones focalizadas (las mismas en v76: 29 superadas, 24 fallos de aserción esperados); seis pruebas deterministas del componente criptográfico |
| Worker compilado y versión anterior | Variantes exacta, ausente, alterada y espacio incorrecto en Worker/R2 local; recuperación de evidencia original sin consulta; lector v76 compilado por separado seguro con y sin punto de control promovido |
| CI de GitHub antes de fusionar | [4/4 trabajos superados](https://github.com/JimBLogic/CyberDailyLog/actions/runs/52946194390) |
| CI de GitHub tras fusionar el código | [4/4 trabajos superados](https://github.com/JimBLogic/CyberDailyLog/actions/runs/52946444482) |
| Paridad de código | 162/162 archivos compartidos idénticos en contenido Git y modo; tres archivos de compatibilidad específicos de GitHub; los 336 informes históricos mantienen contenido y modo |
| Artefacto publicado | 87/87 archivos exactos en la lectura del artefacto compilado aprobado; SHA-256 del archivo `21a4efad07d688e61b299343968e067be0e9426ba32ebf481f843fe1d6175743` |
| API públicas de solo lectura | 8/8 HTTP 200 en salud, cierre diario fechado, longitudinal y fiabilidad entre ambos dominios; respuestas diarias y longitudinales idénticas byte por byte a v76 |
| Recursos del cliente conservados | 14/14 comparaciones de hash exactas con HTTP 200, siete recursos públicos (535.484 bytes) por dominio |
| Navegador en directo | Cuatro recorridos EN/ES de Chromium en escritorio, vista de ingeniería agregada y CVE-2020-15175; avisos y contadores conservados, EPSS correcto 69,859 % → 69,753 %, CVSS desconocido; sin error observado del origen de la aplicación ni desbordamiento del cuadro de detalle |

El cierre del 31 de diciembre **no volvió a recopilarse**: publicado a las 04:05:41.955 UTC (05:05 Madrid), un intento registrado y la misma identidad de publicación. La lectura a las 10:14 UTC mantiene CURRENT. Fiabilidad: 18 en plazo, seis tardíos y cuatro sin verificar. La evidencia longitudinal sigue incompleta: 28 cierres observados (3 completos recibidos, 25 solo de muestra), 6.634 CVE distintos observados, 8.313 cambios, 2.768 salidas de muestra, 10 reentradas, cuatro huecos de continuidad y 80.525 identificadores históricos independientes de primera observación. No se ha reclasificado ni inventado dato histórico alguno.

[Evidencia previa al despliegue y límites](evidence/cti-content-proof-v77-candidate.json) · [Manifiesto de recursos conservados](client-retention-v77.json) · [Lecturas públicas tras el despliegue](evidence/cti-content-proof-v77-post-release.json) · [Prueba opcional de la versión v76](../qa/cti/README.es.md).

El nuevo compromiso acredita integridad del contenido bajo el límite de confianza del archivo, no una firma de origen, autenticación de la fuente, prueba pública de inclusión por CVE ni protección frente al cambio simultáneo de archivo y contenido. La evidencia v1 no se convierte retroactivamente en criptográfica. La reutilización de la caché comprueba el día final y la última prueba; no es una auditoría histórica continua. El contenido almacenado previamente está limitado a 6 MiB por fecha; la retención total y limpieza de elementos sin referencia siguen siendo trabajos separados. No se garantiza atomicidad global ni ejecución exactamente una vez.

**Evidencia operativa pendiente:** el primer cierre natural bajo la versión de prueba 2. La mera presencia de un descriptor público no demuestra la disponibilidad del contenido; deben contrastarse el archivo fechado, el avance del punto de control, evidencia ausente/inválida y cierres pendientes. Los huecos históricos pueden mantenerse. No se forzó la ingesta, añadió programación, reescribió el archivo canónico ni ejecutó una matriz móvil completa de producción. La comprobación de navegador fue semántica; los hashes HTTP y la lectura aislada de la versión anterior constituyen evidencia distinta.

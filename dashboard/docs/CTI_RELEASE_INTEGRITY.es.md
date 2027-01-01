# Integridad de la evidencia CTI · candidata a Sites v79

[English](CTI_RELEASE_INTEGRITY.md) · [Operación nativa](SITES_NATIVE.md) · [Continuidad CTI](CTI_CONTINUITY.es.md) · [Compromiso del lote](CTI_CONTENT_PROOF.es.md)

**Estado: candidata, no desplegada.** Control defensivo de integridad para el panel nativo actual. No cambia las reglas de categoría CVSS, la fórmula de prioridad CDL, el alcance de fuentes, el horario diario, el corpus Python histórico ni los archivos diarios subyacentes.

## Tres hechos diferentes

| Pregunta | Evidencia y límite |
| --- | --- |
| ¿Se completó el cierre diario esencial? | Un recibo canónico, núcleo CISA/NVD válido, objetivo y límite exactos del día civil de Madrid, muestra utilizable. |
| ¿Es coherente la muestra? | Hasta 160 CVE distintos; recuentos, categorías, puntuaciones acotadas e indicadores de atención deben coincidir con la muestra. Es una comprobación de coherencia, no de la veracidad de una afirmación del proveedor. |
| ¿Está íntegro el punto de control histórico derivado? | Metadatos de los 16 fragmentos; huella del contenido del fragmento seleccionado y lectura de vuelta de la nueva generación, longitudes y sumas de contadores. No equivale a firma, autenticidad de las fuentes ni cobertura histórica completa. |

```mermaid
flowchart TD
    A["Archivo diario inmutable existente"] --> B{"¿Recibo de Madrid y fuentes esenciales válidos?"}
    B -->|No| C["Sin verificar; conservar la observación previa y su fecha"]
    B -->|Sí| D{"¿Muestra coherente?"}
    D -->|No| C
    D -->|Sí| E["Archivo diario utilizable; en plazo o tardío"]
    E --> F{"¿Evidencia esperada del lote recibido?"}
    F -->|Ausente o inválida| G["Continuidad incompleta"]
    F -->|Válida| H["Punto de control derivado candidato"]
    H --> I{"¿Coinciden los recibos y las lecturas de vuelta?"}
    I -->|No| G
    I -->|Sí| J["Confirmar generación; mantener los límites históricos"]
```

Un cierre tardío dentro del mismo día puede ser válido, pero no puntual; una publicación de otro día de Madrid no acredita este día. La política histórica V2 no equivale al objetivo V3. Una fecha coincidente en el estado mutable no sustituye al archivo inmutable. La recopilación V3 no puede ser posterior a su propia publicación. Si desaparece el archivo canónico de un cierre registrado, el colector habitual no lo regenera con observaciones nuevas bajo el identificador anterior; un recibo de caché discordante tampoco autoriza el éxito.

## Contratos de lectura pública

- `/api/health`: los nuevos campos `daily.receiptValid` y `daily.archiveIntegrity` distinguen un recibo V3 válido de un archivo diario utilizable, ausente o inválido. `CURRENT` no significa que todas las fuentes opcionales hayan respondido. Un archivo incoherente no recibe crédito en `coreComplete` ni de puntualidad. La observación conservada mantiene su fecha.
- `/api/dashboard` y vistas Simple/Avanzada: el archivo es la autoridad para confirmar el día; su ausencia o corrupción no implica una muestra vacía ni un CVE resuelto. Un cierre histórico conserva la referencia a su política, sin atribuirle puntualidad V3.
- `/api/daily?date=YYYY-MM-DD`: una combinación inválida de recibo/muestra no produce un informe fechado verificado. No se borra ni sobrescribe el archivo original.
- `/api/reliability`: revisión explícita del índice acotado de treinta días, con revisión agrupada de la ventana pasada (hasta 15 minutos si es completa, menos si es incompleta), y comprobación separada del archivo de hoy. Las consultas ordinarias mantienen el índice acotado. No se recopilan fuentes ni se rellenan ausencias. El índice acotado excluye identidades de recibo ambiguas reutilizadas en días distintos, incluso si falla la lectura de hoy. La salud se limita deliberadamente a hoy; no audita la unicidad de treinta días.
- `/api/longitudinal`: `complete` describe continuidad de la proyección observada. Los nuevos campos `checkpointIntegrity`, `checkpointIntegrityScope`, `checkpointIntegrityBasis`, `checkpointIntegrityCheckedAt` y `checkpointDetailDigestVerified` distinguen comprobación de metadatos, lectura completa de huellas cuando sea posible, estado histórico sin compromiso y evidencia no disponible.

## Límite de la nueva generación de puntos de control

Cada generación nueva incluye 16 recibos ordenados con índice, huella SHA-256, longitud en bytes, ETag y contadores. Las sumas deben coincidir con el manifiesto. En R2, las consultas agregadas explícitas comprueban los metadatos de los fragmentos (un resultado positivo puede conservarse hasta 30 segundos; se indica su fecha real de comprobación), sin descargar todos los fragmentos en cada consulta. Las consultas de detalle recalculan la huella seleccionada. Se validan las entradas y se leen de vuelta los nuevos fragmentos antes de sustituir condicionalmente el manifiesto.

Una generación conservada sin declaración de recibos permanece **legacy-uncommitted** (histórica sin compromiso). Antes de derivar una sucesora se comprueban los esquemas de todos sus fragmentos y los contadores agregados; los valores imposibles bloquean la promoción. Los recibos derivados de esa generación llevan la base **legacy-derived**, no una afirmación retrospectiva de autenticidad. La sustitución simultánea del manifiesto y todos sus datos, o la eliminación de todos los campos de recibos para simular una generación histórica, queda fuera de este compromiso. La evidencia inválida o ausente puede dar lugar a una reconstrucción acotada con estado incompleto explícito. La reconstrucción longitudinal acotada y la incorporación rechazan una identidad de publicación reutilizada en otra fecha. Para un punto de control existente, la comparación parte de su última identidad; no audita la unicidad de toda la vida del proyecto. No se repara una laguna histórica recopilando los datos actuales.

## Validación de EPSS

La [API EPSS de FIRST](https://api.first.org/epss/) documenta probabilidades y percentiles decimales. Se comprueba la cadena decimal antes de convertirla: otras bases numéricas, exponentes, espacios, desbordamiento de precisión y valores extremos que se convierten en cero no fabrican una probabilidad válida. El cero real sigue siendo cero; un CVE omitido sigue sin dato. Las [preguntas frecuentes de FIRST](https://www.first.org/epss/faq) describen la periodicidad diaria. La fecha de cada puntuación y la identidad del emisor de la métrica NVD requieren decisiones de esquema independientes; esta candidata no reconstruye esos datos históricos.

## Matriz de regresiones adversariales
| Fallo inyectado en pruebas locales | Fallo original | Criterio de aceptación de la candidata |
| --- | --- | --- |
| Plazo de Madrid incorrecto o publicación de otro día/futura | Un recibo mutable coincidente podía acreditar cierre/puntualidad | Rechazar fecha/hora; salud, panel, archivo y seguimiento coherentes |
| Archivo de cierre ausente/corrupto | El estado mutable podía conservar el cierre o el escritor recrearlo con el identificador anterior | Conservar observación, no acreditar cierre, sin reconstrucción ni nueva consulta al proveedor cuando se conoce la ausencia |
| Recuentos imposibles o puntuación fuera de rango | Archivo e histórico podían discrepar | Rechazar muestra; recibo válido separado, sin acreditar cierre esencial utilizable |
| Identificador de publicación reutilizado en otro día, incluso si falla una lectura | Puntos históricos en conflicto o una observación repetida podían recibir crédito | Excluir puntos ambiguos; proyección longitudinal acotada conserva la primera observación distinta y declara incompletitud |
| Fragmento ausente, alterado o intercambiado; sumas del manifiesto falsas | El agregado podía declarar completitud y mostrar contenido alterado | Verificar sumas y metadatos R2; leer y recalcular la huella seleccionada; reconstrucción incompleta |
| Bytes UTF-8 inválidos que producen el mismo carácter de reemplazo | Comparar solo el texto decodificado podía ocultar la alteración | Decodificación estricta de bytes y cotejo de huella exacta |
| Puntuación/evento histórico heredado imposible | Un nuevo recibo podía conservar datos estructuralmente imposibles | Validar esquemas y sumas heredados antes de escribir sucesores |
| Otras bases numéricas, exponentes o valores EPSS que se convierten en cero | La conversión podía producir una probabilidad aparentemente válida | Validar representación decimal acotada, conservar sin dato frente a cero real |

Todos los fallos son ficticios. Son regresiones de ingeniería, no incidentes de producción observados ni una prueba de ausencia de otros fallos.

## Comprobación real de navegador en la candidata (datos ficticios)

Las dos capturas de 320px muestran el panel compilado real de la prueba aislada. El escenario negativo conserva el mismo CVE observado, pero su archivo diario tiene un recuento de severidad imposible. El cambio de estado es intencionado: conservar una observación no acredita el cierre.

| Archivo válido | Recuentos de archivo inválidos |
| --- | --- |
| ![Panel local real de 320px en prueba ficticia: cierre archivado verificado](media/cti-integrity/valid-es.png) | ![Panel local real de 320px en prueba ficticia: cierre pendiente y observación conservada](media/cti-integrity/invalid-counts-es.png) |

## Reproducción

Desde la raíz, instala las dependencias fijadas del panel y ejecuta todas las pruebas, el análisis de tipos, lint y la validación del artefacto. Consulta la [guía del panel](../../docs/DASHBOARD.es.md). El comando opcional `node ../../qa/verify_archive_replay.mjs /ruta/a/la/captura` (desde el directorio de este documento) reproduce una captura pública guardada explícitamente de 30 días; el verificador Python independiente coteja los 28 días, las prioridades y las exportaciones. `node ../../qa/benchmark_checkpoint_receipts.mjs` mide operaciones sintéticas; no facturación real ni CPU/memoria de Cloudflare. Ejecuta la matriz aislada de navegador tras el build, según [QA móvil](../../qa/mobile/README.es.md). La matriz adversarial incluye un control válido, plazo incorrecto, archivo ausente y recuentos inválidos, a 320px/claro y 390px/oscuro, en EN y ES. Las solicitudes se limitan a la interfaz local y se cotejan los bytes almacenados de prueba y los contadores de consultas externas antes y después.

La lectura de producción del 1 de enero de 2027 a las 15:51:03.987 de Madrid (14:51:03.987 UTC) confirmó la publicación a las 05:00:37.975 de Madrid (04:00:37.975 UTC): 160 elementos visibles, 107 con EPSS y 53 sin puntuación, 99 críticos, 37 altos y 24 desconocidos. CISA y NVD completaron; Hacker News agotó su tiempo de espera. En 28 días hubo 19 cierres puntuales, 5 tardíos y 4 sin verificar. Son mediciones de la lectura pública de **v78**, no prueba de un despliegue posterior, autenticidad independiente del origen ni del disparador automático. El índice histórico separado no representa vulnerabilidades activas.

## Evidencia de la base congelada

[Lectura de la candidata en JSON](../../docs/evidence/cti-integrity-v79-candidate.json): se aceptaron las 24 ediciones confirmadas de la ventana capturada de 28 días, las 160 filas visibles conservaron sus bytes como JSON y el calendario 19/5/4 no cambió. Los dos archivos adicionales de la ventana de 30 días se aceptaron individualmente (26/26 disponibles en total). La consulta longitudinal existente declara 7.212 CVE distintos observados y cuatro huecos interiores sin resolver; esta candidata no repara ni rellena esos huecos. La reproducción congelada usa los archivos JSON devueltos públicamente en un almacén en memoria, no almacenamiento directo de producción.

La captura completa posterior de 30 días (comprobada a las 16:04:02 de Madrid del 1 de enero) se reprodujo mediante los validadores **finales**: 26 archivos válidos, cuatro HTTP 404 observados, 4.160 observaciones de muestra, 160 filas visibles intactas y el mismo resultado de fiabilidad de 28 días. El verificador Python independiente comprobó 3.840 prioridades y 1.920 campos CSV. En ninguna reproducción se consultaron proveedores ni se escribió en el almacén. La prueba sintética de rendimiento utilizó 7.090, 31.000 y 19.500 identificadores distintos en tres perfiles independientes de 30 días. Las nuevas generaciones ocuparon 7,8–22,9 MB entre los 16 fragmentos; ninguno superó 1,45 MB. Una comprobación inicial de metadatos utilizó 16 HEAD; las consultas agregadas dentro de la caché acotada utilizaron cero HEAD y el detalle leyó su propio fragmento. Son recuentos en un adaptador en memoria, no afirmaciones de capacidad ni costes de producción.

## Control antes de publicación

Controles locales finales: 381 pruebas del panel, 365 pruebas Python (94,54 % de cobertura), 10 comprobaciones Python independientes, 27 comprobaciones Node/programador independientes y 78 recorridos Chromium. Las auditorías de dependencias de producción Node y fijadas Python no comunicaron vulnerabilidades conocidas en estas comprobaciones. Los 34 recursos públicos de las versiones v78/v77 coincidieron con los bytes recompilados; se conservan [11 archivos con huella](../../docs/client-retention-v79.json) (759.451 bytes) y los dos recorridos con documentos anteriores funcionaron. Compilación limpia: 77/80 archivos idénticos en bytes; los tres restantes solo contienen identificadores aleatorios generados por el framework, excluidos de la comparación normalizada (sin registrar sus valores secretos). El grafo actual del cliente es idéntico en bytes. El CI, despliegue final y primer cierre natural de v79 requieren comprobaciones independientes.

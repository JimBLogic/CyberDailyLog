# Continuidad CTI: dos pruebas independientes

**Propuesta R6 de integridad del contenido:** [qué acredita el compromiso criptográfico](CTI_CONTENT_PROOF.es.md), incluidos el límite de la evidencia anterior y la verificación del lote exacto. El resto de este documento describe el contrato de continuidad de R5.

[English](CTI_CONTINUITY.md)

Esta nota describe la corrección de continuidad candidata R5. No certifica un despliegue, un número de pruebas superadas, una nueva recogida ni una reparación histórica.

```mermaid
flowchart TD
    A["Observaciones diarias de las fuentes"] --> B["Archivo de cierre inmutable"]
    B --> C{"¿Lectura de vuelta de la publicación exacta?"}
    C -->|No| D["Cierre principal no verificado"]
    C -->|Sí| E["Cierre principal verificado"]
    E --> F{"Evidencia del alcance longitudinal esperado"}
    F -->|Ausente o inválida| G["Continuidad incompleta / requiere reconciliación"]
    F -->|Válida| H{"¿Checkpoint anterior verificado y ningún hueco interior nuevo?"}
    H -->|No| G
    H -->|Sí| I["Apto para avance contiguo y acotado"]
    I --> M["Mantener huecos históricos sin resolver como incompletos"]
    G --> J["Conservar última proyección verificada y declarar límites"]
    M --> K["Leer de vuelta el nuevo checkpoint antes de acreditarlo"]
    L["Corpus histórico anterior"] -. "Procedencia separada" .-> J
```

## Contrato de interpretación

- **Cierre principal:** publicación diaria inmutable con fuentes esenciales validadas e identidad de publicación coincidente. Una pérdida de evidencia longitudinal detallada no convierte un cierre ya verificado en un cierre fallido.
- **Continuidad longitudinal:** proyección *independiente* de las observaciones recibidas o de muestras históricas explícitamente etiquetadas. Si se esperaba evidencia de todas las observaciones recibidas, no se puede sustituir silenciosamente por la muestra y acreditar continuidad completa.
- **Checkpoint:** índice derivado y acotado, no la fuente original. Si falta evidencia nueva esperada, está corrupta, no se puede resolver un nuevo hueco interior con seguridad o no se acredita la prueba anterior, se conserva la última proyección verificada y se informa de que requiere reconciliación. Un hueco histórico ya documentado no congela indefinidamente el avance: se añaden al estado anterior verificado únicamente nuevos cierres contiguos cuyos archivos de observaciones esperados superen las comprobaciones actuales de vinculación a la publicación, manteniendo explícitamente el estado de continuidad incompleta. No se inventan observaciones, reescriben archivos diarios previos ni se consultan proveedores para fabricar pruebas de un cierre pasado.
- **Procedencia histórica:** los 80.525 identificadores CVE históricos únicos inventariados por separado tienen una única fecha de primera observación cada uno: 55.884 proceden de observaciones directas del colector y 24.641 se derivan de informes conservados. No equivalen al registro nativo actual de observaciones ni a 80.525 CVE activos. Se preservan las fechas y bases de evidencia originales; no se afirma una fusión masiva ni una cobertura recuperada.

## Ejemplo: evidencia tardía

Día 1: cierre confirmado con CVE-A en la muestra seleccionada. Día 2: evidencia no disponible o aún no reconciliada. Día 3: CVE-A vuelve a observarse. La nueva observación no prueba que el CVE se resolviera el día 2, ni siquiera que saliera de la muestra. Mientras no se verifique la evidencia intermedia, la continuidad es incompleta y se conserva la última proyección verificada. Si aparece evidencia genuina conservada previamente antes de promover el checkpoint previsto, puede reproducirse cronológicamente dentro de la ventana acotada. No se reescriben archivos históricos ni se rellenan ausencias con datos nuevos. Un hueco histórico ya documentado sigue marcado como incompleto mientras los posteriores cierres contiguos verificados pueden avanzar. Solo una muestra intermedia verificada que no contenga CVE-A permite hablar de «salida de muestra» y «reentrada en muestra».

La ausencia de un valor CVSS o EPSS nunca equivale a cero ni a una reducción de severidad. Cambiar de versión/método no es una revisión de severidad medida. La ventana de publicaciones de NVD no garantiza detectar todas las modificaciones posteriores de CVE antiguos; el catálogo CISA, la muestra de visualización, los registros recibidos de NVD y los enriquecidos con EPSS tienen alcances distintos.

## Conservación de puntos de control

Para un punto de control histórico sin reconciliar, se protegen como máximo dos generaciones derivadas (la activa original y su predecesora, si existe) como referencias de reconciliación; las generaciones posteriores ordinarias conservan la actual y la anterior. Esto añade como máximo dos generaciones derivadas a la política normal de conservación acotada, no archivos diarios adicionales. El crecimiento real del almacenamiento de producción no se ha medido. Un hueco interior nuevo impide promover el siguiente punto de control hasta disponer de evidencia genuina; la publicación y archivo diario permanecen independientes. Una ausencia nueva prolongada puede exigir una reparación revisada por separado. Los nuevos puntos de control marcados también comprueban el último archivo de observaciones esperado en consultas explícitas y antes de avanzar; una pérdida temporal o invalidez bloquea el avance sin añadir un hueco histórico permanente. No supone una revisión periódica de todos los archivos históricos.

## Aceptación y límites

La candidata debe comprobar: evidencia esperada ausente o corrupta, identidad discordante, nuevo hueco interior seguido de un cierre posterior, aparición tardía de evidencia genuina antes de promover el checkpoint, conservación de huecos históricos no resueltos mientras avanzan nuevos cierres contiguos verificados, datos antiguos que solo conservan la muestra, fallo al leer de vuelta el checkpoint y ejecuciones repetidas sin escrituras adicionales ni conteos duplicados. La prueba del cierre no equivale a la de continuidad. Un replay acotado no garantiza cobertura de por vida; ausencia no significa resolución. Se evalúa la procedencia histórica por separado y no se afirma la reparación de un hueco sin evidencia exacta. Este documento no certifica despliegue ni cobertura real de proveedores.

## Ejemplo comprobado: 31 de diciembre de 2026, antes de la corrección

El [archivo diario fechado](https://cyberdailylog.jimblogic.chatgpt.site/api/daily?date=2026-12-31) quedó confirmado a las 05:05:41 de Madrid (04:05:41 UTC). El punto de consulta longitudinal independiente declaró 28 cierres observados a lo largo de 32 días naturales, 3 con todos los registros recibidos y 25 solo con la muestra. La [fiabilidad de 28 días](https://cyberdailylog.jimblogic.chatgpt.site/api/reliability) identificó cuatro fechas sin verificar (18, 19, 24 y 25 de diciembre). Son huecos de verificación, no pruebas de pérdida de CVE o de fallo de un proveedor. El registro declarado contiene 6.634 identificadores distintos observados; no es el índice histórico de 80.525.

`complete` describe ahora la continuidad verificable de la proyección conservada, no el cierre diario ni el universo de CVE. Los campos adicionales de la API `continuityGaps`, `pendingCloses`, `missingExpectedSidecars` y `reconciliationRequired` distinguen huecos interiores, cierres observados pendientes de incorporar, archivos de observaciones esperados pero ausentes, y cobertura histórica sin reconciliar. Los archivos esperados ausentes más allá de la ventana de auditoría pueden ser desconocidos; un contador cero no exime al punto de control antiguo cuando requiere reconciliación. Los archivos esperados inválidos o ilegibles mantienen un contador separado.

La vinculación actual comprueba fecha, identidad de publicación, generación, valores de muestra y totales recibidos de las fuentes. **No** compromete criptográficamente cada observación fuera de la muestra. Sigue siendo posible una interrupción entre la lectura del archivo canónico y el almacenamiento del archivo completo de observaciones; esta corrección detecta y contiene la incompletitud resultante, no reconstruye datos históricos. La preparación duradera previa a la publicación con identidad y huella de contenido, y la reconciliación explícita del estado derivado anterior, constituyen una mejora posterior independiente.

# Integridad del contenido CTI: qué acredita la huella

[English](CTI_CONTENT_PROOF.md) · [Continuidad y alcance histórico](CTI_CONTINUITY.es.md)

## Lectura simple · 1 minuto

CyberDailyLog conserva por separado dos tipos de evidencia: el informe diario y las observaciones que permiten seguir sus CVE a lo largo del tiempo. Un compromiso criptográfico de contenido es la huella de un lote normalizado de observaciones concreto. Comparar el compromiso archivado con una huella calculada de nuevo permite detectar diferencias en el contenido, incluso cuando coinciden los recuentos y la selección mostrada.

**Una huella verificada no equivale a una vulnerabilidad verificada.** No certifica la exactitud de la fuente original, la existencia de un exploit, la resolución de una vulnerabilidad, todos los CVE del mundo ni que se haya ejecutado el programador. El cierre diario, la salud de las fuentes, la continuidad longitudinal y la integridad del contenido son cuestiones distintas.

| Qué ves | Cómo interpretarlo |
| --- | --- |
| Cierre diario verificado | El informe fechado cuenta con una publicación archivada y confirmada. |
| Compromiso de contenido verificado | El lote normalizado de observaciones correspondiente coincide con el contenido comprometido dentro del límite de confianza del proyecto. |
| Evidencia recibida anterior | La edición antigua conserva sus comprobaciones de vinculación originales, sin un compromiso criptográfico de contenido retroactivo. |
| Continuidad incompleta o reconciliación requerida | Hay evidencia ausente, sin verificar o pendiente de incorporar. La evidencia conservada no acredita una cronología completa. |
| Recuentos de ausencias o archivos no válidos a cero | No se han detectado en el alcance inspeccionado; no prueba que estuvieran disponibles todos los archivos antiguos o esperados. |

## Avanzado · comprobar los límites

```mermaid
flowchart TD
  A["Observaciones recibidas de las fuentes"] --> B["Lote normalizado de observaciones"]
  B --> C["Huella de contenido SHA-256"]
  B --> E["Guardado previo de creación única en una de 3 posiciones por fecha"]
  C --> E
  E -->|Lote exacto o intento ambiguo reservado| D["Archivo inmutable con referencia directa al lote previo"]
  E -->|No disponible| L["Archivo diario sin descriptor de prueba"]
  L --> I["Comprobación independiente del archivo diario"]
  L --> H["Conservar evidencia verificada; indicar continuidad incompleta"]
  D --> F{"¿Coincide la huella recalculada?"}
  E --> F
  F -->|Sí| G["Apta para las comprobaciones de continuidad"]
  F -->|No o ausente| H["Conservar evidencia verificada; indicar continuidad incompleta"]
  D --> I
  J["Edición anterior sin compromiso de contenido"] --> K["Conservar evidencia original; sin prueba retroactiva"]
```

La huella debe vincular el contenido normalizado de observaciones definido, incluidos los registros que no aparecen en la muestra mostrada. Sustituir contenido manteniendo el mismo recuento de CVE y los 160 registros seleccionados no debe contar como un nuevo lote longitudinal verificado. La implementación y sus pruebas definen la serialización exacta y los campos admitidos; el diagrama es conceptual, no una certificación del proveedor ni un sello temporal externo.

SHA-256 es una huella de datos, no una firma. Consulta el [estándar de funciones hash seguras de NIST (FIPS 180-4)](https://csrc.nist.gov/pubs/fips/180-4/upd1/final). Su significado aquí depende de conservar y confiar en el compromiso del archivo original leído de forma independiente. No autentica la identidad del proveedor ni prueba que la recopilación original fuese exacta; quien pueda sustituir tanto el compromiso del archivo de confianza como el contenido asociado queda fuera de este límite de integridad. Hay que seguir revisando la procedencia y los enlaces a los avisos oficiales.

### Consultar el compromiso de una edición fechada

El resultado de solo lectura de `/api/daily?date=YYYY-MM-DD` es el informe archivado, no una nueva recopilación. Las nuevas ediciones utilizan la pareja exacta `nativeRuntime.longitudinalProjection = "received-v1"` y `nativeRuntime.longitudinalProofVersion = 2`. Se conserva deliberadamente el marcador de proyección como vía compatible de evidencia esperada; la versión numérica de la prueba distingue el nuevo compromiso de contenido. Cuando se ha identificado una posición segura para un lote válido, `nativeRuntime.longitudinalProof` identifica directamente el guardado previo confirmado o previsto:

```ts
{
  slot: 0 | 1 | 2;
  batch: {
    schema: 1;
    algorithm: "SHA-256";
    digest: string;      // 64 caracteres hexadecimales
    byteLength: number;  // bytes UTF-8
  };
}
```

Los tres identificadores de versión cumplen funciones distintas: `received-v1` declara que se espera la evidencia completa de los registros recibidos, `longitudinalProofVersion = 2` selecciona el nuevo protocolo de prueba y almacenamiento, y `batch.schema = 1` identifica la versión de codificación canónica del lote, no una prueba anterior. El lector de la versión 2 nunca acepta el antiguo archivo v1 de cada fecha como sustituto.

Es un esquema de tipos explicativo, no evidencia de una publicación real. El compromiso abarca el lote entero: no es una prueba de inclusión de Merkle por CVE. Un verificador autorizado que disponga de los bytes originales puede compararlos con el descriptor público; este no constituye una exportación pública de los datos brutos del lote ni verifica automáticamente la autenticidad de las fuentes. La huella cubre el texto canónico exacto del lote y vincula la fecha, la identidad de publicación, la hora de generación, los identificadores seleccionados en su orden y todas las observaciones normalizadas con sus valores, en su orden, incluidas las que quedan fuera de la muestra. Deben coincidir tanto la longitud esperada en bytes como SHA-256. Esa pareja exacta de versiones sin descriptor de prueba o sin el lote previo conservado indica evidencia esperada ausente, no un lote vacío. Una combinación incompatible de marcador, versión y descriptor, un descriptor malformado, un lote ilegible o un contenido que no coincide constituyen evidencia no válida. Ambas situaciones dejan la continuidad incompleta.

Para reproducir la huella no basta con aplicar SHA-256 a un JSON cualquiera. La serialización fija el orden de las propiedades del lote (`schema`, `date`, `publicationId`, `generatedAt`, `scope`, `rows`, `sample`) y de cada fila (`id`, `nvd`, `kev`, `ransomware`, `cvss`, `cvssVersion`, `epss`, `withdrawn`, `modifiedAt`), conserva el orden de las matrices y no admite propiedades adicionales. El texto exacto debe ser canónico, sin claves duplicadas ni variantes de espacios o representación numérica. El límite es 2 MiB de bytes UTF-8 del lote. La huella se calcula como `SHA-256(UTF8("CyberDailyLog/native-received-batch/v1" + NUL) || UTF8(texto_canónico))`; `NUL` es el byte cero y `||` es concatenación. `byteLength` mide solo los bytes del texto canónico, sin el prefijo de dominio.

Cada fecha dispone de un máximo de tres posiciones inmutables de guardado previo (`0`, `1`, `2`), hasta 6 MiB de datos guardados previamente por fecha (3 × 2 MiB). Esto no constituye un límite de conservación total ni una política de eliminación de datos demostrada. Se intenta guardar y verificar el lote antes de crear el archivo canónico; no hace falta una segunda copia de la evidencia. Si el resultado del guardado es ambiguo, el archivo puede referenciar el compromiso previsto en esa misma posición reservada, pero una lectura posterior exacta debe acreditar el lote antes de que se le dé crédito longitudinal. Solo un rechazo condicional definitivo permite intentar otra posición; la ausencia o ambigüedad de lectura no autoriza a consumir más posiciones. Un lote previo que no está referenciado por un archivo no cuenta como publicación verificada. Si no se puede preparar un lote válido, faltan observaciones o se agotan las posiciones, no se inventa el descriptor. El cierre diario puede seguir siendo independiente y válido mientras no se acredita evidencia longitudinal completa. Un archivo anterior `received-v1` que no tenga versión de prueba ni descriptor sigue siendo legible mediante sus comprobaciones originales de vinculación a la publicación, la muestra y los recuentos de fuentes, pero carece de este compromiso de contenido. No se reescriben archivos antiguos retroactivamente.

**Límite al volver a una versión anterior:** Se descartó un marcador distinto `received-v2` durante las pruebas de la candidata, porque el lector compilado de v76 podía interpretarlo como evidencia anterior basada solo en la muestra y con continuidad completa. La pareja revisada de marcador y versión dirige deliberadamente v76 a su vía anterior de archivo de observaciones esperado: el nuevo lote previo no es un archivo v1 y no se escribe un archivo v1 para una prueba v2. El comportamiento seguro previsto al retroceder es indicar continuidad incompleta y no acreditar el nuevo lote detallado, aunque se conserve un punto de control derivado anterior. Antes de publicar, la candidata debe volver a ejecutar la prueba de regresión con el lector anterior; el marcador descartado nunca se publicó.

La implementación utiliza escrituras de creación única condicionales y lectura de comprobación mediante el enlace del Worker con R2. Cloudflare documenta las [escrituras condicionales en su API para Workers](https://developers.cloudflare.com/r2/api/workers/workers-api-reference/) y su [modelo de consistencia fuerte y creación única](https://developers.cloudflare.com/r2/reference/consistency/). Estas garantías operan por objeto; no es un almacén transaccional de varios objetos. Las escrituras en curso cuyo resultado se desconoce y las interrupciones siguen exigiendo una lectura exacta, no asumir que el lote se guardó ni eliminar o sustituir evidencia conflictiva.

Antes de una nueva recopilación de proveedores, una actualización ordinaria que cumpla las condiciones y mantenga el bloqueo existente puede restaurar el estado del núcleo a partir del archivo canónico exacto, con independencia de que falte evidencia detallada, y derivar o reparar el punto de control longitudinal únicamente a partir del lote previo comprometido que coincida. Un estado más reciente dañado solo puede repararse a partir de un archivo válido del día actual con versión de prueba 2. Si falla la lectura del almacenamiento del último estado, o este está dañado y no hay un archivo de confianza del día actual, la actualización se detiene por seguridad sin consultar a los proveedores. Las peticiones GET públicas de `/api/daily`, `/api/longitudinal`, `/api/health`, `/api/dashboard` y `/api/reliability` siguen siendo de solo lectura. `/api/intelligence` sigue siendo el actual endpoint de actualización controlada y no debe utilizarse como prueba de funcionamiento de solo lectura.

La API longitudinal mantiene el significado de `complete`, `missingExpectedSidecars`, `invalidSidecars`, `continuityGaps`, `pendingCloses` y `reconciliationRequired`. Un recuento a cero de ausencias o archivos no válidos no afirma que todas las ediciones históricas utilizasen la versión de prueba 2, y ningún estado agregado certifica criptográficamente todos los registros anteriores. Al reutilizar una reconstrucción acotada, se comprueba de nuevo la fecha final solicitada y, si es anterior, la última edición observada con versión de prueba 2. Un cambio en la referencia de publicación o en el resultado de la prueba invalida esa reconstrucción en caché. Las fechas anteriores pueden permanecer en caché hasta 15 minutos; esto no constituye una auditoría continua de todos los archivos históricos.

### Conservar los tres estratos de evidencia

- **Observaciones recibidas con compromiso de contenido:** una coincidencia correcta hace que ese lote exacto pueda someterse a la validación de continuidad. No convierte una ventana acotada de publicación de NVD, el catálogo CISA o el enriquecimiento EPSS limitado en un inventario exhaustivo de las fuentes.
- **Observaciones nativas anteriores:** las ediciones previas al compromiso conservan el alcance de sus validaciones originales. No se calcula una huella hoy para presentarla como si hubiese existido al recopilar los datos.
- **Índice histórico de Python:** sus 80.525 identificadores con una primera fecha de observación conservada permanecen separados del recuento, puntuación y pruebas de contenido del historial nativo. No se inventan observaciones históricas que no se conservaron.

Por ejemplo, la edición verificada del 31 de diciembre de 2026 cerró a las 05:05, hora de Madrid. Su estado longitudinal abarca del 30 de noviembre al 31 de diciembre: 28 cierres observados, tres con registros recibidos completos y 25 solo con la muestra; cuatro huecos interiores sin resolver. El estado registrado contiene 6.634 CVE distintos observados, 8.313 eventos de cambio, 2.768 salidas de la muestra y 10 reentradas; estos recuentos no certifican el universo de CVE. La nueva prueba no rellena esos huecos, modifica fechas históricas ni certifica archivos antiguos de observaciones retroactivamente. Un cierre diario actual completo puede coexistir con una continuidad longitudinal incompleta.

### Lista de comprobaciones

Utilizar casos de prueba deterministas sin conexión: misma muestra y recuentos pero un valor modificado fuera de ella; identidad o metadatos alterados; registros duplicados o malformados; evidencia esperada ausente o no válida; contenido exacto sin cambios; interrupción del guardado y reintento; y datos anteriores al compromiso. Una discrepancia nunca debe convertirse silenciosamente en una prueba de registros recibidos completos. La lectura pública no provoca recopilaciones ni reescribe ediciones antiguas. La coincidencia criptográfica no sustituye al control de continuidad. Hace falta un cierre programado natural para observar el nuevo compromiso sobre registros nuevos realmente recibidos; las pruebas sintéticas y un despliegue de solo lectura no acreditan ese resultado operativo.

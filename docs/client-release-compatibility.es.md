# Compatibilidad de recursos del cliente entre despliegues

[English](client-release-compatibility.md) · [Proyecto](../README.es.md) · [Evidencia de v73](sites-release-2026-12-30-v73.es.md)

**Estado: incidencia observada tras v74; mitigación publicada y verificada en v75.** Esta nota describe la entrega de la interfaz al navegador, no una vulnerabilidad en las fuentes de datos ni un fallo de la recopilación diaria.


![Incidencia y mitigación verificadas](media/client-release-recovery.es.svg)

[Registro de publicación v75](sites-release-2026-12-30-v75.es.md) · [Manifiesto SHA-256 de archivos retenidos](client-retention-v75.json). La compatibilidad de todas las navegaciones antiguas no está demostrada.

## Qué se observó

Una primera visita justo después de desplegar v74 mostró una pantalla en blanco. El navegador notificó un fallo de importación dinámica: `index-CPgB-pQI.js` de v73 intentaba cargar `dashboard-gSYx0ua1.js`. Se confirmó que ambos archivos figuraban en el artefacto de v73 y no en el de v74. Las consultas HTTP HEAD de solo lectura a las rutas públicas antiguas devolvieron **404**. El HTML vigente de v74 devolvió `Cache-Control: no-store`; un recurso JavaScript vigente devolvió **200** con una directiva de revalidación (`must-revalidate`). Una recarga manual recuperó la interfaz de v74.

Los hechos son compatibles con un desajuste entre versiones: el navegador o alguna capa de entrega aún puede conservar un módulo antiguo cuya dependencia ya no está disponible. **No** identifican qué caché o capa sirvió el índice desactualizado, cuántos visitantes resultaron afectados ni demuestran que la recarga evite que vuelva a ocurrir. La evidencia diaria, el estado del archivo y las puntuaciones tienen comprobaciones independientes.

## Prevención y recuperación propuestas

| Capa | Requisito |
| --- | --- |
| Respuestas HTML y RSC | Servir los documentos vigentes con una política de revalidación o `no-store` verificada; no dar por hecho que el Worker controla las cabeceras de los recursos estáticos. |
| Recursos del cliente con hash | Conservar únicamente uno o dos manifiestos de cliente anteriores, revisados y compatibles con la interfaz, junto a sus archivos JS/CSS con hash de contenido y los recursos públicos referenciados. Verificar SHA-256, colisiones, rutas, tipos y tamaño antes de empaquetar; no conservar compilaciones anteriores indiscriminadamente. |
| Compatibilidad | El cliente anterior debe ser compatible con los contratos vigentes de lectura. Omitir la retención cuando una corrección de seguridad, una funcionalidad retirada, un cambio de privacidad o un contrato incompatible exijan retirar los recursos de inmediato. No reintroducir funcionalidades retiradas ni privadas. |
| Servidor y estado | Conservar únicamente la compilación vigente del Worker y del servidor. No copiar paquetes antiguos del servidor, manifiestos con credenciales, vinculaciones, objetos R2, informes brutos ni estado histórico. |
| Recuperación | Ofrecer un aviso bilingüe visible y una recarga manual si falla el inicio. Una futura recarga automática debe estar limitada, evitar bucles y no activarse por errores ordinarios de la API; si no está disponible el almacenamiento temporal para controlar la recarga, ofrecer únicamente la recarga manual. Sin analítica, identificadores, seguimiento ni nuevas tareas programadas. |

Este conjunto de compatibilidad no justifica ejecutar un servidor obsoleto ni omitir la comprobación de fuentes o cierres. Otras opciones a largo plazo son la afinidad de versión admitida por el proveedor o un despliegue revisado con recursos solapados. Antes de depender de ellas, debe comprobarse si Sites permite estos controles.

## Validación antes de publicar

Utilizar artefactos locales desechables de dos revisiones fijadas, sin recopilar datos de fuentes en directo. Conservar los manifiestos originales de ambos artefactos y los archivos de bloqueo de dependencias. Verificar la compilación candidata y el conjunto de recursos del cliente empaquetado; después, reproducir que una entrada antigua del cliente carga su antigua dependencia tras un despliegue simulado. Comprobar la carga de las entradas y rutas vigentes, la ausencia deliberada de recursos, el rechazo de colisiones y versiones incompatibles y el comportamiento limitado de recuperación. Si funciona el cliente antiguo, se demuestra compatibilidad de esa pareja de versiones, no de todas las versiones, navegadores ni cachés de entrega.

### Reproducir la retención propuesta

Se requiere una versión de Node.js admitida por el proyecto (`node --version`; >=22.19.0), las dependencias fijadas y la compilación final candidata. Trabajar desde una copia desechable del repositorio con árboles `dist/client` originales de las versiones anteriores, extraídos de artefactos públicos y verificados de manera independiente (no árboles que ya contengan recursos conservados). Comprobar el SHA-256 de cada archivo tar del artefacto anterior con el resumen de publicación verificado de forma independiente **antes de extraerlo**. Inspeccionar el archivo y extraer únicamente el árbol público `dist/client` a un directorio desechable nuevo; nunca importar el servidor ni el estado de R2. Sustituir por las rutas absolutas locales:

```bash
cd dashboard
npm ci
npm run build
node --test tests/client-asset-compat.test.mjs
node scripts/retain-client-assets.mjs dist/client /path/v74/dist/client /path/v73/dist/client > /tmp/asset-retention.json
```

El comando modifica solo el árbol del cliente candidato y devuelve los SHA-256 de los manifiestos y recursos, junto al recuento de archivos y bytes copiados. Puede indicarse una versión anterior, con un máximo de dos. La herramienta se detiene ante cualquier comprobación fallida: solo rutas regulares sin enlaces simbólicos, validación de dependencias del manifiesto, bytes idénticos ante colisión de nombres y un máximo de 64 archivos añadidos / 2 MiB. El manifiesto de Vite de estas versiones enumera JavaScript. Una compilación candidata de v75 generó un hash CSS distinto sin haber editado su código fuente en esa fase; una comparación de código por sí sola no acredita la compatibilidad de los recursos. Con las mismas comprobaciones de versión anterior, ruta, hash, colisiones y tamaño total, la herramienta también puede conservar CSS y fuentes públicas con hash de contenido que no estén enumerados. El resto de JavaScript con hash, imágenes o recursos desconocidos no enumerados deben existir ya en el cliente vigente con bytes idénticos; de lo contrario, se detiene la retención. Nunca eludir manualmente una comprobación fallida.

Revisar el JSON y validar de forma independiente el artefacto final antes de empaquetar. **No volver a compilar después de la retención**, pues se eliminarían los archivos conservados. La herramienta no publica ni demuestra por sí sola la compatibilidad entre el cliente vigente y el anterior; revisar el contrato de datos y las exclusiones de seguridad antes de elegir las versiones previas. Las pruebas sintéticas no acreditan todas las navegaciones RSC ni la compatibilidad con cualquier pestaña antigua.

Para una futura publicación, volver a leer las rutas públicas vigentes y conservadas y sus cabeceras de caché, confirmar rutas e interfaz en inglés y español y el comportamiento de recarga, y aplicar la [comprobación existente de evidencias de la misma generación](sites-release-2026-12-30-v72.es.md#reproducir-la-comprobación-en-una-futura-publicación-de-interfaz). No iniciar la recopilación, modificar registros históricos ni programar una tarea nueva. Mantener el proceso automático diario. Registrar versión desplegada, hashes de código y artefacto, comprobaciones concretas y límites pendientes.

## Fuentes

- [Vite — gestión de errores de carga](https://vite.dev/guide/build#load-error-handling): referencias a módulos antiguos y estrategia de recarga tras publicar.
- [Cloudflare — desajuste de versiones y recursos estáticos](https://developers.cloudflare.com/workers/versions-and-deployments/version-skew/): solapamiento de recursos entre versiones y afinidad de versión.
- [Cloudflare — cabeceras de recursos estáticos](https://developers.cloudflare.com/workers/static-assets/headers/): mecanismos distintos para recursos estáticos y respuestas generadas por el Worker.

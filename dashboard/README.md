# CyberDailyLog Dashboard

Panel bilingüe y autónomo que consulta fuentes oficiales y guarda el informe
en Sites. GitHub y Actions no son necesarios para recopilar, conservar ni leer
la edición. El repositorio externo es una copia opcional del código.

## Triaje y cambios por CVE

Hoy permite revisar KEV, CVSS ≥ 9 fuera de KEV y la muestra completa.
La comparación diaria muestra los cambios de evidencia y prioridad de los
CVE comunes a dos muestras. La salida de la muestra no implica resolución.
Consulta el [contrato nativo](docs/SITES_NATIVE.md).

## Operación diaria en Sites

Objetivo: 05:00 Europe/Madrid; comprobación y recuperación: 06:00, con ajuste
automático entre horario de invierno y verano. La tarea programada se comprueba por separado en su historial.
Un cierre HTTP acredita la edición, sin identificar a quien lo inició. No se necesita publicar
una versión por informe ni mantener la web abierta.

El contrato `sites-daily-v3` permite cerrar la edición desde las 05:00 y mide
el plazo hasta las 06:00. Los archivos históricos conservan su política y sus
horas originales. La caché previa a las 05:00 no impide la edición matinal;
los límites de las fuentes y Retry-After se siguen respetando.

`GET /api/intelligence` recopila y persiste mediante el endpoint público
existente, con caché y bloqueo compartido. `GET /api/health` no recopila;
`GET /api/daily?date=YYYY-MM-DD` permite verificar el archivo guardado.
En este Site público no hace falta un token de acceso de servicio. Si cambia
el acceso, el ejecutor debe obtener el acceso admitido por Sites y detenerse
ante 401/403, sin cambiar permisos ni eludir controles.

Solo un archivo leído de nuevo, con CISA y NVD completos y un intento de
publicación coincidente, acredita el cierre. Una llamada HTTP no demuestra por
sí sola que la tarea programada se ejecutó. GHSA, el modelo CTI de Python y su
SLO histórico siguen fuera del alcance de esta etapa.

## Qué ofrece

- priorización de CVE, señales de explotación y acciones defensivas;
- evidencia, contexto experto y conversación comunitaria en carriles separados;
- CISA KEV y NVD paginado como núcleo, EPSS, SANS ISC y comunidad como contexto;
- frescura por cadencia, confianza de cobertura y fallos visibles;
- interfaz en español e inglés, responsive y usable con teclado o tacto;
- API de lectura en `/api/dashboard`, estado en `/api/health`, verificación de horarios archivados bajo demanda en `/api/reliability`, archivo diario en `/api/daily?date=YYYY-MM-DD` y exportaciones en `/api/export`. La integración programada utiliza `/api/intelligence`.
- calendario de 28 días con cierre verificado, puntualidad, huecos y metadatos de hora desconocidos separados;
- muestra de triaje visible y disponibilidad de EPSS, sin confundirlas con la salud del transporte.
- privacidad explicada en `/privacidad`, con solo idioma y seguimiento en el
  dispositivo y un control para borrarlos.

## Ejecutar en local

Requiere Node.js `>=22.19.0` y npm. Desde el repositorio principal:

```bash
cd dashboard
npm ci
npm run dev
```

Abre la dirección que muestre Vite, normalmente `http://localhost:5173`. La
configuración predeterminada no requiere claves ni archivo `.env`.

Para comprobar el mismo artefacto que se despliega:

```bash
npm test
npm start
```

`npm test` construye y valida el Worker antes de ejecutar las pruebas del HTML y
del contrato JSON, la política de red y las regresiones de privacidad. Consulta
[docs/PRIVACY_AUDIT.md](docs/PRIVACY_AUDIT.md) para el inventario antes/después y
[docs/SELF_HOSTING.md](docs/SELF_HOSTING.md) para un despliegue independiente.

## Espejo GitHub ↔ Sites

`dashboard/` de `JimBLogic/CyberDailyLog` es la copia reproducible de esta fuente.
Antes de publicar, compara ambas copias desde cualquiera de ellas:

```bash
npm run verify:mirror -- /ruta/a/la/otra/copia
```

La comprobación compara rutas y SHA-256. Solo ignora dependencias, builds y cachés,
además de `.env.example`, `next-env.d.ts` y `next.config.mjs`, que se conservan como
compatibilidad exclusiva del repositorio principal.

## Datos y resiliencia

El camino normal de Sites recopila las fuentes oficiales y conserva el informe
en R2. El lector del pipeline Python se mantiene solo como compatibilidad con
otras formas de ejecución. Los límites, cadencias y candidatos descartados
se documentan en [docs/SITES_NATIVE.md](docs/SITES_NATIVE.md).
[docs/SOURCE_RESILIENCE.md](docs/SOURCE_RESILIENCE.md) describe la cadena histórica de compatibilidad.
Consulta [la revisión operativa del 28/12](docs/NATIVE_RELIABILITY_REVIEW_20261228.md).

La revisión de World Monitor y su tratamiento de licencia están en
[INSPIRATION.md](INSPIRATION.md). No se ha copiado código AGPL ni se consume la
API alojada de ese proyecto.

## Scripts útiles

- `npm run dev`: desarrollo local.
- `npm run build`: artefacto de producción verificado.
- `npm start`: servidor local a partir del artefacto.
- `npm test`: build, contrato y regresiones de interfaz.
- `npm run lint`: análisis estático.
- `npm run verify:mirror -- <ruta>`: paridad exacta entre Sites y `dashboard/`.

## Estructura

- `app/`: páginas, UI y endpoints.
- `lib/`: normalización, recuperación y contrato de datos.
- `docs/`: operación, fuentes y compatibilidad.
- `tests/`: regresiones del render y API.
- `.openai/hosting.json`: identidad del proyecto de Sites; no impide ejecutarlo
  fuera de Sites.

## UI · Archivo de señales

Diseño adaptable y evidencias de validación: [UI_RELEASE.md](docs/UI_RELEASE.md). Los recursos WebP se sirven localmente. La antigua ruta pública `/guard/` conserva su respuesta 410 de retirada, sin activar el producto privado.

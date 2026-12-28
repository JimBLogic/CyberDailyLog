# Ejecución y alojamiento independiente

Revisión: 2026-12-28 · contrato Sites-native v3.

`dashboard/` es el espejo del código de Sites. El runtime nativo utiliza un
Worker compatible con R2 para conservar informes, cierres y su bloqueo
compartido. No necesita GitHub Actions, una base de datos D1, autenticación de
ChatGPT ni una clave de NVD para las lecturas públicas. La persistencia sí exige
una implementación del binding `BUCKET`.

## Desarrollo y ensayo local

```bash
git clone https://github.com/JimBLogic/CyberDailyLog.git
cd CyberDailyLog/dashboard
npm ci
npm test
npm run typecheck
npm run lint
```

Requiere Node.js >=22.19.0; Node 24 en la validación del espejo. `npm test`
construye el Worker y prueba la API, R2 simulado, fechas, privacidad e
invariantes de lectura. El chequeo de tipos necesita el artefacto del build.

`npm run dev` permite abrir la interfaz en Vite con un binding local de R2.
Un almacén vacío muestra datos no disponibles en vez de iniciar una recogida
por la visita. `npm start` sirve el artefacto local; la prueba con fixtures
de Miniflare no equivale a un despliegue permanente.

La compatibilidad histórica del lector Python/GitHub se activa explícitamente
con `CDL_LEGACY_COMPAT=1` para sus pruebas. No es el camino automático de la
producción actual ni debe usarse para atribuir un SLO actual a GitHub.

## Alojamiento futuro

En un Worker propio de Cloudflare habría que configurar el binding R2
`BUCKET`, la persistencia, la tarea programada y la comprobación de salud
de forma independiente. La salida ESM se construye en `dist/server/index.js`
y los assets en `dist/client`; la configuración de Sites es específica de su
proyecto. Un servidor Node o AWS no proporciona automáticamente el binding R2
de Workers. Esa migración requeriría su propio adaptador, validación de
persistencia, aislamiento, límites de fuentes y comprobaciones de coste.
No se ha verificado ni publicado ese despliegue alternativo.

La salud se comprueba por `GET /api/health` y la edición por
`GET /api/daily?date=YYYY-MM-DD`. La interfaz y exportaciones son lecturas;
`/api/intelligence` conserva el contrato de recopilación de la integración
programada. Ver [SITES_NATIVE.md](SITES_NATIVE.md) para el objetivo de las
05:00–06:00 Madrid y los límites operativos.

## Paridad Sites ↔ GitHub

La versión publicada de Sites y su commit fuente son la referencia del
espejo reproducible en `dashboard/`. Compara ambos checkouts con
`npm run verify:mirror -- /ruta/a/la/otra/copia`. Los informes nativos
se quedan en R2; el histórico Python de `reports/` es un archivo distinto.

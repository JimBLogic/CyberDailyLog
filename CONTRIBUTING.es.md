# Contribuir

[English](CONTRIBUTING.md)

CyberDailyLog admite contribuciones al proceso de inteligencia Blue Team, los datos de prueba (fixtures), las pruebas, la documentación de fuentes, el renderizado de informes y la documentación operativa.

Para el proceso Python original y los datos de prueba offline, ejecuta en local:

```bash
python -m pip install -r requirements.txt
ruff check .
ruff format --check .
mypy src
pytest
python -m cyberdailylog run --offline-fixtures --output-dir tmp/reports
python -m cyberdailylog validate --output-dir tmp/reports
```

Para el espejo del código fuente del panel en directo:

```bash
cd dashboard
npm ci
npm test
npm run typecheck
npm run lint
```

Utiliza una PR pequeña con una reproducción concreta y evidencias de validación. Conserva la vía de presentación nativa de Sites, de solo lectura, y la semántica del archivo; no actives el recopilador en directo para realizar pruebas de interfaz. Compara las copias del código fuente con `npm run verify:mirror -- /path/to/other/dashboard`. Consulta la [arquitectura](docs/DASHBOARD.es.md) y el [contrato nativo (EN)](dashboard/docs/SITES_NATIVE.md). Los flujos de trabajo en directo e histórico se mantienen deliberadamente separados.

No añadas funciones de diario personal, listas de CVE actuales fijadas en el código, selección aleatoria, secciones de ofertas de certificación, obtención de código de explotación ni publicación en Git desde la aplicación.

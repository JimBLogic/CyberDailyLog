# Puerta de publicación semántica y mobile-first

[English](SEMANTIC_RELEASE_GATE.md)

Un número correctamente calculado puede inducir a error si la interfaz lo asocia con otra métrica. Antes de publicar, deben comprobarse por separado los datos, su presentación, el comportamiento y el artefacto. Este control no promete excluir todos los fallos posibles.

## Contrato de lectura

| Señal | Significado y presentación |
| --- | --- |
| CVSS | Severidad técnica y puntuación de origen sobre 10, con versión. El color de severidad pertenece únicamente al CVSS. CVSS 2.0 tiene otra escala categórica. Un cero válido no equivale a un dato ausente. |
| Prioridad CDL | Orden de revisión sobre 10 según la heurística nativa documentada, con estilo neutro. CVSS es uno de sus componentes; son métricas separadas, no estadísticamente independientes. Los informes históricos muestran la prioridad del informe. |
| EPSS | Probabilidad estimada de explotación a 30 días, en porcentaje; no es el percentil. Desconocido no es cero. El redondeo no debe sugerir otro nivel del modelo ni certeza del 100%. Formato numérico español en español. |
| CISA KEV | Evidencia de inclusión por CISA; no figurar en la evidencia seleccionada no demuestra ausencia de explotación ni exposición local. |
| Alcance | La muestra visible, los registros recibidos, el cierre archivado, el último intento y el histórico CTI son cosas distintas. |

Una observación CVSS ausente, inválida, sin versión o contradictoria no adopta el color de severidad de origen. Se muestra la discrepancia y se conserva la evidencia. No se corrigen silenciosamente archivos históricos. El filtro conserva la categoría comunicada; CVSS ≥9 fuera de KEV es un umbral de revisión **numérico**, no una categoría cualitativa común a todas las versiones. El detalle conserva el vector de origen. Este contrato de presentación no altera fórmula, ingesta, archivos ni derechos de fuentes.

Fuentes: [FIRST CVSS 3.1](https://www.first.org/cvss/v3.1/specification-document), [FIRST CVSS 4.0](https://www.first.org/cvss/v4.0/specification-document), [NVD CVSS](https://nvd.nist.gov/vuln-metrics/cvss), [FIRST EPSS](https://www.first.org/epss/faq).

## Antes de publicar

1. Fijar commit, dependencias, edición seleccionada, hash del artefacto y manifiesto de recursos anteriores. Comprobar que el espejo no incluya infraestructura interna ni archivos privados. Cambiar código no equivale a publicar.
2. Ejecutar instalación bloqueada, compilación, tipos, lint y pruebas Node y Python con datos ficticios controlados. Las pruebas en dashboard/tests/score-semantics.test.mjs comprueban 404 combinaciones de puntuación y versión, ausentes, cero, inválidos, discrepancias, umbrales y etiquetas renderizadas. Validar de forma independiente una muestra nativa pública guardada con `python qa/verify_score_semantics.py <snapshot.json>` desde la raíz. Solo lee el archivo; si se obtiene una muestra, usar la API pública de lectura del dashboard, **nunca** la de recopilación.
3. Recorrer la candidata compilada real con el banco local: `cd qa/mobile && CDL_LOCAL_QA_MATRIX=score-evidence bash run-local-locale-qa.sh` (dependencias y Chromium instalados). Matriz 320, 390, 768 y 1440 px, luz/oscuridad, EN/ES, modo nativo y respuesta histórica simulada. Verificar etiquetas antes del valor, separación visual y DOM, prioridad neutra, categorías y unidades, ordenación, desconocidos, foco por teclado, controles táctiles, vector en detalle y ausencia de desbordamiento horizontal del documento. Probar la versión publicada anterior no acredita una PR. Los datos ficticios incluyen discrepancias deliberadas; no se atribuyen a CVE reales.
4. Comprobar peticiones de lectura, cero intentos de red externa y objetos de prueba persistidos idénticos. Comprobar compatibilidad de clientes anteriores por separado y conservar únicamente recursos previos verificados y acotados. Un HTTP 200 no acredita hidratación de pestañas antiguas.
5. Registrar manifiesto con identificadores de fuente y artefacto, pruebas realmente ejecutadas, PASS/FAIL/NOT TESTED, viewport/tema/idioma/modo, alcance y comprobaciones de almacenamiento/red. Un fallo bloquea la promoción. Móvil físico y condiciones de producción no simuladas quedan separados.

Tras aprobar la publicación, consultar solo las rutas públicas de lectura y comparar la misma edición y archivos; confirmar etiquetas y recursos. No reintentar ingestas, migrar almacenamiento ni modificar el horario para obtener un resultado positivo.

Comprobaciones independientes opcionales del vector: ejecutar python qa/verify_cvss31.py <snapshot.json> para CVSS 3.1 base, y node qa/verify_cvss4_reference.mjs <checkout-FIRST-fijado> <snapshot.json> con la [calculadora de referencia FIRST c5b0d40](https://github.com/FIRSTdotorg/cvss-v4-calculator/tree/c5b0d409ae9f57c44264c6ce5f27d89298e1d32a). Verifica los cinco SHA-256 de los archivos de referencia, distingue coincidencia del vector completo y de la base, y nunca modifica la puntuación. La calculadora no se incorpora ni descarga automáticamente. Véase la [guía FIRST](https://www.first.org/cvss/v4.0/user-guide).

Calculadora de referencia: copyright FIRST.ORG, Inc., Red Hat y colaboradores; [licencia BSD-2-Clause](https://github.com/FIRSTdotorg/cvss-v4-calculator/blob/c5b0d409ae9f57c44264c6ce5f27d89298e1d32a/LICENSE). No se redistribuye.

## Investigación pendiente, por separado

El parser admite puntuación y severidad de origen independientes, y el modelo almacenado carece del enum NONE. La selección de métricas, comparativas v2 frente a v3/v4, fecha de referencia EPSS y gramática numérica de origen requieren una revisión versionada del colector. No inferir cambio de severidad entre versiones: la comparación actual no incluye versión. La puerta de lectura señala contradicciones sin reescribir evidencia. Una comparación opcional offline acredita aritmética, no autenticidad de la puntuación ni corrección de las métricas asignadas al vector.

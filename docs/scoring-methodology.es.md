# Metodología de puntuación

[English](scoring-methodology.md)

> Contrato histórico de puntuación de Python. El panel activo, nativo de Sites, utiliza un modelo distinto; consulta el [contrato operativo nativo (EN)](../dashboard/docs/SITES_NATIVE.md). No combines ambas puntuaciones.

`config/scoring.yml` define ponderaciones deterministas: CISA KEV +50, explotación confirmada +40, uso conocido en ransomware +25, CVSS crítico +20, CVSS alto +10, EPSS >= 0.70 +25, EPSS >= 0.30 +15, percentil EPSS >= 0.95 +10, tecnología prioritaria +8, fuente oficial +5, oportunidad de detección +5 y modificación exclusiva de metadatos -5. Son valores iniciales de ingeniería, no una verdad científica.

Estas ponderaciones producen `selection_score`. La puntuación presentada al usuario, `priority_score`, parte de CVSS (o de un valor alternativo según la severidad) y añade el contexto de EPSS, tecnología y detección. Las puntuaciones sin evidencia operativa confirmada se limitan a 9.4. KEV tiene un mínimo de 9.6; explotación confirmada o confirmación del proveedor, 9.5; ransomware, 9.8; y ransomware junto a KEV o explotación confirmada, 10.0. Las referencias públicas a exploits añaden 0.3 y la exposición de activos críticos configurada explícitamente añade 0.5. Una referencia pública a un exploit no demuestra explotación activa.

`priority_level` es `HIGH` a partir de 7.0. Pasa a `EMERGENCY` cuando coinciden ransomware y KEV/explotación confirmada, o exposición explícita de un activo crítico y explotación confirmada. Los avisos retirados siguen visibles con prioridad cero y nivel `NORMAL`. Los cambios conservan las puntuaciones y niveles anterior y posterior, de modo que una transición de HIGH a EMERGENCY se puede auditar. Las transiciones operativas no reciben la penalización de puntuación por cambios exclusivos de metadatos. Son reglas transparentes de triaje, no probabilidades cuantificadas de que ocurra una brecha.

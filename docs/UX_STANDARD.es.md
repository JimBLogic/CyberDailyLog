# Primero sencillo, avanzado para profundizar

[English](UX_STANDARD.md) · [Proyecto](../README.es.md)

Este es el estándar de presentación de JimBLogic aplicado a CyberDailyLog, no una certificación de accesibilidad ni de seguridad del dispositivo. Puede reutilizarse en los demás proyectos originales.

| Capa | Criterio de aceptación |
| --- | --- |
| Sencillo (por defecto) | Una persona recién llegada identifica la finalidad, la evidencia y sus límites, y la siguiente acción útil en aproximadamente un minuto. Las advertencias esenciales no dependen de abrir el panel avanzado. |
| Avanzado | Una acción explícita revela el método, la procedencia, el histórico y las mediciones detalladas. Se conservan enlaces directos, acceso por teclado y navegación atrás/adelante. |
| Evidencia | Fecha y alcance explícitos; ausencia no es cero, dato anterior no es vigente y salir de una muestra no equivale a remediación. En CDL, recopilación, cierre archivado y salud del último intento son hechos distintos. |
| Móvil y accesibilidad | Comprobar 360, 390, 768 y 1440 px CSS, ES/EN y ambos temas; sin desplazamiento horizontal de toda la página, foco de teclado visible, objetivo de 44 px para controles clave y contraste de texto ordinario ≥4,5:1. Se admiten tablas con su propio desplazamiento cuando sea necesario. |
| Rendimiento y privacidad | Sin más recopilación, solicitudes innecesarias ni recursos ornamentales que bloqueen. Medir en condiciones equivalentes para afirmar una mejora de velocidad; plegar un panel por sí solo no la demuestra. |
| Navegación | Dos o tres proyectos originales relacionados, con finalidades distintas; portfolio como entrada profesional canónica. |

Los objetivos se apoyan en [WCAG 2.2](https://www.w3.org/TR/WCAG22/), [contraste mínimo](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum), [adaptación del contenido](https://www.w3.org/WAI/WCAG22/Understanding/reflow) y [tamaño de objetivos mejorado](https://www.w3.org/WAI/WCAG22/Understanding/target-size-enhanced.html). El objetivo del proyecto de 44×44 píxeles CSS es mejorado, no una declaración de cumplimiento integral de WCAG.

## Control de publicación CDL

1. Conservar los contratos de puntuación, fuentes, histórico, ingesta y automatización. Utilizar las rutas GET documentadas de solo lectura (`/api/dashboard`, `/api/health`, `/api/reliability`, `/api/longitudinal`, `/api/daily`); nunca forzar actualizaciones ni recopilaciones para superar una prueba. La ruta de recopilación no es un objetivo de prueba de solo lectura.
2. Ejecutar compilación con dependencias fijadas, pruebas, lint, tipos y validación del artefacto. [Contrato operativo del panel (EN)](../dashboard/README.md).
3. Reproducir estados vacío, retenido, incompleto y poblado con datos de prueba; ejecutar [la matriz de navegador opcional (EN)](../qa/mobile/README.md). Medir dimensiones reales, foco y capturas; documentar los bloqueos del entorno.
4. Verificar el espejo exacto Sites/GitHub y la conservación del histórico. CI verde no equivale a pruebas físicas ni a garantizar todos los criterios de accesibilidad.

[Publicación v72 verificada](sites-release-2026-12-30-v72.es.md) · [Abrir el panel público](https://cyberdailylog.jimblogic.chatgpt.site/) · [Portfolio](https://jimblogic.github.io/)

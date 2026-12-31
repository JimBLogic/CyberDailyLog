# Protocolo de prueba CTI: regresión del lector anterior

[English](README.md) · [Compromiso de contenido](../../dashboard/docs/CTI_CONTENT_PROOF.es.md)

Esta prueba opcional y aislada utiliza el Worker actual compilado y un Worker v76 construido por separado a partir de una revisión fijada. Usa el commit v76 `ef93958e344865af68a2cdd0d287dd0f635f596a` (espejo de dashboard del commit Sites `e7ffd2bcdef58dffd5937f361c63441f6b7faafe`), las dependencias Node bloqueadas y un `dashboard/dist/server` local limpio. Compila el dashboard actual por separado. Nunca uses un origen ni almacenamiento de producción.

Desde la raíz del repositorio, con el dashboard actual compilado:

```bash
CDL_QA_PREVIOUS_SERVER=/ruta/absoluta/a/v76/dashboard/dist/server \
  bash dashboard/scripts/sites-env.sh -- node --test ../qa/cti/rollback-v76-workerd.test.mjs
```

El caso utiliza respuestas de fuentes sintéticas e instancias R2 aisladas; se ejecuta después de las 05:00 de Madrid para que el Worker actual pueda crear un cierre diario sintético. Comprueba el lector v76 con y sin proyección derivada ya promovida. Ambos deben mantener el cierre original, identificar la continuidad longitudinal incompleta por evidencia esperada ausente y no consultar proveedores ni modificar el almacenamiento durante la lectura. Los recuentos retenidos no representan contenido v2 recién verificado. El lector nuevo se prueba por separado en `dashboard/tests/native-stage-workerd.test.mjs`. No se ejecuta una reversión automática ni un cierre programado real.

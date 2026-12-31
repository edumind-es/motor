# Ψmotor

[![Ψmotor. Tú observas. La cámara mide.](docs/capturas/portada.jpg)](https://motor.edumind.es)

Haz pruebas de equilibrio, salto, reacción o lateralidad con la cámara del móvil o la tableta.
Es gratis, no pide cuenta y la imagen no sale de tu aparato.

**[Abrir Ψmotor](https://motor.edumind.es)** · [Tus datos](#dónde-están-los-datos) · [Escribir a Luis](mailto:contacto@edumind.es)

## Tres saltos y un resultado

![Una figura dibujada salta tres veces ante la cámara; la app marca sus articulaciones y muestra la altura de cada salto](docs/capturas/salto-vertical.gif)

La app espera a ver el cuerpo entero, cuenta atrás y mide cada salto. Al final te da la altura y guarda el resultado.
En la imagen va acelerado.

## Así es por dentro

| | |
|---|---|
| [![Mapa con las catorce pruebas alrededor de una figura y tres baterías guiadas](docs/capturas/mapa.png)](docs/capturas/mapa.png)<br>**Elige la prueba**<br>Hay catorce, y tres recorridos ya preparados. | [![Una figura dibujada a la pata coja, con el tiempo y las pérdidas de equilibrio](docs/capturas/equilibrio.png)](docs/capturas/equilibrio.png)<br>**Equilibrio**<br>Un minuto a la pata coja. Cuenta los apoyos. |
| [![Una flecha a la derecha y el aviso «¡Derecha!» junto a la figura](docs/capturas/reaccion.png)](docs/capturas/reaccion.png)<br>**Reacción**<br>Aparece una flecha y hay que moverse hacia ella. | [![Resumen con mano y pie derechos y ojo izquierdo](docs/capturas/lateralidad.png)](docs/capturas/lateralidad.png)<br>**Lateralidad**<br>Mano, pie y ojo en un resumen. |
| [![Tabla con la altura de los saltos, la referencia por edad y la calidad de la señal](docs/capturas/resultado-salto.png)](docs/capturas/resultado-salto.png)<br>**El resultado, con su aviso**<br>Te dice si la cámara veía bien. | [![Informe en PDF con cinco pruebas del participante A301](docs/capturas/informe.png)](docs/capturas/informe.png)<br>**Informe en PDF**<br>Una página con las pruebas de la sesión. |

Los datos de las capturas son inventados. La persona es un dibujo.

## Qué más hace

- **Explica cada prueba antes de empezar:** material, preparación, pasos y contraindicaciones.
- **Trabaja con códigos,** no con nombres. El alias es opcional.
- **Guarda un historial** para comparar sesiones.
- **Exporta los resultados** a PDF, a una hoja de cálculo (CSV) o a un archivo de datos (JSON).
- **Funciona sin conexión** después de haber hecho una prueba con cámara con internet.

## Antes de usarlo en clase

**No diagnostica.** Es una herramienta experimental para observar mejor. Las referencias por edad son orientativas y están pendientes de validar. Si algo te preocupa, repite la prueba otro día y coméntalo con orientación.

La prueba del dibujo muestra una «edad mental estimada». No la uses para valorar a nadie: es un cálculo automático sobre una imagen.

En la prueba de lateralidad, el ojo lo marcas tú.

Haz un ensayo contigo antes. Hace falta buena luz, dos metros libres y que se vea el cuerpo entero. Pon a una sola persona delante de la cámara.

Lee las contraindicaciones de cada prueba, sobre todo en las de salto.

## Dónde están los datos

- **La imagen de la cámara** se analiza en tu aparato. La app no la graba ni la envía.
- **Los resultados y los participantes** quedan guardados en el navegador que estás usando.
- **Los informes** quedan donde tú los descargues.

El riesgo es doble. Si borras los datos del navegador o cambias de aparato, los resultados se pierden: descarga el informe al terminar. Y si compartes la tableta, quien la abra puede verlos.

No hay copia de seguridad que se pueda recuperar: la app exporta los datos, pero no los vuelve a cargar.

Son datos de menores. Usa códigos, guarda la lista de códigos aparte y sigue las normas de tu centro.

## ¿Qué necesitas?

| Tu caso | Ve aquí |
|---|---|
| Quiero probarlo ahora | [Abre Ψmotor](https://motor.edumind.es), pulsa «Express» y elige «Salto Vertical» |
| Tengo diez minutos de clase | Empieza por la batería «Sesión EF básica» |
| No quiero usar la cámara | Prueba «Precisión Motora» u «Orientación» |
| Algo falla o no se entiende | [Cuéntalo aquí](https://github.com/edumind-es/motor/issues), sin datos de alumnado |

## ¿Puedo usarla en mi clase?

Sí. Es gratis y no tienes que pedir permiso. Úsala con tu alumnado y compártela con tu claustro y con quien quieras.

**¿Puedo adaptarla?** También. Si publicas tu versión, mantén la misma licencia libre y cita el original.

**¿Y el logo de EDUmind?** Déjalo tal cual. Puedes usar la app y compartirla gratis con su nombre y su logo, sin pedir permiso ni deber nada. Si la modificas y publicas tu versión, ponle [otro nombre y otro logo](TRADEMARKS.md), para que se sepa que es tuya. Si quieres vender algo con la marca EDUmind, escríbeme antes.

Ψmotor es un proyecto personal, no un producto oficial de ninguna administración.

**EDUmind® · Luis Vilela Acuña**

<sub>[Software libre](LICENSE): AGPL-3.0 o posterior. EDUmind® es marca registrada; puedes compartir gratis la app original con su nombre y su logo.</sub>

<details>
<summary><b>Para quien programa</b></summary>

**El código de este repositorio va por detrás de la web.** Las capturas son de la versión publicada en motor.edumind.es el 31 de diciembre de 2026. Aquí faltan todavía la batería «Perfil de lateralidad cruzada», varias correcciones en el cálculo de las medidas y el arreglo del informe PDF, que en esta versión no se descarga.

TypeScript y Vite, sin framework. La postura se detecta con MediaPipe Pose, servido desde la propia app. Los resultados se guardan en IndexedDB y los participantes en `localStorage`. No tiene servidor: son archivos estáticos.

### Instalación

```bash
npm install
npm run dev     # Desarrollo
npm run build   # Compila en dist/
npm test        # Pruebas unitarias (node:test)
```

### Las catorce pruebas

- Flamenco (equilibrio)
- Harris (lateralidad)
- DAP (dibujo de la figura humana, a partir de una imagen)
- Salto lateral (coordinación)
- Botes de balón (óculo-manual)
- Marcha (patrón motor)
- Salto vertical (potencia)
- Ritmo
- Coordinación óculo-manual (precisión)
- Precisión motora (control fino)
- Agilidad reactiva (reacción)
- Tarea dual (equilibrio y cálculo)
- Propiocepción (esquema corporal)
- Orientación espacial

### Documentación

- [Validación funcional](VALIDACION_FUNCIONAL_FASE3_2026-02-16.md)
- [Especificación para una app de iOS](docs/SWIFT_APP_SPECIFICATION.md)

</details>

# Ψmotor EDUmind®

Aplicación PWA de análisis psicomotor para educación física.

## Tecnología
- **Frontend:** TypeScript + Vite + React
- **Análisis:** MediaPipe Pose Detection
- **Almacenamiento:** en el propio dispositivo (IndexedDB y localStorage); la app no envía los datos a ningún servidor

## Instalación

```bash
npm install
npm run dev     # Desarrollo
npm run build   # Producción
npm test        # Tests unitarios (node:test)
```

## Despliegue

```bash
./deploy.sh
```

El build se genera en `/dist` y se sirve estáticamente por Nginx.

## Tests Psicomotores

- Flamingo (equilibrio estático)
- Harris (lateralidad)
- DAP (coordinación dinámica)
- Side-Hop (agilidad)
- Dribble (coordinación óculo-manual)
- Gait (análisis de marcha)
- Vertical Jump (potencia)
- Rhythm (sentido rítmico)
- Y más...

## Licencia

GNU GPL v3 - EDUmind / Los Mundos Edufis

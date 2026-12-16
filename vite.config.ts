/*
 * Copyright (C) 2024-2025 EDUmind - Los Mundos Edufis
 * Author: Luis Vilela Acuña
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU Affero General Public License for more details.
 *
 * You should have received a copy of the GNU Affero General Public License
 * along with this program.  If not, see <https://www.gnu.org/licenses/>.
 */

import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
    plugins: [
        VitePWA({
            registerType: 'autoUpdate',
            includeAssets: ['icons/*.png', 'icons/*.svg'],
            manifest: {
                name: 'Ψmotor EDUmind',
                short_name: 'Ψmotor',
                description: 'Análisis psicomotor mediante visión por computadora - Ecosistema EDUmind',
                theme_color: '#0b1425',
                background_color: '#0b1425',
                display: 'standalone',
                orientation: 'portrait-primary',
                icons: [
                    {
                        src: 'icons/icon-192.png',
                        sizes: '192x192',
                        type: 'image/png'
                    },
                    {
                        src: 'icons/icon-512.png',
                        sizes: '512x512',
                        type: 'image/png'
                    }
                ]
            },
            workbox: {
                globPatterns: ['**/*.{js,css,html,ico,png,svg,wasm}'],
                globIgnores: ['mediapipe/pose/*.{wasm,tflite,data}'],
                runtimeCaching: [
                    {
                        urlPattern: /\/mediapipe\/pose\/.*\.(?:wasm|tflite|data|js|binarypb)$/i,
                        handler: 'CacheFirst',
                        options: {
                            cacheName: 'mediapipe-local',
                            expiration: {
                                maxEntries: 30,
                                maxAgeSeconds: 60 * 60 * 24 * 30
                            }
                        }
                    }
                ]
            }
        })
    ],
    server: {
        host: true,
        port: 5190
    },
    build: {
        outDir: 'dist',
        sourcemap: false,
        minify: 'terser'
    }
})

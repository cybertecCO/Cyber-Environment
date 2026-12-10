import { defineConfig } from 'vite';
import laravel from 'laravel-vite-plugin';
import { bunny } from 'laravel-vite-plugin/fonts';

export default defineConfig({
    plugins: [
        laravel({
            input: ['resources/css/portal.css', 'resources/js/portal.js'],
            refresh: true,
            fonts: [
                // tipografía de marca: geométrica y cuadrada, como el logo de Cybertec
                bunny('Orbitron', {
                    variable: '--font-brand',
                    weights: [400, 500, 600, 700],
                }),
                bunny('Space Grotesk', {
                    variable: '--font-display',
                    weights: [300, 400, 500, 700],
                    subsets: ['latin', 'latin-ext'],
                }),
                bunny('JetBrains Mono', {
                    variable: '--font-code',
                    weights: [400, 500],
                    subsets: ['latin', 'latin-ext'],
                }),
            ],
        }),
    ],
    build: {
        // three.js ocupa la mayor parte del bundle; es esperado
        chunkSizeWarningLimit: 700,
    },
    server: {
        watch: {
            ignored: ['**/storage/framework/views/**'],
        },
    },
});

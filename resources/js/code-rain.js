/**
 * Capa de fondo con líneas de código que suben lentamente.
 * Algunas líneas se "escriben" en vivo con el color de acento.
 */

export const SNIPPETS = [
    "Route::view('/', 'portal', ['portal' => config('portal')]);",
    "$apps = collect(config('portal.apps'));",
    'foreach ($apps as $node) { $env->link($node); }',
    'const planet = new Planet(canvas, apps);',
    'planet.focus({ lat: 34.0, lon: -28.0 });',
    '// sincronizando nodos del entorno',
    '// TODO: nuevos nodos en camino',
    'git pull origin main && composer install --no-dev',
    'php artisan optimize',
    'php artisan config:cache',
    'GET https://keyscentral.cybertecit.com/',
    'GET http://nexo.cybertecit.com/',
    'GET https://axis.cyberteconline.com/',
    'GET https://helpdesk.cybertecit.com/',
    'GET https://nextcloud.net.co/',
    'GET https://minextcloud.com/',
    "SELECT id, estado FROM tickets WHERE prioridad = 'alta';",
    "if (!session.valid) throw new AuthError('401');",
    "export const ENV = 'cyber-environment';",
    '0x7f3a 0x00ff 0x1c2b 0x9e41 0x5d0c 0xa7f2',
    "return response()->json(['status' => 'ok']);",
    "await fetch('/api/nodos');",
    'chmod 640 storage/logs/*.log',
    'while (scanning) { sector = (sector + 1) % 360; }',
    '> handshake tls 1.3 :: cipher aes-256-gcm',
    '> trace route ... 12 hops',
    '$ npm run build',
    'cron: * * * * * php artisan schedule:run',
    'for (const node of nodes) node.encrypt(key);',
    'vec3(0.412, 0.774, -0.481)',
    'uniform vec3 uAccent;',
    'gl_PointSize = uScale * aSize / -mv.z;',
    "$user->can('access', $node) ?: abort(403);",
    "Cache::remember('nodes', 3600, fn () => $apps);",
    'const lens = document.querySelector("#lens");',
    'theme.set(app.color, { transition: 800 });',
    '[sys] entorno :: cybertec // nodo activo',
    'ssh-keygen -t ed25519 -C "deploy@cybertec"',
    'class Node { constructor(id, lat, lon) {} }',
    'private function resolve(string $host): ?Node',
    "#!/usr/bin/env bash",
    'set -euo pipefail',
    'location / { try_files $uri /index.php?$query_string; }',
    'matrix.rotateY(-lon * DEG).rotateX(lat * DEG);',
    'emit("node:select", { id, color });',
    '// cada nodo es una aplicación de cybertec',
];

const GLYPHS = '01<>/\\{}[]#$%&*+=-_|:;';

const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

function hexToRgb(hex) {
    const v = hex.replace('#', '');
    const n = parseInt(v.length === 3 ? v.replace(/(.)/g, '$1$1') : v, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export class CodeRain {
    constructor(canvas, { reduceMotion = false } = {}) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.reduceMotion = reduceMotion;
        this.accent = [210, 210, 210];
        this.accentTarget = [210, 210, 210];
        this.lineCounter = Math.floor(Math.random() * 400);
        this.last = 0;
        this.acc = 0;

        this.resize();
        window.addEventListener('resize', () => this.resize());

        this.paused = false;
        this.looping = false;
        this.frame = this.frame.bind(this);
        if (reduceMotion) this.draw(0);
        else this.start();
    }

    start() {
        if (this.looping) return;
        this.looping = true;
        this.last = performance.now();
        requestAnimationFrame(this.frame);
    }

    /** Congela la capa (p. ej. mientras la lluvia del login tapa todo). */
    setPaused(paused) {
        this.paused = paused;
        if (!paused && !this.reduceMotion) this.start();
    }

    /** Usa la fuente monoespaciada del sitio (variable CSS --font-code). */
    fontFamily() {
        if (!this.family) {
            const css = getComputedStyle(document.documentElement).getPropertyValue('--font-code').trim();
            this.family = css || 'ui-monospace, monospace';
        }
        return this.family;
    }

    setAccent(hex) {
        this.accentTarget = hexToRgb(hex);
        if (this.reduceMotion) {
            this.accent = [...this.accentTarget];
            this.draw(0);
        }
    }

    newLine() {
        this.lineCounter = (this.lineCounter + 1) % 1000;
        const indent = Math.random() < 0.35 ? '    '.repeat(1 + Math.floor(Math.random() * 2)) : '';
        return {
            num: String(this.lineCounter).padStart(3, '0'),
            text: indent + pick(SNIPPETS),
            hot: 0,
            typed: 1,
            glitch: 0,
        };
    }

    resize() {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        this.w = window.innerWidth;
        this.h = window.innerHeight;
        this.canvas.width = Math.floor(this.w * dpr);
        this.canvas.height = Math.floor(this.h * dpr);
        this.canvas.style.width = `${this.w}px`;
        this.canvas.style.height = `${this.h}px`;
        this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        this.fontSize = this.w < 700 ? 10 : 11;
        this.lh = Math.round(this.fontSize * 1.9);
        const colWidth = this.w < 700 ? 230 : 330;
        const count = Math.max(1, Math.ceil(this.w / colWidth));
        const rows = Math.ceil(this.h / this.lh) + 2;

        this.columns = Array.from({ length: count }, (_, i) => ({
            x: i * colWidth + 18 + Math.random() * 24,
            offset: Math.random() * this.lh,
            speed: 7 + Math.random() * 12,
            lines: Array.from({ length: rows }, () => this.newLine()),
        }));

        if (this.reduceMotion) this.draw(0);
    }

    frame(now) {
        if (this.paused) {
            this.looping = false;
            return;
        }
        requestAnimationFrame(this.frame);
        const dt = Math.min((now - this.last) / 1000 || 0, 0.1);
        this.last = now;
        this.acc += dt;
        // ~30 fps es suficiente para el fondo
        if (this.acc < 1 / 30) return;
        this.update(this.acc);
        this.draw(this.acc);
        this.acc = 0;
    }

    update(dt) {
        for (let i = 0; i < 3; i++) {
            this.accent[i] += (this.accentTarget[i] - this.accent[i]) * Math.min(1, dt * 3);
        }

        for (const col of this.columns) {
            col.offset += col.speed * dt;
            while (col.offset >= this.lh) {
                col.offset -= this.lh;
                col.lines.shift();
                col.lines.push(this.newLine());
            }
            for (const line of col.lines) {
                if (line.hot > 0) {
                    line.hot -= dt;
                    line.typed = Math.min(1, line.typed + dt * 1.6);
                }
                if (line.glitch > 0) line.glitch -= dt;
            }
        }

        // encender una línea al azar
        if (Math.random() < dt * 1.4) {
            const col = pick(this.columns);
            const line = col.lines[2 + Math.floor(Math.random() * (col.lines.length - 4))];
            if (line) {
                line.hot = 3 + Math.random() * 2;
                line.typed = 0;
            }
        }
        // glitch esporádico
        if (Math.random() < dt * 2.5) {
            const line = pick(pick(this.columns).lines);
            line.glitch = 0.18;
        }
    }

    draw() {
        const { ctx, w, h, lh } = this;
        ctx.clearRect(0, 0, w, h);
        ctx.font = `${this.fontSize}px ${this.fontFamily()}`;
        ctx.textBaseline = 'middle';

        const [ar, ag, ab] = this.accent.map(Math.round);
        const accent = `rgb(${ar},${ag},${ab})`;
        const cx = w / 2;
        const cy = h * 0.43;
        const maxR = Math.hypot(cx, cy);

        // Un solo color por tipo de texto; la transparencia va en globalAlpha
        // (cambiar fillStyle con un rgba distinto por línea es lo que más cuesta).
        let current = '';
        const fill = (color, alpha) => {
            if (color !== current) {
                ctx.fillStyle = color;
                current = color;
            }
            ctx.globalAlpha = alpha;
        };

        for (const col of this.columns) {
            const lines = col.lines;
            for (let i = 0; i < lines.length; i++) {
                const line = lines[i];
                const y = i * lh - col.offset + lh / 2;
                if (y < -lh || y > h + lh) continue;

                // se desvanece arriba/abajo y alrededor del planeta
                const edge = Math.min(1, y / (h * 0.18), (h - y) / (h * 0.18));
                const radial = Math.hypot(col.x + 120 - cx, y - cy) / maxR;
                const around = 0.3 + 0.7 * Math.min(1, Math.max(0, (radial - 0.12) / 0.45));
                const base = Math.max(0, edge) * around;
                if (base <= 0.01) continue;

                fill('rgb(110,110,110)', 0.14 * base);
                ctx.fillText(line.num, col.x, y);

                let text = line.text;
                if (line.glitch > 0) {
                    const chars = text.split('');
                    for (let k = 0; k < 4; k++) {
                        chars[Math.floor(Math.random() * chars.length)] = pick(GLYPHS);
                    }
                    text = chars.join('');
                }

                const tx = col.x + this.fontSize * 3;
                if (line.hot > 0) {
                    const shown = text.slice(0, Math.ceil(text.length * line.typed));
                    const fadeOut = Math.min(1, line.hot);
                    fill(accent, 0.75 * base * fadeOut);
                    ctx.fillText(shown, tx, y);
                    if (line.typed < 1) {
                        const cw = ctx.measureText(shown).width;
                        ctx.fillRect(tx + cw + 2, y - this.fontSize / 2, this.fontSize * 0.6, this.fontSize);
                    }
                } else {
                    fill('rgb(170,170,170)', 0.13 * base);
                    ctx.fillText(text, tx, y);
                }
            }
        }
        ctx.globalAlpha = 1;
    }
}

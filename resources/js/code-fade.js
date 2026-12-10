import { SNIPPETS } from './code-rain.js';

const GLYPHS = '01<>/\\{}[]#$%&*+=-_|:;abcdef0123456789';
const BG = '4,4,4';
const rand = (a, b) => a + Math.random() * (b - a);
const clamp01 = (v) => Math.min(1, Math.max(0, v));
/** Caída con aceleración (como gravedad), pero arrancando con algo de velocidad. */
const fall = (t) => 0.3 * t + 0.7 * t * t;

/**
 * Tormenta de código: lluvia de caracteres que cae de arriba hacia abajo.
 *
 *   cover()  → las columnas caen y cubren la pantalla; luego la lluvia sigue
 *              cayendo sin parar sobre fondo negro (para el login).
 *   drain()  → la lluvia "drena" hacia abajo y revela lo que hay debajo.
 */
export class CodeStorm {
    /**
     * @param {HTMLCanvasElement} canvas
     * @param {{ reduceMotion?: boolean }} options
     */
    constructor(canvas, { reduceMotion = false } = {}) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.reduceMotion = reduceMotion;
        this.state = 'idle'; // idle | in | rain | out | static
        this.running = false;
        this.frame = this.frame.bind(this);

        window.addEventListener('resize', () => {
            if (this.state === 'rain' || this.state === 'static') {
                this.setup(this.color);
                this.startRain();
                if (this.state === 'static') this.drawStatic();
            }
        });
    }

    get active() {
        return this.state !== 'idle';
    }

    /** Cubre la pantalla. La promesa se resuelve en cuanto queda cubierta. */
    cover({ color = '#ffffff', onCovered = () => {} } = {}) {
        return new Promise((resolve) => {
            this.setup(color);
            this.canvas.hidden = false;

            if (this.reduceMotion) {
                this.state = 'static';
                this.drawStatic();
                onCovered();
                resolve();
                return;
            }

            this.state = 'in';
            this.phaseStart = performance.now();
            this.onCovered = () => {
                onCovered();
                resolve();
            };
            this.loop();
        });
    }

    /** Retira la lluvia hacia abajo. La promesa se resuelve al terminar. */
    drain() {
        return new Promise((resolve) => {
            if (this.state === 'idle') {
                resolve();
                return;
            }
            if (this.reduceMotion || this.state === 'static') {
                this.hide();
                resolve();
                return;
            }

            for (const col of this.columns) {
                col.outDelay = rand(0, 200);
                col.outDur = rand(560, 800);
            }
            this.outEnd = Math.max(...this.columns.map((c) => c.outDelay + c.outDur));
            this.state = 'out';
            this.phaseStart = performance.now();
            this.onDrained = resolve;
            this.loop();
        });
    }

    /* ------------------------------------------------------------------ */

    setup(color) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const w = window.innerWidth;
        const h = window.innerHeight;
        this.color = color;
        this.dpr = dpr;
        this.w = w;
        this.h = h;

        this.canvas.width = Math.round(w * dpr);
        this.canvas.height = Math.round(h * dpr);
        this.canvas.style.width = `${w}px`;
        this.canvas.style.height = `${h}px`;
        this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        const fontSize = w < 700 ? 12 : 14;
        this.lh = Math.round(fontSize * 1.12);
        this.colW = Math.round(fontSize * 1.05);
        const family = getComputedStyle(document.documentElement).getPropertyValue('--font-code').trim() || 'ui-monospace, monospace';
        this.font = `${fontSize}px ${family}`;
        this.boldFont = `500 ${fontSize}px ${family}`;

        this.trail = Math.round(h / this.lh / 2.4);
        this.fade = 90;
        this.travel = h + this.trail * this.lh + this.fade;
        this.accent = hexToRgb(color);
        this.residue = paintResidue(w, h, dpr, this.colW, this.lh, this.font);

        this.columns = Array.from({ length: Math.ceil(w / this.colW) }, (_, i) => {
            let text = '';
            while (text.length < 300) text += SNIPPETS[Math.floor(Math.random() * SNIPPETS.length)] + '  ';
            return {
                x: i * this.colW + this.colW / 2,
                text: text.split(''),
                inDelay: rand(0, 220),
                inDur: rand(520, 760),
                accent: Math.random() < 0.22,
                stream: null,
            };
        });
        this.inEnd = Math.max(...this.columns.map((c) => c.inDelay + c.inDur));
    }

    /** Lluvia continua: cada columna tiene una estela que cae y reaparece arriba. */
    startRain() {
        for (const col of this.columns) col.stream = this.newStream(true);
    }

    newStream(initial = false) {
        const h = this.h;
        return {
            // al empezar se reparten por toda la altura; luego nacen arriba
            y: initial ? rand(-h * 0.6, h * 1.1) : -rand(0, h * 0.7),
            speed: rand(h * 0.32, h * 0.85), // px/s
            length: Math.round(rand(this.trail * 0.55, this.trail * 1.15)),
            offset: Math.floor(Math.random() * 300),
            strength: rand(0.45, 0.85),
        };
    }

    loop() {
        if (this.running) return;
        this.running = true;
        this.last = performance.now();
        requestAnimationFrame(this.frame);
    }

    hide() {
        this.state = 'idle';
        this.ctx.clearRect(0, 0, this.w, this.h);
        this.canvas.hidden = true;
    }

    frame(now) {
        if (this.state === 'idle' || this.state === 'static') {
            this.running = false;
            return;
        }

        const { ctx, w, h, lh, trail, fade, travel, dpr } = this;
        const dt = Math.min(0.05, (now - this.last) / 1000);
        this.last = now;
        const t = now - this.phaseStart;

        ctx.clearRect(0, 0, w, h);
        ctx.font = this.font;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        // los caracteres cambian mientras caen
        for (let k = 0; k < 8; k++) {
            const col = this.columns[Math.floor(Math.random() * this.columns.length)];
            col.text[Math.floor(Math.random() * col.text.length)] = GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
        }

        if (this.state === 'in') {
            for (const col of this.columns) {
                const p = clamp01((t - col.inDelay) / col.inDur);
                const head = fall(p) * travel;
                this.paintBand(col, -trail * lh - fade, head - trail * lh * 0.35);
                if (p > 0 && p < 1) this.drawStream(col, head, trail, 0, 1);
            }

            if (t >= this.inEnd) {
                this.state = 'rain';
                this.startRain();
                this.onCovered?.();
                this.onCovered = null;
            }
        } else if (this.state === 'rain') {
            ctx.fillStyle = `rgb(${BG})`;
            ctx.fillRect(0, 0, w, h);
            ctx.globalAlpha = 0.9;
            ctx.drawImage(this.residue, 0, 0, w, h);
            ctx.globalAlpha = 1;

            for (const col of this.columns) {
                const s = col.stream;
                s.y += s.speed * dt;
                if (s.y - s.length * lh > h) col.stream = this.newStream();
                this.drawStream(col, s.y, s.length, s.offset, s.strength);
            }
        } else if (this.state === 'out') {
            for (const col of this.columns) {
                const p = clamp01((t - col.outDelay) / col.outDur);
                const tail = fall(p) * travel - trail * lh - fade;

                this.paintBand(col, tail, h + fade + 1);

                // la lluvia que aún está debajo del borde sigue cayendo
                const s = col.stream;
                if (s) {
                    s.y += s.speed * dt;
                    if (s.y > tail + fade) this.drawStream(col, s.y, s.length, s.offset, s.strength, tail + fade * 0.6);
                }
                // estela que acompaña al borde que baja
                if (p > 0 && p < 1) this.drawStream(col, tail + trail * lh + fade * 0.5, trail, 0, 0.75);
            }

            if (t >= this.outEnd) {
                this.hide();
                this.running = false;
                this.onDrained?.();
                this.onDrained = null;
                return;
            }
        }

        requestAnimationFrame(this.frame);
    }

    /** Franja oscura de una columna entre top y bottom, con bordes difuminados. */
    paintBand(col, top, bottom) {
        const { ctx, h, fade, colW, dpr } = this;
        const y0 = Math.max(0, top);
        const y1 = Math.min(h, bottom);
        if (y1 <= y0) return;

        const span = Math.max(1, bottom - top);
        const edge = Math.min(0.5, fade / span);
        const g = ctx.createLinearGradient(0, top, 0, bottom);
        g.addColorStop(0, `rgba(${BG},0)`);
        g.addColorStop(edge, `rgba(${BG},1)`);
        g.addColorStop(1 - edge, `rgba(${BG},1)`);
        g.addColorStop(1, `rgba(${BG},0)`);

        const left = col.x - colW / 2;
        ctx.fillStyle = g;
        ctx.fillRect(left, y0, colW + 0.5, y1 - y0);
        ctx.globalAlpha = 0.9;
        ctx.drawImage(this.residue, left * dpr, y0 * dpr, colW * dpr, (y1 - y0) * dpr, left, y0, colW, y1 - y0);
        ctx.globalAlpha = 1;
    }

    /** Estela: cabeza brillante y caracteres que se apagan hacia arriba. */
    drawStream(col, headY, length, offset, strength, clipTop = -Infinity) {
        const { ctx, h, lh, accent } = this;
        for (let k = 0; k < length; k++) {
            const y = headY - k * lh;
            if (y < -lh || y > h + lh || y < clipTop) continue;
            const ch = col.text[(k + offset) % col.text.length];
            if (ch === ' ') continue;

            const a = (1 - k / length) ** 1.6 * strength;
            if (k === 0) {
                ctx.font = this.boldFont;
                ctx.fillStyle = `rgba(255,255,255,${0.95 * strength})`;
            } else {
                if (k === 1) ctx.font = this.font;
                ctx.fillStyle =
                    col.accent || k < 3
                        ? `rgba(${accent[0]},${accent[1]},${accent[2]},${a * 0.9})`
                        : `rgba(190,190,190,${a * 0.7})`;
            }
            ctx.fillText(ch, col.x, y);
        }
        ctx.font = this.font;
    }

    /** Versión sin animación (prefers-reduced-motion). */
    drawStatic() {
        const { ctx, w, h } = this;
        ctx.fillStyle = `rgb(${BG})`;
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(this.residue, 0, 0, w, h);
    }
}

/** Código tenue en rejilla que se ve dentro de la zona cubierta. */
function paintResidue(w, h, dpr, colW, lh, font) {
    const c = document.createElement('canvas');
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
    const ctx = c.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.font = font;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (let x = colW / 2; x < w; x += colW) {
        for (let y = lh / 2; y < h; y += lh) {
            if (Math.random() < 0.6) continue;
            ctx.fillStyle = `rgba(150,150,150,${rand(0.05, 0.14)})`;
            ctx.fillText(GLYPHS[Math.floor(Math.random() * GLYPHS.length)], x, y);
        }
    }
    return c;
}

function hexToRgb(hex) {
    const n = parseInt(hex.replace('#', ''), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

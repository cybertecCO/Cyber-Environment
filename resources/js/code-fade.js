import { SNIPPETS } from './code-rain.js';

const GLYPHS = '01<>/\\{}[]#$%&*+=-_|:;abcdef0123456789';
const BG = '4,4,4';
const BG_SOLID = `rgb(${BG})`;
/** Todos los caracteres que puede mostrar la lluvia (para el atlas de glifos). */
const CHARSET = [...new Set((SNIPPETS.join('') + GLYPHS).split(''))].filter((c) => c !== ' ');
const GLYPH_INDEX = new Map(CHARSET.map((c, i) => [c, i]));
const MUTATE = [...GLYPHS].map((c) => GLYPH_INDEX.get(c));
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
 *
 * Rendimiento: los caracteres se pintan desde un atlas pre-renderizado
 * (drawImage + globalAlpha) en vez de fillText con un color distinto por
 * carácter, y los bordes difuminados de cada columna son imágenes fijas en vez
 * de un degradado nuevo por columna y por cuadro.
 */
export class CodeStorm {
    /**
     * @param {HTMLCanvasElement} canvas
     * @param {{ reduceMotion?: boolean, onStateChange?: (state: string) => void }} options
     */
    constructor(canvas, { reduceMotion = false, onStateChange = () => {} } = {}) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.reduceMotion = reduceMotion;
        this.onStateChange = onStateChange;
        this._state = 'idle'; // idle | in | rain | out | static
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

    get state() {
        return this._state;
    }

    set state(value) {
        if (value === this._state) return;
        this._state = value;
        this.onStateChange(value);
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
        this.atlas = buildAtlas(this.colW, this.lh, dpr, this.font, this.boldFont, this.accent);
        this.caps = buildCaps(this.fade, dpr);

        this.columns = Array.from({ length: Math.ceil(w / this.colW) }, (_, i) => {
            let text = '';
            while (text.length < 300) text += SNIPPETS[Math.floor(Math.random() * SNIPPETS.length)] + '  ';
            return {
                x: i * this.colW + this.colW / 2,
                // índice de glifo por carácter (-1 = espacio)
                text: Int16Array.from(text, (c) => GLYPH_INDEX.get(c) ?? -1),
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

        const { ctx, w, h, lh, trail, fade, travel } = this;
        const dt = Math.min(0.05, (now - this.last) / 1000);
        this.last = now;
        const t = now - this.phaseStart;

        ctx.clearRect(0, 0, w, h);
        ctx.fillStyle = BG_SOLID;

        // los caracteres cambian mientras caen
        for (let k = 0; k < 8; k++) {
            const col = this.columns[Math.floor(Math.random() * this.columns.length)];
            col.text[Math.floor(Math.random() * col.text.length)] = MUTATE[Math.floor(Math.random() * MUTATE.length)];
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
        const { ctx, h, fade, colW, dpr, caps } = this;
        const y0 = Math.max(0, top);
        const y1 = Math.min(h, bottom);
        if (y1 <= y0) return;

        // mismo resultado que un degradado 0 → 1 → 1 → 0 con bordes de `fade` px
        const edge = Math.min(fade, (bottom - top) / 2);
        const left = col.x - colW / 2;
        const width = colW + 0.5;
        ctx.drawImage(caps.down, left, top, width, edge);
        if (bottom - edge > top + edge) ctx.fillRect(left, top + edge, width, bottom - top - 2 * edge);
        ctx.drawImage(caps.up, left, bottom - edge, width, edge);

        ctx.globalAlpha = 0.9;
        ctx.drawImage(this.residue, left * dpr, y0 * dpr, colW * dpr, (y1 - y0) * dpr, left, y0, colW, y1 - y0);
        ctx.globalAlpha = 1;
    }

    /** Estela: cabeza brillante y caracteres que se apagan hacia arriba. */
    drawStream(col, headY, length, offset, strength, clipTop = -Infinity) {
        const { ctx, h, lh, atlas } = this;
        const { canvas, cellW, cellH, sw, sh } = atlas;
        const text = col.text;
        const n = text.length;

        for (let k = 0; k < length; k++) {
            const y = headY - k * lh;
            if (y < -lh || y > h + lh || y < clipTop) continue;
            const glyph = text[(k + offset) % n];
            if (glyph < 0) continue;

            let row;
            let alpha;
            if (k === 0) {
                row = 0; // cabeza: blanca y en negrita
                alpha = 0.95 * strength;
            } else {
                const a = (1 - k / length) ** 1.6 * strength;
                if (col.accent || k < 3) {
                    row = 1; // color de acento
                    alpha = a * 0.9;
                } else {
                    row = 2; // gris
                    alpha = a * 0.7;
                }
            }
            if (alpha < 0.012) continue;

            ctx.globalAlpha = alpha;
            ctx.drawImage(canvas, glyph * sw, row * sh, sw, sh, col.x - cellW / 2, y - cellH / 2, cellW, cellH);
        }
        ctx.globalAlpha = 1;
    }

    /** Versión sin animación (prefers-reduced-motion). */
    drawStatic() {
        const { ctx, w, h } = this;
        ctx.fillStyle = BG_SOLID;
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

/**
 * Atlas de glifos: cada carácter pintado una vez por variante
 * (fila 0 = cabeza blanca en negrita, 1 = acento, 2 = gris), a la resolución
 * real de la pantalla. Las celdas llevan margen para que no se mezclen.
 */
function buildAtlas(colW, lh, dpr, font, boldFont, accent) {
    const cellW = colW + 6;
    const cellH = lh + 8;
    const c = document.createElement('canvas');
    c.width = Math.ceil(CHARSET.length * cellW * dpr);
    c.height = Math.ceil(3 * cellH * dpr);
    const ctx = c.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const rows = [
        [boldFont, '#ffffff'],
        [font, `rgb(${accent[0]},${accent[1]},${accent[2]})`],
        [font, 'rgb(190,190,190)'],
    ];
    rows.forEach(([f, color], r) => {
        ctx.font = f;
        ctx.fillStyle = color;
        CHARSET.forEach((ch, i) => ctx.fillText(ch, i * cellW + cellW / 2, r * cellH + cellH / 2));
    });

    return { canvas: c, cellW, cellH, sw: cellW * dpr, sh: cellH * dpr };
}

/** Bordes difuminados de las franjas: transparente → fondo (down) y al revés (up). */
function buildCaps(fade, dpr) {
    const make = (from, to) => {
        const c = document.createElement('canvas');
        c.width = 1;
        c.height = Math.max(1, Math.round(fade * dpr));
        const ctx = c.getContext('2d');
        const g = ctx.createLinearGradient(0, 0, 0, c.height);
        g.addColorStop(0, `rgba(${BG},${from})`);
        g.addColorStop(1, `rgba(${BG},${to})`);
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 1, c.height);
        return c;
    };
    return { down: make(0, 1), up: make(1, 0) };
}

function hexToRgb(hex) {
    const n = parseInt(hex.replace('#', ''), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

import { Planet } from './planet.js';
import { CodeRain } from './code-rain.js';
import { initAdmin } from './admin.js';

const { apps = [], role = null, routes = {}, screensaverMinutes = 3 } = window.CYBER_ENV ?? {};

const DEFAULT_ACCENT = '#d6d6d6';
const DEFAULT_ACCENT_ALT = '#7a7a7a';
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const isTouch = window.matchMedia('(hover: none)').matches;

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const root = document.documentElement;
const body = document.body;

const els = {
    stage: $('#stage'),
    canvas: $('#planet'),
    labelsRoot: $('#labels'),
    indexList: $('#index-list'),
    indexCount: $('#index-count'),
    labels: new Map(),
    items: [],
    lens: $('#lens'),
    lensText: $('#lens-text'),
    detail: $('#detail'),
    detailCode: $('#detail-code'),
    detailCategory: $('#detail-category'),
    detailName: $('#detail-name'),
    detailDescription: $('#detail-description'),
    detailOpen: $('#detail-open'),
    detailClose: $('#detail-close'),
    detailHost: $('#detail-host'),
    detailDelete: $('#detail-delete'),
    terminal: $('#terminal-lines'),
    hudLat: $('#hud-lat'),
    hudLon: $('#hud-lon'),
    hudNode: $('#hud-node'),
};

let selected = null;
let planet = null;
let admin = null;
let screensaverOn = false;

/* ------------------------------------------------------------------ */
/* Índice y etiquetas (se generan desde los datos)                     */
/* ------------------------------------------------------------------ */

const pad = (n) => String(n).padStart(2, '0');

function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
}

function renderApps() {
    els.indexList.replaceChildren();
    els.labelsRoot.replaceChildren();
    els.labels.clear();
    els.items = [];

    apps.forEach((app, i) => {
        // índice lateral
        const item = el('button', 'index__item');
        item.type = 'button';
        item.dataset.app = app.id;
        item.setAttribute('aria-pressed', String(selected?.id === app.id));
        item.style.setProperty('--node', app.color);
        item.style.setProperty('--node-alt', app.color_alt);
        const bodyEl = el('span', 'index__body');
        bodyEl.append(el('span', 'index__name', app.name), el('span', 'index__cat', app.category));
        const swatch = el('span', 'index__swatch');
        swatch.setAttribute('aria-hidden', 'true');
        item.append(el('span', 'index__num', pad(i + 1)), bodyEl, swatch);
        if (app.custom) item.classList.add('is-custom');

        item.addEventListener('click', () => (selected?.id === app.id ? deselect() : select(app.id)));
        item.addEventListener('mouseenter', () => setHover(app.id));
        item.addEventListener('mouseleave', () => setHover(null));
        item.addEventListener('focus', () => setHover(app.id));
        item.addEventListener('blur', () => setHover(null));

        const li = el('li');
        li.append(item);
        els.indexList.append(li);
        els.items.push(item);

        // etiqueta sobre el planeta
        const label = el('button', 'node-label');
        label.type = 'button';
        label.tabIndex = -1;
        label.dataset.app = app.id;
        label.style.setProperty('--node', app.color);
        label.append(el('span', 'node-label__tick'), el('span', 'node-label__code', app.code), el('span', 'node-label__name', app.name));
        if (selected?.id === app.id) label.classList.add('is-active');

        label.addEventListener('click', () => select(app.id));
        label.addEventListener('mouseenter', () => setHover(app.id));
        label.addEventListener('mouseleave', () => setHover(null));

        els.labelsRoot.append(label);
        els.labels.set(app.id, label);
    });

    els.indexCount.textContent = pad(apps.length);
}

function addApp(app) {
    apps.push(app);
    planet?.addMarker(app);
    renderApps();
}

function removeApp(id) {
    const index = apps.findIndex((a) => a.id === id);
    if (index === -1) return;
    if (selected?.id === id) deselect();
    apps.splice(index, 1);
    planet?.removeMarker(id);
    renderApps();
}

/** Reemplaza la lista (al iniciar/cerrar sesión llegan o se quitan las URLs). */
function setApps(list) {
    if (selected) deselect();
    apps.splice(0, apps.length, ...list);
    renderApps();
}

function refreshAdminUI() {
    els.detailDelete.hidden = !(admin?.isAdmin() && selected?.custom);
    admin?.resetDelete();
}

/* ------------------------------------------------------------------ */
/* Tema                                                                */
/* ------------------------------------------------------------------ */

function luminance(hex) {
    const n = parseInt(hex.replace('#', ''), 16);
    const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
        const c = v / 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function applyTheme(app) {
    const accent = app?.color ?? DEFAULT_ACCENT;
    const alt = app?.color_alt ?? DEFAULT_ACCENT_ALT;
    root.style.setProperty('--accent', accent);
    root.style.setProperty('--accent-alt', alt);
    root.style.setProperty('--accent-ink', luminance(accent) > 0.45 ? '#050505' : '#ffffff');
    root.dataset.app = app?.id ?? '';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', app ? mix(accent, '#050505', 0.85) : '#050505');
}

function mix(a, b, t) {
    const pa = parseInt(a.slice(1), 16);
    const pb = parseInt(b.slice(1), 16);
    const ch = (p, s) => (p >> s) & 255;
    const c = [16, 8, 0].map((s) => Math.round(ch(pa, s) * (1 - t) + ch(pb, s) * t));
    return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

/* ------------------------------------------------------------------ */
/* Terminal del panel de detalle                                       */
/* ------------------------------------------------------------------ */

let terminalToken = 0;

async function typeLines(lines) {
    const token = ++terminalToken;
    els.terminal.replaceChildren();
    for (const text of lines) {
        const line = document.createElement('div');
        line.className = 'terminal__line';
        els.terminal.append(line);
        if (reduceMotion) {
            line.textContent = text;
            continue;
        }
        for (let i = 1; i <= text.length; i++) {
            if (token !== terminalToken) return;
            line.textContent = text.slice(0, i);
            await new Promise((r) => setTimeout(r, 9 + Math.random() * 14));
        }
        await new Promise((r) => setTimeout(r, 90));
    }
    if (token === terminalToken) {
        const cursor = document.createElement('span');
        cursor.className = 'terminal__cursor';
        els.terminal.lastElementChild?.append(cursor);
    }
}

/* ------------------------------------------------------------------ */
/* Selección                                                           */
/* ------------------------------------------------------------------ */

function select(id, { updateHash = true } = {}) {
    const app = apps.find((a) => a.id === id);
    if (!app) return deselect();
    if (selected?.id === app.id) return;

    selected = app;
    const index = apps.indexOf(app);
    applyTheme(app);
    body.classList.add('has-selection');

    els.items.forEach((el) => el.setAttribute('aria-pressed', String(el.dataset.app === app.id)));
    els.items[index]?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: reduceMotion ? 'auto' : 'smooth' });
    els.labels.forEach((el, key) => el.classList.toggle('is-active', key === app.id));

    els.detailCode.textContent = app.code;
    els.detailCategory.textContent = app.category;
    els.detailName.textContent = app.name;
    els.detailName.dataset.text = app.name;
    els.detailDescription.textContent = app.description;
    // sin sesión el servidor no manda la URL: no hay botón para abrir ni
    // ninguna pista de que exista un login (es secreto)
    const locked = !app.url;
    const host = locked ? null : new URL(app.url).host;
    if (locked) els.detailOpen.removeAttribute('href');
    else els.detailOpen.href = app.url;
    els.detailOpen.hidden = locked;
    els.detailOpen.querySelector('span').textContent = `Abrir ${app.name}`;
    els.detailHost.textContent = host ?? '';
    els.detailHost.hidden = locked;
    els.detail.hidden = false;
    refreshAdminUI();
    // reinicia la animación de entrada
    els.detail.classList.remove('is-entering');
    void els.detail.offsetWidth;
    els.detail.classList.add('is-entering');

    els.lensText.textContent = `node ${pad(index + 1)} · ${app.code.toLowerCase()} · pass 2/2 · ${app.category.toLowerCase()} · `;
    els.hudNode.textContent = `${pad(index + 1)} · ${app.code}`;

    planet?.setSelected(app.id);
    planet?.focus(app);
    planet?.setAccent(app.color, 1);
    rain.setAccent(app.color);

    typeLines(
        locked
            ? [
                  `> resolviendo nodo ${app.code.toLowerCase()} ...`,
                  '> destino: ████████ [cifrado]',
                  '> enlace no disponible',
              ]
            : [
                  `> resolviendo nodo ${app.code.toLowerCase()} ...`,
                  `> destino: ${host}`,
                  isTouch ? '> enlace listo — toca Abrir para entrar' : '> enlace listo — pulsa Enter para abrir',
              ],
    );

    if (updateHash) history.replaceState(null, '', `#${app.id}`);
}

function deselect() {
    if (!selected) return;
    selected = null;
    terminalToken++;
    applyTheme(null);
    body.classList.remove('has-selection');
    els.items.forEach((el) => el.setAttribute('aria-pressed', 'false'));
    els.labels.forEach((el) => el.classList.remove('is-active'));
    els.detail.hidden = true;
    els.hudNode.textContent = '--';
    refreshAdminUI();

    planet?.setSelected(null);
    planet?.release();
    planet?.setAccent(DEFAULT_ACCENT, 0);
    rain.setAccent(DEFAULT_ACCENT);

    history.replaceState(null, '', location.pathname + location.search);
}

function step(dir) {
    const i = selected ? apps.indexOf(selected) : dir > 0 ? -1 : 0;
    const next = apps[(i + dir + apps.length) % apps.length];
    select(next.id);
}

function setHover(id) {

    els.items.forEach((el) => el.classList.toggle('is-hover', el.dataset.app === id));
    els.labels.forEach((el, key) => el.classList.toggle('is-hover', key === id));
    planet?.setHovered(id);
}

/* ------------------------------------------------------------------ */
/* Posicionamiento de etiquetas y lente sobre el planeta               */
/* ------------------------------------------------------------------ */

/**
 * Se llama en cada cuadro del planeta. Solo toca el DOM cuando el valor cambia:
 * escribir estilos/texto idénticos 60 veces por segundo también cuesta.
 */
const domCache = new WeakMap();

function setStyle(el, prop, value) {
    let cache = domCache.get(el);
    if (!cache) domCache.set(el, (cache = {}));
    if (cache[prop] === value) return;
    cache[prop] = value;
    el.style[prop] = value;
}

function setText(el, value) {
    if (el.textContent !== value) el.textContent = value;
}

function onFrame(markers, view) {
    // con el protector activo las etiquetas y el HUD están ocultos: no se tocan
    if (screensaverOn) return;
    for (const m of markers) {
        const el = els.labels.get(m.id);
        if (!el) continue;
        const { x, y, visible } = m.screen;
        const transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
        const opacity = visible.toFixed(2);
        setStyle(el, 'transform', transform);
        setStyle(el, 'opacity', opacity);
        setStyle(el, 'pointerEvents', visible > 0.4 ? 'auto' : 'none');

        if (selected?.id === m.id) {
            setStyle(els.lens, 'transform', transform);
            setStyle(els.lens, 'opacity', opacity);
        }
    }

    setText(els.hudLat, `${Math.abs(view.lat).toFixed(1).padStart(4, '0')}° ${view.lat >= 0 ? 'N' : 'S'}`);
    setText(els.hudLon, `${Math.abs(view.lon).toFixed(1).padStart(5, '0')}° ${view.lon >= 0 ? 'E' : 'O'}`);
}

/* ------------------------------------------------------------------ */
/* Protector de pantalla                                               */
/* ------------------------------------------------------------------ */

/**
 * Tras unos minutos sin actividad el portal queda solo con el planeta girando,
 * el logo encima y el código del fondo. Cualquier tecla, clic, toque o movimiento real del mouse
 * lo quita; esa primera acción solo "despierta" y no hace nada más.
 *
 * Para probarlo rápido: /?protector=5 (segundos).
 */
function initScreensaver() {
    const override = Number(new URLSearchParams(location.search).get('protector'));
    const delay = override > 0 ? override * 1000 : screensaverMinutes * 60 * 1000;
    if (!delay) return;

    let timer = 0;
    let lastArm = 0;
    let wakeFrom = null; // posición del mouse al activarse el protector

    const arm = () => {
        clearTimeout(timer);
        timer = setTimeout(enter, delay);
    };

    function enter() {
        // no interrumpe el login de admin, el panel de agregar sitio, etc.
        if (admin?.isBusy() || body.classList.contains('is-booting')) {
            arm();
            return;
        }
        deselect();
        screensaverOn = true;
        wakeFrom = null;
        body.classList.add('is-screensaver');
        planet?.setScreensaver(true);
    }

    function exit() {
        screensaverOn = false;
        body.classList.remove('is-screensaver');
        planet?.setScreensaver(false);
        arm();
    }

    // la acción que despierta no debe llegar al portal (ni abrir el login, ni
    // seleccionar un nodo, ni girar el planeta)
    const swallow = (e) => {
        if (!screensaverOn) return arm();
        e.preventDefault();
        e.stopImmediatePropagation();
        exit();
    };

    window.addEventListener('keydown', swallow, true);
    window.addEventListener('pointerdown', swallow, true);
    window.addEventListener('wheel', (e) => (screensaverOn ? exit() : arm()), { capture: true, passive: true });
    window.addEventListener(
        'pointermove',
        (e) => {
            if (!screensaverOn) {
                // basta con rearmar el temporizador un par de veces por segundo
                if (e.timeStamp - lastArm > 500) {
                    lastArm = e.timeStamp;
                    arm();
                }
                return;
            }
            // ignora el "temblor" de algunos mouse: hace falta moverlo de verdad
            if (!wakeFrom) wakeFrom = { x: e.clientX, y: e.clientY };
            if (Math.hypot(e.clientX - wakeFrom.x, e.clientY - wakeFrom.y) > 12) exit();
        },
        { capture: true, passive: true },
    );

    arm();
}

/* ------------------------------------------------------------------ */
/* Reloj                                                               */
/* ------------------------------------------------------------------ */

function initClock() {
    const time = $('#clock-time');
    const date = $('#clock-date');
    const tz = 'America/Bogota';
    const fTime = new Intl.DateTimeFormat('es-CO', { timeZone: tz, hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
    const fDate = new Intl.DateTimeFormat('es-CO', { timeZone: tz, weekday: 'short', day: '2-digit', month: 'short' });
    const update = () => {
        const now = new Date();
        time.textContent = fTime.format(now);
        date.textContent = fDate.format(now).replace(/\./g, '');
    };
    update();
    setInterval(update, 1000);
}

/* ------------------------------------------------------------------ */
/* Arranque                                                            */
/* ------------------------------------------------------------------ */

function boot() {
    const overlay = $('#boot');
    const finish = () => {
        body.classList.remove('is-booting');
        overlay.classList.add('is-done');
        setTimeout(() => overlay.remove(), 700);
    };

    if (reduceMotion || sessionStorage.getItem('cyber-env:booted')) {
        finish();
        return;
    }
    sessionStorage.setItem('cyber-env:booted', '1');

    const lines = [
        '> iniciando cyber-environment',
        `> cargando nodos [${apps.length}]`,
        '> render 3D :: ok',
        '> entorno listo',
    ];
    const box = $('#boot-lines');
    const bar = $('#boot-bar');
    lines.forEach((text, i) => {
        setTimeout(() => {
            const p = document.createElement('p');
            p.textContent = text;
            box.append(p);
            bar.style.width = `${((i + 1) / lines.length) * 100}%`;
        }, 180 + i * 260);
    });
    const timer = setTimeout(finish, 180 + lines.length * 260 + 350);
    overlay.addEventListener('click', () => {
        clearTimeout(timer);
        finish();
    }, { once: true });
}

/* ------------------------------------------------------------------ */
/* Init                                                                */
/* ------------------------------------------------------------------ */

applyTheme(null);
const rain = new CodeRain($('#code-layer'), { reduceMotion });

try {
    planet = new Planet(els.canvas, apps, {
        reduceMotion,
        onFrame,
        onPick: (id) => (id ? select(id) : null),
        onHover: (id) => setHover(id),
    });
} catch (error) {
    console.warn('WebGL no disponible, se usa el modo sin 3D.', error);
    body.classList.add('no-webgl');
}

renderApps();

els.detailClose.addEventListener('click', deselect);

// sin sesión no hay enlace: Enter no hace nada
els.detailOpen.addEventListener('click', (e) => {
    if (!selected?.url) e.preventDefault();
});

admin = initAdmin({
    role,
    routes,
    planet,
    reduceMotion,
    // mientras la lluvia de código tapa la pantalla, lo de abajo no se dibuja
    setBackdropPaused: (paused) => {
        planet?.setPaused(paused);
        rain.setPaused(paused);
    },
    portal: {
        addApp,
        removeApp,
        setApps,
        select,
        deselect,
        selected: () => selected,
        refresh: refreshAdminUI,
    },
});

document.addEventListener('keydown', (e) => {
    if (e.target.closest?.('input, textarea, select, [contenteditable]')) return;
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (admin.isBusy()) return;

    if (e.key === 'Escape') {
        deselect();
    } else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        e.preventDefault();
        step(1);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        e.preventDefault();
        step(-1);
    } else if (e.key === 'Enter' && selected && !e.target.closest?.('button, a')) {
        els.detailOpen.click();
    } else if (/^[1-9]$/.test(e.key) && apps[Number(e.key) - 1]) {
        select(apps[Number(e.key) - 1].id);
    }
});

initClock();
boot();
initScreensaver();

// enlace directo: /#axis abre el portal con Axis seleccionado
const initial = location.hash.slice(1);
if (initial && apps.some((a) => a.id === initial)) {
    setTimeout(() => select(initial, { updateHash: false }), reduceMotion ? 0 : 400);
}

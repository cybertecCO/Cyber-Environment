import {
    AdditiveBlending,
    BufferAttribute,
    BufferGeometry,
    CanvasTexture,
    Color,
    Group,
    Line,
    LineBasicMaterial,
    MathUtils,
    MeshBasicMaterial,
    PerspectiveCamera,
    Points,
    Raycaster,
    Scene,
    ShaderMaterial,
    Sphere,
    SphereGeometry,
    Matrix4,
    Mesh,
    Sprite,
    SpriteMaterial,
    Timer,
    Vector2,
    Vector3,
    WebGLRenderer,
} from 'three';

const DEG = Math.PI / 180;
const FOV = 35;
const BASE_DISTANCE = 4.7;
/** El nodo enfocado queda por encima del centro, como la lente de la referencia. */
const FOCUS_LATITUDE = 26;
const BASE_COLOR = '#b8b8b8';
/** Desplazamiento vertical del encuadre (fracción del alto de la pantalla). */
const VIEW_SHIFT = 0.07;
/** En el protector el planeta baja y se aleja un poco para dejar el logo encima. */
const SCREENSAVER_SHIFT = -0.09;
const SCREENSAVER_ZOOM = 1.22;
/** Si el promedio de un cuadro supera esto (≈45 fps), se baja la resolución interna. */
const SLOW_FRAME = 1 / 45;
const MIN_PIXEL_RATIO = 1;

export function latLonToVec3(lat, lon, radius = 1) {
    const la = lat * DEG;
    const lo = lon * DEG;
    return new Vector3(
        Math.cos(la) * Math.sin(lo) * radius,
        Math.sin(la) * radius,
        Math.cos(la) * Math.cos(lo) * radius,
    );
}

/* ------------------------------------------------------------------ */
/* Ruido 3D (value noise) para dibujar "continentes" con curvas de nivel */
/* ------------------------------------------------------------------ */

function hash(x, y, z) {
    let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1440670441);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967295;
}

const fade = (t) => t * t * (3 - 2 * t);

function noise3(x, y, z) {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const zi = Math.floor(z);
    const u = fade(x - xi);
    const v = fade(y - yi);
    const w = fade(z - zi);
    const lerp = MathUtils.lerp;

    const x00 = lerp(hash(xi, yi, zi), hash(xi + 1, yi, zi), u);
    const x10 = lerp(hash(xi, yi + 1, zi), hash(xi + 1, yi + 1, zi), u);
    const x01 = lerp(hash(xi, yi, zi + 1), hash(xi + 1, yi, zi + 1), u);
    const x11 = lerp(hash(xi, yi + 1, zi + 1), hash(xi + 1, yi + 1, zi + 1), u);

    return lerp(lerp(x00, x10, v), lerp(x01, x11, v), w);
}

function fbm(x, y, z) {
    let sum = 0;
    let amp = 0.5;
    let freq = 1;
    for (let i = 0; i < 4; i++) {
        sum += amp * noise3(x * freq, y * freq, z * freq);
        freq *= 2.03;
        amp *= 0.5;
    }
    return sum / 0.9375;
}

const smoothstep = (a, b, x) => {
    const t = MathUtils.clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
};

/* ------------------------------------------------------------------ */
/* Shaders                                                             */
/* ------------------------------------------------------------------ */

const dotVertex = /* glsl */ `
    uniform float uTime;
    uniform float uScale;
    uniform float uScan;
    attribute float aIntensity;
    attribute float aSize;
    attribute float aSeed;
    varying float vIntensity;
    varying float vFacing;
    varying float vScan;

    void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vFacing = normalize(normalMatrix * position).z;

        vec3 world = (modelMatrix * vec4(position, 1.0)).xyz;
        float scanY = 1.35 - mod(uTime * 0.22, 2.7);
        vScan = exp(-pow((world.y - scanY) * 10.0, 2.0)) * uScan;

        float twinkle = 0.82 + 0.18 * sin(uTime * 1.7 + aSeed * 61.0);
        vIntensity = aIntensity * twinkle;

        gl_PointSize = uScale * aSize * (0.75 + 0.5 * aIntensity + vScan * 0.6) / -mv.z;
        gl_Position = projectionMatrix * mv;
    }
`;

const dotFragment = /* glsl */ `
    uniform vec3 uBase;
    uniform vec3 uAccent;
    uniform float uAccentMix;
    uniform float uBackFade;
    varying float vIntensity;
    varying float vFacing;
    varying float vScan;

    void main() {
        vec2 c = gl_PointCoord - 0.5;
        // puntos cuadrados con borde suave: estética de matriz de LEDs
        float d = max(abs(c.x), abs(c.y));
        float core = 1.0 - smoothstep(0.26, 0.5, d);
        if (core < 0.01) discard;

        float facing = smoothstep(-0.45, 0.55, vFacing);
        float alpha = core * (uBackFade + (1.0 - uBackFade) * facing) * (vIntensity + vScan * 0.9);

        float tint = clamp(uAccentMix * (0.8 + vIntensity * 0.4) + vScan * uAccentMix, 0.0, 1.0);
        vec3 color = mix(uBase, uAccent, tint) + vScan * 0.25;

        gl_FragColor = vec4(color, alpha);
    }
`;

const haloVertex = /* glsl */ `
    varying vec3 vNormal;
    void main() {
        vNormal = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
`;

const haloFragment = /* glsl */ `
    uniform vec3 uBase;
    uniform vec3 uAccent;
    uniform float uAccentMix;
    varying vec3 vNormal;
    void main() {
        float rim = pow(1.0 - abs(vNormal.z), 3.2);
        vec3 color = mix(uBase, uAccent, uAccentMix);
        gl_FragColor = vec4(color, rim * 0.42);
    }
`;

/* ------------------------------------------------------------------ */
/* Texturas generadas para los marcadores                              */
/* ------------------------------------------------------------------ */

function makeTexture(draw) {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    draw(ctx, size);
    const texture = new CanvasTexture(canvas);
    texture.needsUpdate = true;
    return texture;
}

const ringTexture = () =>
    makeTexture((ctx, s) => {
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(s / 2, s / 2, s * 0.36, 0, Math.PI * 2);
        ctx.stroke();
        // marcas tipo mira
        ctx.lineWidth = 4;
        for (let i = 0; i < 4; i++) {
            const a = (i * Math.PI) / 2;
            ctx.beginPath();
            ctx.moveTo(s / 2 + Math.cos(a) * s * 0.42, s / 2 + Math.sin(a) * s * 0.42);
            ctx.lineTo(s / 2 + Math.cos(a) * s * 0.5, s / 2 + Math.sin(a) * s * 0.5);
            ctx.stroke();
        }
        ctx.fillStyle = '#fff';
        ctx.fillRect(s / 2 - 7, s / 2 - 7, 14, 14);
    });

const glowTexture = () =>
    makeTexture((ctx, s) => {
        const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
        g.addColorStop(0, 'rgba(255,255,255,1)');
        g.addColorStop(0.25, 'rgba(255,255,255,0.45)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, s, s);
    });

const pulseTexture = () =>
    makeTexture((ctx, s) => {
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(s / 2, s / 2, s * 0.46, 0, Math.PI * 2);
        ctx.stroke();
    });

/* ------------------------------------------------------------------ */
/* Planeta                                                             */
/* ------------------------------------------------------------------ */

export class Planet {
    /**
     * @param {HTMLCanvasElement} canvas
     * @param {Array} apps
     * @param {{ reduceMotion?: boolean, onFrame?: Function, onPick?: Function, onHover?: Function }} options
     */
    constructor(canvas, apps, { reduceMotion = false, onFrame = () => {}, onPick = () => {}, onHover = () => {} } = {}) {
        this.canvas = canvas;
        this.apps = apps;
        this.reduceMotion = reduceMotion;
        this.onFrame = onFrame;
        this.onPick = onPick;
        this.onHover = onHover;
        this.isSmall = Math.min(window.innerWidth, window.innerHeight) < 700;

        // En pantallas de alta densidad el antialias por hardware casi no se nota
        // (los puntos ya son cuadrados) y cuesta mucho: solo se activa en DPR 1.
        const dpr = window.devicePixelRatio || 1;
        this.pixelRatio = Math.min(dpr, 2);
        this.renderer = new WebGLRenderer({ canvas, antialias: dpr < 1.5, alpha: true, powerPreference: 'high-performance' });
        this.renderer.setPixelRatio(this.pixelRatio);
        this.renderer.setClearColor(0x000000, 0);

        this.scene = new Scene();
        this.camera = new PerspectiveCamera(FOV, 1, 0.1, 60);
        this.camera.position.set(0, 0, BASE_DISTANCE);
        this.distance = BASE_DISTANCE;

        this.globe = new Group();
        this.scene.add(this.globe);

        this.rot = { x: 0.32, y: -0.4, tx: 0.32, ty: -0.4, vx: 0, vy: 0 };
        this.zoom = 1;
        this.zoomTarget = 1;
        this.focusing = false;
        this.selectedId = null;
        this.hoveredId = null;
        this.lastInteraction = -10;
        this.raycaster = new Raycaster();
        this.placing = false;
        this.onPlace = () => {};
        this.ghost = null;
        this.paused = false;
        this.looping = false;
        this.screensaver = false;
        this.markerFade = 1;
        this.markerFadeTarget = 1;
        this.viewShift = VIEW_SHIFT;
        this.viewShiftTarget = VIEW_SHIFT;
        this.perf = { frames: -60, time: 0 };
        this.tmp = { world: new Vector3(), proj: new Vector3(), inv: new Matrix4(), ndc: new Vector2(), sphere: new Sphere(new Vector3(), 1) };

        this.accent = new Color(BASE_COLOR);
        this.accentTarget = new Color(BASE_COLOR);
        this.accentMix = 0;
        this.accentMixTarget = 0;

        this.uniforms = {
            uTime: { value: 0 },
            uScale: { value: 1 },
            uScan: { value: reduceMotion ? 0 : 1 },
            uBase: { value: new Color(BASE_COLOR) },
            uAccent: { value: this.accent },
            uAccentMix: { value: 0 },
            uBackFade: { value: 0.1 },
        };

        this.buildSphere();
        this.buildRings();
        this.buildHalo();
        this.buildMarkers();
        this.bindPointer();

        this.resize();
        this.resizeObserver = new ResizeObserver(() => this.resize());
        this.resizeObserver.observe(canvas.parentElement);

        this.timer = new Timer();
        this.tick = this.tick.bind(this);
        this.start();

        // al volver a la pestaña, el primer cuadro trae un delta enorme: no lo medimos
        document.addEventListener('visibilitychange', () => this.resetPerf());
    }

    start() {
        if (this.looping) return;
        this.looping = true;
        requestAnimationFrame(this.tick);
    }

    /** Congela el render (p. ej. mientras la lluvia de código tapa todo). */
    setPaused(paused) {
        if (this.paused === paused) return;
        this.paused = paused;
        if (!paused) {
            this.resetPerf();
            this.start();
        }
    }

    /**
     * Protector de pantalla: los nodos se desvanecen y el planeta gira solo,
     * con el ángulo de reposo, hasta que vuelva la actividad.
     */
    setScreensaver(active) {
        this.screensaver = active;
        this.markerFadeTarget = active ? 0 : 1;
        this.focusing = false;
        this.zoomTarget = active ? SCREENSAVER_ZOOM : 1;
        this.viewShiftTarget = active ? SCREENSAVER_SHIFT : VIEW_SHIFT;
        if (!active) this.lastInteraction = this.timer.getElapsed();
    }

    resetPerf() {
        this.perf.frames = -30;
        this.perf.time = 0;
    }

    /**
     * Calidad adaptativa: si el equipo no sostiene ~45 fps, baja un poco la
     * resolución interna del WebGL (nunca por debajo de 1×). En equipos que van
     * bien no cambia nada.
     */
    measure(raw) {
        if (this.reduceMotion || this.pixelRatio <= MIN_PIXEL_RATIO) return;
        const p = this.perf;
        p.frames++;
        if (p.frames <= 0 || raw > 0.25) return;
        p.time += raw;
        if (p.frames < 90) return;

        if (p.time / p.frames > SLOW_FRAME) {
            this.pixelRatio = Math.max(MIN_PIXEL_RATIO, this.pixelRatio - 0.25);
            this.renderer.setPixelRatio(this.pixelRatio);
            this.resize();
            p.frames = -20;
        } else {
            p.frames = 0;
        }
        p.time = 0;
    }

    /* ---------------------------- construcción ---------------------------- */

    dotMaterial(overrides = {}) {
        return new ShaderMaterial({
            uniforms: { ...this.uniforms, ...overrides },
            vertexShader: dotVertex,
            fragmentShader: dotFragment,
            transparent: true,
            depthWrite: false,
            blending: AdditiveBlending,
        });
    }

    buildSphere() {
        const step = this.isSmall ? 2.9 : 2.15;
        const positions = [];
        const intensity = [];
        const size = [];
        const seed = [];

        const push = (v, i, s) => {
            positions.push(v.x, v.y, v.z);
            intensity.push(i);
            size.push(s);
            seed.push(Math.random());
        };

        // Superficie en filas de latitud: aspecto de matriz de puntos
        for (let lat = -90 + step / 2; lat < 90; lat += step) {
            const count = Math.max(1, Math.round((360 / step) * Math.cos(lat * DEG)));
            const offset = (Math.abs(Math.round(lat / step)) % 2) * 0.5;
            for (let k = 0; k < count; k++) {
                const lon = ((k + offset) / count) * 360 - 180;
                const p = latLonToVec3(lat, lon, 1);

                const n = fbm(p.x * 1.55 + 7.1, p.y * 1.55 - 3.3, p.z * 1.55 + 1.7);
                const land = smoothstep(0.5, 0.56, n);
                // curvas de nivel concéntricas, como el patrón de la referencia
                const contour = 1 - smoothstep(0.004, 0.009, Math.abs(((n * 7) % 1) - 0.5) / 7);
                const coast = 1 - smoothstep(0.004, 0.011, Math.abs(n - 0.53));
                const sparkle = Math.random() < 0.015 ? 0.8 : 0;

                const value = 0.07 + land * 0.38 + contour * land * 0.7 + coast * 0.9 + sparkle;
                push(p, Math.min(value, 1.3), land > 0.5 || coast > 0.3 ? 0.0165 : 0.0115);
            }
        }

        // Retícula: meridianos y paralelos punteados cada 30°
        const gStep = this.isSmall ? 1.6 : 1.1;
        for (let lon = -180; lon < 180; lon += 30) {
            for (let lat = -88; lat <= 88; lat += gStep) {
                push(latLonToVec3(lat, lon, 1.006), 0.42, 0.0105);
            }
        }
        for (let lat = -60; lat <= 60; lat += 30) {
            const circ = Math.cos(lat * DEG);
            const n = Math.round((360 / gStep) * circ);
            for (let k = 0; k < n; k++) {
                push(latLonToVec3(lat, (k / n) * 360, 1.006), lat === 0 ? 0.62 : 0.42, 0.0105);
            }
        }

        const geometry = new BufferGeometry();
        geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
        geometry.setAttribute('aIntensity', new BufferAttribute(new Float32Array(intensity), 1));
        geometry.setAttribute('aSize', new BufferAttribute(new Float32Array(size), 1));
        geometry.setAttribute('aSeed', new BufferAttribute(new Float32Array(seed), 1));

        this.sphere = new Points(geometry, this.dotMaterial());
        this.globe.add(this.sphere);
    }

    buildRings() {
        this.rings = new Group();
        this.rings.rotation.set(1.2, 0, 0.32);
        this.scene.add(this.rings);

        const ring = (radius, count, filter, intensity, dotSize) => {
            const positions = [];
            const values = [];
            const sizes = [];
            const seeds = [];
            for (let i = 0; i < count; i++) {
                const a = (i / count) * Math.PI * 2;
                if (!filter(a, i)) continue;
                positions.push(Math.cos(a) * radius, Math.sin(a) * radius, 0);
                values.push(intensity);
                sizes.push(dotSize);
                seeds.push(Math.random());
            }
            const geometry = new BufferGeometry();
            geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
            geometry.setAttribute('aIntensity', new BufferAttribute(new Float32Array(values), 1));
            geometry.setAttribute('aSize', new BufferAttribute(new Float32Array(sizes), 1));
            geometry.setAttribute('aSeed', new BufferAttribute(new Float32Array(seeds), 1));
            return new Points(geometry, this.dotMaterial({ uScan: { value: 0 }, uBackFade: { value: 0.25 } }));
        };

        this.ringInner = ring(1.36, 540, (a) => Math.sin(a * 3) < 0.82, 0.55, 0.011);
        this.ringOuter = ring(1.58, 720, (_a, i) => i % 12 < 5, 0.35, 0.0095);
        this.rings.add(this.ringInner, this.ringOuter);
    }

    buildHalo() {
        const material = new ShaderMaterial({
            uniforms: this.uniforms,
            vertexShader: haloVertex,
            fragmentShader: haloFragment,
            transparent: true,
            depthWrite: false,
            blending: AdditiveBlending,
        });
        this.halo = new Mesh(new SphereGeometry(1.04, 64, 48), material);
        this.scene.add(this.halo);

        // núcleo oscuro: tapa el código del fondo y atenúa la cara trasera
        this.core = new Mesh(
            new SphereGeometry(0.985, 48, 32),
            new MeshBasicMaterial({ color: 0x030303, transparent: true, opacity: 0.8, depthWrite: false }),
        );
        this.core.renderOrder = -1;
        this.scene.add(this.core);
    }

    buildMarkers() {
        this.textures = { ring: ringTexture(), glow: glowTexture(), pulse: pulseTexture() };
        this.markers = [];
        this.apps.forEach((app) => this.addMarker(app));
    }

    /** Crea los objetos 3D de un nodo (línea, halo en la base, mira y onda). */
    createMarkerObjects(lat, lon, hex) {
        const color = new Color(hex);
        const group = new Group();
        const base = latLonToVec3(lat, lon, 1.0);
        const tip = latLonToVec3(lat, lon, 1.2);

        const line = new Line(
            new BufferGeometry().setFromPoints([base, tip]),
            new LineBasicMaterial({ color, transparent: true, opacity: 0.9, blending: AdditiveBlending, depthWrite: false }),
        );

        const spriteMat = (map, opacity) =>
            new SpriteMaterial({ map, color, transparent: true, opacity, blending: AdditiveBlending, depthWrite: false, depthTest: false });

        const halo = new Sprite(spriteMat(this.textures.glow, 0.9));
        halo.position.copy(base);
        halo.scale.setScalar(0.16);

        const head = new Sprite(spriteMat(this.textures.ring, 1));
        head.position.copy(tip);
        head.scale.setScalar(0.085);

        const wave = new Sprite(spriteMat(this.textures.pulse, 0.8));
        wave.position.copy(tip);
        wave.scale.setScalar(0.085);

        group.add(line, halo, head, wave);
        this.globe.add(group);

        return { group, line, halo, head, wave, tip };
    }

    disposeMarkerObjects(objects) {
        this.globe.remove(objects.group);
        objects.line.geometry.dispose();
        for (const obj of [objects.line, objects.halo, objects.head, objects.wave]) obj.material.dispose();
    }

    addMarker(app) {
        const marker = {
            id: app.id,
            app,
            ...this.createMarkerObjects(app.lat, app.lon, app.color),
            phase: Math.random(),
            emphasis: 0,
            screen: { x: 0, y: 0, visible: 0 },
        };
        this.markers.push(marker);
        return marker;
    }

    removeMarker(id) {
        const index = this.markers.findIndex((m) => m.id === id);
        if (index === -1) return;
        this.disposeMarkerObjects(this.markers[index]);
        this.markers.splice(index, 1);
        if (this.selectedId === id) this.selectedId = null;
        if (this.hoveredId === id) this.hoveredId = null;
    }

    /* ---------------------- ubicar un nodo nuevo (admin) ------------------ */

    /** Activa/desactiva el modo en que un clic en el planeta devuelve lat/lon. */
    setPlacing(active, onPlace = () => {}) {
        this.placing = active;
        this.onPlace = onPlace;
        this.canvas.classList.toggle('is-placing', active);
        if (!active) this.clearGhost();
    }

    /** Convierte un punto de la pantalla en lat/lon sobre la superficie (o null si no toca el planeta). */
    latLonAt(clientX, clientY) {
        const { ndc, sphere, inv, proj } = this.tmp;
        const rect = this.canvas.getBoundingClientRect();
        ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
        this.raycaster.setFromCamera(ndc, this.camera);
        const hit = this.raycaster.ray.intersectSphere(sphere, proj);
        if (!hit) return null;

        const local = hit.applyMatrix4(inv.copy(this.globe.matrixWorld).invert()).normalize();
        return {
            lat: MathUtils.clamp(Math.asin(local.y) / DEG, -85, 85),
            lon: Math.atan2(local.x, local.z) / DEG,
        };
    }

    /** Nodo de vista previa mientras el admin elige la ubicación. */
    setGhost(lat, lon, hex) {
        this.clearGhost();
        this.ghost = { ...this.createMarkerObjects(lat, lon, hex), phase: 0, screen: { x: 0, y: 0, visible: 0 } };
    }

    setGhostColor(hex) {
        if (!this.ghost) return;
        for (const obj of [this.ghost.line, this.ghost.halo, this.ghost.head, this.ghost.wave]) obj.material.color.set(hex);
    }

    clearGhost() {
        if (!this.ghost) return;
        this.disposeMarkerObjects(this.ghost);
        this.ghost = null;
    }

    /* ----------------------------- interacción ---------------------------- */

    bindPointer() {
        const el = this.canvas;
        let dragging = false;
        let moved = 0;
        let lastX = 0;
        let lastY = 0;

        el.addEventListener('pointerdown', (e) => {
            dragging = true;
            moved = 0;
            lastX = e.clientX;
            lastY = e.clientY;
            this.rot.vx = this.rot.vy = 0;
            el.setPointerCapture(e.pointerId);
            el.classList.add('is-dragging');
        });

        el.addEventListener('pointermove', (e) => {
            if (!dragging) {
                if (this.placing) {
                    el.style.cursor = this.latLonAt(e.clientX, e.clientY) ? 'crosshair' : 'grab';
                    return;
                }
                const hit = this.hitTest(e.clientX, e.clientY);
                el.style.cursor = hit ? 'pointer' : 'grab';
                this.setHovered(hit, true);
                return;
            }
            const dx = e.clientX - lastX;
            const dy = e.clientY - lastY;
            lastX = e.clientX;
            lastY = e.clientY;
            moved += Math.abs(dx) + Math.abs(dy);

            if (moved > 4) {
                this.focusing = false;
                this.lastInteraction = this.timer.getElapsed();
                const k = 0.0055;
                this.rot.ty += dx * k;
                this.rot.tx = MathUtils.clamp(this.rot.tx + dy * k, -1.15, 1.15);
                this.rot.vy = dx * k;
                this.rot.vx = dy * k;
            }
        });

        const end = (e) => {
            if (!dragging) return;
            dragging = false;
            el.classList.remove('is-dragging');
            if (moved > 4) return;
            if (this.placing) {
                const point = this.latLonAt(e.clientX, e.clientY);
                if (point) this.onPlace(point);
                return;
            }
            this.onPick(this.hitTest(e.clientX, e.clientY));
        };
        el.addEventListener('pointerup', end);
        el.addEventListener('pointercancel', () => {
            dragging = false;
            el.classList.remove('is-dragging');
        });
        el.addEventListener('pointerleave', () => {
            if (!dragging) this.setHovered(null, true);
        });
    }

    hitTest(clientX, clientY) {
        const rect = this.canvas.getBoundingClientRect();
        const x = clientX - rect.left;
        const y = clientY - rect.top;
        let best = null;
        let bestDist = 34;
        for (const m of this.markers) {
            if (m.screen.visible < 0.35) continue;
            const d = Math.hypot(m.screen.x - x, m.screen.y - y);
            if (d < bestDist) {
                bestDist = d;
                best = m.id;
            }
        }
        return best;
    }

    /* ------------------------------ API pública --------------------------- */

    focus(app) {
        const target = -app.lon * DEG;
        // gira por el camino más corto
        let delta = (target - this.rot.ty) % (Math.PI * 2);
        if (delta > Math.PI) delta -= Math.PI * 2;
        if (delta < -Math.PI) delta += Math.PI * 2;
        this.rot.ty += delta;
        this.rot.tx = MathUtils.clamp((app.lat - FOCUS_LATITUDE) * DEG, -1.15, 1.15);
        this.rot.vx = this.rot.vy = 0;
        this.focusing = true;
        this.zoomTarget = 0.9;
    }

    release() {
        this.focusing = false;
        this.zoomTarget = 1;
        this.lastInteraction = this.timer.getElapsed();
    }

    setAccent(hex, mix = 1) {
        this.accentTarget.set(hex);
        this.accentMixTarget = mix;
    }

    setSelected(id) {
        this.selectedId = id;
    }

    setHovered(id, fromCanvas = false) {
        if (this.hoveredId === id) return;
        this.hoveredId = id;
        if (fromCanvas) this.onHover(id);
    }

    /** Latitud/longitud que mira hacia la cámara (para el HUD). */
    viewCoordinates() {
        const lat = MathUtils.clamp(this.rot.x / DEG, -90, 90);
        let lon = -this.rot.y / DEG;
        lon = ((((lon + 180) % 360) + 360) % 360) - 180;
        return { lat, lon };
    }

    /* -------------------------------- render ------------------------------ */

    resize() {
        const parent = this.canvas.parentElement;
        const w = parent.clientWidth;
        const h = parent.clientHeight;
        if (!w || !h) return;

        this.renderer.setSize(w, h, false);
        this.camera.aspect = w / h;
        this.width = w;
        this.height = h;

        // en pantallas verticales alejamos la cámara para que el planeta quepa
        const halfTan = Math.tan((FOV / 2) * DEG);
        this.distance = Math.max(BASE_DISTANCE, 1.42 / (halfTan * this.camera.aspect));
        // sube el planeta un poco para dejar aire al titular inferior
        this.camera.setViewOffset(w, h, 0, h * this.viewShift, w, h);
        this.camera.updateProjectionMatrix();

        this.uniforms.uScale.value = (h * this.renderer.getPixelRatio()) / (2 * halfTan);
    }

    tick(now) {
        if (this.paused) {
            this.looping = false;
            return;
        }
        requestAnimationFrame(this.tick);
        this.timer.update(now);
        const raw = this.timer.getDelta();
        const dt = Math.min(raw, 0.05);
        this.measure(raw);
        const t = this.timer.getElapsed();
        const r = this.rot;

        // rotación: inercia, auto-giro o enfoque
        if (!this.focusing) {
            r.ty += r.vy;
            r.tx = MathUtils.clamp(r.tx + r.vx, -1.15, 1.15);
            r.vy *= 0.93;
            r.vx *= 0.9;
            const idle = this.screensaver || t - this.lastInteraction > 2.5;
            if (idle && !this.reduceMotion && this.selectedId === null && !this.placing) {
                r.ty += dt * (this.screensaver ? 0.1 : 0.07);
                r.tx += (0.32 - r.tx) * dt * 0.4;
            }
        }
        const ease = 1 - Math.exp(-dt * (this.focusing ? 3.2 : 7));
        r.x += (r.tx - r.x) * ease;
        r.y += (r.ty - r.y) * ease;
        this.globe.rotation.set(r.x, r.y, 0);

        // zoom
        this.zoom += (this.zoomTarget - this.zoom) * (1 - Math.exp(-dt * 2.5));

        // encuadre vertical (solo cambia al entrar/salir del protector)
        if (this.viewShift !== this.viewShiftTarget) {
            this.viewShift += (this.viewShiftTarget - this.viewShift) * (1 - Math.exp(-dt * 2.5));
            if (Math.abs(this.viewShiftTarget - this.viewShift) < 0.0005) this.viewShift = this.viewShiftTarget;
            this.camera.setViewOffset(this.width, this.height, 0, this.height * this.viewShift, this.width, this.height);
            this.camera.updateProjectionMatrix();
        }
        this.camera.position.z = this.distance * this.zoom;

        // color de acento
        const ca = 1 - Math.exp(-dt * 3);
        this.accent.lerp(this.accentTarget, ca);
        this.accentMix += (this.accentMixTarget - this.accentMix) * ca;
        this.uniforms.uAccentMix.value = this.accentMix;
        this.uniforms.uTime.value = this.reduceMotion ? 0 : t;

        if (!this.reduceMotion) {
            this.rings.rotation.z += dt * 0.035;
            this.ringOuter.rotation.z -= dt * 0.05;
        }

        this.globe.updateMatrixWorld();
        this.updateMarkers(t, dt);

        this.renderer.render(this.scene, this.camera);
        this.onFrame(this.markers, this.viewCoordinates());
    }

    updateMarkers(t, dt) {
        const { world, proj } = this.tmp;

        // desvanecido global de los nodos (protector de pantalla)
        this.markerFade += (this.markerFadeTarget - this.markerFade) * (1 - Math.exp(-dt * 2.2));
        if (Math.abs(this.markerFadeTarget - this.markerFade) < 0.002) this.markerFade = this.markerFadeTarget;
        const fade = this.markerFade;
        const show = fade > 0;

        for (const m of this.markers) {
            // con fade 0 no se dibujan (ahorra draw calls), pero se siguen proyectando
            if (m.group.visible !== show) m.group.visible = show;
            world.copy(m.tip).applyMatrix4(this.globe.matrixWorld);
            const facing = world.z / world.length();
            const visible = smoothstep(-0.05, 0.3, facing);

            const active = m.id === this.selectedId || m.id === this.hoveredId;
            m.emphasis += ((active ? 1 : 0) - m.emphasis) * (1 - Math.exp(-dt * 8));
            const dim = (this.selectedId && m.id !== this.selectedId ? 0.45 : 1) * fade;

            m.head.scale.setScalar(0.085 + m.emphasis * 0.05);
            m.head.material.opacity = visible * dim;
            m.line.material.opacity = (0.25 + visible * 0.7) * dim;
            m.halo.material.opacity = (0.35 + visible * 0.55) * dim;

            const p = this.reduceMotion ? 0.5 : (t * 0.55 + m.phase) % 1;
            m.wave.scale.setScalar(0.085 + p * (0.22 + m.emphasis * 0.12));
            m.wave.material.opacity = (1 - p) * visible * dim * 0.9;

            proj.copy(world).project(this.camera);
            m.screen.x = (proj.x * 0.5 + 0.5) * this.width;
            m.screen.y = (-proj.y * 0.5 + 0.5) * this.height;
            m.screen.visible = visible;
        }

        if (this.ghost) {
            const g = this.ghost;
            world.copy(g.tip).applyMatrix4(this.globe.matrixWorld);
            const visible = smoothstep(-0.05, 0.3, world.z / world.length());
            const blink = this.reduceMotion ? 1 : 0.55 + 0.45 * Math.sin(t * 8);
            g.head.scale.setScalar(0.11);
            g.head.material.opacity = visible * blink;
            g.line.material.opacity = 0.3 + visible * 0.7;
            g.halo.material.opacity = 0.4 + visible * 0.6;
            const p = this.reduceMotion ? 0.5 : (t * 0.9) % 1;
            g.wave.scale.setScalar(0.1 + p * 0.4);
            g.wave.material.opacity = (1 - p) * visible;
        }
    }
}

import { CodeStorm } from './code-fade.js';

/**
 * Sesiones del portal: login global con dos modos.
 *   USER  (por defecto) → cuenta compartida; permite abrir las aplicaciones.
 *   ADMIN (botón ¿ADMIN?) → además agrega y elimina sitios, y cambia las contraseñas.
 *
 * El acceso es secreto: no hay ningún botón visible. Se abre solo con
 * Ctrl + ↑ o tocando 5 veces seguidas el isotipo de Cybertec.
 */
const TAPS_NEEDED = 5;
const TAP_GAP = 1200;

/** Cuánto se ve el "Bye Bye :)" antes de ir a la página principal (ms). */
const GOODBYE_TIME = 1500;

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

/**
 * @param {{
 *   role: 'user' | 'admin' | null,
 *   routes: { login: string, adminLogin: string, logout: string, apps: string, password: string },
 *   planet: import('./planet.js').Planet | null,
 *   reduceMotion: boolean,
 *   setBackdropPaused?: (paused: boolean) => void,
 *   portal: { addApp: Function, removeApp: Function, setApps: Function, select: Function, deselect: Function, selected: Function, refresh: Function },
 * }} ctx
 */
export function initAdmin({ role: initialRole = null, routes, planet, reduceMotion, portal, setBackdropPaused = () => {} }) {
    const body = document.body;
    const storm = new CodeStorm($('#code-fade'), {
        reduceMotion,
        // in: la lluvia cae y tapa → el portal se congela (casi no se ve y así
        // la lluvia tiene todo el rendimiento). rain/static: totalmente tapado →
        // ni se pinta. out/idle: vuelve a animarse antes de quedar a la vista.
        onStateChange: (state) => {
            const covering = state === 'in' || state === 'rain' || state === 'static';
            setBackdropPaused(covering);
            body.classList.toggle('is-covered', state === 'rain' || state === 'static');
        },
    });
    const login = $('#admin-login');
    const loginForm = $('#admin-login-form');
    const loginError = $('#admin-login-error');
    const drawer = $('#admin-drawer');
    const siteForm = $('#site-form');
    const siteError = $('#site-form-error');
    const passwordDrawer = $('#password-drawer');
    const passwordForm = $('#password-form');
    const passwordError = $('#password-form-error');
    const deleteBtn = $('#detail-delete');
    const toastEl = $('#toast');

    let role = initialRole;
    let loginMode = 'user';
    let busy = false;
    let csrf = $('meta[name="csrf-token"]')?.content ?? '';

    /* ------------------------------------------------------------ util */

    let toastTimer;
    const toast = (message) => {
        toastEl.textContent = message;
        toastEl.hidden = false;
        toastEl.classList.remove('is-visible');
        void toastEl.offsetWidth;
        toastEl.classList.add('is-visible');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => {
            toastEl.classList.remove('is-visible');
            setTimeout(() => (toastEl.hidden = true), 300);
        }, 3200);
    };

    async function request(url, { method = 'POST', data } = {}) {
        const response = await fetch(url, {
            method,
            credentials: 'same-origin',
            headers: {
                Accept: 'application/json',
                'Content-Type': 'application/json',
                'X-CSRF-TOKEN': csrf,
                'X-Requested-With': 'XMLHttpRequest',
            },
            body: data ? JSON.stringify(data) : undefined,
        });

        let json = {};
        try {
            json = await response.json();
        } catch {
            /* respuesta sin JSON */
        }

        if (response.status === 419) {
            json.message = 'La sesión expiró. Recarga la página e inténtalo de nuevo.';
        }
        if (!response.ok && !json.message) {
            json.message = 'Algo salió mal. Inténtalo de nuevo.';
        }

        return { ok: response.ok, status: response.status, json };
    }

    const firstErrors = (json) =>
        json.errors ? Object.values(json.errors).map((list) => list[0]).join(' ') : json.message;

    const setRole = (value) => {
        role = value;
        body.classList.toggle('is-user', Boolean(value));
        body.classList.toggle('is-admin', value === 'admin');
        portal.refresh();
    };

    /* ----------------------------------------------- combinación secreta */

    document.addEventListener(
        'keydown',
        (e) => {
            if (e.key !== 'ArrowUp' || !e.ctrlKey || e.altKey || e.metaKey || e.shiftKey || e.repeat) return;
            if (e.target.closest?.('input, textarea, select, [contenteditable]')) return;

            e.preventDefault();
            unlock();
        },
        true,
    );

    // táctil: 5 toques seguidos sobre el isotipo (cada uno a menos de
    // TAP_GAP ms del anterior; así no importa si el celular va lento)
    let taps = 0;
    let lastTap = 0;
    $('.brand')?.addEventListener('click', (e) => {
        e.preventDefault();
        const now = Date.now();
        taps = now - lastTap < TAP_GAP ? taps + 1 : 1;
        lastTap = now;
        if (taps >= TAPS_NEEDED) {
            taps = 0;
            unlock();
        } else if (taps === 1) {
            portal.deselect();
        }
    });

    /** Atajo: sin sesión → login USER; con USER → login ADMIN; con ADMIN → agregar sitio. */
    function unlock() {
        if (role === 'admin') {
            openDrawer();
            return;
        }
        openLogin(role === 'user' ? 'admin' : 'user');
    }

    /** La lluvia cubre la pantalla y el login aparece en medio (USER por defecto). */
    function openLogin(nextMode = 'user') {
        if (busy) return;
        if (!login.hidden) {
            setMode(nextMode);
            return;
        }

        busy = true;
        portal.deselect();
        storm.cover({ onCovered: () => showLogin(nextMode) }).then(() => {
            busy = false;
            setTimeout(() => loginForm.elements.identity.focus(), reduceMotion ? 0 : 450);
        });
    }

    /* ------------------------------------------------------------ login */

    const wait = (ms) => new Promise((r) => setTimeout(r, reduceMotion ? 0 : ms));
    const panel = login.querySelector('.admin-login__panel');
    const roleWord = $('#login-role');
    const switchBtn = $('#login-switch');

    const MODES = {
        user: { kicker: 'acceso de usuario // cybertec', word: 'USER', label: 'Usuario', type: 'text', other: '¿ADMIN?' },
        admin: { kicker: 'acceso restringido // nivel root', word: 'ADMIN', label: 'Correo', type: 'email', other: '¿USER?' },
    };

    /** Cambia entre login de usuario y de administrador. */
    function setMode(next, animate = true) {
        loginMode = next;
        const m = MODES[next];
        const identity = loginForm.elements.identity;

        login.dataset.mode = next;
        $('#login-kicker').textContent = m.kicker;
        roleWord.textContent = m.word;
        roleWord.dataset.text = m.word;
        $('#login-id-label').textContent = m.label;
        identity.type = m.type;
        identity.value = '';
        loginForm.elements.password.value = '';
        loginError.textContent = '';
        switchBtn.textContent = m.other;

        if (animate) {
            panel.classList.remove('is-switching');
            void panel.offsetWidth;
            panel.classList.add('is-switching');
            identity.focus();
        }
    }

    switchBtn.addEventListener('click', () => setMode(loginMode === 'user' ? 'admin' : 'user'));
    panel.addEventListener('animationend', (e) => {
        if (e.animationName === 'login-switch') panel.classList.remove('is-switching');
    });

    function showLogin(nextMode = 'user') {
        loginForm.reset();
        setMode(nextMode, false);
        login.classList.remove('is-granted', 'is-leaving');
        login.hidden = false;
        body.classList.add('admin-login-open');
    }

    /** Desvanece el panel del login (la lluvia sigue detrás). */
    async function fadeOutPanel() {
        login.classList.add('is-leaving');
        await wait(320);
        login.hidden = true;
        login.classList.remove('is-leaving', 'is-granted');
        body.classList.remove('admin-login-open');
    }

    /** Cancelar: el panel se va y la lluvia drena revelando el portal. */
    async function hideLogin() {
        if (login.hidden || busy) return;
        busy = true;
        await fadeOutPanel();
        await storm.drain();
        busy = false;
    }

    loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (busy) return;

        const identity = loginForm.elements.identity.value.trim();
        const password = loginForm.elements.password.value;
        if (!identity || !password) {
            fail(loginMode === 'admin' ? 'Escribe tu correo y tu contraseña.' : 'Escribe tu usuario y tu contraseña.');
            return;
        }

        busy = true;
        const submit = loginForm.querySelector('[type="submit"]');
        submit.disabled = true;
        submit.querySelector('span').textContent = 'Verificando…';

        const { ok, json } = loginMode === 'admin'
            ? await request(routes.adminLogin, { data: { email: identity, password } })
            : await request(routes.login, { data: { username: identity, password } });

        submit.disabled = false;
        submit.querySelector('span').textContent = 'Acceder';

        if (!ok) {
            busy = false;
            loginForm.elements.password.value = '';
            fail(firstErrors(json));
            return;
        }

        // la sesión se regeneró: el token CSRF del meta sigue siendo válido
        // (Laravel lo conserva al regenerar el id), pero lo refrescamos al salir.
        login.classList.add('is-granted');
        loginError.textContent = '';
        await wait(750);

        // el panel se va, el portal recibe las URLs bajo la lluvia y esta drena
        await fadeOutPanel();
        portal.setApps(json.apps ?? []);
        setRole(json.role);
        await storm.drain();
        busy = false;
        toast(json.role === 'admin' ? 'Modo administrador activado' : 'Sesión iniciada: ya puedes abrir las aplicaciones');
    });

    function fail(message) {
        loginError.textContent = message;
        const panel = login.querySelector('.admin-login__panel');
        panel.classList.remove('is-shaking');
        void panel.offsetWidth;
        panel.classList.add('is-shaking');
    }

    $$('[data-admin-close]').forEach((btn) => btn.addEventListener('click', hideLogin));
    login.addEventListener('click', (e) => {
        if (e.target === login) hideLogin();
    });

    /* ------------------------------------- volver a la página principal */

    const goodbye = $('#goodbye');

    $('#go-home').addEventListener('click', async (e) => {
        // Ctrl/Mayús + clic: el navegador lo abre en otra pestaña, sin despedida
        if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        if (busy) return;

        busy = true;
        const url = e.currentTarget.href;
        closeDrawer();
        closePasswords();
        portal.deselect();
        await storm.cover({ onCovered: () => (goodbye.hidden = false) });
        // también con movimiento reducido: hay que alcanzar a leerlo
        await new Promise((r) => setTimeout(r, GOODBYE_TIME));
        goodbye.classList.add('is-granted');
        await wait(350);
        window.location.assign(url);
    });

    // con "Atrás" el navegador puede restaurar la página tal como quedó
    window.addEventListener('pageshow', async (e) => {
        if (!e.persisted || goodbye.hidden) return;
        goodbye.hidden = true;
        goodbye.classList.remove('is-granted');
        await storm.drain();
        busy = false;
    });

    /* ------------------------------------------------------ barra admin */

    $('#admin-add').addEventListener('click', openDrawer);

    $$('[data-logout]').forEach((btn) =>
        btn.addEventListener('click', async () => {
            const { ok, json } = await request(routes.logout);
            if (json.token) {
                csrf = json.token;
                $('meta[name="csrf-token"]')?.setAttribute('content', csrf);
            }
            if (ok) {
                closeDrawer();
                closePasswords();
                portal.deselect();
                portal.setApps(json.apps ?? []); // vuelve la lista sin URLs
                setRole(null);
                toast('Sesión cerrada');
            }
        }),
    );

    /* -------------------------------------------------- agregar sitio */

    const mode = () => siteForm.elements.position_mode.value;

    function openDrawer() {
        closePasswords();
        portal.deselect();
        drawer.hidden = false;
        body.classList.add('drawer-open');
        siteError.textContent = '';
        applyMode();
        setTimeout(() => siteForm.elements.name.focus(), 50);
    }

    function closeDrawer() {
        if (drawer.hidden) return;
        drawer.hidden = true;
        body.classList.remove('drawer-open', 'is-placing');
        planet?.setPlacing(false);
        planet?.release();
    }

    function applyMode() {
        const current = mode();
        $$('[data-mode]', siteForm).forEach((el) => {
            el.hidden = !el.dataset.mode.split(' ').includes(current);
        });

        const placing = current === 'pick';
        body.classList.toggle('is-placing', placing);
        planet?.setPlacing(placing, onPlace);
        if (current === 'random') planet?.clearGhost();
        if (current !== 'random') previewFromInputs();
    }

    function onPlace({ lat, lon }) {
        siteForm.elements.lat.value = lat.toFixed(2);
        siteForm.elements.lon.value = lon.toFixed(2);
        planet?.setGhost(lat, lon, siteForm.elements.color.value);
    }

    function previewFromInputs() {
        const lat = parseFloat(siteForm.elements.lat.value);
        const lon = parseFloat(siteForm.elements.lon.value);
        if (Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 85 && Math.abs(lon) <= 180) {
            planet?.setGhost(lat, lon, siteForm.elements.color.value);
            if (mode() === 'coords') planet?.focus({ lat, lon });
        } else {
            planet?.clearGhost();
        }
    }

    siteForm.addEventListener('change', (e) => {
        if (e.target.name === 'position_mode') applyMode();
    });

    ['lat', 'lon'].forEach((name) => siteForm.elements[name].addEventListener('input', previewFromInputs));

    ['color', 'color_alt'].forEach((name) => {
        const input = siteForm.elements[name];
        input.addEventListener('input', () => {
            input.nextElementSibling.textContent = input.value;
            if (name === 'color') planet?.setGhostColor(input.value);
        });
    });

    siteForm.elements.code.addEventListener('input', (e) => {
        e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
    });

    $$('[data-drawer-close]').forEach((btn) => btn.addEventListener('click', closeDrawer));

    siteForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (busy) return;
        siteError.textContent = '';

        const f = siteForm.elements;
        const current = mode();
        const lat = f.lat.value === '' ? null : Number(f.lat.value);
        const lon = f.lon.value === '' ? null : Number(f.lon.value);

        if (current === 'pick' && (lat === null || lon === null)) {
            siteError.textContent = 'Haz clic en el planeta para elegir dónde va el nodo.';
            return;
        }

        busy = true;
        const submit = siteForm.querySelector('[type="submit"]');
        submit.disabled = true;

        const { ok, json } = await request(routes.apps, {
            data: {
                name: f.name.value.trim(),
                url: f.url.value.trim(),
                category: f.category.value.trim() || null,
                description: f.description.value.trim() || null,
                code: f.code.value.trim() || null,
                color: f.color.value,
                color_alt: f.color_alt.value,
                position: current === 'random' ? 'random' : 'manual',
                lat: current === 'random' ? null : lat,
                lon: current === 'random' ? null : lon,
            },
        });

        submit.disabled = false;
        busy = false;

        if (!ok) {
            siteError.textContent = firstErrors(json);
            return;
        }

        closeDrawer();
        planet?.clearGhost();
        siteForm.reset();
        siteForm.querySelectorAll('.color-input code').forEach((code, i) => (code.textContent = i === 0 ? '#00e5ff' : '#0a0a0a'));

        portal.addApp(json.app);
        portal.select(json.app.id);
        toast(`Nodo "${json.app.name}" creado`);
    });

    /* ---------------------------------------------- cambiar contraseñas */

    $('#admin-passwords').addEventListener('click', openPasswords);

    function openPasswords() {
        closeDrawer();
        portal.deselect();
        passwordForm.reset();
        passwordError.textContent = '';
        passwordDrawer.hidden = false;
        body.classList.add('drawer-open');
        setTimeout(() => passwordForm.elements.current_password.focus(), 50);
    }

    function closePasswords() {
        if (passwordDrawer.hidden) return;
        passwordDrawer.hidden = true;
        passwordForm.reset(); // no deja contraseñas escritas en la página
        body.classList.remove('drawer-open');
    }

    $$('[data-password-close]').forEach((btn) => btn.addEventListener('click', closePasswords));

    passwordForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (busy) return;
        passwordError.textContent = '';

        const f = passwordForm.elements;
        const account = f.account.value;

        busy = true;
        const submit = passwordForm.querySelector('[type="submit"]');
        submit.disabled = true;

        const { ok, json } = await request(routes.password, {
            method: 'PUT',
            data: {
                account,
                current_password: f.current_password.value,
                password: f.password.value,
                password_confirmation: f.password_confirmation.value,
            },
        });

        submit.disabled = false;
        busy = false;

        if (!ok) {
            passwordError.textContent = firstErrors(json);
            return;
        }

        closePasswords();
        toast(account === 'admin' ? 'Tu contraseña se cambió' : 'La contraseña del usuario se cambió');
    });

    /* --------------------------------------------------- eliminar nodo */

    let confirmTimer;
    deleteBtn.addEventListener('click', async () => {
        const app = portal.selected();
        if (!app?.custom) return;

        if (!deleteBtn.classList.contains('is-confirm')) {
            deleteBtn.classList.add('is-confirm');
            deleteBtn.textContent = `¿Eliminar "${app.name}"? Pulsa de nuevo`;
            clearTimeout(confirmTimer);
            confirmTimer = setTimeout(resetDelete, 3500);
            return;
        }

        resetDelete();
        const { ok, json } = await request(`${routes.apps}/${encodeURIComponent(app.id)}`, { method: 'DELETE' });
        if (!ok) {
            toast(json.message);
            return;
        }
        portal.deselect();
        portal.removeApp(app.id);
        toast(`Nodo "${app.name}" eliminado`);
    });

    function resetDelete() {
        clearTimeout(confirmTimer);
        deleteBtn.classList.remove('is-confirm');
        deleteBtn.textContent = 'Eliminar nodo';
    }

    /* ----------------------------------------------------------- Escape */

    document.addEventListener(
        'keydown',
        (e) => {
            if (e.key !== 'Escape') return;
            if (!login.hidden && !busy) {
                e.stopPropagation();
                hideLogin();
            } else if (!drawer.hidden) {
                e.stopPropagation();
                closeDrawer();
            } else if (!passwordDrawer.hidden) {
                e.stopPropagation();
                closePasswords();
            }
        },
        true,
    );

    return {
        isAdmin: () => role === 'admin',
        role: () => role,
        openLogin,
        isBusy: () => storm.active || !login.hidden || !drawer.hidden || !passwordDrawer.hidden,
        resetDelete,
    };
}

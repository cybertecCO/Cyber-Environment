<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <meta name="theme-color" content="#050505">
    <meta name="csrf-token" content="{{ csrf_token() }}">
    <meta name="description" content="{{ $portal['name'] }} · Portal interno de {{ $portal['company'] }}">
    <title>{{ $portal['name'] }} · {{ $portal['company'] }}</title>
    <link rel="icon" href="{{ asset('favicon.ico') }}" sizes="16x16 32x32 48x48">
    <link rel="icon" href="{{ asset('favicon.png') }}" type="image/png" sizes="64x64">
    <link rel="apple-touch-icon" href="{{ asset('apple-touch-icon.png') }}">

    @fonts
    @vite(['resources/css/portal.css', 'resources/js/portal.js'])

    <script>
        window.CYBER_ENV = {{ Js::from([
            'apps' => $apps,
            'role' => $role,
            'screensaverMinutes' => $portal['screensaver_minutes'] ?? 3,
            'routes' => [
                'login' => route('login'),
                'adminLogin' => route('admin.login'),
                'logout' => route('logout'),
                'apps' => route('admin.apps.store'),
                'password' => route('admin.password.update'),
            ],
        ]) }};
    </script>
</head>
<body class="is-booting{{ $role ? ' is-user' : '' }}{{ $role === 'admin' ? ' is-admin' : '' }}">

    {{-- Capas de fondo --}}
    <canvas id="code-layer" class="layer layer--code" aria-hidden="true"></canvas>
    <div class="layer layer--glow" aria-hidden="true"></div>

    <div id="stage" class="layer layer--stage">
        <canvas id="planet" aria-label="Planeta interactivo con las aplicaciones de {{ $portal['company'] }}. Arrastra para girarlo." role="img"></canvas>
    </div>

    <div class="crosshair" aria-hidden="true">
        <span class="crosshair__h"></span>
        <span class="crosshair__v"></span>
    </div>

    {{-- Etiquetas de los nodos (las crea y posiciona el JS sobre el planeta) --}}
    <div id="labels" class="labels"></div>

    {{-- Lente de enfoque (sigue al nodo seleccionado) --}}
    <div id="lens" class="lens" aria-hidden="true">
        <svg class="lens__ring" viewBox="0 0 200 200">
            <defs>
                <path id="lens-path" d="M100,100 m-82,0 a82,82 0 1,1 164,0 a82,82 0 1,1 -164,0"/>
            </defs>
            <circle cx="100" cy="100" r="96" class="lens__edge"/>
            <text class="lens__text"><textPath href="#lens-path" startOffset="0"><tspan id="lens-text">node 00 · ---- · pass 2/2</tspan></textPath></text>
        </svg>
        <span class="lens__line lens__line--l"></span>
        <span class="lens__line lens__line--r"></span>
    </div>

    <div class="fx fx--scanlines" aria-hidden="true"></div>
    <div class="fx fx--vignette" aria-hidden="true"></div>
    <div class="fx fx--noise" aria-hidden="true"></div>

    {{-- Barra superior --}}
    <header class="topbar">
        <a href="{{ url('/') }}" class="brand" aria-label="{{ $portal['name'] }}">
            <img class="brand__mark" src="{{ asset('images/cybertec-isotipo.png') }}" alt="" width="109" height="125">
            <span class="brand__text">
                <span class="brand__name glitch" data-text="CYBER-ENVIRONMENT">CYBER-ENVIRONMENT</span>
                <span class="brand__sub">{{ $portal['company'] }} · Portal interno</span>
            </span>
        </a>

        <div class="topbar__right">
            {{-- Salida a la página principal (el JS muestra antes el "Bye Bye :)") --}}
            <a href="{{ $portal['homepage'] }}" id="go-home" class="btn btn--ghost btn--sm home-link" aria-label="Volver a la página principal de {{ $portal['company'] }}">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 11.5 12 4l8 7.5M6.5 9.5V20h11V9.5"/></svg>
                <span>Página principal</span>
            </a>

            {{-- Barra de administrador (visible solo con sesión de admin) --}}
            <div class="admin-bar" id="admin-bar">
                <span class="admin-tag" data-text="ADMIN">ADMIN</span>
                <button type="button" id="admin-add" class="btn btn--primary btn--sm">
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>
                    <span>Agregar sitio</span>
                </button>
                <button type="button" id="admin-passwords" class="btn btn--ghost btn--sm" aria-label="Contraseñas">
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 11h12v9H6zM8.5 11V7.5a3.5 3.5 0 0 1 7 0V11"/></svg>
                    <span>Contraseñas</span>
                </button>
                <button type="button" class="btn btn--ghost btn--sm" data-logout>Salir</button>
            </div>

            {{-- Sesión de usuario --}}
            <div class="user-bar">
                <span class="admin-tag user-tag" data-text="USER">USER</span>
                <button type="button" class="btn btn--ghost btn--sm" data-logout>Salir</button>
            </div>

            <div class="clock" aria-label="Hora local">
                <span class="clock__label">BOG</span>
                <time id="clock-time">--:--:--</time>
                <span id="clock-date" class="clock__date"></span>
            </div>
        </div>
    </header>

    {{-- Índice de aplicaciones --}}
    <nav class="index" aria-label="Aplicaciones">
        <p class="index__title"><span>// Nodos</span><span id="index-count">{{ str_pad(count($apps), 2, '0', STR_PAD_LEFT) }}</span></p>
        {{-- La lista la genera el JS a partir de window.CYBER_ENV.apps --}}
        <ol id="index-list" class="index__list"></ol>
    </nav>

    {{-- Titular (estado inicial) --}}
    <section class="hero" aria-hidden="false">
        <p class="hero__kicker"><span class="dot"></span> {{ $portal['company'] }} // entorno digital</p>
        <h1 class="hero__title">{{ $portal['headline'] }}</h1>
        <p class="hero__sub">{{ $portal['subheadline'] }}</p>
    </section>

    {{-- Detalle de la aplicación seleccionada --}}
    <section id="detail" class="detail" aria-live="polite" hidden>
        <div class="detail__frame">
            <p class="detail__kicker"><span id="detail-code"></span> <span class="sep">/</span> <span id="detail-category"></span></p>
            <h2 id="detail-name" class="detail__name glitch" data-text=""></h2>
            <p id="detail-description" class="detail__desc"></p>

            <div class="terminal" aria-hidden="true">
                <div id="terminal-lines" class="terminal__lines"></div>
            </div>

            <div class="detail__actions">
                <a id="detail-open" class="btn btn--primary" href="#" target="_blank" rel="noopener noreferrer">
                    <span>Abrir aplicación</span>
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17 17 7M9 7h8v8"/></svg>
                </a>
                <button type="button" id="detail-close" class="btn btn--ghost">Volver</button>
            </div>
            <p id="detail-host" class="detail__host"></p>
            <button type="button" id="detail-delete" class="detail__delete" hidden>Eliminar nodo</button>
        </div>
    </section>

    {{-- HUD inferior --}}
    <footer class="hud">
        <div class="hud__coords">
            <span>LAT <b id="hud-lat">00.0° N</b></span>
            <span>LON <b id="hud-lon">000.0° E</b></span>
            <span>NODO <b id="hud-node">--</b></span>
        </div>
        <div class="hud__hints">
            <span><kbd>←</kbd><kbd>→</kbd> navegar</span>
            <span class="hud__open"><kbd>Enter</kbd> abrir</span>
            <span><kbd>Esc</kbd> salir</span>
        </div>
    </footer>

    {{-- Protector de pantalla: solo el planeta girando y el logo --}}
    <div id="screensaver" class="screensaver" aria-hidden="true">
        <div class="screensaver__brand">
            <img class="screensaver__mark" src="{{ asset('images/cybertec-isotipo.png') }}" alt="" width="109" height="125">
            <span class="screensaver__text">
                <span class="screensaver__name glitch" data-text="CYBER-ENVIRONMENT">CYBER-ENVIRONMENT</span>
                <span class="screensaver__sub">{{ $portal['company'] }} · Portal interno</span>
            </span>
        </div>
    </div>

    {{-- Secuencia de arranque --}}
    <div id="boot" class="boot" aria-hidden="true">
        <div class="boot__inner">
            <img class="boot__mark" src="{{ asset('images/cybertec-isotipo.png') }}" alt="" width="109" height="125">
            <p class="boot__brand">CYBER-ENVIRONMENT</p>
            <div id="boot-lines" class="boot__lines"></div>
            <div class="boot__bar"><span id="boot-bar"></span></div>
        </div>
    </div>

    {{-- ============================ ADMIN ============================ --}}

    {{-- Transición de líneas de código --}}
    <canvas id="code-fade" class="code-fade" aria-hidden="true"></canvas>

    {{-- Login global (secreto: Ctrl + ↑ o 5 toques al escudo). USER por defecto, ¿ADMIN? para cambiar --}}
    <div id="admin-login" class="admin-login" role="dialog" aria-modal="true" aria-labelledby="admin-login-title" data-mode="user" hidden>
        <div class="admin-login__panel">
            <p class="admin-login__kicker"><span class="dot"></span> <span id="login-kicker">acceso de usuario // cybertec</span></p>
            <h2 id="admin-login-title" class="admin-login__title">
                <span class="admin-login__welcome">Bienvenido</span>
                <span id="login-role" class="admin-glitch" data-text="USER">USER</span>
            </h2>

            <form id="admin-login-form" class="admin-form" novalidate>
                <label class="field">
                    <span id="login-id-label" class="field__label">Usuario</span>
                    <input type="text" name="identity" autocomplete="username" required spellcheck="false" autocapitalize="off">
                </label>
                <label class="field">
                    <span class="field__label">Contraseña</span>
                    <input type="password" name="password" autocomplete="current-password" required>
                </label>
                <p id="admin-login-error" class="admin-form__error" role="alert"></p>
                <div class="admin-form__actions">
                    <button type="submit" class="btn btn--primary">
                        <span>Acceder</span>
                        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
                    </button>
                    <button type="button" class="btn btn--ghost" data-admin-close>Cancelar</button>
                </div>
            </form>

            <button type="button" id="login-switch" class="admin-login__switch">¿ADMIN?</button>
        </div>
    </div>

    {{-- Despedida al volver a la página principal (mismo aspecto que el login) --}}
    <div id="goodbye" class="admin-login goodbye" role="status" hidden>
        <div class="admin-login__panel">
            <p class="admin-login__kicker"><span class="dot"></span> cerrando entorno // {{ $portal['company'] }}</p>
            <p class="admin-login__title">
                <span class="admin-glitch" data-text="Bye Bye :)">Bye Bye :)</span>
            </p>
            <p class="goodbye__line">&gt; volviendo a {{ parse_url($portal['homepage'], PHP_URL_HOST) }}</p>
        </div>
    </div>

    {{-- Panel para agregar sitios --}}
    <aside id="admin-drawer" class="drawer" aria-labelledby="drawer-title" hidden>
        <form id="site-form" class="admin-form drawer__form" novalidate>
            <div class="drawer__head">
                <p class="drawer__kicker">// nuevo nodo</p>
                <h2 id="drawer-title" class="drawer__title">Agregar sitio web</h2>
                <button type="button" class="drawer__close" data-drawer-close aria-label="Cerrar">×</button>
            </div>

            <div class="drawer__body">
                <label class="field">
                    <span class="field__label">Nombre *</span>
                    <input type="text" name="name" maxlength="40" required placeholder="Ej. Intranet">
                </label>
                <label class="field">
                    <span class="field__label">URL *</span>
                    <input type="url" name="url" maxlength="255" required placeholder="https://..." spellcheck="false">
                </label>
                <div class="field-row">
                    <label class="field">
                        <span class="field__label">Categoría</span>
                        <input type="text" name="category" maxlength="60" placeholder="Ej. Recursos humanos">
                    </label>
                    <label class="field field--code">
                        <span class="field__label">Código</span>
                        <input type="text" name="code" maxlength="4" placeholder="AUTO" spellcheck="false">
                    </label>
                </div>
                <label class="field">
                    <span class="field__label">Descripción</span>
                    <textarea name="description" maxlength="240" rows="2" placeholder="¿Para qué sirve?"></textarea>
                </label>

                <div class="field-row">
                    <label class="field field--color">
                        <span class="field__label">Color principal</span>
                        <span class="color-input"><input type="color" name="color" value="#00e5ff"><code>#00e5ff</code></span>
                    </label>
                    <label class="field field--color">
                        <span class="field__label">Color secundario</span>
                        <span class="color-input"><input type="color" name="color_alt" value="#0a0a0a"><code>#0a0a0a</code></span>
                    </label>
                </div>

                <fieldset class="field">
                    <legend class="field__label">Ubicación en el planeta</legend>
                    <div class="segmented" role="radiogroup">
                        <label><input type="radio" name="position_mode" value="random" checked><span>Aleatoria</span></label>
                        <label><input type="radio" name="position_mode" value="pick"><span>Elegir en el planeta</span></label>
                        <label><input type="radio" name="position_mode" value="coords"><span>Coordenadas</span></label>
                    </div>
                    <p class="field__hint" data-mode="random">Se ubicará en un punto libre, lejos de los demás nodos.</p>
                    <p class="field__hint" data-mode="pick" hidden>Haz clic en el planeta para ubicar el nodo. Puedes girarlo arrastrando.</p>
                    <div class="field-row" data-mode="pick coords" hidden>
                        <label class="field">
                            <span class="field__label">Latitud</span>
                            <input type="number" name="lat" min="-85" max="85" step="0.01" placeholder="-85 a 85">
                        </label>
                        <label class="field">
                            <span class="field__label">Longitud</span>
                            <input type="number" name="lon" min="-180" max="180" step="0.01" placeholder="-180 a 180">
                        </label>
                    </div>
                </fieldset>

                <p id="site-form-error" class="admin-form__error" role="alert"></p>
            </div>

            <div class="drawer__foot">
                <button type="submit" class="btn btn--primary">
                    <span>Crear nodo</span>
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>
                </button>
                <button type="button" class="btn btn--ghost" data-drawer-close>Cancelar</button>
            </div>
        </form>
    </aside>

    {{-- Panel para cambiar las contraseñas --}}
    <aside id="password-drawer" class="drawer" aria-labelledby="password-title" hidden>
        <form id="password-form" class="admin-form drawer__form" novalidate>
            <div class="drawer__head">
                <p class="drawer__kicker">// credenciales</p>
                <h2 id="password-title" class="drawer__title">Cambiar contraseña</h2>
                <button type="button" class="drawer__close" data-password-close aria-label="Cerrar">×</button>
            </div>

            <div class="drawer__body">
                <fieldset class="field">
                    <legend class="field__label">Cuenta</legend>
                    <div class="segmented" role="radiogroup">
                        <label><input type="radio" name="account" value="user" checked><span>Usuario</span></label>
                        <label><input type="radio" name="account" value="admin"><span>Administrador</span></label>
                    </div>
                    <p class="field__hint">Se cerrarán las demás sesiones abiertas de esa cuenta.</p>
                </fieldset>
                <label class="field">
                    <span class="field__label">Tu contraseña actual de administrador *</span>
                    <input type="password" name="current_password" maxlength="255" autocomplete="current-password" required>
                </label>
                <label class="field">
                    <span class="field__label">Contraseña nueva *</span>
                    <input type="password" name="password" minlength="8" maxlength="72" autocomplete="new-password" required placeholder="Mínimo 8 caracteres">
                </label>
                <label class="field">
                    <span class="field__label">Repite la contraseña nueva *</span>
                    <input type="password" name="password_confirmation" maxlength="72" autocomplete="new-password" required>
                </label>

                <p id="password-form-error" class="admin-form__error" role="alert"></p>
            </div>

            <div class="drawer__foot">
                <button type="submit" class="btn btn--primary"><span>Guardar</span></button>
                <button type="button" class="btn btn--ghost" data-password-close>Cancelar</button>
            </div>
        </form>
    </aside>

    <div id="toast" class="toast" role="status" aria-live="polite" hidden></div>

    <noscript>
        <div class="noscript">
            <p>Activa JavaScript para ver el entorno 3D. Accesos directos:</p>
            <ul>
                @foreach ($apps as $app)
                    @isset($app['url'])
                        <li><a href="{{ $app['url'] }}" target="_blank" rel="noopener noreferrer">{{ $app['name'] }} — {{ $app['category'] }}</a></li>
                    @else
                        <li>{{ $app['name'] }} — {{ $app['category'] }}</li>
                    @endisset
                @endforeach
            </ul>
        </div>
    </noscript>
</body>
</html>

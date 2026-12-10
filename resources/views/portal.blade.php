<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <meta name="theme-color" content="#050505">
    <meta name="description" content="{{ $portal['name'] }} · Portal interno de {{ $portal['company'] }}">
    <title>{{ $portal['name'] }} · {{ $portal['company'] }}</title>
    <link rel="icon" href="{{ asset('favicon.ico') }}" sizes="16x16 32x32 48x48">
    <link rel="icon" href="{{ asset('favicon.png') }}" type="image/png" sizes="64x64">
    <link rel="apple-touch-icon" href="{{ asset('apple-touch-icon.png') }}">

    @fonts
    @vite(['resources/css/portal.css', 'resources/js/portal.js'])

    <script>
        window.CYBER_ENV = {{ Js::from([
            'apps' => $portal['apps'],
            'notifications' => $portal['notifications'],
        ]) }};
    </script>
</head>
<body class="is-booting">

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

    {{-- Etiquetas de los nodos (las posiciona el JS sobre el planeta) --}}
    <div id="labels" class="labels">
        @foreach ($portal['apps'] as $app)
            <button type="button" class="node-label" data-app="{{ $app['id'] }}" style="--node: {{ $app['color'] }}" tabindex="-1">
                <span class="node-label__tick"></span>
                <span class="node-label__code">{{ $app['code'] }}</span>
                <span class="node-label__name">{{ $app['name'] }}</span>
            </button>
        @endforeach
    </div>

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
            <div class="clock" aria-label="Hora local">
                <span class="clock__label">BOG</span>
                <time id="clock-time">--:--:--</time>
                <span id="clock-date" class="clock__date"></span>
            </div>

            <div class="notify">
                <button type="button" id="notify-toggle" class="icon-btn" aria-haspopup="true" aria-expanded="false" aria-controls="notify-panel" aria-label="Notificaciones">
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15zM10 20a2 2 0 0 0 4 0"/></svg>
                    <span id="notify-count" class="icon-btn__badge" hidden>0</span>
                </button>
                <div id="notify-panel" class="notify__panel" hidden>
                    <div class="notify__head">
                        <span>// Notificaciones</span>
                        <button type="button" id="notify-read-all" class="text-btn">Marcar como leídas</button>
                    </div>
                    <ul id="notify-list" class="notify__list"></ul>
                </div>
            </div>
        </div>
    </header>

    {{-- Índice de aplicaciones --}}
    <nav class="index" aria-label="Aplicaciones">
        <p class="index__title"><span>// Nodos</span><span>{{ str_pad(count($portal['apps']), 2, '0', STR_PAD_LEFT) }}</span></p>
        <ol class="index__list">
            @foreach ($portal['apps'] as $i => $app)
                <li>
                    <button type="button" class="index__item" data-app="{{ $app['id'] }}" aria-pressed="false" style="--node: {{ $app['color'] }}; --node-alt: {{ $app['color_alt'] }}">
                        <span class="index__num">{{ str_pad($i + 1, 2, '0', STR_PAD_LEFT) }}</span>
                        <span class="index__body">
                            <span class="index__name">{{ $app['name'] }}</span>
                            <span class="index__cat">{{ $app['category'] }}</span>
                        </span>
                        <span class="index__swatch" aria-hidden="true"></span>
                    </button>
                </li>
            @endforeach
        </ol>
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
            <span><kbd>Enter</kbd> abrir</span>
            <span><kbd>Esc</kbd> salir</span>
        </div>
    </footer>

    {{-- Secuencia de arranque --}}
    <div id="boot" class="boot" aria-hidden="true">
        <div class="boot__inner">
            <img class="boot__mark" src="{{ asset('images/cybertec-isotipo.png') }}" alt="" width="109" height="125">
            <p class="boot__brand">CYBER-ENVIRONMENT</p>
            <div id="boot-lines" class="boot__lines"></div>
            <div class="boot__bar"><span id="boot-bar"></span></div>
        </div>
    </div>

    <noscript>
        <div class="noscript">
            <p>Activa JavaScript para ver el entorno 3D. Accesos directos:</p>
            <ul>
                @foreach ($portal['apps'] as $app)
                    <li><a href="{{ $app['url'] }}" target="_blank" rel="noopener noreferrer">{{ $app['name'] }} — {{ $app['category'] }}</a></li>
                @endforeach
            </ul>
        </div>
    </noscript>
</body>
</html>

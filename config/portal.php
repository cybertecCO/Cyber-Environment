<?php

/*
|--------------------------------------------------------------------------
| Cyber-Environment
|--------------------------------------------------------------------------
|
| Todo el contenido del portal sale de este archivo. Para agregar o editar
| una aplicación basta con tocar el arreglo "apps":
|
|   - color / color_alt : colores que toma el portal al seleccionar la app.
|   - lat / lon         : ubicación del nodo en el planeta (grados).
|   - code              : etiqueta corta que se ve en el planeta.
|
*/

return [

    'name' => 'Cyber-Environment',

    'company' => 'Cybertec',

    // página principal: a donde lleva el botón de salida (con el "Bye Bye :)")
    'homepage' => 'https://cybertec.com.co/',

    'headline' => 'Todo Cybertec, en un solo entorno.',

    'subheadline' => 'Gira el planeta o elige un nodo para entrar a cada aplicación.',

    /*
    |--------------------------------------------------------------------------
    | Protector de pantalla
    |--------------------------------------------------------------------------
    |
    | Minutos sin mover el mouse ni tocar una tecla para que el portal quede
    | solo con el planeta girando y el logo. 0 = desactivado.
    |
    */

    'screensaver_minutes' => (float) env('PORTAL_SCREENSAVER_MINUTES', 3),

    /*
    |--------------------------------------------------------------------------
    | Administrador
    |--------------------------------------------------------------------------
    |
    | Las credenciales NO van en el código. El hash del .env es solo el valor
    | inicial: si la contraseña se cambia desde el portal o con artisan, manda
    | la de storage/app/private/portal/credentials.json. Para cambiarla:
    |
    |   php artisan portal:admin-password
    |
    */

    'admin' => [
        'email' => env('PORTAL_ADMIN_EMAIL'),
        'password_hash' => env('PORTAL_ADMIN_PASSWORD_HASH'),
    ],

    /*
    |--------------------------------------------------------------------------
    | Usuario
    |--------------------------------------------------------------------------
    |
    | Cuenta compartida para abrir las aplicaciones. Sin sesión (usuario o
    | admin) el portal solo muestra nombres y descripciones, nunca las URLs.
    | Cambiarla: php artisan portal:user-password
    |
    */

    'user' => [
        'username' => env('PORTAL_USER_NAME', 'CyberEnvironment'),
        'password_hash' => env('PORTAL_USER_PASSWORD_HASH'),
    ],

    'apps' => [
        [
            'id' => 'keyscentral',
            'code' => 'KEYS',
            'name' => 'KeysCentral',
            'category' => 'Gestor de contraseñas',
            'description' => 'Bóveda central de credenciales del equipo. Guarda, comparte y controla el acceso a las contraseñas de forma segura.',
            'url' => 'https://keyscentral.cybertecit.com/',
            'color' => '#ffffff',
            'color_alt' => '#0a0a0a',
            'lat' => 34,
            'lon' => -28,
        ],
        [
            'id' => 'nexo',
            'code' => 'NEXO',
            'name' => 'Nexo',
            'category' => 'Cotizaciones',
            'description' => 'Crea, gestiona y da seguimiento a las cotizaciones para clientes en un solo lugar.',
            'url' => 'http://nexo.cybertecit.com/',
            'color' => '#19e3c1',
            'color_alt' => '#0b7fa6',
            'lat' => -22,
            'lon' => 32,
        ],
        [
            'id' => 'axis',
            'code' => 'AXIS',
            'name' => 'Axis',
            'category' => 'Calendario y organización',
            'description' => 'Calendario, agenda y planificación de actividades para mantener al equipo organizado.',
            'url' => 'https://axis.cyberteconline.com/',
            'color' => '#ff2340',
            'color_alt' => '#0a0a0a',
            'lat' => 40,
            'lon' => 92,
        ],
        [
            'id' => 'helpdesk',
            'code' => 'HELP',
            'name' => 'Helpdesk',
            'category' => 'Tickets de ayuda y soporte',
            'description' => 'Registra, asigna y da seguimiento a las solicitudes de soporte técnico.',
            'url' => 'https://helpdesk.cybertecit.com/',
            'color' => '#ffd60a',
            'color_alt' => '#ffffff',
            'lat' => -30,
            'lon' => 148,
        ],
        [
            'id' => 'nextcloud',
            'code' => 'NXCD',
            'name' => 'Nextcloud',
            'category' => 'Trabajo colaborativo y archivos',
            'description' => 'Espacio colaborativo para compartir archivos, documentos y carpetas con el equipo.',
            'url' => 'https://nextcloud.net.co/',
            'color' => '#1f6bff',
            'color_alt' => '#00c2ff',
            'lat' => 22,
            'lon' => -148,
        ],
        [
            'id' => 'minextcloud',
            'code' => 'MINX',
            'name' => 'MiNextcloud',
            'category' => 'Trabajo colaborativo y archivos',
            'description' => 'Segundo entorno colaborativo para compartir archivos y trabajar en equipo.',
            'url' => 'https://minextcloud.com/',
            'color' => '#2f8cff',
            'color_alt' => '#7a5cff',
            'lat' => -38,
            'lon' => -88,
        ],
    ],

];

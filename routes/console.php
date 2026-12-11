<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Hash;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

Artisan::command('portal:admin-password', function () {
    $password = $this->secret('Nueva contraseña del administrador');
    $confirm = $this->secret('Repite la contraseña');

    if (! $password || $password !== $confirm) {
        $this->error('Las contraseñas no coinciden.');

        return 1;
    }

    $this->info('Copia esta línea en el .env (reemplazando la anterior) y luego ejecuta "php artisan optimize":');
    $this->newLine();
    $this->line("PORTAL_ADMIN_PASSWORD_HASH='".Hash::make($password)."'");

    return 0;
})->purpose('Genera el hash de la contraseña del administrador del portal');

Artisan::command('portal:user-password', function () {
    $password = $this->secret('Nueva contraseña del usuario del portal');
    $confirm = $this->secret('Repite la contraseña');

    if (! $password || $password !== $confirm) {
        $this->error('Las contraseñas no coinciden.');

        return 1;
    }

    $this->info('Copia esta línea en el .env (reemplazando la anterior) y luego ejecuta "php artisan optimize":');
    $this->newLine();
    $this->line("PORTAL_USER_PASSWORD_HASH='".Hash::make($password)."'");

    return 0;
})->purpose('Genera el hash de la contraseña del usuario del portal');

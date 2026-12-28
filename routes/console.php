<?php

use App\Support\PortalCredentials;
use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

Artisan::command('portal:admin-password', function (PortalCredentials $credentials) {
    $password = $this->secret('Nueva contraseña del administrador');
    $confirm = $this->secret('Repite la contraseña');

    if (! $password || $password !== $confirm) {
        $this->error('Las contraseñas no coinciden.');

        return 1;
    }

    $credentials->update('admin', $password);
    $this->info('Contraseña del administrador cambiada. Las sesiones que tenía abiertas se cerraron.');

    return 0;
})->purpose('Cambia la contraseña del administrador del portal');

Artisan::command('portal:user-password', function (PortalCredentials $credentials) {
    $password = $this->secret('Nueva contraseña del usuario');
    $confirm = $this->secret('Repite la contraseña');

    if (! $password || $password !== $confirm) {
        $this->error('Las contraseñas no coinciden.');

        return 1;
    }

    $credentials->update('user', $password);
    $this->info('Contraseña del usuario cambiada. Las sesiones que tenía abiertas se cerraron.');

    return 0;
})->purpose('Cambia la contraseña del usuario del portal');

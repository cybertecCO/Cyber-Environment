<?php

namespace App\Support;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

/**
 * Contraseñas del portal (siempre como hash).
 *
 * - El valor inicial viene del .env (config/portal.php).
 * - Las que se cambian desde el portal o con artisan se guardan en
 *   storage/app/private/portal/credentials.json y tienen prioridad sobre el .env.
 *   Ese archivo no está en git, así que sobrevive a los despliegues.
 */
class PortalCredentials
{
    public const ROLES = ['user', 'admin'];

    private const FILE = 'portal/credentials.json';

    public function check(string $role, string $password): bool
    {
        $hash = (string) ($this->read()[$role]['password_hash'] ?? config("portal.{$role}.password_hash"));

        return $hash !== '' && Hash::check($password, $hash);
    }

    /**
     * Cambia con cada contraseña nueva: las sesiones abiertas con una versión
     * anterior dejan de valer. Es null mientras se use la contraseña del .env.
     */
    public function version(string $role): ?string
    {
        return $this->read()[$role]['version'] ?? null;
    }

    public function update(string $role, string $password): void
    {
        Cache::lock('portal-credentials-write', 10)->block(5, function () use ($role, $password) {
            $credentials = $this->read();
            $credentials[$role] = [
                'password_hash' => Hash::make($password),
                'version' => Str::random(20),
            ];

            // reemplazo atómico: nadie lee el archivo a medio escribir
            $path = Storage::disk('local')->path(self::FILE);
            File::ensureDirectoryExists(dirname($path));
            File::replace($path, json_encode($credentials, JSON_PRETTY_PRINT | JSON_THROW_ON_ERROR), 0600);
        });
    }

    /**
     * @return array<string, array{password_hash: string, version: string}>
     */
    private function read(): array
    {
        $disk = Storage::disk('local');

        if (! $disk->exists(self::FILE)) {
            return [];
        }

        return json_decode((string) $disk->get(self::FILE), true, flags: JSON_THROW_ON_ERROR);
    }
}

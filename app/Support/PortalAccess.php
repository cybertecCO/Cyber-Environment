<?php

namespace App\Support;

use Illuminate\Http\Request;

/**
 * Sesión del portal (sin base de datos).
 *
 *  - user:  cuenta compartida de Cybertec → puede abrir las aplicaciones.
 *  - admin: además agrega y elimina sitios, y cambia las contraseñas.
 *  - null:  visitante → solo ve nombres y descripciones; NUNCA recibe las URLs.
 */
class PortalAccess
{
    public const USER = 'portal_user';

    public const ADMIN = 'portal_admin';

    public static function role(Request $request): ?string
    {
        return match (true) {
            self::isValid($request, self::ADMIN, 'admin') => 'admin',
            self::isValid($request, self::USER, 'user') => 'user',
            default => null,
        };
    }

    /** Abre la sesión y la ata a la contraseña vigente. */
    public static function grant(Request $request, string $sessionKey): void
    {
        $role = $sessionKey === self::ADMIN ? 'admin' : 'user';

        $request->session()->put([
            $sessionKey => true,
            "{$sessionKey}_version" => app(PortalCredentials::class)->version($role),
        ]);
    }

    /** Una sesión deja de valer cuando cambia la contraseña de su cuenta. */
    private static function isValid(Request $request, string $sessionKey, string $role): bool
    {
        $session = $request->session();

        return $session->get($sessionKey, false)
            && $session->get("{$sessionKey}_version") === app(PortalCredentials::class)->version($role);
    }
}

<?php

namespace App\Support;

use Illuminate\Http\Request;

/**
 * Sesión del portal (sin base de datos).
 *
 *  - user:  cuenta compartida de Cybertec → puede abrir las aplicaciones.
 *  - admin: además agrega y elimina sitios.
 *  - null:  visitante → solo ve nombres y descripciones; NUNCA recibe las URLs.
 */
class PortalAccess
{
    public const USER = 'portal_user';

    public const ADMIN = 'portal_admin';

    public static function role(Request $request): ?string
    {
        $session = $request->session();

        return match (true) {
            (bool) $session->get(self::ADMIN, false) => 'admin',
            (bool) $session->get(self::USER, false) => 'user',
            default => null,
        };
    }
}

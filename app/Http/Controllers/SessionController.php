<?php

namespace App\Http\Controllers;

use App\Support\PortalAccess;
use App\Support\PortalApps;
use App\Support\PortalCredentials;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;

/**
 * Inicio y cierre de sesión del portal (usuario y administrador).
 */
class SessionController extends Controller
{
    private const MAX_ATTEMPTS = 5;

    public function __construct(private PortalCredentials $credentials) {}

    /** Inicio de sesión de usuario (cuenta compartida). */
    public function user(Request $request, PortalApps $apps): JsonResponse
    {
        $data = $request->validate([
            'username' => ['required', 'string', 'max:255'],
            'password' => ['required', 'string', 'max:255'],
        ]);

        return $this->attempt($request, $apps, PortalAccess::USER, fn () => $this->matches(
            'user',
            config('portal.user.username'),
            $data['username'],
            $data['password'],
        ));
    }

    /** Inicio de sesión de administrador. */
    public function admin(Request $request, PortalApps $apps): JsonResponse
    {
        $data = $request->validate([
            'email' => ['required', 'string', 'max:255'],
            'password' => ['required', 'string', 'max:255'],
        ]);

        return $this->attempt($request, $apps, PortalAccess::ADMIN, fn () => $this->matches(
            'admin',
            config('portal.admin.email'),
            $data['email'],
            $data['password'],
        ));
    }

    /** Cierra cualquier sesión (usuario o admin). */
    public function logout(Request $request, PortalApps $apps): JsonResponse
    {
        $request->session()->forget([PortalAccess::USER, PortalAccess::ADMIN]);
        $request->session()->regenerate();
        $request->session()->regenerateToken();

        return response()->json([
            'ok' => true,
            'token' => csrf_token(),
            'apps' => $apps->forRole(null),
        ]);
    }

    private function attempt(Request $request, PortalApps $apps, string $sessionKey, callable $check): JsonResponse
    {
        $key = 'portal-login:'.$request->ip();

        if (RateLimiter::tooManyAttempts($key, self::MAX_ATTEMPTS)) {
            $seconds = RateLimiter::availableIn($key);

            return response()->json(['message' => "Demasiados intentos. Espera {$seconds} s."], 429);
        }

        if (! $check()) {
            RateLimiter::hit($key, 60);

            return response()->json(['message' => 'Credenciales incorrectas.'], 422);
        }

        RateLimiter::clear($key);
        $request->session()->regenerate();
        PortalAccess::grant($request, $sessionKey);

        $role = PortalAccess::role($request);

        // ahora sí: la lista completa con las URLs
        return response()->json(['ok' => true, 'role' => $role, 'apps' => $apps->forRole($role)]);
    }

    private function matches(string $role, ?string $expectedId, string $id, string $password): bool
    {
        $expectedId = (string) $expectedId;

        if ($expectedId === '') {
            return false;
        }

        $idOk = hash_equals(mb_strtolower(trim($expectedId)), mb_strtolower(trim($id)));
        $passwordOk = $this->credentials->check($role, $password);

        return $idOk && $passwordOk;
    }
}

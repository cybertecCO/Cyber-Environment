<?php

namespace App\Http\Controllers;

use App\Support\PortalAccess;
use App\Support\PortalApps;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\RateLimiter;

/**
 * Inicio y cierre de sesión del portal (usuario y administrador).
 */
class SessionController extends Controller
{
    private const MAX_ATTEMPTS = 5;

    /** Inicio de sesión de usuario (cuenta compartida). */
    public function user(Request $request, PortalApps $apps): JsonResponse
    {
        $data = $request->validate([
            'username' => ['required', 'string', 'max:255'],
            'password' => ['required', 'string', 'max:255'],
        ]);

        return $this->attempt($request, $apps, PortalAccess::USER, fn () => $this->matches(
            config('portal.user.username'),
            config('portal.user.password_hash'),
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
            config('portal.admin.email'),
            config('portal.admin.password_hash'),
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
        $request->session()->put($sessionKey, true);

        $role = PortalAccess::role($request);

        // ahora sí: la lista completa con las URLs
        return response()->json(['ok' => true, 'role' => $role, 'apps' => $apps->forRole($role)]);
    }

    private function matches(?string $expectedId, ?string $hash, string $id, string $password): bool
    {
        $expectedId = (string) $expectedId;
        $hash = (string) $hash;

        if ($expectedId === '' || $hash === '') {
            return false;
        }

        $idOk = hash_equals(mb_strtolower(trim($expectedId)), mb_strtolower(trim($id)));
        $passwordOk = Hash::check($password, $hash);

        return $idOk && $passwordOk;
    }
}

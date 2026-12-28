<?php

namespace App\Http\Controllers;

use App\Support\PortalAccess;
use App\Support\PortalCredentials;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Validation\Rule;

/**
 * Cambio de contraseñas desde el portal (solo administrador).
 */
class PasswordController extends Controller
{
    private const MAX_ATTEMPTS = 5;

    public function update(Request $request, PortalCredentials $credentials): JsonResponse
    {
        $data = $request->validate([
            'account' => ['required', Rule::in(PortalCredentials::ROLES)],
            'current_password' => ['required', 'string', 'max:255'],
            'password' => ['required', 'string', 'min:8', 'max:72', 'confirmed'],
        ], [
            'account.*' => 'Elige qué contraseña quieres cambiar.',
            'current_password.*' => 'Escribe tu contraseña actual de administrador.',
            'password.required' => 'Escribe la contraseña nueva.',
            'password.min' => 'La contraseña nueva debe tener al menos 8 caracteres.',
            'password.max' => 'La contraseña nueva no puede tener más de 72 caracteres.',
            'password.confirmed' => 'Las contraseñas nuevas no coinciden.',
        ]);

        $key = 'portal-password:'.$request->ip();

        if (RateLimiter::tooManyAttempts($key, self::MAX_ATTEMPTS)) {
            $seconds = RateLimiter::availableIn($key);

            return response()->json(['message' => "Demasiados intentos. Espera {$seconds} s."], 429);
        }

        if (! $credentials->check('admin', $data['current_password'])) {
            RateLimiter::hit($key, 60);

            return response()->json(['message' => 'Tu contraseña actual de administrador no es correcta.'], 422);
        }

        RateLimiter::clear($key);
        $credentials->update($data['account'], $data['password']);

        // las demás sesiones de esa cuenta se cierran; la de este admin sigue abierta
        if ($data['account'] === 'admin') {
            $request->session()->regenerate();
            PortalAccess::grant($request, PortalAccess::ADMIN);
        }

        return response()->json(['ok' => true]);
    }
}

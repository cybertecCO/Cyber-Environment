<?php

namespace App\Http\Controllers;

use App\Support\PortalApps;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Validation\Rule;

class AdminController extends Controller
{
    private const MAX_ATTEMPTS = 5;

    public function login(Request $request): JsonResponse
    {
        $credentials = $request->validate([
            'email' => ['required', 'string', 'max:255'],
            'password' => ['required', 'string', 'max:255'],
        ]);

        $key = 'portal-admin-login:'.$request->ip();

        if (RateLimiter::tooManyAttempts($key, self::MAX_ATTEMPTS)) {
            $seconds = RateLimiter::availableIn($key);

            return response()->json([
                'message' => "Demasiados intentos. Espera {$seconds} s.",
            ], 429);
        }

        if (! $this->validCredentials($credentials['email'], $credentials['password'])) {
            RateLimiter::hit($key, 60);

            return response()->json(['message' => 'Credenciales incorrectas.'], 422);
        }

        RateLimiter::clear($key);
        $request->session()->regenerate();
        $request->session()->put('portal_admin', true);

        return response()->json(['ok' => true]);
    }

    public function logout(Request $request): JsonResponse
    {
        $request->session()->forget('portal_admin');
        $request->session()->regenerate();
        $request->session()->regenerateToken();

        return response()->json(['ok' => true, 'token' => csrf_token()]);
    }

    public function store(Request $request, PortalApps $apps): JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:40'],
            'url' => ['required', 'url:http,https', 'max:255'],
            'category' => ['nullable', 'string', 'max:60'],
            'description' => ['nullable', 'string', 'max:240'],
            'code' => ['nullable', 'string', 'max:4', 'regex:/^[A-Za-z0-9]*$/'],
            'color' => ['required', 'regex:/^#[0-9A-Fa-f]{6}$/'],
            'color_alt' => ['nullable', 'regex:/^#[0-9A-Fa-f]{6}$/'],
            'position' => ['required', Rule::in(['random', 'manual'])],
            'lat' => ['required_if:position,manual', 'nullable', 'numeric', 'between:-85,85'],
            'lon' => ['required_if:position,manual', 'nullable', 'numeric', 'between:-180,180'],
        ], [
            'name.required' => 'El nombre es obligatorio.',
            'url.required' => 'La URL es obligatoria.',
            'url.url' => 'La URL debe empezar por http:// o https://',
            'code.regex' => 'El código solo admite letras y números.',
            'color.*' => 'Elige un color válido.',
            'lat.required_if' => 'Elige un punto en el planeta o escribe la latitud.',
            'lon.required_if' => 'Elige un punto en el planeta o escribe la longitud.',
        ]);

        if ($data['position'] === 'random') {
            $data['lat'] = $data['lon'] = null;
        }

        return response()->json(['app' => $apps->add($data)], 201);
    }

    public function destroy(string $id, PortalApps $apps): JsonResponse
    {
        if (! $apps->delete($id)) {
            return response()->json(['message' => 'Solo se pueden eliminar los sitios agregados desde el portal.'], 404);
        }

        return response()->json(['ok' => true]);
    }

    private function validCredentials(string $email, string $password): bool
    {
        $adminEmail = (string) config('portal.admin.email');
        $hash = (string) config('portal.admin.password_hash');

        if ($adminEmail === '' || $hash === '') {
            return false;
        }

        $emailOk = hash_equals(strtolower($adminEmail), strtolower(trim($email)));
        $passwordOk = Hash::check($password, $hash);

        return $emailOk && $passwordOk;
    }
}

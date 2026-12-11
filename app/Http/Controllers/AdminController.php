<?php

namespace App\Http\Controllers;

use App\Support\PortalApps;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class AdminController extends Controller
{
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
}

<?php

namespace App\Support;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

/**
 * Aplicaciones del portal.
 *
 * - Las aplicaciones base vienen de config/portal.php (versionadas en git).
 * - Las que agrega el administrador se guardan en storage/app/private/portal/apps.json,
 *   que no está en git, así que sobreviven a los despliegues.
 */
class PortalApps
{
    private const FILE = 'portal/apps.json';

    /** Latitud máxima para nodos nuevos: evita los polos, donde se ven mal. */
    private const MAX_LAT = 62;

    /**
     * Todas las aplicaciones (base + agregadas por el admin).
     *
     * @return list<array<string, mixed>>
     */
    public function all(): array
    {
        return $this->load();
    }

    /**
     * Lo que puede ver cada rol: sin sesión no se envía ninguna URL, así que
     * desde el portal no hay forma de llegar a las aplicaciones.
     *
     * @return list<array<string, mixed>>
     */
    public function forRole(?string $role): array
    {
        $apps = $this->load();

        if ($role !== null) {
            return $apps;
        }

        return array_map(function (array $app) {
            unset($app['url']);

            return $app;
        }, $apps);
    }

    /**
     * @return list<array<string, mixed>>
     */
    private function load(): array
    {
        $base = array_map(
            fn (array $app) => $app + ['custom' => false],
            config('portal.apps', []),
        );

        $custom = array_map(
            fn (array $app) => ['custom' => true] + $app,
            $this->readCustom(),
        );

        return array_values([...$base, ...$custom]);
    }

    /**
     * Agrega un sitio. Si no trae lat/lon, se ubica en un punto libre al azar.
     *
     * @param  array<string, mixed>  $data  Datos ya validados.
     * @return array<string, mixed>
     */
    public function add(array $data): array
    {
        return $this->locked(function () use ($data) {
            $all = $this->all();

            $lat = $data['lat'] ?? null;
            $lon = $data['lon'] ?? null;
            if ($lat === null || $lon === null) {
                [$lat, $lon] = $this->freePosition($all);
            }

            $color = strtolower($data['color'] ?? '#00e5ff');

            $app = [
                'id' => $this->uniqueId($data['name'], $all),
                'code' => $this->code($data['code'] ?? null, $data['name']),
                'name' => $data['name'],
                'category' => $data['category'] ?? 'Sitio web',
                'description' => $data['description'] ?? '',
                'url' => $data['url'],
                'color' => $color,
                'color_alt' => strtolower($data['color_alt'] ?? '#0a0a0a'),
                'lat' => round((float) $lat, 2),
                'lon' => round((float) $lon, 2),
            ];

            $custom = $this->readCustom();
            $custom[] = $app;
            $this->writeCustom($custom);

            return ['custom' => true] + $app;
        });
    }

    /**
     * Elimina un sitio agregado por el admin. Las apps base no se pueden eliminar.
     */
    public function delete(string $id): bool
    {
        return $this->locked(function () use ($id) {
            $custom = $this->readCustom();
            $kept = array_values(array_filter($custom, fn (array $app) => $app['id'] !== $id));

            if (count($kept) === count($custom)) {
                return false;
            }

            $this->writeCustom($kept);

            return true;
        });
    }

    /**
     * Busca el punto del planeta más alejado de los nodos existentes
     * entre varios candidatos aleatorios (distribuidos uniformemente sobre la esfera).
     *
     * @param  list<array<string, mixed>>  $apps
     * @return array{0: float, 1: float}
     */
    public function freePosition(array $apps): array
    {
        $best = [0.0, 0.0];
        $bestDistance = -1.0;
        $limit = sin(deg2rad(self::MAX_LAT));

        for ($i = 0; $i < 160; $i++) {
            $lat = rad2deg(asin((mt_rand() / mt_getrandmax() * 2 - 1) * $limit));
            $lon = mt_rand() / mt_getrandmax() * 360 - 180;

            $nearest = INF;
            foreach ($apps as $app) {
                $nearest = min($nearest, $this->angularDistance($lat, $lon, (float) $app['lat'], (float) $app['lon']));
            }

            if ($nearest > $bestDistance) {
                $bestDistance = $nearest;
                $best = [$lat, $lon];
            }
        }

        return [round($best[0], 2), round($best[1], 2)];
    }

    private function angularDistance(float $lat1, float $lon1, float $lat2, float $lon2): float
    {
        [$a, $b] = [deg2rad($lat1), deg2rad($lat2)];
        $cos = sin($a) * sin($b) + cos($a) * cos($b) * cos(deg2rad($lon1 - $lon2));

        return acos(max(-1.0, min(1.0, $cos)));
    }

    /**
     * @param  list<array<string, mixed>>  $apps
     */
    private function uniqueId(string $name, array $apps): string
    {
        $base = Str::slug($name) ?: 'sitio';
        $taken = array_column($apps, 'id');
        $id = $base;

        for ($n = 2; in_array($id, $taken, true); $n++) {
            $id = "{$base}-{$n}";
        }

        return $id;
    }

    private function code(?string $code, string $name): string
    {
        $source = $code !== null && $code !== '' ? $code : $name;
        $clean = strtoupper(preg_replace('/[^A-Za-z0-9]/', '', Str::ascii($source)));

        return substr($clean, 0, 4) ?: 'NODO';
    }

    /**
     * @return list<array<string, mixed>>
     */
    private function readCustom(): array
    {
        $disk = Storage::disk('local');

        if (! $disk->exists(self::FILE)) {
            return [];
        }

        $data = json_decode((string) $disk->get(self::FILE), true);

        return is_array($data) ? array_values($data) : [];
    }

    /**
     * @param  list<array<string, mixed>>  $apps
     */
    private function writeCustom(array $apps): void
    {
        Storage::disk('local')->put(
            self::FILE,
            json_encode($apps, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
        );
    }

    /**
     * Evita que dos peticiones simultáneas se pisen al escribir el archivo.
     *
     * @template T
     *
     * @param  callable(): T  $callback
     * @return T
     */
    private function locked(callable $callback): mixed
    {
        return Cache::lock('portal-apps-write', 10)->block(5, $callback);
    }
}

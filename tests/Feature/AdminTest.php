<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class AdminTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();

        Storage::fake('local');
        RateLimiter::clear('portal-admin-login:127.0.0.1');

        config([
            'portal.admin.email' => 'admin@example.com',
            'portal.admin.password_hash' => Hash::make('secreto-123'),
        ]);
    }

    private function site(array $overrides = []): array
    {
        return [
            'name' => 'Intranet RRHH',
            'url' => 'https://rrhh.example.com',
            'category' => 'Recursos humanos',
            'description' => 'Portal de nómina',
            'color' => '#00E5FF',
            'position' => 'random',
            ...$overrides,
        ];
    }

    public function test_login_with_valid_credentials(): void
    {
        $this->postJson('/admin/login', ['email' => ' ADMIN@example.com ', 'password' => 'secreto-123'])
            ->assertOk()
            ->assertSessionHas('portal_admin', true);
    }

    public function test_login_with_wrong_password_fails(): void
    {
        $this->postJson('/admin/login', ['email' => 'admin@example.com', 'password' => 'otra'])
            ->assertStatus(422)
            ->assertJson(['message' => 'Credenciales incorrectas.'])
            ->assertSessionMissing('portal_admin');
    }

    public function test_login_fails_when_admin_is_not_configured(): void
    {
        config(['portal.admin.password_hash' => null]);

        $this->postJson('/admin/login', ['email' => 'admin@example.com', 'password' => 'secreto-123'])
            ->assertStatus(422);
    }

    public function test_login_is_rate_limited(): void
    {
        for ($i = 0; $i < 5; $i++) {
            $this->postJson('/admin/login', ['email' => 'admin@example.com', 'password' => 'mal']);
        }

        $this->postJson('/admin/login', ['email' => 'admin@example.com', 'password' => 'secreto-123'])
            ->assertStatus(429);
    }

    public function test_guests_cannot_add_or_delete_sites(): void
    {
        $this->postJson('/admin/apps', $this->site())->assertForbidden();
        $this->deleteJson('/admin/apps/keyscentral')->assertForbidden();
    }

    public function test_admin_can_add_site_with_random_position(): void
    {
        $response = $this->withSession(['portal_admin' => true])
            ->postJson('/admin/apps', $this->site())
            ->assertCreated()
            ->assertJsonPath('app.id', 'intranet-rrhh')
            ->assertJsonPath('app.code', 'INTR')
            ->assertJsonPath('app.color', '#00e5ff')
            ->assertJsonPath('app.custom', true);

        $app = $response->json('app');
        $this->assertGreaterThanOrEqual(-62, $app['lat']);
        $this->assertLessThanOrEqual(62, $app['lat']);
        $this->assertGreaterThanOrEqual(-180, $app['lon']);
        $this->assertLessThanOrEqual(180, $app['lon']);

        // aparece en el portal
        $this->get('/')->assertOk()->assertSee('Intranet RRHH');
    }

    public function test_admin_can_choose_position(): void
    {
        $this->withSession(['portal_admin' => true])
            ->postJson('/admin/apps', $this->site(['position' => 'manual', 'lat' => 12.345, 'lon' => -45.5, 'code' => 'rh']))
            ->assertCreated()
            ->assertJsonPath('app.lat', 12.35)
            ->assertJsonPath('app.lon', -45.5)
            ->assertJsonPath('app.code', 'RH');
    }

    public function test_manual_position_requires_coordinates(): void
    {
        $this->withSession(['portal_admin' => true])
            ->postJson('/admin/apps', $this->site(['position' => 'manual']))
            ->assertStatus(422)
            ->assertJsonValidationErrors(['lat', 'lon']);
    }

    public function test_site_url_must_be_http(): void
    {
        $this->withSession(['portal_admin' => true])
            ->postJson('/admin/apps', $this->site(['url' => 'javascript:alert(1)']))
            ->assertStatus(422)
            ->assertJsonValidationErrors(['url']);
    }

    public function test_duplicate_names_get_unique_ids(): void
    {
        $admin = $this->withSession(['portal_admin' => true]);
        $admin->postJson('/admin/apps', $this->site())->assertJsonPath('app.id', 'intranet-rrhh');
        $admin->postJson('/admin/apps', $this->site())->assertJsonPath('app.id', 'intranet-rrhh-2');
    }

    public function test_admin_can_delete_added_sites_but_not_base_apps(): void
    {
        $admin = $this->withSession(['portal_admin' => true]);
        $admin->postJson('/admin/apps', $this->site())->assertCreated();

        $admin->deleteJson('/admin/apps/intranet-rrhh')->assertOk();
        $this->get('/')->assertDontSee('Intranet RRHH');

        $admin->deleteJson('/admin/apps/keyscentral')->assertNotFound();
    }

    public function test_logout_removes_admin_session(): void
    {
        $this->withSession(['portal_admin' => true])
            ->postJson('/admin/logout')
            ->assertOk()
            ->assertSessionMissing('portal_admin');
    }
}

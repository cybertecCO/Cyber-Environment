<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\Storage;
use PHPUnit\Framework\Attributes\TestWith;
use Tests\TestCase;

class PasswordTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();

        Storage::fake('local');
        RateLimiter::clear('portal-login:127.0.0.1');
        RateLimiter::clear('portal-password:127.0.0.1');

        config([
            'portal.user.username' => 'CyberEnvironment',
            'portal.user.password_hash' => Hash::make('clave-usuario'),
            'portal.admin.email' => 'admin@example.com',
            'portal.admin.password_hash' => Hash::make('secreto-123'),
        ]);
    }

    private function change(array $overrides = []): array
    {
        return [
            'account' => 'user',
            'current_password' => 'secreto-123',
            'password' => 'clave-nueva-1',
            'password_confirmation' => 'clave-nueva-1',
            ...$overrides,
        ];
    }

    public function test_admin_can_change_the_user_password(): void
    {
        $this->withSession(['portal_admin' => true])->putJson('/admin/password', $this->change())->assertOk();

        $this->postJson('/login', ['username' => 'CyberEnvironment', 'password' => 'clave-usuario'])->assertStatus(422);
        $this->postJson('/login', ['username' => 'CyberEnvironment', 'password' => 'clave-nueva-1'])->assertOk();
        $this->postJson('/admin/login', ['email' => 'admin@example.com', 'password' => 'secreto-123'])->assertOk();

        $this->assertStringNotContainsString('clave-nueva-1', Storage::disk('local')->get('portal/credentials.json'));
    }

    public function test_admin_can_change_their_own_password_and_stays_signed_in(): void
    {
        $this->withSession(['portal_admin' => true])
            ->putJson('/admin/password', $this->change(['account' => 'admin']))
            ->assertOk();

        $this->deleteJson('/admin/apps/no-existe')->assertNotFound();

        $this->postJson('/admin/login', ['email' => 'admin@example.com', 'password' => 'secreto-123'])->assertStatus(422);
        $this->postJson('/admin/login', ['email' => 'admin@example.com', 'password' => 'clave-nueva-1'])->assertOk();
        $this->postJson('/login', ['username' => 'CyberEnvironment', 'password' => 'clave-usuario'])->assertOk();
    }

    #[TestWith(['user', 'portal_user'])]
    #[TestWith(['admin', 'portal_admin'])]
    public function test_changing_a_password_closes_other_sessions_of_that_account(string $account, string $sessionKey): void
    {
        $this->withSession(['portal_admin' => true])
            ->putJson('/admin/password', $this->change(['account' => $account]))
            ->assertOk();

        // otro navegador, con una sesión abierta antes del cambio
        $this->flushSession();
        $this->withSession([$sessionKey => true])->get('/')
            ->assertOk()
            ->assertDontSee('https://keyscentral.cybertecit.com');
    }

    #[TestWith([[]])]
    #[TestWith([['portal_user' => true]])]
    public function test_only_the_admin_can_change_passwords(array $session): void
    {
        $this->withSession($session)->putJson('/admin/password', $this->change())->assertForbidden();

        Storage::disk('local')->assertMissing('portal/credentials.json');
    }

    public function test_wrong_current_password_is_rejected_and_rate_limited(): void
    {
        $this->withSession(['portal_admin' => true]);

        for ($i = 0; $i < 5; $i++) {
            $this->putJson('/admin/password', $this->change(['current_password' => 'otra']))
                ->assertStatus(422)
                ->assertJson(['message' => 'Tu contraseña actual de administrador no es correcta.']);
        }

        $this->putJson('/admin/password', $this->change())->assertStatus(429);
        Storage::disk('local')->assertMissing('portal/credentials.json');
    }

    #[TestWith([['account' => 'root'], 'account', 'Elige qué contraseña quieres cambiar.'])]
    #[TestWith([['password' => 'corta', 'password_confirmation' => 'corta'], 'password', 'La contraseña nueva debe tener al menos 8 caracteres.'])]
    #[TestWith([['password_confirmation' => 'distinta-1'], 'password', 'Las contraseñas nuevas no coinciden.'])]
    public function test_invalid_changes_are_rejected(array $overrides, string $field, string $message): void
    {
        $this->withSession(['portal_admin' => true])
            ->putJson('/admin/password', $this->change($overrides))
            ->assertStatus(422)
            ->assertJsonValidationErrors([$field => $message]);
    }

    public function test_artisan_command_replaces_a_password_changed_from_the_portal(): void
    {
        $this->withSession(['portal_admin' => true])
            ->putJson('/admin/password', $this->change(['account' => 'admin']))
            ->assertOk();

        $this->artisan('portal:admin-password')
            ->expectsQuestion('Nueva contraseña del administrador', 'recuperada-1')
            ->expectsQuestion('Repite la contraseña', 'recuperada-1')
            ->assertSuccessful();

        $this->postJson('/admin/login', ['email' => 'admin@example.com', 'password' => 'recuperada-1'])->assertOk();
    }
}

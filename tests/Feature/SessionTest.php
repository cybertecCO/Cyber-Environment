<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class SessionTest extends TestCase
{
    private const APP_URL = 'https://keyscentral.cybertecit.com';

    protected function setUp(): void
    {
        parent::setUp();

        Storage::fake('local');
        RateLimiter::clear('portal-login:127.0.0.1');

        config([
            'portal.user.username' => 'CyberEnvironment',
            'portal.user.password_hash' => Hash::make('clave-usuario'),
            'portal.admin.email' => 'admin@example.com',
            'portal.admin.password_hash' => Hash::make('secreto-123'),
        ]);
    }

    public function test_guests_never_receive_app_urls(): void
    {
        $this->get('/')
            ->assertOk()
            ->assertSee('KeysCentral')
            ->assertDontSee(self::APP_URL)
            ->assertDontSee('cybertecit.com')
            ->assertDontSee('cyberteconline.com')
            ->assertDontSee('minextcloud.com');
    }

    public function test_user_login_unlocks_the_urls(): void
    {
        $this->postJson('/login', ['username' => ' cyberenvironment ', 'password' => 'clave-usuario'])
            ->assertOk()
            ->assertJsonPath('role', 'user')
            ->assertJsonPath('apps.0.url', 'https://keyscentral.cybertecit.com/')
            ->assertSessionHas('portal_user', true);

        $this->get('/')->assertSee(self::APP_URL);
    }

    public function test_user_login_with_wrong_password_fails(): void
    {
        $this->postJson('/login', ['username' => 'CyberEnvironment', 'password' => 'otra'])
            ->assertStatus(422)
            ->assertJson(['message' => 'Credenciales incorrectas.'])
            ->assertSessionMissing('portal_user');
    }

    public function test_user_login_fails_when_not_configured(): void
    {
        config(['portal.user.password_hash' => null]);

        $this->postJson('/login', ['username' => 'CyberEnvironment', 'password' => 'clave-usuario'])
            ->assertStatus(422);
    }

    public function test_user_cannot_manage_sites(): void
    {
        $this->withSession(['portal_user' => true])
            ->postJson('/admin/apps', ['name' => 'X', 'url' => 'https://x.example.com', 'color' => '#ffffff', 'position' => 'random'])
            ->assertForbidden();
    }

    public function test_admin_login_also_unlocks_the_urls(): void
    {
        $this->postJson('/admin/login', ['email' => 'admin@example.com', 'password' => 'secreto-123'])
            ->assertOk()
            ->assertJsonPath('role', 'admin')
            ->assertJsonPath('apps.0.url', 'https://keyscentral.cybertecit.com/');

        $this->get('/')->assertSee(self::APP_URL);
    }

    public function test_user_and_admin_share_the_rate_limit(): void
    {
        for ($i = 0; $i < 5; $i++) {
            $this->postJson('/login', ['username' => 'CyberEnvironment', 'password' => 'mal']);
        }

        $this->postJson('/admin/login', ['email' => 'admin@example.com', 'password' => 'secreto-123'])
            ->assertStatus(429);
    }

    public function test_logout_hides_the_urls_again(): void
    {
        $this->withSession(['portal_user' => true])
            ->postJson('/logout')
            ->assertOk()
            ->assertJsonMissingPath('apps.0.url')
            ->assertSessionMissing('portal_user');

        $this->get('/')->assertDontSee(self::APP_URL);
    }
}

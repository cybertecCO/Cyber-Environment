<?php

use App\Http\Controllers\AdminController;
use App\Http\Controllers\PasswordController;
use App\Http\Controllers\PortalController;
use App\Http\Controllers\SessionController;
use App\Http\Middleware\EnsurePortalAdmin;
use Illuminate\Support\Facades\Route;

Route::get('/', PortalController::class)->name('portal');

Route::post('login', [SessionController::class, 'user'])->middleware('throttle:30,1')->name('login');
Route::post('logout', [SessionController::class, 'logout'])->name('logout');

Route::prefix('admin')->name('admin.')->group(function () {
    Route::post('login', [SessionController::class, 'admin'])->middleware('throttle:30,1')->name('login');

    Route::middleware(EnsurePortalAdmin::class)->group(function () {
        Route::post('apps', [AdminController::class, 'store'])->name('apps.store');
        Route::delete('apps/{id}', [AdminController::class, 'destroy'])->name('apps.destroy');
        Route::put('password', [PasswordController::class, 'update'])->middleware('throttle:30,1')->name('password.update');
    });
});

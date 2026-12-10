<?php

use App\Http\Controllers\AdminController;
use App\Http\Controllers\PortalController;
use App\Http\Middleware\EnsurePortalAdmin;
use Illuminate\Support\Facades\Route;

Route::get('/', PortalController::class)->name('portal');

Route::prefix('admin')->name('admin.')->group(function () {
    Route::post('login', [AdminController::class, 'login'])->middleware('throttle:30,1')->name('login');
    Route::post('logout', [AdminController::class, 'logout'])->name('logout');

    Route::middleware(EnsurePortalAdmin::class)->group(function () {
        Route::post('apps', [AdminController::class, 'store'])->name('apps.store');
        Route::delete('apps/{id}', [AdminController::class, 'destroy'])->name('apps.destroy');
    });
});

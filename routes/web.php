<?php

use Illuminate\Support\Facades\Route;

Route::view('/', 'portal', ['portal' => config('portal')])->name('portal');

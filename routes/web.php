<?php

use App\Http\Controllers\Web\AuthController;
use Illuminate\Support\Facades\Route;

// The React 18 portal owns the whole web experience. Every web URL returns the SPA shell.
Route::get('/', fn () => view('app'))->name('welcome');
Route::get('/login', fn () => view('app'))->name('login');
Route::get('/dashboard', fn () => view('app'))->name('dashboard');

// Legacy session endpoints are kept for older bookmarks and integrations.
Route::post('/login', [AuthController::class, 'login'])->name('login.store');
Route::post('/logout', [AuthController::class, 'logout'])->name('logout');

Route::get('/{any}', fn () => view('app'))->where('any', '^(?!api).*$')->name('spa');

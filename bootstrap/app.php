<?php

use App\Http\Middleware\EnsurePatientAccessToken;
use App\Http\Middleware\EnsurePatientTokenGuard;
use App\Http\Middleware\EnsureStaffAccount;
use App\Http\Middleware\EnsureUserHasRole;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Laravel\Sanctum\Http\Middleware\CheckAbilities;
use Laravel\Sanctum\Http\Middleware\CheckForAnyAbility;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware) {
        $middleware->statefulApi();
        $middleware->prepend(EnsurePatientTokenGuard::class);
        $middleware->alias([
            'role' => EnsureUserHasRole::class,
            'staff' => EnsureStaffAccount::class,
            'patient-token' => EnsurePatientTokenGuard::class,
            'patient' => EnsurePatientAccessToken::class,
            'abilities' => CheckAbilities::class,
            'ability' => CheckForAnyAbility::class,
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions) {
        //
    })->create();

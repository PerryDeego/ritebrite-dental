<?php

namespace App\Providers;

use App\Models\Patient;
use App\Models\User;
use Illuminate\Auth\Events\PasswordReset;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        RateLimiter::for('patient-login', function (Request $request): Limit {
            $email = strtolower((string) $request->input('email'));

            return Limit::perMinute(5)->by("{$email}|{$request->ip()}");
        });

        RateLimiter::for('patient-activation', function (Request $request): Limit {
            $email = strtolower((string) $request->input('email'));

            return Limit::perMinute(5)->by("{$email}|{$request->ip()}");
        });

        RateLimiter::for('assistant-chat', function (Request $request): Limit {
            return Limit::perMinute(20)->by((string) $request->ip());
        });

        RateLimiter::for('patient-assistant', function (Request $request): Limit {
            $patient = $request->user();
            $identity = $patient instanceof Patient ? $patient->reg_number : (string) $request->ip();

            return Limit::perMinute(20)->by("patient-assistant:{$identity}|{$request->ip()}");
        });

        Event::listen(function (PasswordReset $event): void {
            if ($event->user instanceof User) {
                $event->user->resetLoginAttempts();
            }
        });
    }
}

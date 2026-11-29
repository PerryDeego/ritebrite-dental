<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Contracts\Auth\Factory as AuthFactory;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsurePatientTokenGuard
{
    public function __construct(private AuthFactory $auth) {}

    /**
     * Keep patient bearer tokens authoritative and prevent their string keys
     * from being persisted as the authenticated user of a database session.
     */
    public function handle(Request $request, Closure $next, string $phase = 'prepare'): Response
    {
        if ($phase === 'restore') {
            return $this->restoreWebGuard($request, $next);
        }

        if (! $request->is('api/v1/patient/*')) {
            return $next($request);
        }

        $guards = config('sanctum.guard');

        // A staff web session must never take precedence over a patient token.
        config(['sanctum.guard' => []]);

        try {
            return $next($request);
        } finally {
            config(['sanctum.guard' => $guards]);
        }
    }

    /**
     * Sanctum changes the default guard to authenticate bearer tokens. Reset it
     * before the session store writes the response, otherwise a patient's
     * registration number is saved into the integer sessions.user_id column.
     */
    private function restoreWebGuard(Request $request, Closure $next): Response
    {
        try {
            return $next($request);
        } finally {
            $this->auth->shouldUse('web');
            app()->forgetInstance('auth.driver');
        }
    }
}

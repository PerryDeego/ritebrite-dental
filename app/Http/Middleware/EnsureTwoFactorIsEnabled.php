<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureTwoFactorIsEnabled
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        if ($user
            && $user->requiresTwoFactor()
            && ! $user->hasEnabledTwoFactor()
            && ! $request->routeIs('security.*')
            && ! $request->routeIs('logout')
            && ! $request->routeIs('profile.*')
        ) {
            return redirect()->route('security.index')
                ->with('warning', 'Multi-factor authentication is mandatory for your role. Please complete setup to continue.');
        }

        return $next($request);
    }
}

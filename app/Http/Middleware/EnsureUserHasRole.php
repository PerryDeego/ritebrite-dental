<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureUserHasRole
{
    public function handle(Request $request, Closure $next, string ...$roles): Response
    {
        $user = $request->user();

        if (! $user || $user->is_locked) {
            return response()->json(['message' => 'Unauthorized or account locked.'], 403);
        }

        if (! in_array((string) $user->role, $roles, true)) {
            return response()->json(['message' => 'Forbidden: Insufficient role permissions.'], 403);
        }

        return $next($request);
    }
}

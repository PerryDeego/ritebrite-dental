<?php

namespace App\Http\Middleware;

use App\Models\User;
use Closure;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureStaffAccount
{
    /**
     * Keep patient self-service tokens away from staff-only API endpoints.
     */
    public function handle(Request $request, Closure $next): Response|JsonResponse
    {
        if (! $request->user() instanceof User) {
            return response()->json([
                'message' => 'Staff portal access is required for this resource.',
            ], 403);
        }

        return $next($request);
    }
}

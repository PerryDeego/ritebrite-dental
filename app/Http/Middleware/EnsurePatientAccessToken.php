<?php

namespace App\Http\Middleware;

use App\Models\Patient;
use Closure;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsurePatientAccessToken
{
    /**
     * Ensure the authenticated token belongs to a patient self-service account.
     */
    public function handle(Request $request, Closure $next): Response|JsonResponse
    {
        $user = $request->user();

        if (! $user instanceof Patient || ! $user->tokenCan('patient:self-service')) {
            return response()->json([
                'message' => 'Patient self-service access is required for this resource.',
            ], 403);
        }

        return $next($request);
    }
}

<?php

namespace App\Http\Middleware;

use App\Support\RolePermissionRegistry;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureRolePermission
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        if ($user?->isCustomRole()) {
            $routeName = $request->route()?->getName();
            $permission = RolePermissionRegistry::permissionForRoute($routeName);

            $selfServiceRoute = in_array($routeName, [
                'logout',
                'profile.edit',
                'profile.update',
                'profile.password',
                'security.index',
                'security.confirm',
                'security.recovery',
                'security.disable',
            ], true);
            $adminManagedRoleRoute = is_string($routeName) && str_starts_with($routeName, 'roles.');

            if (! $permission && ! $selfServiceRoute && ! $adminManagedRoleRoute) {
                abort(403, 'Your role does not have permission to access this area.');
            }

            if ($permission && ! $user->hasRolePermission($permission)) {
                abort(403, 'Your role does not have permission to access this area.');
            }
        }

        return $next($request);
    }
}

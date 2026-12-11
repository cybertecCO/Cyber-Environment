<?php

namespace App\Http\Middleware;

use App\Support\PortalAccess;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsurePortalAdmin
{
    public function handle(Request $request, Closure $next): Response
    {
        if (PortalAccess::role($request) !== 'admin') {
            return response()->json(['message' => 'Acceso denegado.'], 403);
        }

        return $next($request);
    }
}

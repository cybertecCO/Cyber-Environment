<?php

namespace App\Http\Controllers;

use App\Support\PortalAccess;
use App\Support\PortalApps;
use Illuminate\Http\Request;
use Illuminate\View\View;

class PortalController extends Controller
{
    public function __invoke(Request $request, PortalApps $apps): View
    {
        $role = PortalAccess::role($request);

        return view('portal', [
            'portal' => config('portal'),
            'apps' => $apps->forRole($role),
            'role' => $role,
        ]);
    }
}

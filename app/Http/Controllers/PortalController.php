<?php

namespace App\Http\Controllers;

use App\Support\PortalApps;
use Illuminate\Http\Request;
use Illuminate\View\View;

class PortalController extends Controller
{
    public function __invoke(Request $request, PortalApps $apps): View
    {
        return view('portal', [
            'portal' => config('portal'),
            'apps' => $apps->all(),
            'isAdmin' => (bool) $request->session()->get('portal_admin', false),
        ]);
    }
}

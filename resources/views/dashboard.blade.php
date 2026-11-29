<!DOCTYPE html>
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}">
<head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="csrf-token" content="{{ csrf_token() }}" />

    <title>Workspace | RiteBrite Dental Studio</title>
    <meta name="theme-color" content="#1b102b" />

    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link
        href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700;800&family=Manrope:wght@400;500;600;700;800&display=swap"
        rel="stylesheet"
    />

    @vite('resources/css/app.css')

    <style>
        .focus-ring:focus-visible {
            outline: 3px solid rgba(196, 181, 253, 0.7);
            outline-offset: 3px;
        }
    </style>
</head>

@php
    $perms = $user->roleModel?->permissions ?? [];
    $isAdmin = $user->hasRole('admin_hr');
    $isFrontDesk = $user->hasRole('front_desk');

    $can = fn (string $perm): bool =>
        $isAdmin
        || in_array('*', $perms, true)
        || in_array($perm, $perms, true);

    $canBilling = $can('billing') || $isFrontDesk;
    $canNotifications = $can('notifications') || $isFrontDesk;

    $initials = collect(explode(' ', $user->name))
        ->filter()
        ->map(fn ($part) => mb_substr($part, 0, 1))
        ->take(2)
        ->implode('');
@endphp

<body class="min-h-screen bg-paper text-ink antialiased plum-glow">
    <div class="flex min-h-screen flex-col lg:flex-row">
        <!-- Mobile Top Bar -->
        <div class="flex items-center justify-between bg-ink px-4 py-3 text-white lg:hidden">
            <a href="{{ route('dashboard') }}" class="focus-ring flex items-center gap-2.5 rounded-lg">
                <span class="flex size-9 items-center justify-center rounded-xl border border-accent-bright/40 text-xs font-extrabold">
                    RB<span class="text-accent-bright">.</span>
                </span>
                <span class="font-display text-sm font-extrabold">RiteBrite Dental Studio</span>
            </a>

            <button
                type="button"
                aria-controls="mobile-sidebar"
                aria-expanded="false"
                onclick="
                    const sidebar = document.getElementById('mobile-sidebar');
                    const isHidden = sidebar.classList.toggle('hidden');
                    this.setAttribute('aria-expanded', String(!isHidden));
                "
                class="focus-ring rounded-lg border border-white/20 px-3 py-1.5 text-xs font-bold"
            >
                Menu
            </button>
        </div>

        <!-- Sidebar -->
        <aside
            id="mobile-sidebar"
            class="hidden shrink-0 flex-col justify-between border-r border-white/10 bg-ink text-white lg:flex lg:w-72"
        >
            <div>
                <div class="border-b border-white/10 p-5">
                    <a href="{{ route('dashboard') }}" class="focus-ring flex items-center gap-3 rounded-lg">
                        <span class="flex size-10 items-center justify-center rounded-xl border border-accent-bright/40 text-xs font-extrabold">
                            RB<span class="text-accent-bright">.</span>
                        </span>
                        <span>
                            <span class="font-display block text-sm font-extrabold">RiteBrite Dental Studio</span>
                            <span class="block text-[10px] font-semibold tracking-[0.16em] text-accent-bright uppercase">
                                Staff workspace
                            </span>
                        </span>
                    </a>
                </div>

                <div class="border-b border-white/10 bg-black/20 px-5 py-2.5 text-[11px] font-bold uppercase tracking-wider text-accent-bright">
                    {{ $user->role_label }}
                </div>

                <nav class="space-y-5 p-3" aria-label="Main navigation">
                    <div>
                        <p class="mb-1.5 px-3 text-[10px] font-bold uppercase tracking-widest text-white/40">
                            Overview
                        </p>
                        <a
                            href="{{ route('dashboard') }}"
                            aria-current="page"
                            class="focus-ring flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-white shadow-sm accent-gradient"
                        >
                            Dashboard
                        </a>
                    </div>

                    <div>
                        <p class="mb-1.5 px-3 text-[10px] font-bold uppercase tracking-widest text-white/40">
                            Clinical &amp; Operations
                        </p>
                        <div class="space-y-1">
                            @if ($can('patients'))
                                <a href="/patients" class="focus-ring block rounded-xl px-3.5 py-2.5 text-sm font-medium text-white/75 transition hover:bg-white/10 hover:text-white">
                                    Patients &amp; Records
                                </a>
                            @endif

                            @if ($can('appointments'))
                                <a href="/appointments" class="focus-ring block rounded-xl px-3.5 py-2.5 text-sm font-medium text-white/75 transition hover:bg-white/10 hover:text-white">
                                    Doctor Calendar
                                </a>
                            @endif

                            @if ($canBilling)
                                <a href="/billing" class="focus-ring block rounded-xl px-3.5 py-2.5 text-sm font-medium text-white/75 transition hover:bg-white/10 hover:text-white">
                                    POS Billing &amp; Receipts
                                </a>
                            @endif

                            @if ($canNotifications)
                                <a href="/notifications" class="focus-ring block rounded-xl px-3.5 py-2.5 text-sm font-medium text-white/75 transition hover:bg-white/10 hover:text-white">
                                    Recall &amp; Alerts
                                </a>
                            @endif
                        </div>
                    </div>

                    @if ($can('reports') || $isAdmin)
                        <div>
                            <p class="mb-1.5 px-3 text-[10px] font-bold uppercase tracking-widest text-white/40">
                                Analytics &amp; Admin
                            </p>
                            <div class="space-y-1">
                                @if ($can('reports'))
                                    <a href="/reports" class="focus-ring block rounded-xl px-3.5 py-2.5 text-sm font-medium text-white/75 transition hover:bg-white/10 hover:text-white">
                                        Financial &amp; Clinical Reports
                                    </a>
                                @endif

                                @if ($isAdmin)
                                    <a href="/users" class="focus-ring block rounded-xl px-3.5 py-2.5 text-sm font-medium text-white/75 transition hover:bg-white/10 hover:text-white">
                                        Users &amp; Custom Roles
                                    </a>
                                    <a href="/hr-admin" class="focus-ring block rounded-xl px-3.5 py-2.5 text-sm font-medium text-white/75 transition hover:bg-white/10 hover:text-white">
                                        HR &amp; System Config
                                    </a>
                                @endif
                            </div>
                        </div>
                    @endif
                </nav>
            </div>

            <!-- Sidebar Footer -->
            <div class="space-y-2.5 border-t border-white/10 p-4">
                <a href="/profile" class="focus-ring flex items-center gap-3 rounded-xl p-2 transition hover:bg-white/10">
                    @if ($user->avatar_url)
                        <img
                            src="{{ $user->avatar_url }}"
                            alt="{{ $user->name }}"
                            class="size-9 shrink-0 rounded-full object-cover ring-2 ring-accent-bright/60"
                        />
                    @else
                        <span class="flex size-9 shrink-0 items-center justify-center rounded-full text-xs font-extrabold text-white accent-gradient">
                            {{ $initials }}
                        </span>
                    @endif

                    <span class="min-w-0 flex-1">
                        <span class="block truncate text-sm font-bold">{{ $user->name }}</span>
                        <span class="block text-[11px] text-accent-bright">Edit Profile &amp; Photo →</span>
                    </span>
                </a>

                <form method="POST" action="{{ route('logout') }}">
                    @csrf
                    <button
                        type="submit"
                        class="focus-ring w-full cursor-pointer rounded-xl border border-white/20 py-2 text-xs font-bold text-white/85 transition hover:border-red-400 hover:bg-red-600 hover:text-white"
                    >
                        Sign out
                    </button>
                </form>
            </div>
        </aside>

        <!-- Main Workspace Content -->
        <main class="flex-1 overflow-y-auto px-5 py-8 sm:px-8 lg:px-10 lg:py-10">
            <div class="mx-auto max-w-6xl">
                <section
                    class="rounded-[1.5rem] bg-ink px-6 py-10 text-white sm:px-10"
                    style="background-image: radial-gradient(circle at 82% -20%, rgba(192, 132, 252, 0.28), transparent 38%), radial-gradient(circle at 14% 140%, rgba(244, 114, 182, 0.2), transparent 32%);"
                >
                    <p class="text-xs font-extrabold tracking-[0.18em] text-accent-bright uppercase">
                        Signed in successfully
                    </p>

                    <h1 class="font-display mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">
                        Welcome back, <span class="accent-text-bright">{{ $user->name }}.</span>
                    </h1>

                    <p class="mt-4 max-w-2xl text-sm leading-7 text-white/70 sm:text-base">
                        Your {{ $user->role_label }} workspace is ready. Access is scoped to your role and
                        every clinical record remains tied to the appropriate staff member.
                    </p>
                </section>

                <!-- Account Summary -->
                <section class="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4" aria-label="Account summary">
                    <article class="rounded-2xl border border-slate-200 bg-white p-6">
                        <p class="text-[11px] font-bold tracking-[0.14em] text-accent uppercase">Username</p>
                        <p class="font-display mt-2 break-words text-lg font-extrabold">
                            {{ $user->username ?? '—' }}
                        </p>
                    </article>

                    <article class="rounded-2xl border border-slate-200 bg-white p-6">
                        <p class="text-[11px] font-bold tracking-[0.14em] text-accent uppercase">Role</p>
                        <p class="font-display mt-2 text-lg font-extrabold">{{ $user->role_label }}</p>
                    </article>

                    <article class="rounded-2xl border border-slate-200 bg-white p-6">
                        <p class="text-[11px] font-bold tracking-[0.14em] text-accent uppercase">Employee no.</p>
                        <p class="font-display mt-2 text-lg font-extrabold">
                            {{ $user->staffMember?->emp_number ?? '—' }}
                        </p>
                    </article>

                    <article class="rounded-2xl border border-slate-200 bg-white p-6">
                        <p class="text-[11px] font-bold tracking-[0.14em] text-accent uppercase">Account status</p>
                        <p class="font-display mt-2 text-lg font-extrabold {{ $user->is_locked ? 'text-red-600' : 'text-accent' }}">
                            {{ $user->is_locked ? 'Locked' : 'Active' }}
                        </p>
                    </article>
                </section>

                <!-- Workspace Modules -->
                <section class="mt-10">
                    <div class="flex flex-wrap items-end justify-between gap-4">
                        <div>
                            <p class="text-xs font-extrabold tracking-[0.18em] text-accent uppercase">
                                Available to your role
                            </p>
                            <h2 class="font-display mt-2 text-2xl font-extrabold tracking-tight">
                                Workspace modules
                            </h2>
                        </div>

                        <a
                            href="{{ route('welcome') }}"
                            class="focus-ring rounded-lg text-sm font-bold text-slate-600 hover:text-accent"
                        >
                            Return to website →
                        </a>
                    </div>

                    <div class="mt-6 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                        @if ($can('patients'))
                            <a href="/patients" class="focus-ring group block rounded-2xl border border-slate-200 bg-white p-6 transition hover:-translate-y-0.5 hover:border-accent/50 hover:shadow-md">
                                <div class="flex size-10 items-center justify-center rounded-xl text-sm font-extrabold text-accent accent-gradient-soft">01</div>
                                <h3 class="font-display mt-5 font-extrabold transition group-hover:text-accent">Patient records →</h3>
                                <p class="mt-2 text-sm leading-6 text-slate-600">
                                    Registration details, treatment history, allergies and recall dates.
                                </p>
                            </a>
                        @endif

                        @if ($can('appointments'))
                            <a href="/appointments" class="focus-ring group block rounded-2xl border border-slate-200 bg-white p-6 transition hover:-translate-y-0.5 hover:border-accent/50 hover:shadow-md">
                                <div class="flex size-10 items-center justify-center rounded-xl text-sm font-extrabold text-accent accent-gradient-soft">02</div>
                                <h3 class="font-display mt-5 font-extrabold transition group-hover:text-accent">Doctor calendar →</h3>
                                <p class="mt-2 text-sm leading-6 text-slate-600">
                                    Appointments and reminders scoped by clinician and specialisation.
                                </p>
                            </a>
                        @endif

                        @if ($canBilling)
                            <a href="/billing" class="focus-ring group block rounded-2xl border border-slate-200 bg-white p-6 transition hover:-translate-y-0.5 hover:border-accent/50 hover:shadow-md">
                                <div class="flex size-10 items-center justify-center rounded-xl text-sm font-extrabold text-accent accent-gradient-soft">03</div>
                                <h3 class="font-display mt-5 font-extrabold transition group-hover:text-accent">Billing &amp; receipts →</h3>
                                <p class="mt-2 text-sm leading-6 text-slate-600">
                                    Health Card POS, insurance splits and printable receipts.
                                </p>
                            </a>
                        @endif

                        @if ($canNotifications)
                            <a href="/notifications" class="focus-ring group block rounded-2xl border border-slate-200 bg-white p-6 transition hover:-translate-y-0.5 hover:border-accent/50 hover:shadow-md">
                                <div class="flex size-10 items-center justify-center rounded-xl text-sm font-extrabold text-accent accent-gradient-soft">04</div>
                                <h3 class="font-display mt-5 font-extrabold transition group-hover:text-accent">Notifications →</h3>
                                <p class="mt-2 text-sm leading-6 text-slate-600">
                                    Appointment reminders and six-month recall patient alerts.
                                </p>
                            </a>
                        @endif

                        @if ($can('reports'))
                            <a href="/reports" class="focus-ring group block rounded-2xl border border-slate-200 bg-white p-6 transition hover:-translate-y-0.5 hover:border-accent/50 hover:shadow-md">
                                <div class="flex size-10 items-center justify-center rounded-xl text-sm font-extrabold text-accent accent-gradient-soft">05</div>
                                <h3 class="font-display mt-5 font-extrabold transition group-hover:text-accent">Reports →</h3>
                                <p class="mt-2 text-sm leading-6 text-slate-600">
                                    Clinic income, practitioner earnings and patient reports.
                                </p>
                            </a>
                        @endif

                        @if ($isAdmin)
                            <a href="/users" class="focus-ring group block rounded-2xl border border-slate-200 bg-white p-6 transition hover:-translate-y-0.5 hover:border-accent/50 hover:shadow-md">
                                <div class="flex size-10 items-center justify-center rounded-xl text-sm font-extrabold text-accent accent-gradient-soft">06</div>
                                <h3 class="font-display mt-5 font-extrabold transition group-hover:text-accent">Users &amp; custom roles →</h3>
                                <p class="mt-2 text-sm leading-6 text-slate-600">
                                    Create roles, assign permissions and manage staff accounts.
                                </p>
                            </a>

                            <a href="/hr-admin" class="focus-ring group block rounded-2xl border border-slate-200 bg-white p-6 transition hover:-translate-y-0.5 hover:border-accent/50 hover:shadow-md">
                                <div class="flex size-10 items-center justify-center rounded-xl text-sm font-extrabold text-accent accent-gradient-soft">07</div>
                                <h3 class="font-display mt-5 font-extrabold transition group-hover:text-accent">HR &amp; system configuration →</h3>
                                <p class="mt-2 text-sm leading-6 text-slate-600">
                                    Manage staff settings, service pricing and system rules.
                                </p>
                            </a>
                        @endif

                        @unless (
                            $can('patients')
                            || $can('appointments')
                            || $canBilling
                            || $canNotifications
                            || $can('reports')
                            || $isAdmin
                        )
                            <p class="rounded-2xl border border-slate-200 bg-white p-6 text-sm leading-6 text-slate-600 md:col-span-2 lg:col-span-3">
                                No workspace modules are currently assigned to your role. Contact an administrator for access.
                            </p>
                        @endunless
                    </div>
                </section>

                <footer class="mt-10 border-t border-slate-200 py-5 text-center text-xs text-slate-500">
                    RiteBrite Dental Studio · Staff workspace
                </footer>
            </div>
        </main>
    </div>
</body>
</html>
<!DOCTYPE html>
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}">
<head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="csrf-token" content="{{ csrf_token() }}" />

    <title>Staff Sign In | RiteBrite Dental Studio</title>
    <meta name="theme-color" content="#1b102b" />

    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link
        href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700;800&family=Manrope:wght@400;500;600;700;800&display=swap"
        rel="stylesheet"
    />

    @vite('resources/css/app.css')

    <style>
        .login-image {
            background-image:
                radial-gradient(circle at 72% 22%, rgba(192, 132, 252, 0.3), transparent 36%),
                radial-gradient(circle at 12% 78%, rgba(244, 114, 182, 0.18), transparent 34%),
                linear-gradient(180deg, rgb(27 16 43 / 90%) 0%, rgb(27 16 43 / 74%) 100%),
                url('{{ asset('images/hero-dentistry.jpg') }}');
        }

        .focus-ring:focus-visible {
            outline: 3px solid rgba(196, 181, 253, 0.7);
            outline-offset: 3px;
        }
    </style>
</head>

<body class="bg-paper text-ink antialiased plum-glow">
    <main class="grid min-h-screen lg:grid-cols-[1.05fr_0.95fr]">
        <section class="login-image relative isolate hidden bg-cover bg-center p-10 text-white lg:flex lg:flex-col lg:justify-between">
            <a href="{{ route('welcome') }}" class="focus-ring flex w-fit items-center gap-3 rounded-lg">
                <span class="flex size-11 items-center justify-center rounded-xl border border-accent-bright/40 bg-ink/70 text-sm font-extrabold backdrop-blur">
                    RB<span class="text-accent-bright">.</span>
                </span>
                <span>
                    <span class="font-display block text-lg font-extrabold tracking-tight">RiteBrite Dental Studio</span>
                    <span class="mt-0.5 block text-[10px] font-semibold tracking-[0.18em] text-accent-bright uppercase">
                        Care done right. Smiles made bright.
                    </span>
                </span>
            </a>

            <div class="max-w-lg">
                <p class="text-xs font-extrabold tracking-[0.18em] text-accent-bright uppercase">Secure staff workspace</p>
                <h1 class="font-display mt-4 text-4xl leading-tight font-extrabold tracking-tight sm:text-5xl">
                    Everything your team needs, in one calm place.
                </h1>
                <p class="mt-6 text-base leading-8 text-white/75">
                    Patient records, doctor schedules, appointment reminders, billing and HR rules —
                    connected behind one secure sign-in.
                </p>
            </div>

            <p class="text-xs text-white/50">&copy; {{ date('Y') }} RiteBrite Dental Studio</p>
        </section>

        <section class="flex items-center justify-center px-5 py-12 sm:px-10">
            <div class="w-full max-w-md">
                <a href="{{ route('welcome') }}" class="focus-ring inline-flex items-center gap-2 rounded-lg text-sm font-bold text-accent hover:text-accent-dark">
                    <span aria-hidden="true">←</span> Back to website
                </a>

                <div class="mt-10">
                    <p class="text-xs font-extrabold tracking-[0.18em] text-accent uppercase">Staff portal</p>
                    <h2 class="font-display mt-3 text-3xl font-extrabold tracking-tight">Sign in to your <span class="accent-text">workspace</span></h2>
                    <p class="mt-3 text-sm leading-6 text-slate-600">
                        Use the username and password assigned to you by HR or your system administrator.
                    </p>
                </div>

                @if ($errors->any())
                    <div class="mt-7 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">
                        @foreach ($errors->all() as $error)
                            <p>{{ $error }}</p>
                        @endforeach
                    </div>
                @endif

                <form method="POST" action="{{ route('login.store') }}" class="mt-8 grid gap-5">
                    @csrf

                    <div>
                        <label for="username" class="block text-sm font-bold text-ink">Username</label>
                        <input
                            id="username"
                            name="username"
                            type="text"
                            value="{{ old('username') }}"
                            autocomplete="username"
                            required
                            autofocus
                            class="focus-ring mt-2 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm text-ink transition placeholder:text-slate-400 focus:border-accent"
                            placeholder="e.g. admin"
                        />
                    </div>

                    <div>
                        <div class="flex items-center justify-between">
                            <label for="password" class="block text-sm font-bold text-ink">Password</label>
                        </div>
                        <input
                            id="password"
                            name="password"
                            type="password"
                            autocomplete="current-password"
                            required
                            class="focus-ring mt-2 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm text-ink transition placeholder:text-slate-400 focus:border-accent"
                            placeholder="Enter your password"
                        />
                    </div>

                    <label class="flex items-center gap-3 text-sm text-slate-600">
                        <input
                            type="checkbox"
                            name="remember"
                            value="1"
                            class="focus-ring size-4 rounded border-slate-300 accent-accent"
                        />
                        Keep me signed in on this device
                    </label>

                    <button
                        type="submit"
                        class="focus-ring inline-flex min-h-12 items-center justify-center gap-2 rounded-xl accent-gradient px-6 py-3 text-sm font-extrabold text-white transition hover:-translate-y-0.5 hover:brightness-110"
                    >
                        Sign in <span aria-hidden="true">→</span>
                    </button>
                </form>

                <div class="mt-8 border-t border-slate-200 pt-6 text-xs leading-5 text-slate-500">
                    Accounts lock automatically after three failed attempts. Contact HR / System Administrator
                    if you need an account unlocked.
                </div>
            </div>
        </section>
    </main>
</body>
</html>

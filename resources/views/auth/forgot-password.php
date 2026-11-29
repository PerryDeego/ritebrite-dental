<!DOCTYPE html>
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Forgot Password — RiteBrite Dental</title>
    @vite(['resources/css/app.css', 'resources/js/app.jsx'])
</head>
<body class="min-h-screen bg-slate-100 flex items-center justify-center p-4 font-sans antialiased text-slate-800">
    <div class="w-full max-w-md bg-white rounded-2xl shadow-lg border border-slate-200 overflow-hidden">
        <div class="bg-slate-900 px-6 py-5 text-white">
            <p class="text-xs font-semibold uppercase tracking-wider text-teal-400">RiteBrite Dental Clinic</p>
            <h1 class="text-xl font-bold mt-1">Reset Your Password</h1>
        </div>

        <div class="p-6 space-y-5">
            <p class="text-sm text-slate-600 leading-relaxed">
                Enter your clinic email address (e.g., <span class="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">username@ritebritedental.com</span>) and we will send you a password reset link.
            </p>

            @if (session('status'))
                <div class="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-800 font-medium">
                    {{ session('status') }}
                </div>
            @endif

            <form method="POST" action="{{ route('password.email') }}" class="space-y-4">
                @csrf

                <div>
                    <label for="email" class="block text-sm font-medium text-slate-700 mb-1">
                        Clinic Email Address
                    </label>
                    <input
                        id="email"
                        type="email"
                        name="email"
                        value="{{ old('email') }}"
                        required
                        autofocus
                        placeholder="jdoe@ritebritedental.com"
                        class="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:border-teal-600 @error('email') border-rose-500 @enderror"
                    >
                    @error('email')
                        <p class="mt-1.5 text-xs font-medium text-rose-600">{{ $message }}</p>
                    @enderror
                </div>

                <button
                    type="submit"
                    class="w-full bg-teal-600 hover:bg-teal-700 text-white font-semibold text-sm py-2.5 px-4 rounded-xl shadow-sm transition cursor-pointer"
                >
                    Email Password Reset Link
                </button>
            </form>

            <div class="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                <a href="{{ url('/') }}" class="font-semibold text-teal-700 hover:underline">
                    &larr; Back to Staff Login
                </a>
                <span>Account locked? Contact Admin / HR.</span>
            </div>
        </div>
    </div>
</body>
</html>

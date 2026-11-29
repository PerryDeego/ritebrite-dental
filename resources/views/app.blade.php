<!DOCTYPE html>
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}">
<head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="csrf-token" content="{{ csrf_token() }}" />
    <meta name="theme-color" content="#1b102b" />

    <title>RiteBrite Dental Studio | Practice Portal</title>
    <meta
        name="description"
        content="RiteBrite Dental Studio — patient records, appointments, billing and clinical operations in one secure workspace."
    />

    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link
        href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700;800&family=Manrope:wght@400;500;600;700;800&display=swap"
        rel="stylesheet"
    />

    @vite(['resources/css/app.css', 'resources/js/app.jsx'])
</head>
<body class="bg-paper text-ink antialiased plum-glow">
    <div id="root"></div>
</body>
</html>

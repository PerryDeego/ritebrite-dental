<!DOCTYPE html>
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}">
<head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="csrf-token" content="{{ csrf_token() }}" />

    <title>RiteBrite Dental Studio | Clinical &amp; Practice Portal</title>
    <meta
        name="description"
        content="RiteBrite Dental Studio — coordinated dentistry, orthodontics and oral surgery in a calm, modern practice."
    />
    <meta name="theme-color" content="#1b102b" />

    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link
        href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700;800&family=Manrope:wght@400;500;600;700;800&display=swap"
        rel="stylesheet"
    />

    @vite('resources/css/app.css')

    <style>
        html {
            scroll-behavior: smooth;
        }

        .focus-ring:focus-visible {
            outline: 3px solid rgba(196, 181, 253, 0.7);
            outline-offset: 3px;
        }

        .hero-image {
            background-image:
                radial-gradient(circle at 78% 28%, rgba(192, 132, 252, 0.32), transparent 38%),
                linear-gradient(90deg, rgb(27 16 43 / 97%) 0%, rgb(27 16 43 / 80%) 45%, rgb(27 16 43 / 28%) 100%),
                url('{{ asset('images/hero-dentistry.jpg') }}');
        }
    </style>
</head>

<body class="bg-paper text-ink antialiased selection:bg-accent-soft selection:text-ink plum-glow">
    <!-- Navigation -->
    <header class="absolute inset-x-0 top-0 z-30">
        <nav aria-label="Main navigation" class="mx-auto flex max-w-7xl items-center justify-between gap-6 px-5 py-5 sm:px-8 lg:px-10">
            <a href="/" class="focus-ring flex items-center gap-3 rounded-lg">
                <span class="flex size-11 items-center justify-center rounded-xl border border-accent-bright/40 bg-ink/80 text-sm font-extrabold tracking-tight text-white backdrop-blur">
                    RB<span class="text-accent-bright">.</span>
                </span>
                <span class="text-white">
                    <span class="font-display block text-base font-extrabold leading-tight tracking-tight sm:text-lg">
                        RiteBrite <span class="font-semibold text-white/70">Dental Studio</span>
                    </span>
                    <span class="mt-0.5 block text-[10px] font-semibold tracking-[0.18em] text-accent-bright uppercase">
                        Care done right. Smiles made bright.
                    </span>
                </span>
            </a>

            <div class="hidden items-center gap-8 lg:flex">
                <a href="#services" class="focus-ring rounded text-sm font-semibold text-white/75 transition hover:text-white">Services</a>
                <a href="#specialists" class="focus-ring rounded text-sm font-semibold text-white/75 transition hover:text-white">Specialists</a>
                <a href="#practice" class="focus-ring rounded text-sm font-semibold text-white/75 transition hover:text-white">Our practice</a>
                <a href="#contact" class="focus-ring rounded text-sm font-semibold text-white/75 transition hover:text-white">Contact</a>
            </div>

            <a
                href="/login"
                class="focus-ring inline-flex items-center gap-2 rounded-lg accent-gradient px-4 py-2.5 text-sm font-bold text-white transition hover:-translate-y-0.5 hover:brightness-110 sm:px-5"
            >
                Staff portal <span aria-hidden="true">→</span>
            </a>
        </nav>
    </header>

    <main>
        <!-- Hero -->
        <section class="hero-image relative isolate flex min-h-[92vh] items-center bg-ink bg-cover bg-center">
            <div class="relative mx-auto w-full max-w-7xl px-5 pt-28 pb-20 sm:px-8 lg:px-10 lg:pt-24 lg:pb-28">
                <div class="max-w-2xl text-white">
                    <p class="inline-flex items-center gap-2 rounded-full border border-accent-bright/40 bg-ink/40 px-3.5 py-2 text-xs font-bold tracking-[0.14em] text-accent-bright uppercase backdrop-blur">
                        <span class="size-1.5 rounded-full bg-accent-bright"></span>
                        Clinical excellence, calmly delivered
                    </p>

                    <h1 class="font-display mt-7 text-4xl leading-[1.08] font-extrabold tracking-[-0.045em] sm:text-5xl lg:text-[3.9rem]">
                        Modern dentistry,
                        <span class="block accent-text-bright">thoughtfully coordinated.</span>
                    </h1>

                    <p class="mt-7 max-w-xl text-base leading-8 text-white/75 sm:text-lg">
                        From routine cleanings to root canals, braces and implants — one practice,
                        three specialists, and a team that keeps every visit moving.
                    </p>

                    <div class="mt-10 flex flex-col gap-3 sm:flex-row">
                        <a
                            href="#services"
                            class="focus-ring inline-flex min-h-12 items-center justify-center gap-2 rounded-lg accent-gradient px-6 py-3 text-sm font-extrabold text-white transition hover:-translate-y-0.5 hover:brightness-110"
                        >
                            Explore our services <span aria-hidden="true">↓</span>
                        </a>
                        <a
                            href="#contact"
                            class="focus-ring inline-flex min-h-12 items-center justify-center gap-2 rounded-lg border border-white/25 px-6 py-3 text-sm font-bold text-white transition hover:border-white/60 hover:bg-white/10"
                        >
                            Speak with our team <span aria-hidden="true">↗</span>
                        </a>
                    </div>

                    <dl class="mt-14 grid max-w-lg grid-cols-3 gap-6 border-t border-white/15 pt-7">
                        <div>
                            <dt class="text-[11px] font-semibold tracking-wide text-white/50 uppercase">Specialists</dt>
                            <dd class="font-display mt-1 text-2xl font-extrabold text-white">03</dd>
                        </div>
                        <div>
                            <dt class="text-[11px] font-semibold tracking-wide text-white/50 uppercase">Recall alerts</dt>
                            <dd class="font-display mt-1 text-2xl font-extrabold text-white">6 mo</dd>
                        </div>
                        <div>
                            <dt class="text-[11px] font-semibold tracking-wide text-white/50 uppercase">Reminders</dt>
                            <dd class="font-display mt-1 text-2xl font-extrabold text-white">48 hr</dd>
                        </div>
                    </dl>
                </div>
            </div>
        </section>

        <!-- Quick information strip -->
        <section class="border-b border-black/5 bg-ink-soft text-white">
            <div class="mx-auto grid max-w-7xl gap-8 px-5 py-10 sm:grid-cols-3 sm:px-8 lg:px-10">
                <div>
                    <p class="text-[11px] font-bold tracking-[0.16em] text-accent-bright uppercase">Emergency cases</p>
                    <p class="font-display mt-2 text-xl font-extrabold">+1 (555) 0142 880</p>
                    <p class="mt-1 text-sm text-white/60">Priority care for urgent dental pain.</p>
                </div>
                <div>
                    <p class="text-[11px] font-bold tracking-[0.16em] text-accent-bright uppercase">Opening hours</p>
                    <p class="mt-2 text-sm leading-6 text-white/80">Mon – Fri &nbsp; 8:00 – 19:00</p>
                    <p class="text-sm leading-6 text-white/80">Sat &nbsp; 10:00 – 17:00 &nbsp;·&nbsp; Sun by appointment</p>
                </div>
                <div>
                    <p class="text-[11px] font-bold tracking-[0.16em] text-accent-bright uppercase">Visit us</p>
                    <p class="mt-2 text-sm leading-6 text-white/80">203 Mountain View, Suite 4</p>
                    <p class="text-sm leading-6 text-white/60">hello@ritebritedental.com</p>
                </div>
            </div>
        </section>

        <!-- Services -->
        <section id="services" class="mx-auto max-w-7xl px-5 py-20 sm:px-8 lg:px-10 lg:py-28">
            <div class="max-w-2xl">
                <p class="text-xs font-extrabold tracking-[0.18em] text-accent uppercase">What we do</p>
                <h2 class="font-display mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">
                    Every specialty, <span class="accent-text">one connected practice.</span>
                </h2>
                <p class="mt-5 text-base leading-7 text-slate-600">
                    Our surgeon, orthodontist and dentist work from a single record of care — so your
                    treatment plan stays clear from first visit to final review.
                </p>
            </div>

            <div class="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                @php
                    $services = [
                        ['Root canals & endodontics', 'Precision treatment to relieve pain and preserve the natural tooth.'],
                        ['Dentures & dental implants', 'Restorative options designed for comfort, function and a confident smile.'],
                        ['Crowns & restorative work', 'Strength and aesthetics rebuilt with careful, lasting craftsmanship.'],
                        ['Braces & orthodontics', 'New and ongoing orthodontic care for children, teens and adults.'],
                        ['Cleanings & fillings', 'Preventive visits and minor restorative work handled with a gentle touch.'],
                        ['Extractions & minor surgery', 'Straightforward oral surgery with clear aftercare and follow-up.'],
                    ];
                @endphp

                @foreach ($services as $index => $service)
                    <article class="group rounded-2xl border border-slate-200 bg-white p-6 transition hover:-translate-y-1 hover:border-accent-bright/50 hover:shadow-xl hover:shadow-ink/5">
                        <div class="flex size-11 items-center justify-center rounded-xl accent-gradient-soft font-display text-sm font-extrabold text-accent">
                            {{ str_pad((string) ($index + 1), 2, '0', STR_PAD_LEFT) }}
                        </div>
                        <h3 class="font-display mt-6 text-lg font-extrabold text-ink">{{ $service[0] }}</h3>
                        <p class="mt-2 text-sm leading-6 text-slate-600">{{ $service[1] }}</p>
                    </article>
                @endforeach
            </div>
        </section>

        <!-- Practice / about -->
        <section id="practice" class="border-y border-slate-200 bg-white">
            <div class="mx-auto grid max-w-7xl items-center gap-12 px-5 py-20 sm:px-8 lg:grid-cols-2 lg:px-10 lg:py-28">
                <div class="relative">
                    <img
                        src="{{ asset('images/clinic-services.jpg') }}"
                        alt="A RiteBrite Dental Studio treatment room"
                        class="aspect-4/3 w-full rounded-2xl object-cover shadow-2xl shadow-ink/10"
                        loading="lazy"
                    />
                    <div class="absolute -right-4 -bottom-6 hidden rounded-xl bg-ink px-5 py-4 text-white shadow-xl sm:block">
                        <p class="text-[11px] font-bold tracking-[0.14em] text-accent-bright uppercase">One record</p>
                        <p class="font-display mt-1 text-sm font-extrabold">Connected clinical workflows</p>
                    </div>
                </div>

                <div>
                    <p class="text-xs font-extrabold tracking-[0.18em] text-accent uppercase">Our practice</p>
                    <h2 class="font-display mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">
                        Built around the <span class="accent-text">people behind the care.</span>
                    </h2>
                    <p class="mt-5 text-base leading-7 text-slate-600">
                        RiteBrite brings clinical records, scheduling and billing into one calm,
                        secure workspace — so the team spends less time chasing information and more
                        time with patients.
                    </p>

                    <ul class="mt-8 grid gap-4">
                        <li class="flex gap-4">
                            <span class="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full accent-gradient-soft text-xs font-bold text-accent">✓</span>
                            <span><strong class="font-bold text-ink">Three specialists on site.</strong> <span class="text-slate-600">Surgery, orthodontics and general dentistry under one roof.</span></span>
                        </li>
                        <li class="flex gap-4">
                            <span class="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full accent-gradient-soft text-xs font-bold text-accent">✓</span>
                            <span><strong class="font-bold text-ink">Clear insurance visibility.</strong> <span class="text-slate-600">80/20 splits and Health Card POS details at a glance.</span></span>
                        </li>
                        <li class="flex gap-4">
                            <span class="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full accent-gradient-soft text-xs font-bold text-accent">✓</span>
                            <span><strong class="font-bold text-ink">Proactive follow-up.</strong> <span class="text-slate-600">48-hour reminders and six-month recall alerts built in.</span></span>
                        </li>
                    </ul>
                </div>
            </div>
        </section>

        <!-- Specialists -->
        <section id="specialists" class="mx-auto max-w-7xl px-5 py-20 sm:px-8 lg:px-10 lg:py-28">
            <div class="text-center">
                <p class="text-xs font-extrabold tracking-[0.18em] text-accent uppercase">The team</p>
                <h2 class="font-display mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">
                    Meet the specialists <span class="accent-text">behind your smile.</span>
                </h2>
                <p class="mx-auto mt-5 max-w-2xl text-base leading-7 text-slate-600">
                    Each clinician has a distinct focus — and a shared view of your patient record.
                </p>
            </div>

            <div class="mt-12 grid gap-6 md:grid-cols-3">
                @php
                    $team = [
                        ['DS', 'Dental Surgeon', 'Root canals, dentures, implants and crowning.'],
                        ['OR', 'Orthodontist', 'Braces and alignment plans for new and existing patients.'],
                        ['DN', 'Dentist', 'Extraction, cleaning, fillings and everyday dental care.'],
                    ];
                @endphp

                @foreach ($team as $member)
                    <article class="rounded-2xl border border-slate-200 bg-white p-7 text-center transition hover:border-accent-bright/50">
                        <div class="font-display mx-auto flex size-16 items-center justify-center rounded-full accent-gradient text-lg font-extrabold text-white">
                            {{ $member[0] }}
                        </div>
                        <h3 class="font-display mt-5 text-lg font-extrabold text-ink">{{ $member[1] }}</h3>
                        <p class="mt-2 text-sm leading-6 text-slate-600">{{ $member[2] }}</p>
                    </article>
                @endforeach
            </div>
        </section>

        <!-- Numbers with image backdrop -->
        <section class="relative isolate overflow-hidden bg-ink py-20" style="background-image: url('{{ asset('images/teeth-exam.jpg') }}'); background-size: cover; background-position: center;">
            <div class="absolute inset-0 bg-ink/90"></div>
            <div class="relative mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
                <div class="grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
                    <div>
                        <p class="font-display text-4xl font-extrabold accent-text-bright">14+</p>
                        <p class="mt-2 text-sm font-semibold text-white/70">Years supporting dental teams</p>
                    </div>
                    <div>
                        <p class="font-display text-4xl font-extrabold accent-text-bright">3</p>
                        <p class="mt-2 text-sm font-semibold text-white/70">On-site clinical specialties</p>
                    </div>
                    <div>
                        <p class="font-display text-4xl font-extrabold accent-text-bright">48 hr</p>
                        <p class="mt-2 text-sm font-semibold text-white/70">Advance appointment reminders</p>
                    </div>
                    <div>
                        <p class="font-display text-4xl font-extrabold accent-text-bright">6 mo</p>
                        <p class="mt-2 text-sm font-semibold text-white/70">Automatic recall flagging</p>
                    </div>
                </div>
            </div>
        </section>

        <!-- Gallery -->
        <section class="mx-auto max-w-7xl px-5 py-20 sm:px-8 lg:px-10 lg:py-28">
            <div class="max-w-2xl">
                <p class="text-xs font-extrabold tracking-[0.18em] text-accent uppercase">Inside the studio</p>
                <h2 class="font-display mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">
                    A practice designed to <span class="accent-text">feel different.</span>
                </h2>
            </div>

            <div class="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                @foreach ([
                    ['images/smile-makeover.jpg', 'Smile makeovers'],
                    ['images/dental-cleaning.jpg', 'Preventive care'],
                    ['images/wisdom-teeth.jpg', 'Oral surgery'],
                    ['images/clinic-interior.jpg', 'Our clinic'],
                ] as $photo)
                    <figure class="group relative overflow-hidden rounded-2xl bg-slate-200">
                        <img src="{{ asset($photo[0]) }}" alt="{{ $photo[1] }}" class="aspect-square w-full object-cover transition duration-500 group-hover:scale-105" loading="lazy" />
                        <figcaption class="absolute inset-x-0 bottom-0 bg-linear-to-t from-ink/90 to-transparent px-4 pt-10 pb-4 text-sm font-bold text-white">
                            {{ $photo[1] }}
                        </figcaption>
                    </figure>
                @endforeach
            </div>
        </section>

        <!-- Testimonial -->
        <section class="relative isolate overflow-hidden" style="background-image: url('{{ asset('images/smile-makeover.jpg') }}'); background-size: cover; background-position: center;">
            <div class="absolute inset-0 bg-ink/90"></div>
            <div class="relative mx-auto max-w-3xl px-5 py-20 text-center text-white sm:px-8 lg:py-28">
                <p class="text-xs font-extrabold tracking-[0.18em] text-accent-bright uppercase">From our patients</p>
                <blockquote class="font-display mt-6 text-2xl leading-relaxed font-semibold sm:text-3xl">
                    “The coordination between the surgeon, orthodontist and front desk is remarkable.
                    Every question was answered before we had to ask.”
                </blockquote>
                <p class="mt-7 text-sm font-bold text-white">RiteBrite patient</p>
                <p class="mt-1 text-xs text-white/60">Family care · Orthodontic treatment</p>
            </div>
        </section>

        <!-- Contact / CTA -->
        <section id="contact" class="mx-auto max-w-7xl px-5 py-20 sm:px-8 lg:px-10 lg:py-28">
            <div class="grid gap-10 rounded-[1.75rem] bg-ink px-6 py-12 text-white sm:px-10 lg:grid-cols-[1fr_auto] lg:items-center lg:py-16" style="background-image: radial-gradient(circle at 88% 8%, rgb(192 132 252 / 0.3), transparent 38%), radial-gradient(circle at 6% 92%, rgb(244 114 182 / 0.18), transparent 32%);">
                <div class="max-w-2xl">
                    <p class="text-xs font-extrabold tracking-[0.18em] text-accent-bright uppercase">For the RiteBrite team</p>
                    <h2 class="font-display mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">
                        Your practice portal is <span class="accent-text-bright">ready.</span>
                    </h2>
                    <p class="mt-5 text-base leading-7 text-white/70">
                        Sign in to manage patient records, doctor schedules, appointment reminders,
                        insurance splits and HR rules from one secure workspace.
                    </p>
                </div>
                <a
                    href="/login"
                    class="focus-ring inline-flex min-h-12 items-center justify-center gap-2 rounded-lg accent-gradient px-7 py-3 text-sm font-extrabold text-white transition hover:-translate-y-0.5 hover:brightness-110"
                >
                    Continue to staff sign in <span aria-hidden="true">→</span>
                </a>
            </div>
        </section>
    </main>

    <!-- Footer -->
    <footer class="border-t border-slate-200 bg-white">
        <div class="mx-auto grid max-w-7xl gap-10 px-5 py-14 sm:grid-cols-2 sm:px-8 lg:grid-cols-4 lg:px-10">
            <div>
                <div class="flex items-center gap-3">
                    <span class="flex size-9 items-center justify-center rounded-lg bg-ink text-[10px] font-extrabold text-white">
                        RB
                    </span>
                    <span class="font-display text-sm font-extrabold text-ink">RiteBrite Dental Studio</span>
                </div>
                <p class="mt-5 text-sm leading-6 text-slate-600">
                    Connected care for clinical teams, patients and the people who keep every visit
                    on track.
                </p>
            </div>

            <div>
                <h2 class="text-xs font-extrabold tracking-[0.16em] text-ink uppercase">Explore</h2>
                <ul class="mt-5 grid gap-3 text-sm text-slate-600">
                    <li><a href="#services" class="hover:text-accent">Services</a></li>
                    <li><a href="#specialists" class="hover:text-accent">Specialists</a></li>
                    <li><a href="#practice" class="hover:text-accent">Our practice</a></li>
                    <li><a href="#contact" class="hover:text-accent">Contact</a></li>
                </ul>
            </div>

            <div>
                <h2 class="text-xs font-extrabold tracking-[0.16em] text-ink uppercase">Care highlights</h2>
                <ul class="mt-5 grid gap-3 text-sm text-slate-600">
                    <li>Root canals &amp; implants</li>
                    <li>Braces &amp; orthodontics</li>
                    <li>Cleanings &amp; fillings</li>
                    <li>Health Card billing support</li>
                </ul>
            </div>

            <div>
                <h2 class="text-xs font-extrabold tracking-[0.16em] text-ink uppercase">Office</h2>
                <address class="mt-5 grid gap-3 text-sm not-italic leading-6 text-slate-600">
                    <span>203 Mountain View, Suite 4</span>
                    <a href="tel:+15550142880" class="hover:text-accent">+1 (555) 0142 880</a>
                    <a href="mailto:hello@ritebritedental.com" class="hover:text-accent">hello@ritebritedental.com</a>
                </address>
            </div>
        </div>

        <div class="border-t border-slate-200">
            <div class="mx-auto flex max-w-7xl flex-col gap-2 px-5 py-6 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-8 lg:px-10">
                <span>&copy; {{ date('Y') }} RiteBrite Dental Studio. All rights reserved.</span>
                <span>Engineered by <strong class="font-bold text-slate-700">Elemental Tech Inc.</strong></span>
            </div>
        </div>
    </footer>
</body>
</html>

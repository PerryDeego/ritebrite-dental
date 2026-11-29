const parseDate = (date) => new Date(`${date}T12:00:00`);

const dayLabel = (date) =>
    parseDate(date).toLocaleDateString("en-JM", { weekday: "short" });

const fullDateLabel = (date) =>
    parseDate(date).toLocaleDateString("en-JM", {
        weekday: "long",
        month: "short",
        day: "numeric",
    });

const visitLabel = (count) => `${count} ${count === 1 ? "visit" : "visits"}`;

export function StatusDonutChart({ data, activeKey, onSelect }) {
    const total = data.reduce((sum, item) => sum + item.value, 0);
    const radius = 42;
    const circumference = 2 * Math.PI * radius;
    let offset = 0;

    const segments = data.map((item) => {
        const length = total > 0 ? (item.value / total) * circumference : 0;
        const segment = { ...item, length, offset };
        offset += length;
        return segment;
    });

    const active = data.find((item) => item.key === activeKey);
    const toggle = (item) => onSelect(activeKey === item.key ? null : item.key);

    return (
        <div className="space-y-4">
            <div className="flex flex-col items-center gap-5 sm:flex-row sm:justify-center">
                <svg
                    viewBox="0 0 120 120"
                    className="size-32 shrink-0"
                    role="img"
                    aria-label={`${total} appointments today. Select a segment to filter the schedule.`}
                >
                    <circle cx="60" cy="60" r={radius} fill="none" stroke="#e9d5ff" strokeWidth="12" />
                    {segments.map((item) => {
                        if (item.length <= 0) return null;

                        const dimmed = activeKey && activeKey !== item.key;

                        return (
                            <circle
                                key={item.key}
                                cx="60"
                                cy="60"
                                r={radius}
                                fill="none"
                                stroke={item.color}
                                strokeWidth={activeKey === item.key ? 15 : 12}
                                strokeDasharray={`${item.length} ${circumference - item.length}`}
                                strokeDashoffset={-item.offset}
                                transform="rotate(-90 60 60)"
                                className="cursor-pointer transition-all duration-300"
                                opacity={dimmed ? 0.25 : 1}
                                role="button"
                                tabIndex={0}
                                aria-label={`${item.label}: ${item.value}. ${activeKey === item.key ? "Clear filter" : "Filter schedule"}`}
                                aria-pressed={activeKey === item.key}
                                onClick={() => toggle(item)}
                                onKeyDown={(event) => {
                                    if (event.key === "Enter" || event.key === " ") {
                                        event.preventDefault();
                                        toggle(item);
                                    }
                                }}
                            >
                                <title>{`${item.label}: ${item.value}`}</title>
                            </circle>
                        );
                    })}
                    <text x="60" y="56" textAnchor="middle" className="fill-ink text-2xl font-extrabold">
                        {active ? active.value : total}
                    </text>
                    <text x="60" y="72" textAnchor="middle" className="fill-slate-500 text-[9px] font-bold tracking-wide uppercase">
                        {active ? active.label : "Today"}
                    </text>
                </svg>

                <div className="grid w-full gap-1.5 sm:max-w-44">
                    {data.map((item) => (
                        <button
                            key={item.key}
                            type="button"
                            onClick={() => toggle(item)}
                            aria-pressed={activeKey === item.key}
                            className={`focus-ring flex items-center justify-between gap-3 rounded-lg px-2 py-1.5 text-xs transition hover:bg-accent-soft/50 ${
                                activeKey && activeKey !== item.key ? "opacity-50" : ""
                            }`}
                        >
                            <span className="flex items-center gap-2 font-semibold text-slate-600">
                                <span className="size-2.5 rounded-full" style={{ backgroundColor: item.color }} />
                                {item.label}
                            </span>
                            <span className="font-extrabold text-ink">{item.value}</span>
                        </button>
                    ))}
                </div>
            </div>
            <p className="text-center text-[10px] font-semibold text-slate-400">
                Select a status to filter today's schedule.
            </p>
        </div>
    );
}

export function WeeklyVisitsChart({ data, activeDate, onSelect }) {
    const max = Math.max(1, ...data.map((item) => item.visits));
    const active = data.find((item) => item.date === activeDate);

    if (!data.length) {
        return <p className="py-12 text-center text-sm text-slate-500">No weekly activity available.</p>;
    }

    return (
        <div>
            <div className="flex gap-1 sm:gap-3">
                {data.map((item) => {
                    const selected = activeDate === item.date;

                    return (
                        <button
                            key={item.date}
                            type="button"
                            onClick={() => onSelect(selected ? null : item.date)}
                            aria-pressed={selected}
                            aria-label={`${fullDateLabel(item.date)}: ${visitLabel(item.visits)}. ${selected ? "Clear selection" : "Select day"}`}
                            className="group focus-ring relative flex flex-1 flex-col items-center gap-2 rounded-lg p-1 transition hover:bg-accent-soft/40"
                        >
                            <span className="pointer-events-none absolute -top-1 left-1/2 z-10 -translate-x-1/2 -translate-y-full rounded-lg bg-ink px-2 py-1 text-[10px] font-bold whitespace-nowrap text-white opacity-0 shadow-lg transition group-hover:opacity-100 group-focus:opacity-100">
                                {fullDateLabel(item.date)} · {visitLabel(item.visits)}
                            </span>
                            <span className="text-[11px] font-extrabold text-ink">{item.visits}</span>
                            <div className="flex h-28 w-full items-end rounded-lg bg-accent-soft/30">
                                <div
                                    className={`accent-gradient w-full rounded-lg transition-all duration-500 ${
                                        activeDate && !selected ? "opacity-30" : ""
                                    }`}
                                    style={{ height: `${Math.max(4, (item.visits / max) * 100)}%` }}
                                />
                            </div>
                            <span className="text-[10px] font-bold tracking-wide text-slate-500 uppercase">
                                {dayLabel(item.date)}
                            </span>
                        </button>
                    );
                })}
            </div>

            <div className="mt-4 flex items-center justify-between gap-3 rounded-xl bg-paper/70 px-3 py-2 text-[11px]">
                <span className="font-semibold text-slate-500">
                    {active ? (
                        <>
                            Selected <strong className="text-ink">{fullDateLabel(active.date)}</strong>: {visitLabel(active.visits)}
                        </>
                    ) : (
                        "Hover or select a bar to inspect a day."
                    )}
                </span>
                {active && (
                    <button
                        type="button"
                        onClick={() => onSelect(null)}
                        className="focus-ring font-extrabold text-accent hover:underline"
                    >
                        Clear
                    </button>
                )}
            </div>
        </div>
    );
}

export function ServiceMixChart({ data, activeService, onSelect }) {
    if (!data.length) {
        return <p className="py-8 text-center text-sm text-slate-500">No treatments recorded in the last 30 days.</p>;
    }

    const max = Math.max(1, ...data.map((item) => item.visits));
    const active = data.find((item) => item.service === activeService);

    return (
        <div className="space-y-4">
            <div className="grid gap-3 md:grid-cols-2">
                {data.map((item) => {
                    const selected = activeService === item.service;

                    return (
                        <button
                            key={item.service}
                            type="button"
                            onClick={() => onSelect(selected ? null : item.service)}
                            aria-pressed={selected}
                            aria-label={`${item.service}: ${visitLabel(item.visits)}. ${selected ? "Clear filter" : "Filter schedule"}`}
                            className={`group focus-ring relative space-y-2 rounded-xl border p-3 text-left transition hover:border-accent-bright/60 hover:bg-accent-soft/40 ${
                                selected ? "border-accent-bright/70 bg-accent-soft/50" : "border-transparent"
                            }`}
                        >
                            <span className="pointer-events-none absolute top-0 left-1/2 z-10 -translate-x-1/2 -translate-y-full rounded-lg bg-ink px-2 py-1 text-[10px] font-bold whitespace-nowrap text-white opacity-0 shadow-lg transition group-hover:opacity-100 group-focus:opacity-100">
                                {visitLabel(item.visits)} · select to filter schedule
                            </span>
                            <span className="flex items-center justify-between gap-3 text-xs">
                                <span className="font-bold text-ink">{item.service}</span>
                                <span className="font-extrabold text-accent">{item.visits}</span>
                            </span>
                            <span className="block h-2.5 overflow-hidden rounded-full bg-slate-100">
                                <span
                                    className="accent-gradient block h-full rounded-full transition-all duration-500"
                                    style={{ width: `${(item.visits / max) * 100}%` }}
                                />
                            </span>
                        </button>
                    );
                })}
            </div>

            <div className="flex items-center justify-between gap-3 rounded-xl bg-paper/70 px-3 py-2 text-[11px]">
                <span className="font-semibold text-slate-500">
                    {active ? (
                        <>
                            Filtering today's schedule by <strong className="text-ink">{active.service}</strong>
                        </>
                    ) : (
                        "Select a treatment to filter today's schedule."
                    )}
                </span>
                {active && (
                    <button
                        type="button"
                        onClick={() => onSelect(null)}
                        className="focus-ring font-extrabold text-accent hover:underline"
                    >
                        Clear
                    </button>
                )}
            </div>
        </div>
    );
}

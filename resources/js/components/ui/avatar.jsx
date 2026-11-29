export function Avatar({ className = "", children }) {
    return (
        <div
            className={`relative flex h-10 w-10 shrink-0 overflow-hidden rounded-xl ${className}`}
        >
            {children}
        </div>
    );
}

export function AvatarImage({ src, alt = "", className = "" }) {
    if (!src) return null;
    return (
        <img
            src={src}
            alt={alt}
            className={`aspect-square h-full w-full object-cover ${className}`}
        />
    );
}

export function AvatarFallback({ className = "", children }) {
    return (
        <div
            className={`flex h-full w-full items-center justify-center rounded-xl bg-ink text-sm font-bold text-white ${className}`}
        >
            {children}
        </div>
    );
}

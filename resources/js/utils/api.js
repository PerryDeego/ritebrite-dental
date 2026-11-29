export function errorMessage(error, fallback = "Something went wrong. Please try again.") {
    const data = error?.response?.data;

    if (data?.errors && typeof data.errors === "object") {
        return Object.values(data.errors).flat().join(" ");
    }

    return data?.message || error?.message || fallback;
}

export async function errorMessageFromBlob(error, fallback = "Something went wrong. Please try again.") {
    const data = error?.response?.data;

    if (!(data instanceof Blob)) {
        return errorMessage(error, fallback);
    }

    const text = await data.text();
    if (!text.trim()) return fallback;

    try {
        return errorMessage({ response: { data: JSON.parse(text) } }, fallback);
    } catch {
        return text;
    }
}

export function formatDate(value, withTime = false) {
    if (!value) return "—";

    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "—";

    return new Intl.DateTimeFormat("en-JM", {
        year: "numeric",
        month: "short",
        day: "numeric",
        ...(withTime ? { hour: "numeric", minute: "2-digit" } : {}),
    }).format(date);
}

export function formatDateOnly(value) {
    if (!value) return "—";

    const parts = String(value).slice(0, 10).split("-").map(Number);
    if (parts.length !== 3 || parts.some((part) => !Number.isFinite(part))) return "—";

    return new Intl.DateTimeFormat("en-JM", {
        year: "numeric",
        month: "short",
        day: "numeric",
    }).format(new Date(parts[0], parts[1] - 1, parts[2]));
}

export function formatMoney(value, currency = "JMD") {
    const amount = Number(value ?? 0);

    return new Intl.NumberFormat("en-JM", {
        style: "currency",
        currency,
        maximumFractionDigits: 2,
    }).format(amount);
}

export function toDateTimeLocal(value) {
    if (!value) return "";

    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";

    const offset = date.getTimezoneOffset() * 60000;
    return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

export function toIsoString(value) {
    if (!value) return null;

    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export function splitName(fullName = "") {
    const parts = String(fullName).trim().split(/\s+/);
    const firstName = parts.shift() || "";
    const lastName = parts.join(" ");

    return { firstName, lastName };
}

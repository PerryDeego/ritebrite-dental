import { useEffect, useRef, useState } from "react";
import {
    ChevronDown,
    ChevronUp,
    MessageSquareText,
    Send,
    ShieldCheck,
    X,
} from "lucide-react";
import publicApi from "../api/public-client";
import { errorMessage } from "../utils/api";

const EMPTY_CONTACT = { name: "", email: "", phone: "" };

const sourceLabel = (source) => {
    if (typeof source === "string") return source;

    return source?.title || source?.label || source?.name || source?.service_name || "";
};

export default function AssistantChat() {
    const [open, setOpen] = useState(false);
    const [showDetails, setShowDetails] = useState(false);
    const [contact, setContact] = useState(EMPTY_CONTACT);
    const [conversationToken, setConversationToken] = useState(null);
    const [input, setInput] = useState("");
    const [sending, setSending] = useState(false);
    const [error, setError] = useState(null);
    const [messages, setMessages] = useState([
        {
            id: 0,
            role: "assistant",
            body: "Hi! I'm the RiteBrite Assistant. I can answer common questions about visits, services, and bookings using rules-based answers. How can I help?",
            sources: [],
        },
    ]);

    const messageCounter = useRef(0);
    const listRef = useRef(null);

    const nextId = () => {
        messageCounter.current += 1;
        return messageCounter.current;
    };

    useEffect(() => {
        if (!listRef.current) return;
        listRef.current.scrollTop = listRef.current.scrollHeight;
    }, [messages, open]);

    const updateContact = (field, value) => {
        setContact((previous) => ({ ...previous, [field]: value }));
    };

    const handleSubmit = async (event) => {
        event.preventDefault();

        const body = input.trim();
        if (!body || sending) return;

        const visitorId = nextId();
        setMessages((previous) => [...previous, { id: visitorId, role: "visitor", body }]);
        setInput("");
        setError(null);
        setSending(true);

        const payload = { message: body };

        if (conversationToken) payload.conversation_token = conversationToken;
        if (contact.name.trim()) payload.name = contact.name.trim();
        if (contact.email.trim()) payload.email = contact.email.trim();
        if (contact.phone.trim()) payload.phone = contact.phone.trim();

        try {
            const { data } = await publicApi.post("/assistant/chat", payload);

            if (data.conversation_token) {
                setConversationToken(data.conversation_token);
            }

            const assistantId = nextId();
            setMessages((previous) => [
                ...previous,
                {
                    id: assistantId,
                    role: "assistant",
                    body: data.message || "I could not generate a reply. Please try again.",
                    needs_handoff: Boolean(data.needs_handoff),
                    sources: Array.isArray(data.sources) ? data.sources : [],
                },
            ]);
        } catch (requestError) {
            setError(errorMessage(requestError, "The assistant is unavailable right now. Please try again."));
        } finally {
            setSending(false);
        }
    };

    return (
        <div className="print:hidden">
            {open && (
                <section
                    aria-label="RiteBrite Assistant"
                    className="fixed inset-x-3 bottom-20 z-40 flex max-h-[72vh] flex-col overflow-hidden rounded-2xl border border-accent-bright/40 bg-white shadow-2xl sm:inset-x-auto sm:right-5 sm:w-[23rem]"
                >
                    <div className="accent-gradient flex items-center justify-between gap-3 px-4 py-3 text-white">
                        <div className="flex items-center gap-2.5">
                            <span className="flex size-9 items-center justify-center rounded-xl bg-white/20">
                                <MessageSquareText className="size-5" />
                            </span>
                            <div>
                                <h2 className="font-display text-sm font-extrabold">RiteBrite Assistant</h2>
                                <p className="text-[10px] font-semibold text-white/80">
                                    Rules-based answers · staff can take over
                                </p>
                            </div>
                        </div>
                        <button
                            type="button"
                            onClick={() => setOpen(false)}
                            aria-label="Close assistant"
                            className="focus-ring rounded-lg p-1.5 text-white/80 transition hover:bg-white/15 hover:text-white"
                        >
                            <X className="size-4" />
                        </button>
                    </div>

                    <div className="border-b border-slate-200 bg-paper/70 px-4 py-2">
                        <button
                            type="button"
                            onClick={() => setShowDetails((previous) => !previous)}
                            className="focus-ring flex w-full items-center justify-between rounded-lg px-1 py-1 text-[11px] font-extrabold text-accent uppercase"
                            aria-expanded={showDetails}
                        >
                            <span className="flex items-center gap-1.5">
                                <ShieldCheck className="size-3.5" />
                                Your details (optional)
                            </span>
                            {showDetails ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
                        </button>

                        {showDetails && (
                            <div className="mt-2 grid gap-2 pb-2">
                                {[
                                    ["name", "Name", "text"],
                                    ["email", "Email", "email"],
                                    ["phone", "Phone", "tel"],
                                ].map(([field, label, type]) => (
                                    <label key={field} className="block text-[10px] font-bold text-slate-600 uppercase">
                                        {label}
                                        <input
                                            type={type}
                                            value={contact[field]}
                                            onChange={(event) => updateContact(field, event.target.value)}
                                            placeholder={label}
                                            className="focus-ring mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs normal-case text-ink"
                                        />
                                    </label>
                                ))}
                                <p className="text-[10px] leading-4 text-slate-500">
                                    Share these so our team can follow up if a staff member takes over.
                                </p>
                            </div>
                        )}
                    </div>

                    <div ref={listRef} aria-live="polite" className="min-h-40 flex-1 space-y-3 overflow-y-auto px-4 py-4">
                        {messages.map((message) => (
                            <div key={message.id} className={`flex ${message.role === "visitor" ? "justify-end" : "justify-start"}`}>
                                <div className="max-w-[85%] space-y-1.5">
                                    <p
                                        className={`rounded-2xl px-3 py-2 text-xs leading-5 whitespace-pre-wrap ${
                                            message.role === "visitor"
                                                ? "accent-gradient text-white"
                                                : "accent-gradient-soft border border-accent-bright/40 text-ink"
                                        }`}
                                    >
                                        {message.body}
                                    </p>

                                    {message.role === "assistant" && (
                                        <>
                                            {message.sources?.length > 0 && (
                                                <div className="flex flex-wrap gap-1">
                                                    {message.sources
                                                        .map(sourceLabel)
                                                        .filter(Boolean)
                                                        .map((label, index) => (
                                                            <span
                                                                key={`${message.id}-source-${index}`}
                                                                className="rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-bold text-accent"
                                                            >
                                                                {label}
                                                            </span>
                                                        ))}
                                                </div>
                                            )}

                                            {message.needs_handoff && (
                                                <p className="flex items-start gap-1.5 rounded-lg border border-accent-bright/40 bg-accent-soft/50 px-2.5 py-2 text-[10px] font-semibold leading-4 text-accent">
                                                    <ShieldCheck className="mt-0.5 size-3.5 shrink-0" />
                                                    Staff can take over this conversation. Add your details above so we can follow up.
                                                </p>
                                            )}
                                        </>
                                    )}
                                </div>
                            </div>
                        ))}

                        {sending && (
                            <p className="text-[11px] font-semibold text-slate-400">RiteBrite Assistant is replying…</p>
                        )}
                    </div>

                    {error && (
                        <p role="alert" className="border-t border-red-200 bg-red-50 px-4 py-2 text-[11px] font-semibold text-red-700">
                            {error}
                        </p>
                    )}

                    <form onSubmit={handleSubmit} className="flex items-end gap-2 border-t border-slate-200 bg-white p-3">
                        <textarea
                            rows={1}
                            value={input}
                            onChange={(event) => setInput(event.target.value)}
                            onKeyDown={(event) => {
                                if (event.key === "Enter" && !event.shiftKey) {
                                    event.preventDefault();
                                    event.currentTarget.form?.requestSubmit();
                                }
                            }}
                            placeholder="Ask a question…"
                            aria-label="Message"
                            className="focus-ring max-h-24 min-h-10 flex-1 resize-none rounded-xl border border-slate-300 px-3 py-2 text-xs text-ink placeholder:text-slate-400"
                        />
                        <button
                            type="submit"
                            disabled={sending || !input.trim()}
                            aria-label="Send message"
                            className="accent-gradient focus-ring flex size-10 shrink-0 items-center justify-center rounded-xl text-white shadow-sm transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                            <Send className="size-4" />
                        </button>
                    </form>
                </section>
            )}

            <button
                type="button"
                onClick={() => setOpen((previous) => !previous)}
                aria-label={open ? "Close RiteBrite Assistant" : "Open RiteBrite Assistant"}
                aria-expanded={open}
                className="accent-gradient focus-ring fixed right-5 bottom-5 z-40 inline-flex items-center gap-2 rounded-full px-4 py-3 text-sm font-extrabold text-white shadow-lg transition hover:brightness-110"
            >
                {open ? <X className="size-5" /> : <MessageSquareText className="size-5" />}
                <span className="hidden sm:inline">{open ? "Close" : "Ask us"}</span>
            </button>
        </div>
    );
}

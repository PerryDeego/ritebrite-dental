import { useEffect, useRef, useState } from "react";
import { Bot, MessageSquareText, Send, ShieldCheck, Sparkles, UserRound } from "lucide-react";
import patientApi from "../api/patient-client";
import { Panel } from "./ui/crud";
import { errorMessage } from "../utils/api";

const WELCOME = {
    id: "welcome",
    role: "assistant",
    body: "Hi! I'm the RiteBrite Assistant. I can answer from your own portal records and our clinic rules—ask about your next visit, balance, documents or receipts.",
    sources: [],
};

const QUICK_PROMPTS = [
    "When is my next appointment?",
    "What is my balance?",
    "What documents do I need to sign?",
    "Show my receipts",
];

const HANDOFF_MESSAGE = "I would like a staff member to help me.";

const sourceLabel = (source) => {
    if (typeof source === "string") return source;

    return source?.title || source?.label || source?.name || source?.service_name || "";
};

const formatHistoryMessage = (message) => {
    const role = message.sender_type === "patient"
        ? "patient"
        : message.sender_type === "staff"
            ? "staff"
            : "assistant";

    return {
        id: message.id,
        role,
        body: message.body,
        sources: message.metadata?.sources ?? [],
        needs_handoff: Boolean(message.metadata?.handoff),
    };
};

export default function PatientAssistant() {
    const [messages, setMessages] = useState([WELCOME]);
    const [input, setInput] = useState("");
    const [sending, setSending] = useState(false);
    const [loadingHistory, setLoadingHistory] = useState(true);
    const [error, setError] = useState(null);

    const messageCounter = useRef(0);
    const listRef = useRef(null);

    const nextId = () => {
        messageCounter.current += 1;
        return messageCounter.current;
    };

    useEffect(() => {
        let active = true;

        const loadHistory = async () => {
            try {
                const { data } = await patientApi.get("/patient/assistant/conversation");
                const history = data.conversation?.messages ?? [];

                if (active && history.length) {
                    setMessages([WELCOME, ...history.map(formatHistoryMessage)]);
                }
            } catch (requestError) {
                if (active) {
                    setError(errorMessage(requestError, "Could not load your previous assistant questions."));
                }
            } finally {
                if (active) {
                    setLoadingHistory(false);
                }
            }
        };

        void loadHistory();

        return () => {
            active = false;
        };
    }, []);

    useEffect(() => {
        if (!listRef.current) return;
        listRef.current.scrollTop = listRef.current.scrollHeight;
    }, [messages, loadingHistory]);

    const sendMessage = async (override) => {
        const body = (override ?? input).trim();
        if (!body || sending) return;

        const patientId = nextId();
        setMessages((previous) => [...previous, { id: patientId, role: "patient", body }]);
        setInput("");
        setError(null);
        setSending(true);

        try {
            const { data } = await patientApi.post("/patient/assistant/chat", { message: body });

            setMessages((previous) => [
                ...previous,
                {
                    id: nextId(),
                    role: "assistant",
                    body: data.message || "I could not generate a reply. Please try again.",
                    sources: Array.isArray(data.sources) ? data.sources : [],
                    needs_handoff: Boolean(data.needs_handoff),
                },
            ]);
        } catch (requestError) {
            setError(errorMessage(requestError, "The assistant is unavailable right now. Please try again."));
        } finally {
            setSending(false);
        }
    };

    const handleSubmit = (event) => {
        event.preventDefault();
        void sendMessage();
    };

    return (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr),17rem]">
            <section
                aria-label="Patient assistant"
                className="flex min-h-[34rem] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
            >
                <div className="accent-gradient flex items-center justify-between gap-3 px-5 py-4 text-white">
                    <div className="flex items-center gap-3">
                        <span className="flex size-10 items-center justify-center rounded-xl bg-white/20">
                            <Bot className="size-5" />
                        </span>
                        <div>
                            <h2 className="font-display text-sm font-extrabold">Ask RiteBrite Assistant</h2>
                            <p className="text-[10px] font-semibold text-white/80">
                                Rules-based answers from your own records
                            </p>
                        </div>
                    </div>
                    <span className="hidden rounded-full bg-white/15 px-3 py-1 text-[10px] font-bold tracking-wide uppercase sm:inline">
                        Private to you
                    </span>
                </div>

                <div ref={listRef} aria-live="polite" className="flex-1 space-y-3 overflow-y-auto bg-paper/40 px-4 py-5">
                    {loadingHistory && (
                        <p className="text-center text-[11px] font-semibold text-slate-400">
                            Loading your previous questions…
                        </p>
                    )}

                    {messages.map((message) => {
                        const isPatient = message.role === "patient";
                        const isStaff = message.role === "staff";

                        return (
                            <div key={message.id} className={`flex ${isPatient ? "justify-end" : "justify-start"}`}>
                                <div className="max-w-[85%] space-y-1.5">
                                    <div className="mb-1 flex items-center gap-1.5 text-[10px] font-bold tracking-wide text-slate-400 uppercase">
                                        {isPatient ? <UserRound className="size-3" /> : <Bot className="size-3" />}
                                        {isPatient ? "You" : isStaff ? "RiteBrite team" : "Assistant"}
                                    </div>
                                    <p
                                        className={`rounded-2xl px-3.5 py-2.5 text-xs leading-5 whitespace-pre-wrap ${
                                            isPatient
                                                ? "accent-gradient text-white"
                                                : "accent-gradient-soft border border-accent-bright/40 text-ink"
                                        }`}
                                    >
                                        {message.body}
                                    </p>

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
                                            A staff member has been asked to take over this conversation.
                                        </p>
                                    )}
                                </div>
                            </div>
                        );
                    })}

                    {sending && (
                        <p className="text-[11px] font-semibold text-slate-400">RiteBrite Assistant is replying…</p>
                    )}
                </div>

                {error && (
                    <p role="alert" className="border-t border-rose-200 bg-rose-50 px-4 py-2 text-[11px] font-semibold text-rose-700">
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
                        placeholder="Ask about your visits, balance, documents…"
                        aria-label="Message to assistant"
                        className="focus-ring max-h-28 min-h-10 flex-1 resize-none rounded-xl border border-slate-300 px-3 py-2 text-xs text-ink placeholder:text-slate-400"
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

            <div className="space-y-4">
                <Panel title="Try asking" description="Questions the assistant can answer from your portal.">
                    <div className="space-y-2">
                        {QUICK_PROMPTS.map((prompt) => (
                            <button
                                key={prompt}
                                type="button"
                                disabled={sending}
                                onClick={() => void sendMessage(prompt)}
                                className="focus-ring flex w-full items-start gap-2 rounded-xl border border-slate-200 px-3 py-2 text-left text-[11px] font-semibold text-slate-600 transition hover:border-accent-bright/60 hover:bg-accent-soft/50 hover:text-accent disabled:opacity-60"
                            >
                                <Sparkles className="mt-0.5 size-3.5 shrink-0 text-accent" />
                                {prompt}
                            </button>
                        ))}
                    </div>
                </Panel>

                <Panel title="Need a person?" description="A staff member can take over at any point.">
                    <button
                        type="button"
                        disabled={sending}
                        onClick={() => void sendMessage(HANDOFF_MESSAGE)}
                        className="focus-ring accent-gradient w-full rounded-xl px-4 py-2.5 text-xs font-extrabold text-white transition hover:brightness-110 disabled:opacity-60"
                    >
                        <span className="inline-flex items-center gap-2">
                            <MessageSquareText className="size-4" />
                            Ask staff to help
                        </span>
                    </button>
                    <p className="mt-3 text-[10px] leading-4 text-slate-500">
                        Your question is added to our shared inbox and linked to your patient record.
                    </p>
                </Panel>

                <Panel title="How answers work">
                    <p className="text-[11px] leading-5 text-slate-500">
                        Answers come from fixed clinic rules and your own records. No external AI service is used,
                        and your questions stay inside RiteBrite Dental Studio.
                    </p>
                </Panel>
            </div>
        </div>
    );
}

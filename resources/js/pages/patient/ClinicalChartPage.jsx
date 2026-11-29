import { useCallback, useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import {
    AlertTriangle,
    ArrowLeft,
    FilePlus2,
    Save,
    Sparkles,
    Stethoscope,
    WandSparkles,
    CheckCircle2,
} from "lucide-react";
import api from "../../api/client";
import { notifyError, notifySuccess } from "../../utils/alerts";

const TOOTH_STATUSES = {
    healthy: { label: "Healthy", color: "bg-white border-slate-300 text-slate-800" },
    caries: { label: "Cavity / Caries", color: "bg-red-100 border-red-500 text-red-900" },
    filled: { label: "Composite / Filling", color: "bg-sky-100 border-sky-500 text-sky-900" },
    root_canal: { label: "Root Canal", color: "bg-amber-100 border-amber-500 text-amber-900" },
    crown: { label: "Crown", color: "bg-purple-100 border-purple-500 text-purple-900" },
    implant: { label: "Dental Implant", color: "bg-teal-100 border-teal-600 text-teal-950" },
    braces_bracket: { label: "Braces / Ortho", color: "bg-pink-100 border-pink-500 text-pink-900" },
    extracted: { label: "Extracted / Missing", color: "bg-slate-800 border-slate-900 text-white line-through" },
};

// Universal numbering: upper right to upper left, then lower left to lower right.
const UPPER_ARCH = Array.from({ length: 16 }, (_, index) => index + 1);
const LOWER_ARCH = Array.from({ length: 16 }, (_, index) => 32 - index);

const EMPTY_TOOTH_FORM = {
    status: "healthy",
    surface: "",
    notes: "",
};

const EMPTY_SOAP_FORM = {
    service_code: "",
    subjective: "",
    objective: "",
    assessment: "",
    plan: "",
};

export default function ClinicalChartPage() {
    const { regNumber } = useParams();

    const [patient, setPatient] = useState(null);
    const [teethMap, setTeethMap] = useState({});
    const [notes, setNotes] = useState([]);
    const [services, setServices] = useState([]);
    const [loading, setLoading] = useState(true);

    const [selectedTooth, setSelectedTooth] = useState(1);
    const [toothForm, setToothForm] = useState(EMPTY_TOOTH_FORM);
    const [savingTooth, setSavingTooth] = useState(false);

    const [soapForm, setSoapForm] = useState(EMPTY_SOAP_FORM);
    const [savingNote, setSavingNote] = useState(false);

    const [scribeText, setScribeText] = useState("");
    const [scribeDraft, setScribeDraft] = useState(null);
    const [scribing, setScribing] = useState(false);

    const loadChart = useCallback(async () => {
        if (!regNumber) return;

        setLoading(true);

        try {
            const [chartRes, servicesRes] = await Promise.all([
                api.get(`/patients/${encodeURIComponent(regNumber)}/chart`),
                api.get("/catalog/services"),
            ]);

            const chart = chartRes.data;
            const teeth = chart.teeth || {};

            setPatient(chart.patient);
            setTeethMap(teeth);
            setNotes(chart.notes || []);

            const serviceData = servicesRes.data;
            setServices(Array.isArray(serviceData) ? serviceData : serviceData?.data || []);

            const initialTooth = teeth[1];
            setToothForm({
                status: initialTooth?.status || "healthy",
                surface: initialTooth?.surface || "",
                notes: initialTooth?.notes || "",
            });
        } catch (error) {
            notifyError(
                "Load Failed",
                error.response?.data?.message || "Could not load the clinical chart."
            );
        } finally {
            setLoading(false);
        }
    }, [regNumber]);

    useEffect(() => {
        loadChart();
    }, [loadChart]);

    const handleSelectTooth = (number) => {
        setSelectedTooth(number);

        const existing = teethMap[number];
        setToothForm({
            status: existing?.status || "healthy",
            surface: existing?.surface || "",
            notes: existing?.notes || "",
        });
    };

    const handleSaveTooth = async (event) => {
        event.preventDefault();
        setSavingTooth(true);

        try {
            const { data } = await api.put(
                `/patients/${encodeURIComponent(regNumber)}/chart/tooth`,
                {
                    tooth_number: selectedTooth,
                    ...toothForm,
                }
            );

            setTeethMap((previous) => ({
                ...previous,
                [selectedTooth]: data.tooth,
            }));

            notifySuccess("Odontogram Updated", data.message);
        } catch (error) {
            notifyError(
                "Save Error",
                error.response?.data?.message || "Could not update the tooth record."
            );
        } finally {
            setSavingTooth(false);
        }
    };

    const handleSaveSoapNote = async (event) => {
        event.preventDefault();
        setSavingNote(true);

        try {
            const { data } = await api.post(
                `/patients/${encodeURIComponent(regNumber)}/chart/notes`,
                {
                    ...soapForm,
                    service_code: soapForm.service_code || null,
                }
            );

            setNotes((previous) => [data.note, ...previous]);
            setSoapForm(EMPTY_SOAP_FORM);
            notifySuccess("Clinical Note Recorded", data.message);
        } catch (error) {
            notifyError(
                "Note Error",
                error.response?.data?.message || "Could not save the SOAP note."
            );
        } finally {
            setSavingNote(false);
        }
    };

    const handleDraftScribe = async () => {
        if (!scribeText.trim()) {
            notifyError("Enter the visit dictation before drafting a note.");
            return;
        }

        setScribing(true);

        try {
            const { data } = await api.post("/assistant/scribe", {
                raw_text: scribeText.trim(),
                patient_reg_number: regNumber,
            });
            const draft = data.draft || {};

            setScribeDraft({
                subjective: draft.subjective || "",
                objective: draft.objective || "",
                assessment: draft.assessment || "",
                plan: draft.plan || "",
            });
            notifySuccess(data.message || "SOAP draft ready for review.");
        } catch (error) {
            notifyError(
                error.response?.data?.message || "Could not draft the SOAP note."
            );
        } finally {
            setScribing(false);
        }
    };

    const handleUseScribeDraft = () => {
        if (!scribeDraft) return;

        setSoapForm((previous) => ({ ...previous, ...scribeDraft }));
        notifySuccess("Draft copied to the clinical note. Review it before saving.");
    };

    const formatDate = (value) => {
        if (!value) return "—";

        const date = new Date(value);
        return Number.isNaN(date.getTime())
            ? value
            : date.toLocaleDateString(undefined, {
                  year: "numeric",
                  month: "short",
                  day: "numeric",
              });
    };

    if (loading) {
        return (
            <div className="p-12 text-center text-sm text-slate-400">
                Loading clinical chart...
            </div>
        );
    }

    if (!patient) {
        return (
            <div className="mx-auto max-w-3xl p-8 text-center">
                <AlertTriangle className="mx-auto mb-3 h-8 w-8 text-amber-500" />
                <p className="font-bold text-slate-800">Patient chart unavailable.</p>
                <Link
                    to="/patients"
                    className="mt-4 inline-flex items-center gap-2 text-sm font-bold text-accent hover:underline"
                >
                    <ArrowLeft className="h-4 w-4" />
                    Back to Patient Directory
                </Link>
            </div>
        );
    }

    const selectedStatus = TOOTH_STATUSES[toothForm.status] || TOOTH_STATUSES.healthy;

    const renderTooth = (number) => {
        const record = teethMap[number];
        const status = TOOTH_STATUSES[record?.status] || TOOTH_STATUSES.healthy;
        const isSelected = selectedTooth === number;

        return (
            <button
                key={number}
                type="button"
                onClick={() => handleSelectTooth(number)}
                aria-label={`Tooth ${number}: ${status.label}${isSelected ? ", selected" : ""}`}
                aria-pressed={isSelected}
                title={`Tooth #${number} — ${status.label}`}
                className={`flex h-14 min-w-10 cursor-pointer flex-col items-center justify-center rounded-xl border-2 transition hover:opacity-85 ${
                    status.color
                } ${isSelected ? "scale-105 ring-2 ring-accent ring-offset-2" : ""}`}
            >
                <span className="text-xs font-extrabold">#{number}</span>
                {record?.surface && (
                    <span className="text-[9px] font-mono uppercase opacity-75">
                        {record.surface}
                    </span>
                )}
            </button>
        );
    };

    return (
        <div className="mx-auto max-w-7xl space-y-6">
            {/* Patient heading and allergy alert */}
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div>
                    <Link
                        to="/patients"
                        className="mb-2 inline-flex items-center gap-1.5 text-xs font-bold text-accent hover:underline"
                    >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        Back to Patient Directory
                    </Link>

                    <h1 className="font-display text-2xl font-extrabold text-ink">
                        {patient.full_name || patient.name || "Patient"}
                        <span className="ml-2 font-mono text-sm font-bold text-slate-500">
                            ({patient.reg_number})
                        </span>
                    </h1>

                    <p className="text-xs text-slate-500">
                        DOB: {formatDate(patient.date_of_birth)}
                        {" · "}
                        Phone: {patient.phone_number || "—"}
                    </p>
                </div>

                {patient.allergies && (
                    <div
                        role="alert"
                        className="flex items-center gap-3 rounded-2xl border-2 border-amber-400 bg-amber-50 px-4 py-3 text-amber-950"
                    >
                        <AlertTriangle className="h-6 w-6 shrink-0 text-amber-600" />
                        <div>
                            <p className="text-[11px] font-extrabold uppercase tracking-wider text-amber-800">
                                Medical Allergy Alert
                            </p>
                            <p className="text-sm font-bold">{patient.allergies}</p>
                        </div>
                    </div>
                )}
            </div>

            {/* Odontogram */}
            <section className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                    <div>
                        <h2 className="font-display flex items-center gap-2 text-base font-extrabold text-ink">
                            <Stethoscope className="h-5 w-5 text-accent" />
                            Interactive 32-Tooth Adult Odontogram
                        </h2>
                        <p className="text-xs text-slate-500">
                            Universal numbering system (#1–#32). Select a tooth to inspect or update it.
                        </p>
                    </div>

                    <div className="flex flex-wrap gap-1.5" aria-label="Tooth status legend">
                        {Object.entries(TOOTH_STATUSES).map(([key, config]) => (
                            <span
                                key={key}
                                className={`rounded-md border px-2 py-0.5 text-[10px] font-bold ${config.color}`}
                            >
                                {config.label}
                            </span>
                        ))}
                    </div>
                </div>

                {/* Arch diagram */}
                <div className="space-y-5 overflow-x-auto pb-2">
                    <div>
                        <p className="mb-2 text-[10px] font-bold uppercase tracking-widest text-slate-400">
                            Upper Arch (Maxillary Right #1 → Left #16)
                        </p>
                        <div className="grid min-w-[740px] grid-cols-16 gap-1.5">
                            {UPPER_ARCH.map(renderTooth)}
                        </div>
                    </div>

                    <div>
                        <p className="mb-2 text-[10px] font-bold uppercase tracking-widest text-slate-400">
                            Lower Arch (Mandibular Left #17 → Right #32)
                        </p>
                        <div className="grid min-w-[740px] grid-cols-16 gap-1.5">
                            {LOWER_ARCH.map(renderTooth)}
                        </div>
                    </div>
                </div>

                {/* Selected tooth editor */}
                <form
                    onSubmit={handleSaveTooth}
                    className="grid gap-4 border-t border-slate-100 pt-5 md:grid-cols-2"
                >
                    <div className="md:col-span-2">
                        <h3 className="font-display text-sm font-extrabold text-ink">
                            Tooth #{selectedTooth}
                        </h3>
                        <p className="text-xs text-slate-500">
                            Current status: {selectedStatus.label}
                        </p>
                    </div>

                    <label className="block text-sm font-semibold text-slate-700">
                        Status
                        <select
                            value={toothForm.status}
                            onChange={(event) =>
                                setToothForm((previous) => ({
                                    ...previous,
                                    status: event.target.value,
                                }))
                            }
                            className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm"
                        >
                            {Object.entries(TOOTH_STATUSES).map(([value, config]) => (
                                <option key={value} value={value}>
                                    {config.label}
                                </option>
                            ))}
                        </select>
                    </label>

                    <label className="block text-sm font-semibold text-slate-700">
                        Surface
                        <input
                            type="text"
                            maxLength={20}
                            value={toothForm.surface}
                            onChange={(event) =>
                                setToothForm((previous) => ({
                                    ...previous,
                                    surface: event.target.value,
                                }))
                            }
                            placeholder="e.g. MOD, occlusal"
                            className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                        />
                    </label>

                    <label className="block text-sm font-semibold text-slate-700 md:col-span-2">
                        Tooth notes
                        <textarea
                            rows={2}
                            maxLength={255}
                            value={toothForm.notes}
                            onChange={(event) =>
                                setToothForm((previous) => ({
                                    ...previous,
                                    notes: event.target.value,
                                }))
                            }
                            placeholder="Add notes about this tooth..."
                            className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                        />
                    </label>

                    <div className="md:col-span-2">
                        <button
                            type="submit"
                            disabled={savingTooth}
                            className="inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-bold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                            <Save className="h-4 w-4" />
                            {savingTooth ? "Saving..." : "Save Tooth"}
                        </button>
                    </div>
                </form>
            </section>

            {/* AI Scribe */}
            <section className="rounded-2xl border border-accent-bright/40 bg-white p-6 shadow-sm">
                <div className="mb-5 flex items-center gap-2 border-b border-accent-bright/40 pb-4">
                    <Sparkles className="h-5 w-5 text-accent" />
                    <div>
                        <h2 className="font-display text-base font-extrabold text-ink">AI Scribe</h2>
                        <p className="text-xs text-slate-500">
                            Turn your visit dictation into an editable SOAP draft.
                        </p>
                    </div>
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                    <label className="block text-sm font-semibold text-slate-700 md:col-span-2">
                        Visit dictation
                        <textarea
                            rows={3}
                            value={scribeText}
                            onChange={(event) => setScribeText(event.target.value)}
                            placeholder="Dictate the visit, findings, and plan..."
                            className="focus-ring mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                        />
                    </label>

                    <div className="flex flex-wrap gap-2 md:col-span-2">
                        <button
                            type="button"
                            onClick={handleDraftScribe}
                            disabled={scribing || !scribeText.trim()}
                            className="accent-gradient focus-ring inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                            <WandSparkles className="h-4 w-4" />
                            {scribing ? "Drafting..." : "Draft SOAP"}
                        </button>
                        {scribeDraft && (
                            <button
                                type="button"
                                onClick={handleUseScribeDraft}
                                className="focus-ring inline-flex items-center gap-2 rounded-xl border border-accent-bright/50 bg-accent-soft/60 px-4 py-2.5 text-sm font-bold text-accent transition hover:bg-accent-soft"
                            >
                                <FilePlus2 className="h-4 w-4" />
                                Use in note
                            </button>
                        )}
                    </div>

                    {scribeDraft && (
                        <div className="grid gap-4 md:col-span-2 sm:grid-cols-2">
                            {[
                                ["subjective", "Subjective"],
                                ["objective", "Objective"],
                                ["assessment", "Assessment"],
                                ["plan", "Plan"],
                            ].map(([field, label]) => (
                                <label key={field} className="block text-sm font-semibold text-slate-700">
                                    {label}
                                    <textarea
                                        rows={3}
                                        value={scribeDraft[field]}
                                        onChange={(event) =>
                                            setScribeDraft((previous) => ({
                                                ...previous,
                                                [field]: event.target.value,
                                            }))
                                        }
                                        className="focus-ring mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm"
                                    />
                                </label>
                            ))}
                        </div>
                    )}
                </div>

                <p className="mt-4 flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2.5 text-xs font-semibold leading-5 text-amber-800">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                    This draft is rules-based and may be incomplete. Review and edit every section before saving it to the chart.
                </p>
            </section>

            {/* SOAP note composer */}
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="mb-5 flex items-center gap-2 border-b border-slate-100 pb-4">
                    <FilePlus2 className="h-5 w-5 text-accent" />
                    <div>
                        <h2 className="font-display text-base font-extrabold text-ink">
                            Write Clinical Note
                        </h2>
                        <p className="text-xs text-slate-500">
                            Record the visit using the SOAP format.
                        </p>
                    </div>
                </div>

                <form onSubmit={handleSaveSoapNote} className="grid gap-4 md:grid-cols-2">
                    <label className="block text-sm font-semibold text-slate-700 md:col-span-2">
                        Related service (optional)
                        <select
                            value={soapForm.service_code}
                            onChange={(event) =>
                                setSoapForm((previous) => ({
                                    ...previous,
                                    service_code: event.target.value,
                                }))
                            }
                            className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm"
                        >
                            <option value="">No service selected</option>
                            {services.map((service) => (
                                <option key={service.service_code} value={service.service_code}>
                                    {service.name || service.service_name || service.service_code}
                                </option>
                            ))}
                        </select>
                    </label>

                    {[
                        ["subjective", "Subjective", "Patient’s reported symptoms and concerns..."],
                        ["objective", "Objective", "Clinical findings and examination..."],
                        ["assessment", "Assessment", "Diagnosis or clinical assessment..."],
                        ["plan", "Plan", "Treatment plan and follow-up..."],
                    ].map(([field, label, placeholder]) => (
                        <label key={field} className="block text-sm font-semibold text-slate-700">
                            {label}
                            <textarea
                                required
                                rows={4}
                                value={soapForm[field]}
                                onChange={(event) =>
                                    setSoapForm((previous) => ({
                                        ...previous,
                                        [field]: event.target.value,
                                    }))
                                }
                                placeholder={placeholder}
                                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                            />
                        </label>
                    ))}

                    <div className="md:col-span-2">
                        <button
                            type="submit"
                            disabled={savingNote}
                            className="inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-bold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                            <Save className="h-4 w-4" />
                            {savingNote ? "Saving note..." : "Save Clinical Note"}
                        </button>
                    </div>
                </form>
            </section>

            {/* Clinical note history */}
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="mb-5 flex items-center gap-2 border-b border-slate-100 pb-4">
                    <CheckCircle2 className="h-5 w-5 text-accent" />
                    <div>
                        <h2 className="font-display text-base font-extrabold text-ink">
                            Clinical Note History
                        </h2>
                        <p className="text-xs text-slate-500">
                            {notes.length} {notes.length === 1 ? "note" : "notes"} recorded
                        </p>
                    </div>
                </div>

                {notes.length === 0 ? (
                    <p className="rounded-xl bg-slate-50 p-5 text-sm text-slate-500">
                        No clinical notes have been recorded for this patient.
                    </p>
                ) : (
                    <div className="space-y-4">
                        {notes.map((note) => (
                            <article
                                key={note.id}
                                className="rounded-xl border border-slate-200 p-4"
                            >
                                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                                    <p className="text-sm font-bold text-ink">
                                        {note.service?.name ||
                                            note.service?.service_name ||
                                            note.service_code ||
                                            "Clinical visit"}
                                    </p>
                                    <p className="text-xs text-slate-500">
                                        {formatDate(note.created_at)}
                                        {note.doctor?.name ? ` · ${note.doctor.name}` : ""}
                                    </p>
                                </div>

                                <div className="grid gap-3 sm:grid-cols-2">
                                    {[
                                        ["Subjective", note.subjective],
                                        ["Objective", note.objective],
                                        ["Assessment", note.assessment],
                                        ["Plan", note.plan],
                                    ].map(([label, value]) => (
                                        <div key={label}>
                                            <h3 className="text-[10px] font-extrabold uppercase tracking-wider text-accent">
                                                {label}
                                            </h3>
                                            <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-700">
                                                {value || "—"}
                                            </p>
                                        </div>
                                    ))}
                                </div>
                            </article>
                        ))}
                    </div>
                )}
            </section>
        </div>
    );
}
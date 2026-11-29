import { useEffect, useRef, useState } from "react";
import { BadgeCheck, Camera, Save, ShieldCheck, Trash2 } from "lucide-react";
import api from "../../api/client";
import { useAuth } from "../../context/AuthContext";
import {
    Button,
    Field,
    FormGrid,
    inputClass,
    PageHeader,
    Panel,
    StatusPill,
} from "../../components/ui/crud";
import { errorMessage, splitName } from "../../utils/api";
import { confirmDelete, notifyError, notifySuccess } from "../../utils/alerts";

const MAX_AVATAR_SIZE = 2 * 1024 * 1024;
const ALLOWED_AVATAR_TYPES = ["image/jpeg", "image/png", "image/webp"];

function getInitials(name = "") {
    return (
        String(name)
            .trim()
            .split(/\s+/)
            .filter(Boolean)
            .slice(0, 2)
            .map((part) => part[0].toUpperCase())
            .join("") || "?"
    );
}

export default function ProfilePage() {
    const { user, updateUserSession } = useAuth();
    const fileInputRef = useRef(null);
    const previewUrlRef = useRef(null);

    const [form, setForm] = useState(() => {
        const { firstName, lastName } = splitName(user?.name);

        return {
            first_name: user?.staff?.first_name || firstName,
            last_name: user?.staff?.last_name || lastName,
            email: user?.email || `${user?.username || "staff"}@ritebritedental.com`,
            contact_number: user?.staff?.contact_number || "",
            current_password: "",
            new_password: "",
            new_password_confirmation: "",
        };
    });
    const [avatarFile, setAvatarFile] = useState(null);
    const [avatarPreview, setAvatarPreview] = useState(user?.avatar_url || null);
    const [removeAvatar, setRemoveAvatar] = useState(false);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        const { firstName, lastName } = splitName(user?.name);
        setForm((current) => ({
            ...current,
            first_name: user?.staff?.first_name || firstName,
            last_name: user?.staff?.last_name || lastName,
            email: user?.email || current.email,
            contact_number: user?.staff?.contact_number || current.contact_number,
        }));
        setAvatarPreview(user?.avatar_url || null);
    }, [user]);

    useEffect(() => {
        return () => {
            if (previewUrlRef.current) {
                URL.revokeObjectURL(previewUrlRef.current);
            }
        };
    }, []);

    const updateField = (key, value) => setForm((current) => ({ ...current, [key]: value }));

    const handlePhotoSelect = (event) => {
        const file = event.target.files?.[0];
        if (!file) return;

        if (!ALLOWED_AVATAR_TYPES.includes(file.type)) {
            void notifyError("Please upload a JPG, PNG, or WEBP image.");
            event.target.value = "";
            return;
        }

        if (file.size > MAX_AVATAR_SIZE) {
            void notifyError("Profile photos must be under 2 MB.");
            event.target.value = "";
            return;
        }

        if (previewUrlRef.current) {
            URL.revokeObjectURL(previewUrlRef.current);
        }

        const previewUrl = URL.createObjectURL(file);
        previewUrlRef.current = previewUrl;
        setAvatarFile(file);
        setAvatarPreview(previewUrl);
        setRemoveAvatar(false);
    };

    const handleRemovePhoto = async () => {
        if (!(await confirmDelete("profile photo"))) return;

        if (previewUrlRef.current) {
            URL.revokeObjectURL(previewUrlRef.current);
            previewUrlRef.current = null;
        }

        setAvatarFile(null);
        setAvatarPreview(null);
        setRemoveAvatar(true);

        if (fileInputRef.current) {
            fileInputRef.current.value = "";
        }
    };

    const handleSubmit = async (event) => {
        event.preventDefault();

        const changingPassword = Boolean(
            form.current_password || form.new_password || form.new_password_confirmation
        );

        if (changingPassword) {
            if (!form.current_password || !form.new_password || !form.new_password_confirmation) {
                await notifyError("Enter your current password and complete both new password fields.");
                return;
            }

            if (form.new_password !== form.new_password_confirmation) {
                await notifyError("The new password and confirmation do not match.");
                return;
            }
        }

        setSaving(true);

        try {
            const payload = new FormData();
            payload.append("first_name", form.first_name.trim());
            payload.append("last_name", form.last_name.trim());
            payload.append("email", form.email.trim());
            payload.append("contact_number", form.contact_number.trim());

            if (avatarFile) payload.append("avatar", avatarFile);
            if (removeAvatar) payload.append("remove_avatar", "1");

            if (changingPassword) {
                payload.append("current_password", form.current_password);
                payload.append("new_password", form.new_password);
                payload.append("new_password_confirmation", form.new_password_confirmation);
            }

            const { data } = await api.put("/auth/profile", payload, {
                headers: { "Content-Type": "multipart/form-data" },
            });

            updateUserSession(data.user);
            setAvatarPreview(data.user.avatar_url || null);
            setAvatarFile(null);
            setRemoveAvatar(false);
            setForm((current) => ({
                ...current,
                current_password: "",
                new_password: "",
                new_password_confirmation: "",
            }));

            if (previewUrlRef.current) {
                URL.revokeObjectURL(previewUrlRef.current);
                previewUrlRef.current = null;
            }

            if (fileInputRef.current) {
                fileInputRef.current.value = "";
            }

            await notifySuccess(data.message);
        } catch (error) {
            await notifyError(errorMessage(error));
        } finally {
            setSaving(false);
        }
    };

    return (
        <div>
            <PageHeader
                eyebrow="Account settings"
                title="My profile & account security"
                description="Keep your staff details current and manage your portal credentials."
            />

            <form onSubmit={handleSubmit} className="space-y-6">
                <Panel>
                    <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex items-center gap-4">
                            <div className="relative shrink-0">
                                {avatarPreview ? (
                                    <img
                                        src={avatarPreview}
                                        alt={`${user?.name || "Staff member"} profile`}
                                        className="size-20 rounded-2xl border-2 border-white object-cover shadow-md ring-1 ring-slate-200"
                                    />
                                ) : (
                                    <div
                                        aria-label={`${user?.name || "Staff member"} initials`}
                                        className="accent-gradient flex size-20 items-center justify-center rounded-2xl text-2xl font-extrabold text-white shadow-md"
                                    >
                                        {getInitials(user?.name)}
                                    </div>
                                )}

                                <button
                                    type="button"
                                    onClick={() => fileInputRef.current?.click()}
                                    title="Upload a profile photo"
                                    aria-label="Upload a profile photo"
                                    className="accent-gradient focus-ring absolute -right-2 -bottom-2 rounded-xl p-2 text-white shadow-md transition hover:brightness-110"
                                >
                                    <Camera className="size-4" />
                                </button>

                                <input
                                    ref={fileInputRef}
                                    type="file"
                                    accept="image/jpeg,image/png,image/webp"
                                    onChange={handlePhotoSelect}
                                    className="hidden"
                                    aria-label="Choose profile photo"
                                />
                            </div>

                            <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                    <h2 className="font-display truncate text-lg font-extrabold text-ink">
                                        {user?.name || "Staff member"}
                                    </h2>
                                    <BadgeCheck className="size-5 shrink-0 text-accent" aria-hidden="true" />
                                </div>
                                <p className="mt-1 text-xs text-slate-500">
                                    {user?.username || "—"}
                                    {user?.role_label ? ` · ${user.role_label}` : ""}
                                </p>
                                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
                                    <button
                                        type="button"
                                        onClick={() => fileInputRef.current?.click()}
                                        className="focus-ring rounded-md text-xs font-bold text-accent hover:underline"
                                    >
                                        Choose photo
                                    </button>
                                    <span className="text-xs text-slate-400">
                                        JPG, PNG, or WEBP · Max 2 MB
                                    </span>
                                    {avatarPreview && (
                                        <button
                                            type="button"
                                            onClick={handleRemovePhoto}
                                            className="focus-ring inline-flex items-center gap-1 rounded-md text-xs font-bold text-red-600 hover:underline"
                                        >
                                            <Trash2 className="size-3.5" /> Remove
                                        </button>
                                    )}
                                </div>
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            {user?.emp_number && (
                                <StatusPill tone="soft">Staff ID: {user.emp_number}</StatusPill>
                            )}
                            <StatusPill tone="success">Active account</StatusPill>
                        </div>
                    </div>
                </Panel>

                <Panel
                    title="Personal & contact details"
                    description="These details appear on receipts and internal records."
                >
                    <FormGrid>
                        <Field label="First name">
                            <input
                                required
                                autoComplete="given-name"
                                className={inputClass}
                                value={form.first_name}
                                onChange={(event) => updateField("first_name", event.target.value)}
                            />
                        </Field>
                        <Field label="Last name">
                            <input
                                required
                                autoComplete="family-name"
                                className={inputClass}
                                value={form.last_name}
                                onChange={(event) => updateField("last_name", event.target.value)}
                            />
                        </Field>
                        <Field label="Email address">
                            <input
                                type="email"
                                required
                                autoComplete="email"
                                className={inputClass}
                                value={form.email}
                                onChange={(event) => updateField("email", event.target.value)}
                            />
                        </Field>
                        <Field label="Contact number">
                            <input
                                type="tel"
                                autoComplete="tel"
                                placeholder="e.g. (876) 555-0123"
                                className={inputClass}
                                value={form.contact_number}
                                onChange={(event) => updateField("contact_number", event.target.value)}
                            />
                        </Field>
                    </FormGrid>
                </Panel>

                <Panel title="Change password" description="Leave these fields blank to keep your current password.">
                    <FormGrid>
                        <Field label="Current password">
                            <input
                                type="password"
                                autoComplete="current-password"
                                className={inputClass}
                                value={form.current_password}
                                onChange={(event) => updateField("current_password", event.target.value)}
                            />
                        </Field>
                        <div className="hidden sm:block" />
                        <Field label="New password">
                            <input
                                type="password"
                                autoComplete="new-password"
                                minLength="8"
                                className={inputClass}
                                value={form.new_password}
                                onChange={(event) => updateField("new_password", event.target.value)}
                            />
                        </Field>
                        <Field label="Confirm new password">
                            <input
                                type="password"
                                autoComplete="new-password"
                                minLength="8"
                                className={inputClass}
                                value={form.new_password_confirmation}
                                onChange={(event) => updateField("new_password_confirmation", event.target.value)}
                            />
                        </Field>
                    </FormGrid>

                    <p className="accent-gradient-soft mt-4 flex items-start gap-2 rounded-xl border border-accent-bright/40 p-3 text-xs leading-5 text-slate-600">
                        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-accent" />
                        Your current password is required before a new one can be set.
                    </p>
                </Panel>

                <div className="flex justify-end">
                    <Button type="submit" disabled={saving}>
                        <Save className="size-4" />
                        {saving ? "Saving changes…" : "Save changes"}
                    </Button>
                </div>
            </form>
        </div>
    );
}

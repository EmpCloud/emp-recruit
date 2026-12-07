import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { apiDelete, apiPut } from "@/api/client";
import toast from "react-hot-toast";
import { RecordActions } from "./RecordActions";
import type { Interview } from "@emp-recruit/shared";
import { Link } from "react-router-dom";

export function InterviewActions({ interview, onRemoved }: { interview: Pick<Interview, "id" | "title" | "status">; onRemoved?: () => void }) {
  const { t } = useTranslation();
  return <RecordActions name={interview.title} editTo={`/interviews/${interview.id}/edit`} remove={() => apiDelete(`/interviews/${interview.id}`)} onRemoved={onRemoved} message={t("tables.deleteInterviewWarning", { defaultValue: "Remove this scheduled interview and its panel assignments? Completed interviews and interviews with feedback or recordings must be retained. External calendar invitations are not recalled automatically." })} />;
}

export function InterviewEditForm({ interview, onSaved }: { interview: Interview; onSaved: () => void }) {
  const { t } = useTranslation();
  const when = new Date(interview.scheduled_at);
  const localDate = new Date(when.getTime() - when.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  const [form, setForm] = useState({ title: interview.title, type: interview.type, round: String(interview.round), scheduled_at: localDate, duration_minutes: String(interview.duration_minutes), location: interview.location || "", meeting_link: interview.meeting_link || "", notes: interview.notes || "" });
  const save = useMutation({
    mutationFn: () => apiPut(`/interviews/${interview.id}`, { ...form, title: form.title.trim(), round: Number(form.round), duration_minutes: Number(form.duration_minutes), scheduled_at: form.scheduled_at === localDate ? undefined : new Date(form.scheduled_at).toISOString() }),
    onSuccess: () => { toast.success(t("tables.interviewSaved", { defaultValue: "Interview updated" })); onSaved(); },
    onError: (error: any) => toast.error(error?.response?.data?.error?.message || t("tables.saveFailed", { defaultValue: "Could not save changes" })),
  });
  const field = "mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-gray-900 focus:ring-2 focus:ring-brand-500";
  return <form onSubmit={(event) => { event.preventDefault(); if (form.title.trim()) save.mutate(); }} className="mx-auto max-w-2xl space-y-4 rounded-xl border border-gray-200 bg-white p-6">
    <h1 className="text-2xl font-bold text-gray-900">{t("tables.editInterview", { defaultValue: "Edit interview" })}</h1>
    <label className="block text-sm text-gray-700">{t("common.title", { defaultValue: "Title" })}<input className={field} required maxLength={200} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></label>
    <label className="block text-sm text-gray-700">{t("common.type", { defaultValue: "Type" })}<select className={field} value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as Interview["type"] })}>{["phone", "video", "onsite", "assignment", "panel"].map((type) => <option key={type} value={type}>{t(`enums.interviewType.${type}`, { defaultValue: type })}</option>)}</select></label>
    <label className="block text-sm text-gray-700">{t("tables.scheduledAt", { defaultValue: "Scheduled date and time" })}<input type="datetime-local" className={field} required value={form.scheduled_at} onChange={(e) => setForm({ ...form, scheduled_at: e.target.value })} /></label>
    <label className="block text-sm text-gray-700">{t("tables.round", { defaultValue: "Round" })}<input type="number" min={1} className={field} required value={form.round} onChange={(e) => setForm({ ...form, round: e.target.value })} /></label>
    <label className="block text-sm text-gray-700">{t("tables.duration", { defaultValue: "Duration (minutes)" })}<input type="number" min={15} max={480} className={field} required value={form.duration_minutes} onChange={(e) => setForm({ ...form, duration_minutes: e.target.value })} /></label>
    <label className="block text-sm text-gray-700">{t("common.location", { defaultValue: "Location" })}<input className={field} value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} /></label>
    <label className="block text-sm text-gray-700">{t("tables.meetingLink", { defaultValue: "Meeting link" })}<input type="url" className={field} value={form.meeting_link} onChange={(e) => setForm({ ...form, meeting_link: e.target.value })} /></label>
    <label className="block text-sm text-gray-700">{t("common.notes", { defaultValue: "Notes" })}<textarea className={field} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></label>
    <div className="flex gap-3"><button type="submit" disabled={save.isPending || !form.title.trim()} className="rounded-lg bg-brand-600 px-4 py-2 text-white disabled:opacity-50">{t("common.save")}</button><Link className="rounded-lg border border-gray-300 px-4 py-2 text-gray-700" to={`/interviews/${interview.id}`}>{t("common.cancel")}</Link></div>
  </form>;
}

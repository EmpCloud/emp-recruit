import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import toast from "react-hot-toast";
import { apiGet, apiPost } from "@/api/client";
import type { Candidate, JobPosting, PaginatedResponse } from "@emp-recruit/shared";

export function ApplicationCreateDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const dialog = useRef<HTMLDialogElement>(null);
  const [candidateSearch, setCandidateSearch] = useState("");
  const [jobSearch, setJobSearch] = useState("");
  const [candidateId, setCandidateId] = useState("");
  const [jobId, setJobId] = useState("");
  useEffect(() => { dialog.current?.showModal(); }, []);
  const candidates = useQuery({ queryKey: ["application-create-candidates", candidateSearch], queryFn: () => apiGet<PaginatedResponse<Candidate>>("/candidates", { search: candidateSearch, perPage: 50 }) });
  const jobs = useQuery({ queryKey: ["application-create-jobs", jobSearch], queryFn: () => apiGet<PaginatedResponse<JobPosting>>("/jobs", { search: jobSearch, status: "open", perPage: 50 }) });
  const create = useMutation({
    mutationFn: () => apiPost("/applications", { candidate_id: candidateId, job_id: jobId, source: "direct" }),
    onSuccess: () => { toast.success(t("tables.applicationAdded", { defaultValue: "Application added" })); onClose(); },
    onError: (error: any) => toast.error(error?.response?.data?.error?.message || t("tables.saveFailed", { defaultValue: "Could not save changes" })),
  });
  const field = "mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-gray-900";
  return <dialog ref={dialog} aria-labelledby="new-application-title" onCancel={(event) => { event.preventDefault(); if (!create.isPending) onClose(); }} className="w-[calc(100%-2rem)] max-w-lg rounded-xl border border-gray-200 bg-white p-6 text-gray-900 shadow-xl backdrop:bg-black/40">
    <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); create.mutate(); }}>
      <h2 id="new-application-title" className="text-xl font-bold">{t("tables.addApplication", { defaultValue: "Add application" })}</h2>
      <label className="block text-sm">{t("tables.findCandidate", { defaultValue: "Find candidate" })}<input type="search" className={field} value={candidateSearch} onChange={(event) => { setCandidateSearch(event.target.value); setCandidateId(""); }} /></label>
      <label className="block text-sm">{t("common.candidate", { defaultValue: "Candidate" })}<select required className={field} value={candidateId} onChange={(event) => setCandidateId(event.target.value)}><option value="">{t("tables.selectCandidate", { defaultValue: "Select candidate" })}</option>{candidates.data?.data?.data.map((candidate) => <option key={candidate.id} value={candidate.id}>{candidate.first_name} {candidate.last_name} ({candidate.email})</option>)}</select></label>
      <label className="block text-sm">{t("tables.findJob", { defaultValue: "Find open job" })}<input type="search" className={field} value={jobSearch} onChange={(event) => { setJobSearch(event.target.value); setJobId(""); }} /></label>
      <label className="block text-sm">{t("common.job", { defaultValue: "Job" })}<select required className={field} value={jobId} onChange={(event) => setJobId(event.target.value)}><option value="">{t("tables.selectJob", { defaultValue: "Select job" })}</option>{jobs.data?.data?.data.map((job) => <option key={job.id} value={job.id}>{job.title}</option>)}</select></label>
      {(candidates.isError || jobs.isError) && <p role="alert">{t("tables.optionsFailed", { defaultValue: "Could not load candidates or jobs." })} <button type="button" onClick={() => { candidates.refetch(); jobs.refetch(); }}>{t("common.retry", { defaultValue: "Retry" })}</button></p>}
      <div className="flex justify-end gap-3"><button type="button" disabled={create.isPending} onClick={onClose} className="rounded-lg border border-gray-300 px-4 py-2 disabled:opacity-50">{t("common.cancel")}</button><button type="submit" disabled={create.isPending || !candidateId || !jobId || candidates.isError || jobs.isError} className="rounded-lg bg-brand-600 px-4 py-2 text-white disabled:opacity-50">{t("common.add", { defaultValue: "Add" })}</button></div>
    </form>
  </dialog>;
}

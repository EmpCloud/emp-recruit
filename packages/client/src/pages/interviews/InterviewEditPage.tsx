import { useParams, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { apiGet } from "@/api/client";
import { InterviewEditForm } from "@/components/InterviewActions";
import type { Interview } from "@emp-recruit/shared";

export function InterviewEditPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const query = useQuery({ queryKey: ["interview", id], queryFn: async () => (await apiGet<Interview>(`/interviews/${id}`)).data!, enabled: !!id });
  if (query.isLoading) return <p role="status">{t("common.loading")}</p>;
  if (query.isError || !query.data) return <div role="alert">{t("interviews.detail.loadError")} <button type="button" onClick={() => query.refetch()}>{t("common.retry", { defaultValue: "Retry" })}</button></div>;
  return <InterviewEditForm key={id} interview={query.data} onSaved={() => navigate(`/interviews/${id}`)} />;
}

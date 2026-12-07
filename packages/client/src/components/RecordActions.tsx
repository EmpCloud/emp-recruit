import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Pencil, Trash2 } from "lucide-react";
import toast from "react-hot-toast";
import { ConfirmDialog } from "./ConfirmDialog";
import { canAccessRecruit } from "@/lib/roles";
import { useAuthStore } from "@/lib/auth-store";

export function RecordActions({ name, editTo, onEdit, remove, removeLabel, message, onRemoved }: {
  name: string;
  editTo?: string;
  onEdit?: () => void;
  remove?: () => Promise<unknown>;
  removeLabel?: string;
  message?: string;
  onRemoved?: () => void;
}) {
  const { t } = useTranslation();
  const user = useAuthStore((state) => state.user);
  const [confirm, setConfirm] = useState(false);
  const label = removeLabel || t("common.delete", { defaultValue: "Delete" });
  const mutation = useMutation({
    mutationFn: async () => { await remove?.(); },
    onSuccess: () => {
      setConfirm(false);
      toast.success(t("tables.removed", { defaultValue: "Record removed" }));
      onRemoved?.();
    },
    onError: (error: any) => toast.error(error?.response?.data?.error?.message || t("tables.removeFailed", { defaultValue: "Could not remove record. Please try again." })),
  });
  if (!canAccessRecruit(user)) return null;
  const classes = "inline-flex min-h-9 items-center gap-1 rounded-lg border border-gray-300 px-2 py-1 text-sm font-medium text-gray-700 hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 disabled:opacity-50";
  return <span className="inline-flex flex-wrap items-center justify-end gap-2">
    {editTo && <Link to={editTo} aria-label={`${t("common.edit")} ${name}`} className={classes}><Pencil className="h-4 w-4" />{t("common.edit")}</Link>}
    {onEdit && <button type="button" onClick={onEdit} aria-label={`${t("common.edit")} ${name}`} className={classes}><Pencil className="h-4 w-4" />{t("common.edit")}</button>}
    {remove && <button type="button" onClick={() => setConfirm(true)} disabled={mutation.isPending} aria-label={`${label} ${name}`} className={`${classes} text-red-600`}><Trash2 className="h-4 w-4" />{label}</button>}
    <ConfirmDialog open={confirm} title={`${label} ${name}?`} message={message || t("tables.deleteWarning", { defaultValue: "This record will be permanently removed. This action cannot be undone." })} confirmLabel={label} variant="danger" loading={mutation.isPending} onConfirm={() => mutation.mutate()} onCancel={() => setConfirm(false)} />
  </span>;
}

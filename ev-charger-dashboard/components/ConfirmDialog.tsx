"use client";

import { useEffect, useRef } from "react";
import { AlertTriangle, X } from "lucide-react";

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: "primary" | "danger" | "teal";
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel = "Cancel",
  tone = "primary",
  busy = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const confirmBtnClass =
    tone === "danger"
      ? "bg-[#C74242] text-white hover:bg-[#AD3434]"
      : tone === "teal"
        ? "bg-[#007F73] text-white hover:bg-[#00665C]"
        : "bg-[#FFD43B] text-[#152C35] hover:bg-[#F2C41F]";

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="confirm-dialog-title"
      onCancel={(e) => {
        if (busy) {
          e.preventDefault();
          return;
        }
        onCancel();
      }}
      className="w-full max-w-md shadow-xl"
    >
      <div className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-[#FDF5DF] text-[#AE7800]">
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h1
                id="confirm-dialog-title"
                className="font-display text-lg font-bold text-[#152C35]"
              >
                {title}
              </h1>
              <p className="mt-1.5 text-sm leading-relaxed text-[#4A626C]">
                {description}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            aria-label="Close confirmation"
            className="rounded p-1 text-[#4A626C] hover:bg-[#F2F5F7] hover:text-[#152C35] disabled:opacity-50"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-6 flex items-center justify-end gap-2.5 border-t border-[#E6ECEF] pt-4">
          <button
            type="button"
            autoFocus
            disabled={busy}
            onClick={onCancel}
            className="rounded-md border border-[#D4DFE5] bg-white px-4 py-2 text-sm font-semibold text-[#152C35] hover:bg-[#F2F5F7] disabled:opacity-50"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className={`rounded-md px-4 py-2 text-sm font-semibold transition-colors disabled:opacity-50 ${confirmBtnClass}`}
          >
            {busy ? "Processing..." : confirmLabel}
          </button>
        </div>
      </div>
    </dialog>
  );
}

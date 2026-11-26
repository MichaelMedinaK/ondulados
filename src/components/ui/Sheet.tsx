"use client";

import { X } from "lucide-react";
import { useId, useLayoutEffect, useRef } from "react";

interface SheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

// Bottom-sheet en móvil y diálogo centrado desde md. Usa <dialog>: foco atrapado y Escape nativos.
export function Sheet({ open, onClose, title, description, children, footer }: SheetProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      className="m-0 mt-auto max-h-none w-full max-w-none rounded-t-2xl border-2 border-fg/25 bg-bg p-0 text-fg shadow-card backdrop:bg-brown/70 open:animate-sheet-in md:m-auto md:max-w-lg md:rounded-2xl md:open:animate-dialog-in"
    >
      {open && (
        <div className="flex max-h-[90dvh] flex-col">
          <header className="flex items-start justify-between gap-3 border-b-2 border-fg/15 px-5 py-4">
            <div>
              <h2 id={titleId} className="text-lg font-extrabold">{title}</h2>
              {description && <p className="mt-0.5 text-sm text-fg/70">{description}</p>}
            </div>
            <button type="button" onClick={onClose} className="btn-icon -mr-2 -mt-1" aria-label="Cerrar">
              <X aria-hidden="true" className="h-5 w-5" />
            </button>
          </header>
          <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-4">{children}</div>
          {footer && (
            <footer className="border-t-2 border-fg/15 px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
              {footer}
            </footer>
          )}
        </div>
      )}
    </dialog>
  );
}

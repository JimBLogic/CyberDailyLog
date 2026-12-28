"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { SERVICE_NOTICES_END } from "../../lib/service-notices";

export function ServiceNoticeDialog({ language, onClose, children }: {
  language: "es" | "en";
  onClose: () => void;
  children: ReactNode;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const es = language === "es";

  useEffect(() => {
    const dialog = dialogRef.current;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (Date.now() >= SERVICE_NOTICES_END) { onClose(); return; }
    dialog?.showModal();
    closeRef.current?.focus({ preventScroll: true });
    document.body.classList.add("modal-open");
    const timer = window.setTimeout(onClose, SERVICE_NOTICES_END - Date.now());
    return () => {
      window.clearTimeout(timer);
      dialog?.close();
      document.body.classList.remove("modal-open");
      (previousFocus?.isConnected && previousFocus !== document.body
        ? previousFocus : document.getElementById("main-content"))?.focus({ preventScroll: true });
    };
  }, [onClose]);

  return <dialog ref={dialogRef} className="service-notice-dialog"
    aria-modal="true" aria-labelledby="service-notice-title" aria-describedby="service-notice-expiry"
    onClose={onClose}
    onCancel={(event) => { event.preventDefault(); onClose(); }}
    onClick={(event) => {
      if (event.target !== event.currentTarget) return;
      const rect = event.currentTarget.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) onClose();
    }}
    onKeyDown={(event) => {
      if (event.key !== "Tab") return;
      const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('button:not([disabled]), a[href]'))
        .filter(element => element.getClientRects().length > 0 && element.tabIndex >= 0);
      const first = controls[0], last = controls[controls.length - 1];
      if (!first || !last) return;
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }}>
    <header className="service-notice-header">
      <h2 id="service-notice-title">{es ? "Avisos de servicio" : "Service notices"}</h2>
      <button ref={closeRef} type="button" className="service-notice-close" onClick={onClose}
        aria-label={es ? "Cerrar avisos" : "Close notices"}>×</button>
    </header>
    <div className="service-notice-content">{children}</div>
    <footer className="service-notice-footer">
      <p id="service-notice-expiry">{es
        ? "Estos avisos dejarán de abrirse el 22 de noviembre de 2026 a las 00:00 (hora de Madrid), o antes si se confirma la recuperación del servicio."
        : "These notices stop opening on November 22, 2026 at 00:00 (Madrid time), or earlier once service recovery is confirmed."}</p>
      <button type="button" className="button primary" onClick={onClose}>{es ? "Continuar al panel" : "Continue to dashboard"}</button>
    </footer>
  </dialog>;
}

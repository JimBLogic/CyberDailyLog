"use client";

import { useEffect, useState } from "react";
import { clearLocalPreferences } from "@/lib/local-preferences";

export function ClearLocalPreferencesButton({ language }: { language: "en" | "es" }) {
  const es = language === "es";
  const [cleared, setCleared] = useState(false);

  useEffect(() => { document.documentElement.lang = language; }, [language]);

  function clearPreferences() {
    clearLocalPreferences();
    setCleared(true);
  }

  return (
    <div className="privacy-clear-control">
      <button type="button" onClick={clearPreferences}>
        {es ? "Borrar preferencias locales" : "Clear local preferences"}
      </button>
      <p role="status" aria-live="polite">
        {cleared
          ? (es ? "Preferencias borradas de este navegador." : "Preferences cleared from this browser.")
          : (es ? "El botón elimina únicamente el idioma, el modo de color y la lista de seguimiento guardados por CyberDailyLog." : "This button only clears the language, colour mode and watchlist stored by CyberDailyLog.")}
      </p>
    </div>
  );
}

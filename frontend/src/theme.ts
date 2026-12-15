import { useEffect, useState } from "react";

export type Theme = "light" | "dark";
const KEY = "scanner.theme";

export function readTheme(): Theme {
  try {
    if (localStorage.getItem(KEY) === "dark") return "dark";
  } catch {
    /* storage unavailable */
  }
  return "light";
}

/** Light is the default; the choice is kept in the browser. */
export function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
}

export function useTheme(): [Theme, (t: Theme) => void] {
  const [theme, setTheme] = useState<Theme>(readTheme);
  useEffect(() => {
    applyTheme(theme);
    try {
      localStorage.setItem(KEY, theme);
    } catch {
      /* ignore */
    }
  }, [theme]);
  return [theme, setTheme];
}

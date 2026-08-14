export type Theme = "light" | "dark" | "system";
export type ResolvedTheme = "light" | "dark";

export const THEME_STORAGE_KEY = "productivity-hub:theme";

/**
 * The inline script run before hydration; prevents flash-of-wrong-theme.
 * Pure string builder — safe to call on the server, so the layout can inline
 * it in <head>.
 */
export function themeInitScript(): string {
  return `(function(){try{
    var stored=localStorage.getItem('${THEME_STORAGE_KEY}');
    var theme=stored==='light'||stored==='dark'||stored==='system'?stored:'system';
    var resolved=theme==='system'
      ? (window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light')
      : theme;
    document.documentElement.classList.toggle('dark',resolved==='dark');
  }catch(e){document.documentElement.classList.remove('dark')}})();`;
}

/** Applies the resolved theme class to the document root. */
export function applyTheme(resolved: ResolvedTheme): void {
  if (typeof document === "undefined") return;
  document.documentElement.classList.toggle("dark", resolved === "dark");
}

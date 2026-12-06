"use client"

import { useTheme } from "next-themes"
import { useEffect, useSyncExternalStore } from "react"

// <html data-dark-chrome>: the dark sidebar as shown (on, and the panel
// open: ShellTopRow), not just the setting.
const subscribeDarkChrome = (onChange: () => void) => {
  const observer = new MutationObserver(onChange)
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-dark-chrome"],
  })
  return () => observer.disconnect()
}
const readDarkChrome = () =>
  document.documentElement.hasAttribute("data-dark-chrome")

type TauriGlobal = {
  core: {
    invoke: (cmd: string, args?: Record<string, unknown>) => Promise<unknown>
  }
}

/**
 * In KRTY for Mac: tells the window which theme the page uses, so the
 * native blur behind the sidebar is light or dark to match it. The dark
 * sidebar (Tampilan) in light mode asks for a dark window: the sidebar
 * is see-through, so its blur has to be dark too.
 */
export function DesktopThemeSync() {
  const { theme, resolvedTheme } = useTheme()
  const darkChrome = useSyncExternalStore(
    subscribeDarkChrome,
    readDarkChrome,
    () => false,
  )
  useEffect(() => {
    const tauri = (window as unknown as { __TAURI__?: TauriGlobal }).__TAURI__
    const value =
      darkChrome && resolvedTheme !== "dark"
        ? "dark"
        : theme === "system"
          ? "system"
          : resolvedTheme
    if (tauri && value)
      void tauri.core
        .invoke("set_theme", { theme: value })
        .catch(() => undefined)
  }, [theme, resolvedTheme, darkChrome])
  return null
}

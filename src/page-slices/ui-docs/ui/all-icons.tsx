import * as AppIcons from "@/components/icons"

/** Not in Untitled UI: drawn in components/icons/custom.tsx. */
const CUSTOM = new Set(["Coffee", "GripVertical", "GripHorizontal"])

/** Every app icon with its name. A server component: /ui draws it
 *  (page.tsx) and hands it to the Ikon tab (AllIconsSlot). A client page
 *  listing the whole set would put every icon in every page's JS (the
 *  client build keeps an export everywhere once one page uses it). */
export function AllIcons() {
  const icons = Object.entries(AppIcons).filter(
    (e): e is [string, AppIcons.Icon] =>
      /^[A-Z]/.test(e[0]) && typeof e[1] === "object",
  )
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] gap-2">
      {icons.map(([name, Icon]) => (
        <div
          key={name}
          className="bg-muted dark:bg-muted/40 flex flex-col gap-2 rounded-lg p-3"
        >
          <div className="flex items-center gap-3">
            <Icon className="size-5" />
          </div>
          <code className="truncate font-mono text-[11px]" title={name}>
            {name}
          </code>
          {CUSTOM.has(name) && (
            <span className="text-tertiary-foreground text-[11px]">custom</span>
          )}
        </div>
      ))}
    </div>
  )
}

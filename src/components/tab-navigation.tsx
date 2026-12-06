"use client"

import * as React from "react"
import { NavigationMenu as NavigationMenuPrimitive } from "radix-ui"

import { SlidingIndicator } from "@/components/sliding-indicator"
import { cn } from "@/lib/utils"

type ElementWithChildren = React.ReactElement<{ children?: React.ReactNode }>

function getSubtree(
  options: { asChild: boolean | undefined; children: React.ReactNode },
  content: (children: React.ReactNode) => React.ReactNode,
) {
  const { asChild, children } = options
  if (!asChild) return content(children)

  const firstChild = React.Children.only(children) as ElementWithChildren
  return React.cloneElement(firstChild, {
    children: content(firstChild.props.children),
  })
}

/**
 * TabNavigation — link-based page navigation, workspace-style: text tabs,
 * the active one on a soft gray pill that slides between them; no line.
 * Built on the Radix NavigationMenu primitive.
 *
 * @example
 * ```tsx
 * <TabNavigation>
 *   <TabNavigationLink href="#" active>Overview</TabNavigationLink>
 *   <TabNavigationLink href="#" count={3}>Settings</TabNavigationLink>
 * </TabNavigation>
 * ```
 */
const TabNavigation = React.forwardRef<
  React.ComponentRef<typeof NavigationMenuPrimitive.Root>,
  Omit<
    React.ComponentPropsWithoutRef<typeof NavigationMenuPrimitive.Root>,
    "orientation" | "defaultValue" | "dir"
  > & {
    /** Kept for callers: the tabs have no line any more. */
    plain?: boolean
    /** Kept for callers: the tabs have no line any more. */
    bleed?: boolean
  }
>(({ className, children, plain: _plain, bleed: _bleed, ...props }, forwardedRef) => {
  return (
    // -mx-3: the pills overhang the content edge by --bleed (12px, their
    // own side padding), so the first label's text sits on it, level with
    // the title and the list's text (as list rows do, list-bleed).
    <div className="-mx-3 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      <NavigationMenuPrimitive.Root
        ref={forwardedRef}
        data-slot="tab-navigation"
        {...props}
        asChild={false}
      >
        <NavigationMenuPrimitive.List
          className={cn(
            "relative flex items-center justify-start gap-1 whitespace-nowrap",
            className,
          )}
        >
          {/* One pill that slides to the active tab. */}
          <SlidingIndicator
            activeSelector="[data-active]"
            className="bg-muted rounded-full"
          />
          {children}
        </NavigationMenuPrimitive.List>
      </NavigationMenuPrimitive.Root>
    </div>
  )
})

TabNavigation.displayName = "TabNavigation"

type TabNavigationLinkProps = Omit<
  React.ComponentPropsWithoutRef<typeof NavigationMenuPrimitive.Link>,
  "onSelect"
> & {
  disabled?: boolean
  active?: boolean
  leadingIcon?: React.ReactNode
  showLeadingIcon?: boolean
  /** A count after the label (quiet, tabular); hidden at 0. */
  count?: number
}

const TabNavigationLink = React.forwardRef<
  React.ComponentRef<typeof NavigationMenuPrimitive.Link>,
  TabNavigationLinkProps
>(
  (
    {
      asChild,
      disabled,
      active,
      className,
      children,
      leadingIcon,
      showLeadingIcon = true,
      count,
      ...props
    },
    forwardedRef,
  ) => {
    return (
      <NavigationMenuPrimitive.Item className="flex" aria-disabled={disabled}>
        <NavigationMenuPrimitive.Link
          aria-disabled={disabled}
          data-active={active ? "" : undefined}
          aria-current={active ? "page" : undefined}
          className={cn(
            "group focus-visible:ring-focus-ring relative flex shrink-0 items-center justify-center rounded-full outline-none select-none focus-visible:ring-2",
            disabled
              ? "pointer-events-none cursor-not-allowed"
              : "cursor-pointer",
          )}
          ref={forwardedRef}
          onSelect={() => {}}
          asChild={asChild}
          {...props}
        >
          {getSubtree({ asChild, children }, (children) => (
            <span
              className={cn(
                "text-muted-foreground relative inline-flex items-center justify-center px-3 whitespace-nowrap transition-colors",
                "group-hover:text-foreground group-data-[active]:text-foreground",
                disabled && "text-tertiary-foreground pointer-events-none",
                className,
              )}
            >
              <span
                className={cn(
                  "inline-flex h-8 items-center justify-center gap-1.5",
                )}
              >
                {showLeadingIcon && leadingIcon && (
                  <span className="flex shrink-0 items-center justify-center text-current [&_svg]:size-3.5 [&_svg]:shrink-0">
                    {leadingIcon}
                  </span>
                )}
                <span className="text-sm font-medium text-current">
                  {children}
                  {!!count && (
                    <span className="text-tertiary-foreground ml-1.5 tabular-nums">
                      {count}
                    </span>
                  )}
                </span>
              </span>
            </span>
          ))}
        </NavigationMenuPrimitive.Link>
      </NavigationMenuPrimitive.Item>
    )
  },
)

TabNavigationLink.displayName = "TabNavigationLink"

export { TabNavigation, TabNavigationLink }
export type { TabNavigationLinkProps }

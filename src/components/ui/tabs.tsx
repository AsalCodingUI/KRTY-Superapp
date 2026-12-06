"use client"

import { Tabs as TabsPrimitive } from "@base-ui/react/tabs"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"

import { SlidingIndicator } from "@/components/sliding-indicator"
import { playSettle } from "@/components/switch-enter"
import * as React from "react"

/** Whether the Tabs above has painted once: panels shown after that (a
 *  switch) settle in; the first one doesn't. */
const TabsReadyContext = React.createContext<React.RefObject<boolean> | null>(
  null,
)

function Tabs({
  className,
  orientation = "horizontal",
  ...props
}: TabsPrimitive.Root.Props) {
  const ready = React.useRef(false)
  React.useEffect(() => {
    ready.current = true
  }, [])
  return (
    <TabsReadyContext.Provider value={ready}>
      <TabsPrimitive.Root
        data-slot="tabs"
        data-orientation={orientation}
        className={cn(
          "group/tabs flex gap-2 data-horizontal:flex-col",
          className,
        )}
        {...props}
      />
    </TabsReadyContext.Provider>
  )
}

const tabsListVariants = cva(
  "group/tabs-list relative inline-flex w-fit items-center justify-center rounded-control p-0.5 text-muted-foreground group-data-horizontal/tabs:h-8 group-data-vertical/tabs:h-fit group-data-vertical/tabs:flex-col group-data-vertical/tabs:p-1 data-[variant=line]:rounded-none",
  {
    variants: {
      variant: {
        default: "bg-accent dark:bg-muted",
        line: "gap-1 bg-transparent",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
)

function TabsList({
  className,
  variant = "default",
  children,
  ...props
}: TabsPrimitive.List.Props & VariantProps<typeof tabsListVariants>) {
  return (
    <TabsPrimitive.List
      data-slot="tabs-list"
      data-variant={variant}
      className={cn(tabsListVariants({ variant }), className)}
      {...props}
    >
      {/* One highlight (pill) or underline (line) that slides to the
          active tab; vertical line tabs keep their per-tab bar. */}
      {variant === "line" ? (
        <SlidingIndicator
          activeSelector="[data-active]"
          variant="underline"
          className="bg-primary mt-[3px] h-0.5 group-data-vertical/tabs:hidden"
        />
      ) : (
        <SlidingIndicator
          activeSelector="[data-active]"
          className="bg-thumb blend-light rounded-control"
          shadowClassName="rounded-control shadow-control dark:shadow-none"
        />
      )}
      {children}
    </TabsPrimitive.List>
  )
}

function TabsTrigger({ className, ...props }: TabsPrimitive.Tab.Props) {
  return (
    <TabsPrimitive.Tab
      data-slot="tabs-trigger"
      className={cn(
        "text-muted-foreground hover:text-foreground focus-visible:border-primary/50 focus-visible:ring-focus-ring focus-visible:outline-ring dark:text-muted-foreground dark:hover:text-foreground rounded-control relative inline-flex h-full flex-1 cursor-pointer items-center justify-center gap-1.5 border border-transparent! px-2 py-0.5 text-sm font-medium whitespace-nowrap transition-[color,background-color,box-shadow] group-data-vertical/tabs:w-full group-data-vertical/tabs:justify-start group-data-vertical/tabs:px-3 group-data-vertical/tabs:py-0.5 focus-visible:ring-2 focus-visible:outline-1 disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        "group-data-[variant=line]/tabs-list:bg-transparent group-data-[variant=line]/tabs-list:data-active:bg-transparent group-data-[variant=line]/tabs-list:data-active:shadow-none dark:group-data-[variant=line]/tabs-list:data-active:border-transparent dark:group-data-[variant=line]/tabs-list:data-active:bg-transparent",
        // The active fill / underline is the sliding indicator in TabsList.
        // (dark: too, or the dark muted text above would win.)
        "data-active:text-foreground dark:data-active:text-foreground data-active:border-transparent",
        "after:bg-primary after:absolute after:opacity-0 after:transition-opacity group-data-vertical/tabs:after:inset-y-0 group-data-vertical/tabs:after:-right-1 group-data-vertical/tabs:after:w-0.5 group-data-vertical/tabs:group-data-[variant=line]/tabs-list:data-active:after:opacity-100",
        className,
      )}
      {...props}
    />
  )
}

function TabsContent({ className, ...props }: TabsPrimitive.Panel.Props) {
  const ready = React.useContext(TabsReadyContext)
  const ref = React.useRef<HTMLDivElement>(null)
  // Shown by a switch (not the first paint): settle in, like every
  // switched view (switch-enter.tsx).
  React.useEffect(() => {
    if (ready?.current) playSettle(ref.current)
  }, [ready])
  return (
    <TabsPrimitive.Panel
      ref={ref}
      data-slot="tabs-content"
      className={cn("flex-1 text-sm outline-none", className)}
      {...props}
    />
  )
}

export { Tabs, TabsList, TabsTrigger, TabsContent, tabsListVariants }

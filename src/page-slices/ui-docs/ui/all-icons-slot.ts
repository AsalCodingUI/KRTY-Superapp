"use client"

import { createContext, type ReactNode } from "react"

/** The grid of every app icon, drawn on the server (all-icons.tsx). */
export const AllIconsSlot = createContext<ReactNode>(null)

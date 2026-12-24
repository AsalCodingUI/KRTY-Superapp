import { common } from "./common"
import { nav } from "./nav"
import { shell } from "./shell"
import { auth } from "./auth"
import { dashboard } from "./dashboard"
import { leave } from "./leave"
import { calendar } from "./calendar"
import { teams } from "./teams"
import { performance } from "./performance"
import { kpi } from "./kpi"
import { projects } from "./projects"
import { settings } from "./settings"
import { policies } from "./policies"
import { contracts } from "./contracts"
import { finance } from "./finance"
import { clients } from "./clients"
import { processes } from "./processes"
import { invoices } from "./invoices"
import { api } from "./api"
import { ai } from "./ai"
import { profile } from "./profile"
import { santuy } from "./santuy"
import { ctxmenu } from "./ctxmenu"
import { taskmenu } from "./taskmenu"
import { desktopApp } from "./desktopApp"
import { whatsNew } from "./whatsNew"
import { undo } from "./undo"
import { prefs } from "./prefs"
import { briefs } from "./briefs"
import { leads } from "./leads"
import { sales } from "./sales"
import { wiki } from "./wiki"

/**
 * Every namespace, one file each (messages/<name>.ts). Add new namespaces
 * here; pages read them with useT("<name>") or getT("<name>").
 */
export const messages = {
  common,
  nav,
  shell,
  auth,
  dashboard,
  leave,
  calendar,
  teams,
  performance,
  kpi,
  projects,
  settings,
  policies,
  contracts,
  finance,
  clients,
  processes,
  invoices,
  api,
  profile,
  ai,
  santuy,
  ctxmenu,
  taskmenu,
  desktopApp,
  whatsNew,
  undo,
  prefs,
  briefs,
  leads,
  sales,
  wiki,
}

export type Namespace = keyof typeof messages
export type MessageKey<N extends Namespace> = keyof (typeof messages)[N]["id"]

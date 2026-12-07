import { IconLab } from "./IconLab"
import { oursByUntitledName } from "./ours"

export const metadata = { title: "Icon lab" }

/**
 * Dev page: the whole Untitled UI pack, one tile each, no names (click to
 * pick the ones that need work, then copy their names). The base
 * we redraw our own set from: a redrawn icon shows ours (Untitled on
 * hover) with a dot; icons the app uses sit on a darker tile.
 */
export default function IconLabPage() {
  return <IconLab ours={oursByUntitledName()} />
}

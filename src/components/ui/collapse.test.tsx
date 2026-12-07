import { renderToString } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { Collapse } from "./collapse"

describe("Collapse lazy", () => {
  it("renders closed lazy content only once opened", () => {
    expect(
      renderToString(
        <Collapse open={false} lazy>
          <b>x</b>
        </Collapse>,
      ),
    ).not.toContain("<b>")
    expect(
      renderToString(
        <Collapse open lazy>
          <b>x</b>
        </Collapse>,
      ),
    ).toContain("<b>")
    expect(
      renderToString(
        <Collapse open={false}>
          <b>x</b>
        </Collapse>,
      ),
    ).toContain("<b>")
  })
})

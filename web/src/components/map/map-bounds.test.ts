import { describe, expect, it } from "vitest";
import { mapArea } from "./map-bounds";

describe("map area normalization", () => {
  it("uses longitude first, three decimals and covers the edges of the viewport", () => {
    expect(mapArea([28.90011, 40.90012, 29.10011, 41.10012])).toEqual({
      kind: "ready",
      bbox: "28.900,40.900,29.101,41.101",
    });
    expect(mapArea([28.90019, 40.90018, 29.10019, 41.10018])).toEqual(
      mapArea([28.90011, 40.90012, 29.10011, 41.10012]),
    );
  });
  it("handles a one-degree boundary and rejects bigger or invalid areas", () => {
    expect(mapArea([28, 40, 29, 41]).kind).toBe("ready");
    expect(mapArea([28, 40, 29.001, 41]).kind).toBe("too-large");
    expect(mapArea([29, 41, 28, 40]).kind).toBe("pending");
    expect(mapArea([NaN, 40, 29, 41]).kind).toBe("pending");
    expect(mapArea(null).kind).toBe("pending");
  });
  it("clips country-edge views and avoids unsupported requests", () => {
    expect(mapArea([25.5, 35.7, 25.8, 36])).toEqual({
      kind: "ready",
      bbox: "25.600,35.800,25.800,36.000",
    });
    expect(mapArea([10, 40, 10.2, 40.2]).kind).toBe("outside");
  });
});

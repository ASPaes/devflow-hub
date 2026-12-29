import { describe, expect, it } from "vitest";

import { hojeSP } from "./format";

describe("hojeSP", () => {
  it("depois das 21h continua no mesmo dia (UTC já virou)", () => {
    expect(hojeSP(new Date("2026-12-29T00:20:00Z"))).toBe("2026-12-28");
  });

  it("vira o dia à meia-noite de São Paulo", () => {
    expect(hojeSP(new Date("2026-12-29T02:59:59Z"))).toBe("2026-12-28");
    expect(hojeSP(new Date("2026-12-29T03:00:00Z"))).toBe("2026-12-29");
  });
});

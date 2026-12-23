import { describe, expect, it } from "vitest";
import { numeroDigitado } from "./numeroDigitado";

describe("numeroDigitado", () => {
  it.each([
    ["1.500", 1500],
    ["1.500,90", 1500.9],
    ["1.234.567", 1234567],
    ["29,90", 29.9],
    ["29.90", 29.9],
    ["0.200", 0.2],
    ["0,2", 0.2],
    [" 12 ", 12],
  ])("%s vira %d", (t, n) => expect(numeroDigitado(t)).toBe(n));
  it.each(["", "abc", "1,5,0", "-3", "1.50.0"])("%s não é número", (t) =>
    expect(numeroDigitado(t)).toBeNaN(),
  );
});

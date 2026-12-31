import { describe, expect, it } from "vitest";
import { formatTerbilang } from "./utils";

describe("formatTerbilang", () => {
  it("converts common rupiah values to Indonesian words", () => {
    expect(formatTerbilang(0)).toBe("nol rupiah");
    expect(formatTerbilang(1)).toBe("satu rupiah");
    expect(formatTerbilang(11)).toBe("sebelas rupiah");
    expect(formatTerbilang(100)).toBe("seratus rupiah");
    expect(formatTerbilang(1000)).toBe("seribu rupiah");
    expect(formatTerbilang(350000)).toBe("tiga ratus lima puluh ribu rupiah");
    expect(formatTerbilang(1050000)).toBe("satu juta lima puluh ribu rupiah");
    expect(formatTerbilang(-25000)).toBe("minus dua puluh lima ribu rupiah");
  });
});

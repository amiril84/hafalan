import { describe, expect, it } from "vitest";
import { parseDevice } from "../../src/worker/lib/device";
import { formatDateShortId, formatInviteCode, isValidInviteCode, normalizeInviteCode } from "../../src/shared/invite";

describe("parseDevice", () => {
  it.each([
    ["Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1", "mobile", "iPhone · iOS 18 · Safari"],
    ["Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/126.0 Mobile/15E148 Safari/604.1", "mobile", "iPhone · iOS 17 · Chrome"],
    ["Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1", "tablet", "iPad · iPadOS 17 · Safari"],
    ["Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36", "desktop", "Windows · Chrome"],
    ["Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 Edg/131.0", "desktop", "Windows · Edge"],
    ["Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15", "desktop", "Mac · Safari"],
    ["Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36", "mobile", "Android · Android 14 · Chrome"],
  ])("%s", (ua, type, label) => {
    expect(parseDevice(ua)).toEqual({ type, label });
  });
  it("tanpa UA", () => {
    expect(parseDevice(null).label).toBe("Perangkat lain");
  });
});

describe("kode undangan", () => {
  it("normalisasi & validasi", () => {
    expect(normalizeInviteCode(" ab7k-92qx ")).toBe("AB7K92QX");
    expect(isValidInviteCode("AB7K92QX")).toBe(true);
    expect(isValidInviteCode("AB7K92Q0")).toBe(false); // 0 tidak dipakai
    expect(isValidInviteCode("AB7K92QI")).toBe(false); // I tidak dipakai
    expect(isValidInviteCode("AB7K92Q")).toBe(false);
    expect(formatInviteCode("AB7K92QX")).toBe("AB7K-92QX");
  });
  it("tanggal pendek WIB", () => {
    expect(formatDateShortId(Date.UTC(2026, 11, 19, 3))).toBe("19 Des 2026");
    // 18 Des 20:00 UTC = 19 Des 03:00 WIB
    expect(formatDateShortId(Date.UTC(2026, 11, 18, 20))).toBe("19 Des 2026");
  });
});

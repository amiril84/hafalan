export type DeviceType = "mobile" | "tablet" | "desktop";

export interface DeviceInfo {
  type: DeviceType;
  /** mis. "iPhone · iOS 18 · Safari", "Windows · Chrome" */
  label: string;
}

/**
 * Ringkas User-Agent (+ Client Hints bila ada) menjadi label perangkat (§5.5).
 * Safari tidak mengirim model iPhone spesifik, jadi cukup "iPhone".
 */
export function parseDevice(ua: string | null | undefined, hints: { platform?: string | null; mobile?: string | null; platformVersion?: string | null } = {}): DeviceInfo {
  const s = ua ?? "";
  const unquote = (v?: string | null) => v?.replace(/^"|"$/g, "") || undefined;
  const hintPlatform = unquote(hints.platform);

  // ── Sistem operasi & perangkat
  let os = "";
  let device = "";
  let type: DeviceType = "desktop";

  let m: RegExpExecArray | null;
  if (/iPad/.test(s) || (/Macintosh/.test(s) && /Mobile\//.test(s))) {
    device = "iPad";
    type = "tablet";
    m = /OS (\d+)[_.]\d/.exec(s);
    os = m ? `iPadOS ${m[1]}` : "iPadOS";
  } else if (/iPhone/.test(s)) {
    device = "iPhone";
    type = "mobile";
    m = /iPhone OS (\d+)[_.]/.exec(s);
    os = m ? `iOS ${m[1]}` : "iOS";
  } else if (/Android/.test(s)) {
    m = /Android (\d+)/.exec(s);
    os = m ? `Android ${m[1]}` : "Android";
    const tablet = !/Mobile/.test(s);
    type = tablet ? "tablet" : "mobile";
    device = tablet ? "Tablet Android" : "Android";
  } else if (/Windows/.test(s) || hintPlatform === "Windows") {
    device = "Windows";
  } else if (/CrOS/.test(s) || hintPlatform === "Chrome OS") {
    device = "Chromebook";
  } else if (/Macintosh|Mac OS X/.test(s) || hintPlatform === "macOS") {
    device = "Mac";
  } else if (/Linux/.test(s) || hintPlatform === "Linux") {
    device = "Linux";
  } else {
    device = "Perangkat lain";
  }
  if (hints.mobile === "?1" && type === "desktop") type = "mobile";

  // ── Browser
  let browser = "";
  if (/EdgA?\/|EdgiOS\//.test(s)) browser = "Edge";
  else if (/SamsungBrowser\//.test(s)) browser = "Samsung Internet";
  else if (/OPR\/|OPiOS\//.test(s)) browser = "Opera";
  else if (/Firefox\/|FxiOS\//.test(s)) browser = "Firefox";
  else if (/CriOS\//.test(s)) browser = "Chrome";
  else if (/Chrome\//.test(s)) browser = "Chrome";
  else if (/Safari\//.test(s) && /Version\//.test(s)) browser = "Safari";
  else if (/Safari\//.test(s)) browser = "Safari";

  const parts = [device, type !== "desktop" ? os : "", browser].filter(Boolean);
  return { type, label: parts.join(" · ") || "Tidak diketahui" };
}

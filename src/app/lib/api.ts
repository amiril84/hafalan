/** Galat dari API internal (/api/*) dengan kode & pesan berbahasa Indonesia. */
export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public data?: unknown,
  ) {
    super(message);
  }
}

/** Event window: detail `true` bila respons GET terakhir berasal dari cache offline service worker. */
export const DATA_CACHED_EVENT = "hk:data-cached";

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body !== undefined && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  let res: Response;
  try {
    res = await fetch(`/api${path}`, { ...init, headers, credentials: "same-origin" });
  } catch {
    throw new ApiError(0, "network_error", "Tidak dapat terhubung ke server. Periksa koneksi internet.");
  }
  if (!init.method || init.method === "GET") {
    window.dispatchEvent(new CustomEvent(DATA_CACHED_EVENT, { detail: res.headers.get("X-HK-Cache") === "1" }));
  }
  const text = await res.text();
  const data = text ? safeJson(text) : undefined;
  if (!res.ok) {
    const d = (data ?? {}) as { error?: string; message?: string };
    throw new ApiError(res.status, d.error ?? "http_error", d.message ?? `Terjadi kesalahan (HTTP ${res.status}).`, data);
  }
  return data as T;
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

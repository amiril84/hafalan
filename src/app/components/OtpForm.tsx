import { useEffect, useRef, useState, type FormEvent } from "react";
import { api, ApiError } from "../lib/api";
import type { Me } from "../lib/auth";
import { Alert, Button } from "./ui";

interface Props {
  email: string;
  /** Kirim ulang kode; kembalikan detik jeda berikutnya. */
  onResend: () => Promise<number>;
  onVerified: (result: { isNew: boolean; user: Me }) => void;
  onChangeEmail: () => void;
  initialCooldown?: number;
}

/**
 * Langkah memasukkan OTP 6 digit. Mendukung isi otomatis iPhone dari Mail
 * (autocomplete="one-time-code") dan keyboard angka (§3.4).
 */
export function OtpForm({ email, onResend, onVerified, onChangeEmail, initialCooldown = 60 }: Props) {
  const [otp, setOtp] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(initialCooldown);
  const [resending, setResending] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const submitted = useRef<string | null>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  async function verify(code: string) {
    if (busy || submitted.current === code) return;
    submitted.current = code;
    setBusy(true);
    setError(null);
    try {
      const res = await api<{ isNew: boolean; user: Me }>("/auth/verify", { method: "POST", body: JSON.stringify({ email, otp: code }) });
      onVerified(res);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Terjadi kesalahan. Coba lagi.");
      setOtp("");
      submitted.current = null;
      inputRef.current?.focus();
    } finally {
      setBusy(false);
    }
  }

  function onChange(value: string) {
    const digits = value.replace(/\D/g, "").slice(0, 6);
    setOtp(digits);
    if (digits.length === 6) void verify(digits);
  }

  async function resend() {
    setResending(true);
    setError(null);
    try {
      setCooldown(await onResend());
      setOtp("");
      inputRef.current?.focus();
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        const retry = (err.data as { retryAfter?: number } | undefined)?.retryAfter;
        if (retry) setCooldown(retry);
      }
    } finally {
      setResending(false);
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (otp.length === 6) void verify(otp);
    else setError("Masukkan 6 digit kode.");
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      <p className="text-[15px] text-muted">
        Kode 6 digit telah dikirim ke <strong className="text-ink">{email}</strong>. Kode berlaku 10 menit.
      </p>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="otp" className="text-sm font-bold">
          Kode
        </label>
        <input
          ref={inputRef}
          id="otp"
          name="otp"
          value={otp}
          onChange={(e) => onChange(e.target.value)}
          autoComplete="one-time-code"
          inputMode="numeric"
          pattern="[0-9]*"
          maxLength={6}
          placeholder="••••••"
          aria-invalid={error ? true : undefined}
          className="h-14 w-full rounded-xl border border-border bg-surface px-4 text-center font-mono text-2xl font-bold tracking-[0.5em] text-ink outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 dark:focus:border-accent"
        />
      </div>
      {error && <Alert>{error}</Alert>}
      <Button type="submit" size="lg" loading={busy}>
        Masuk
      </Button>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <button type="button" onClick={onChangeEmail} className="min-h-11 font-semibold text-muted underline-offset-4 hover:underline">
          Ganti email
        </button>
        <button
          type="button"
          onClick={resend}
          disabled={cooldown > 0 || resending}
          className="min-h-11 font-semibold text-primary underline-offset-4 hover:underline disabled:text-muted disabled:no-underline dark:text-accent"
        >
          {cooldown > 0 ? `Kirim ulang (${cooldown} dtk)` : resending ? "Mengirim…" : "Kirim ulang kode"}
        </button>
      </div>
    </form>
  );
}

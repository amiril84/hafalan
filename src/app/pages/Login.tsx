import { useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router";
import { isValidEmail, normalizeEmail } from "../../shared/validation";
import { AuthLayout } from "../components/AuthLayout";
import { OtpForm } from "../components/OtpForm";
import { Alert, Button, Field } from "../components/ui";
import { api, ApiError } from "../lib/api";
import { useAuth } from "../lib/auth";

/** Hanya izinkan redirect ke path internal. */
export function safeNext(next: string | null): string {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/beranda";
}

export function Login() {
  const { me, refresh } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [email, setEmail] = useState(params.get("email") ?? "");
  const [step, setStep] = useState<"email" | "otp">("email");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [info, setInfo] = useState<string | null>(null);
  const next = safeNext(params.get("next"));

  if (me) return <Navigate to={next} replace />;

  async function request(): Promise<number> {
    const res = await api<{ message: string; resendAfter: number }>("/auth/login/request", {
      method: "POST",
      body: JSON.stringify({ email: normalizeEmail(email) }),
    });
    setInfo(res.message);
    return res.resendAfter;
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!isValidEmail(normalizeEmail(email))) return setError("Masukkan alamat email yang valid.");
    setBusy(true);
    setError(null);
    try {
      await request();
      setStep("otp");
    } catch (err) {
      if (err instanceof ApiError && err.code === "otp_cooldown") {
        setStep("otp"); // kode sebelumnya masih berlaku
      } else {
        setError(err instanceof ApiError ? err.message : "Terjadi kesalahan. Coba lagi.");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout
      title="Masuk"
      subtitle="Masuk dengan email yang terdaftar. Kami akan mengirim kode 6 digit."
      footer={
        <>
          Punya kode undangan?{" "}
          <Link to="/daftar" className="font-bold text-primary underline-offset-4 hover:underline dark:text-accent">
            Daftar
          </Link>
        </>
      }
    >
      {step === "email" ? (
        <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
          <Field
            label="Email"
            type="email"
            name="email"
            autoComplete="email"
            inputMode="email"
            autoCapitalize="none"
            spellCheck={false}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="nama@email.com"
            autoFocus
            error={error}
          />
          <Button type="submit" size="lg" loading={busy}>
            Kirim Kode
          </Button>
        </form>
      ) : (
        <div className="flex flex-col gap-4">
          {info && <Alert tone="info">{info}</Alert>}
          <OtpForm
            email={normalizeEmail(email)}
            onResend={request}
            onChangeEmail={() => {
              setStep("email");
              setInfo(null);
            }}
            onVerified={async () => {
              await refresh();
              navigate(next, { replace: true });
            }}
          />
        </div>
      )}
    </AuthLayout>
  );
}

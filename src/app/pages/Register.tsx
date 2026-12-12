import { useEffect, useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router";
import { formatInviteCode, isValidInviteCode, normalizeInviteCode } from "../../shared/invite";
import { isValidEmail, NAME_MAX, normalizeEmail, normalizeName } from "../../shared/validation";
import { AuthLayout } from "../components/AuthLayout";
import { OtpForm } from "../components/OtpForm";
import { useToast } from "../components/Toast";
import { Alert, Button, Field, Spinner } from "../components/ui";
import { api, ApiError } from "../lib/api";
import { useAuth } from "../lib/auth";
import { formatDate } from "../lib/format";

type InviteCheck = { valid: true; code: string; expiresAt: number } | { valid: false; reason: string; message: string };

type Step = "code" | "checking" | "details" | "otp";

/** Registrasi dengan kode undangan (§3.2): /daftar atau /undangan/:code. */
export function Register() {
  const { me, refresh } = useAuth();
  const params = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const [step, setStep] = useState<Step>(params.code ? "checking" : "code");
  const [code, setCode] = useState(params.code ? formatInviteCode(normalizeInviteCode(params.code)) : "");
  const [expiresAt, setExpiresAt] = useState<number | null>(null);
  const [codeError, setCodeError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [errors, setErrors] = useState<{ name?: string; email?: string; form?: string }>({});
  const [busy, setBusy] = useState(false);

  async function checkCode(raw: string) {
    const c = normalizeInviteCode(raw);
    if (!isValidInviteCode(c)) {
      setCodeError("Kode undangan terdiri dari 8 karakter, misalnya AB7K-92QX.");
      setStep("code");
      return;
    }
    setStep("checking");
    setCodeError(null);
    try {
      const res = await api<InviteCheck>(`/invites/${formatInviteCode(c)}`);
      if (res.valid) {
        setCode(res.code);
        setExpiresAt(res.expiresAt);
        setStep("details");
      } else {
        setCodeError(res.message);
        setStep("code");
      }
    } catch (err) {
      setCodeError(err instanceof ApiError ? err.message : "Gagal memeriksa kode. Coba lagi.");
      setStep("code");
    }
  }

  useEffect(() => {
    if (params.code) void checkCode(params.code);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.code]);

  if (me) return <Navigate to="/beranda" replace />;

  async function requestOtp(): Promise<number> {
    const res = await api<{ resendAfter: number }>("/auth/register/request", {
      method: "POST",
      body: JSON.stringify({ code, name: normalizeName(name), email: normalizeEmail(email) }),
    });
    return res.resendAfter;
  }

  async function onDetails(e: FormEvent) {
    e.preventDefault();
    const n = normalizeName(name);
    const em = normalizeEmail(email);
    const errs: typeof errors = {};
    if (!n) errs.name = "Nama wajib diisi.";
    else if (n.length > NAME_MAX) errs.name = `Nama maksimal ${NAME_MAX} karakter.`;
    if (!isValidEmail(em)) errs.email = "Masukkan alamat email yang valid.";
    setErrors(errs);
    if (errs.name || errs.email) return;
    setBusy(true);
    try {
      await requestOtp();
      setStep("otp");
    } catch (err) {
      if (err instanceof ApiError && err.code === "already_registered") {
        toast(err.message);
        navigate(`/masuk?email=${encodeURIComponent(em)}`, { replace: true });
      } else if (err instanceof ApiError && err.code === "invite_invalid") {
        setCodeError(err.message);
        setStep("code");
      } else if (err instanceof ApiError && err.code === "otp_cooldown") {
        setStep("otp");
      } else {
        setErrors({ form: err instanceof ApiError ? err.message : "Terjadi kesalahan. Coba lagi." });
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout
      title="Daftar"
      subtitle="Akses Hafalan Ku khusus dengan undangan dari admin."
      footer={
        <>
          Sudah punya akun?{" "}
          <Link to="/masuk" className="font-bold text-primary underline-offset-4 hover:underline dark:text-accent">
            Masuk
          </Link>
        </>
      }
    >
      {step === "checking" && <Spinner label="Memeriksa kode undangan…" />}

      {step === "code" && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void checkCode(code);
          }}
          className="flex flex-col gap-4"
          noValidate
        >
          <Field
            label="Kode undangan"
            name="invite"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder="XXXX-XXXX"
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            maxLength={12}
            autoFocus
            className="font-mono tracking-widest"
            error={codeError}
            hint={codeError ? undefined : "Kode dikirim admin bersama link undangan."}
          />
          {codeError && <p className="text-sm text-muted">Jika menurut Anda ini keliru, silakan hubungi admin untuk meminta undangan baru.</p>}
          <Button type="submit" size="lg">
            Lanjut
          </Button>
        </form>
      )}

      {step === "details" && (
        <form onSubmit={onDetails} className="flex flex-col gap-4" noValidate>
          <Alert tone="success">
            Kode <strong className="font-mono">{code}</strong> valid{expiresAt ? ` · berlaku sampai ${formatDate(expiresAt)}` : ""}.
          </Alert>
          <Field
            label="Nama"
            name="name"
            autoComplete="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nama panggilan Anda"
            maxLength={NAME_MAX}
            autoFocus
            error={errors.name}
          />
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
            error={errors.email}
            hint="Dipakai untuk masuk dengan kode OTP."
          />
          {errors.form && <Alert>{errors.form}</Alert>}
          <Button type="submit" size="lg" loading={busy}>
            Kirim Kode
          </Button>
        </form>
      )}

      {step === "otp" && (
        <OtpForm
          email={normalizeEmail(email)}
          onResend={requestOtp}
          onChangeEmail={() => setStep("details")}
          onVerified={async () => {
            await refresh();
            navigate("/beranda", { replace: true });
          }}
        />
      )}
    </AuthLayout>
  );
}

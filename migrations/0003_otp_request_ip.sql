-- Menyimpan IP peminta OTP agar batas "20 permintaan OTP per jam per IP" (§3.4)
-- bisa dihitung tanpa penyimpanan tambahan. Baris OTP dibersihkan cron harian.
ALTER TABLE otp_codes ADD COLUMN request_ip TEXT;
CREATE INDEX idx_otp_ip ON otp_codes(request_ip, created_at);

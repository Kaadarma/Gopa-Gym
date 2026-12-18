import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../lib/api';
import { Brand } from '../components/Layout';
import { Button, Card, Field, Notice, inputCls } from '../components/ui';

function AuthCard({ title, children }) {
  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <Card className="w-full max-w-md p-6 sm:p-8">
        <Brand className="h-10" />
        <h2 className="mt-6 font-display text-4xl uppercase text-text">{title}</h2>
        {children}
        <Link to="/login" className="mt-6 inline-block text-sm text-muted transition hover:text-lime">
          ← Kembali ke login
        </Link>
      </Card>
    </div>
  );
}

export function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (!email.trim()) {
      setError('Email wajib diisi.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      await api.auth.forgotPass({ email: email.trim() });
      setSent(true);
    } catch (err) {
      setError(err.message);
    }
    setLoading(false);
  };

  return (
    <AuthCard title="Lupa password">
      {sent ? (
        <div className="mt-6">
          <Notice ok>
            Jika email terdaftar, link untuk mengatur ulang password sudah dikirim. Link berlaku 30 menit, cek juga
            folder spam.
          </Notice>
        </div>
      ) : (
        <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
          <p className="text-sm text-muted">Masukkan email akun Anda. Kami akan mengirim link untuk membuat password baru.</p>
          <Field label="Email">
            <input
              type="email"
              className={inputCls}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nama@email.com"
            />
          </Field>
          {error && <Notice ok={false}>{error}</Notice>}
          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? 'Memproses…' : 'Kirim link'}
          </Button>
        </form>
      )}
    </AuthCard>
  );
}

export function ResetPassword() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token');
  const [form, setForm] = useState({ newPassword: '', confirm: '' });
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (form.newPassword.length < 8) {
      setError('Password baru minimal 8 karakter.');
      return;
    }
    if (form.newPassword !== form.confirm) {
      setError('Konfirmasi password tidak sama.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      await api.auth.resetPass({ token, newPassword: form.newPassword });
      setDone(true);
    } catch (err) {
      setError(err.message);
    }
    setLoading(false);
  };

  // Halaman ini cuma dibuka dari link di email, jadi tanpa token gak ada yang bisa dikerjain
  if (!token) {
    return (
      <AuthCard title="Link tidak valid">
        <div className="mt-6">
          <Notice ok={false}>
            Link reset password tidak lengkap. Minta link baru di halaman{' '}
            <Link to="/forgot-password" className="underline">
              lupa password
            </Link>
            .
          </Notice>
        </div>
      </AuthCard>
    );
  }

  return (
    <AuthCard title="Password baru">
      {done ? (
        <div className="mt-6">
          <Notice ok>Password berhasil diatur ulang. Silakan login dengan password baru.</Notice>
        </div>
      ) : (
        <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
          <Field label="Password baru">
            <input
              type="password"
              className={inputCls}
              value={form.newPassword}
              onChange={(e) => setForm({ ...form, newPassword: e.target.value })}
              placeholder="Minimal 8 karakter"
            />
          </Field>
          <Field label="Ulangi password baru">
            <input
              type="password"
              className={inputCls}
              value={form.confirm}
              onChange={(e) => setForm({ ...form, confirm: e.target.value })}
            />
          </Field>
          {error && <Notice ok={false}>{error}</Notice>}
          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? 'Memproses…' : 'Simpan password'}
          </Button>
        </form>
      )}
    </AuthCard>
  );
}

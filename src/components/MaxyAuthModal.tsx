import React, { useEffect, useState } from "react";
import { X, Mail, Lock, User, LogIn, LogOut, UserPlus, Loader2, AlertCircle, ShieldCheck } from "lucide-react";
import {
  MaxyAuthUser,
  loginWithEmail,
  registerWithEmail,
  signInWithGoogle,
  logoutMaxyUser,
} from "../lib/maxyGoogleAuth";

const CLIENT_APP = "quiz-multiverse";

interface MaxyAuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: MaxyAuthUser | null;
  onAuthChange: (user: MaxyAuthUser | null) => void;
  showToast?: (msg: string, type?: "error" | "success" | "info") => void;
}

const GoogleIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg className={className} viewBox="0 0 48 48" aria-hidden="true">
    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
  </svg>
);

interface MaxyAvatarProps {
  user: MaxyAuthUser;
  size?: "sm" | "lg";
}

/** Profile picture with initial-letter fallback. */
export const MaxyAvatar: React.FC<MaxyAvatarProps> = ({ user, size = "sm" }) => {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [user.profile_picture]);

  const dims = size === "lg" ? "w-16 h-16 text-2xl" : "w-6 h-6 text-[11px]";
  const initial = (user.name || user.email || "?").trim().charAt(0).toUpperCase();

  if (user.profile_picture && !imgFailed) {
    return (
      <img
        src={user.profile_picture}
        alt={user.name}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${dims} rounded-full object-cover border border-blue-500/40`}
      />
    );
  }

  return (
    <span
      className={`${dims} rounded-full bg-gradient-to-br from-blue-500 to-purple-500 flex items-center justify-center font-black text-white border border-blue-400/40`}
    >
      {initial}
    </span>
  );
};

export const MaxyAuthModal: React.FC<MaxyAuthModalProps> = ({
  isOpen,
  onClose,
  user,
  onAuthChange,
  showToast,
}) => {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState<"email" | "google" | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setError(null);
      setPassword("");
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !loading) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, loading, onClose]);

  if (!isOpen) return null;

  const isBusy = loading !== null;

  const finishAuth = (u: MaxyAuthUser) => {
    onAuthChange(u);
    setPassword("");
    showToast?.(`Selamat datang, ${u.name}!`, "success");
    onClose();
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isBusy) return;
    setError(null);

    if (!email.trim() || !password) {
      setError("Email dan kata sandi wajib diisi.");
      return;
    }
    if (mode === "register") {
      if (!name.trim()) {
        setError("Nama wajib diisi.");
        return;
      }
      if (password.length < 8) {
        setError("Kata sandi minimal 8 karakter.");
        return;
      }
    }

    setLoading("email");
    try {
      const u =
        mode === "login"
          ? await loginWithEmail(email.trim(), password)
          : await registerWithEmail(name.trim(), email.trim(), password);
      finishAuth(u);
    } catch (err: any) {
      setError(err?.message || "Terjadi kesalahan. Coba lagi.");
    } finally {
      setLoading(null);
    }
  };

  const handleGoogle = async () => {
    if (isBusy) return;
    setError(null);
    setLoading("google");
    try {
      const u = await signInWithGoogle(CLIENT_APP);
      finishAuth(u);
    } catch (err: any) {
      setError(err?.message || "Login Google gagal. Coba lagi.");
    } finally {
      setLoading(null);
    }
  };

  const handleLogout = () => {
    logoutMaxyUser();
    onAuthChange(null);
    showToast?.("Anda telah keluar dari akun Maxy Academy.", "info");
    onClose();
  };

  const inputClass =
    "w-full bg-slate-950 border border-slate-800 focus:border-blue-500 rounded-xl pl-9 pr-3 py-2.5 text-sm text-white placeholder-slate-500 outline-none transition-colors disabled:opacity-60 select-text";

  const title = user ? "Profil Pengguna" : mode === "login" ? "Masuk" : "Daftar Akun";
  const subtitle = user
    ? "Akun Maxy Academy Anda"
    : "Opsional — Anda tetap bisa bermain sebagai tamu";

  return (
    <div
      className="fixed inset-0 bg-slate-950/80 backdrop-blur-md flex items-center justify-center z-50 p-4"
      onClick={() => !isBusy && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="bg-slate-900 border border-slate-800 rounded-3xl p-6 w-full max-w-sm shadow-2xl relative max-h-[90vh] overflow-y-auto custom-scrollbar"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-800 mb-5">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-500/20 border border-blue-500/30 flex items-center justify-center text-blue-400">
              {user ? <ShieldCheck className="w-5 h-5" /> : mode === "login" ? <LogIn className="w-5 h-5" /> : <UserPlus className="w-5 h-5" />}
            </div>
            <div>
              <h3 className="text-lg font-black text-white">{title}</h3>
              <p className="text-xs text-slate-400">{subtitle}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            disabled={isBusy}
            aria-label="Tutup"
            className="w-8 h-8 rounded-full bg-slate-800 hover:bg-slate-700 flex items-center justify-center text-slate-400 hover:text-white transition-colors disabled:opacity-50 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {user ? (
          /* Profile view */
          <div className="space-y-5">
            <div className="flex flex-col items-center text-center gap-2">
              <MaxyAvatar user={user} size="lg" />
              <div>
                <p className="text-base font-bold text-white">{user.name}</p>
                <p className="text-xs text-slate-400 select-text">{user.email}</p>
                {user.phone && <p className="text-xs text-slate-500 mt-0.5">{user.phone}</p>}
              </div>
              <span className="px-2.5 py-0.5 text-[10px] font-mono font-bold uppercase text-purple-300 bg-purple-950/80 border border-purple-500/40 rounded-full">
                {user.type || "user"}
              </span>
            </div>

            <button
              onClick={handleLogout}
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-slate-800 hover:bg-red-950/60 border border-slate-700 hover:border-red-500/40 text-slate-300 hover:text-red-300 text-sm font-bold transition-all cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              Keluar
            </button>
          </div>
        ) : (
          /* Login / Register view */
          <div className="space-y-4">
            {error && (
              <div className="flex items-start gap-2 p-3 rounded-xl bg-red-950/50 border border-red-500/30 text-red-300 text-xs">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleEmailSubmit} className="space-y-3">
              {mode === "register" && (
                <div className="relative">
                  <User className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Nama lengkap"
                    autoComplete="name"
                    disabled={isBusy}
                    className={inputClass}
                  />
                </div>
              )}
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email"
                  autoComplete="email"
                  disabled={isBusy}
                  className={inputClass}
                />
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Kata Sandi"
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                  disabled={isBusy}
                  className={inputClass}
                />
              </div>

              <button
                type="submit"
                disabled={isBusy}
                className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-bold transition-all shadow-lg shadow-blue-900/30 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
              >
                {loading === "email" ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : mode === "login" ? (
                  <LogIn className="w-4 h-4" />
                ) : (
                  <UserPlus className="w-4 h-4" />
                )}
                {mode === "login" ? "Masuk" : "Daftar Akun"}
              </button>
            </form>

            <div className="flex items-center gap-3">
              <div className="flex-1 h-px bg-slate-800" />
              <span className="text-[11px] text-slate-500 font-semibold">atau</span>
              <div className="flex-1 h-px bg-slate-800" />
            </div>

            <button
              type="button"
              onClick={handleGoogle}
              disabled={isBusy}
              className="w-full flex items-center justify-center gap-2.5 py-2.5 rounded-xl bg-white hover:bg-slate-100 text-slate-800 text-sm font-bold transition-all disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
            >
              {loading === "google" ? (
                <Loader2 className="w-4 h-4 animate-spin text-slate-600" />
              ) : (
                <GoogleIcon className="w-4 h-4" />
              )}
              Lanjutkan dengan Google
            </button>

            <p className="text-center text-xs text-slate-400">
              {mode === "login" ? "Belum punya akun?" : "Sudah punya akun?"}{" "}
              <button
                type="button"
                disabled={isBusy}
                onClick={() => {
                  setMode(mode === "login" ? "register" : "login");
                  setError(null);
                }}
                className="text-blue-400 hover:text-blue-300 font-bold disabled:opacity-60 cursor-pointer"
              >
                {mode === "login" ? "Daftar Akun" : "Masuk"}
              </button>
            </p>

            <p className="text-center text-[10px] text-slate-500">
              Didukung oleh Maxy Academy
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

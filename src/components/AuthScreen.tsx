import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useLanguage } from "@/lib/i18n";
import { LangToggle } from "./LangToggle";

export function AuthScreen({ onCreateAccount }: { onCreateAccount: () => void }) {
  const { t } = useLanguage();
  const { signIn } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim() || !password) return toast.error(t("auth_err_fields"));
    setBusy(true);
    const { error } = await signIn(email, password);
    setBusy(false);
    if (error) toast.error(error);
  }

  async function forgot() {
    if (!email.trim()) return toast.error(t("auth_err_email"));
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    if (error) toast.error(error.message);
    else toast.success(t("auth_reset_sent"));
  }

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-background">
      <div className="mx-auto flex min-h-dvh max-w-md flex-col px-6 pb-10 safe-top">
        <div className="flex justify-end pt-2">
          <LangToggle />
        </div>
        <div className="flex flex-1 flex-col justify-center">
          <div className="glow-lime flex h-20 w-20 items-center justify-center rounded-[26px] bg-primary text-4xl">
            🥗
          </div>
          <h1 className="mt-7 font-display text-3xl font-bold leading-tight">{t("auth_welcome")}</h1>
          <p className="mt-2 text-sm text-muted-foreground">{t("auth_sub")}</p>

          <form onSubmit={submit} className="mt-7 flex flex-col gap-3">
            <input
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={t("auth_email")}
              className="h-[52px] w-full rounded-2xl border border-white/10 bg-white/[0.04] px-4 text-base outline-none placeholder:text-muted-foreground focus:border-primary"
            />
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={t("auth_password")}
              className="h-[52px] w-full rounded-2xl border border-white/10 bg-white/[0.04] px-4 text-base outline-none placeholder:text-muted-foreground focus:border-primary"
            />
            <button
              type="submit"
              disabled={busy}
              className="glow-lime tap mt-2 h-[54px] w-full rounded-2xl bg-primary font-bold text-primary-foreground disabled:opacity-60"
            >
              {busy ? t("auth_loading") : t("auth_signin")}
            </button>
          </form>

          <button onClick={onCreateAccount} className="tap mt-5 text-center text-sm font-semibold text-primary">
            {t("auth_signup")}
          </button>
          <button onClick={forgot} className="tap mt-3 text-center text-sm text-muted-foreground">
            {t("auth_forgot")}
          </button>
        </div>
      </div>
    </div>
  );
}

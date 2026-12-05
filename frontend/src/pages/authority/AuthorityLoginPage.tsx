import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { ArrowLeft, KeyRound, Lock, Mail, ShieldCheck } from 'lucide-react';
import { Logo } from '../../components/Logo';
import { useAuth } from '../../context/AuthContext';
import { VoiceLanguageSelector, useVoiceLanguage } from '../../context/VoiceLanguageContext';
import { api, extractErrorMessage } from '../../services/api';

interface AuthorityLoginForm {
  email: string;
  password: string;
}

export const AuthorityLoginPage: React.FC = () => {
  const { login } = useAuth();
  const { t } = useVoiceLanguage();
  const navigate = useNavigate();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotStatus, setForgotStatus] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<AuthorityLoginForm>();

  const onSubmit = async (values: AuthorityLoginForm) => {
    setErrorMsg(null);
    try {
      await login(values.email, values.password, 'authority');
      navigate('/authority/dashboard', { replace: true });
    } catch (err) {
      setErrorMsg(extractErrorMessage(err, t.auth.authorityLoginError));
    }
  };

  const fillDemoOfficer = () => {
    setValue('email', 'officer.demo@swasthyasetu.org');
    setValue('password', 'Authority@123');
  };

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.post<{ message: string }>('/auth/forgot-password', { email: forgotEmail });
      setForgotStatus(res.data.message);
    } catch (err) {
      setForgotStatus(extractErrorMessage(err));
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FCFA] flex flex-col justify-center p-4 sm:p-6">
      <div className="mx-auto w-full max-w-4xl grid md:grid-cols-12 rounded-3xl border border-[#D4EAE3] bg-white shadow-soft overflow-hidden">
        {/* Left Informational Panel */}
        <div className="md:col-span-5 bg-gradient-to-br from-[#0F766E] to-[#115E59] p-6 sm:p-8 text-white flex flex-col justify-between space-y-6">
          <div className="space-y-4">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#CCFBF1] hover:text-white"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>{t.auth.authorityHomeLink}</span>
            </Link>

            <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              <span>{t.auth.restrictedOfficialAccess}</span>
            </div>

            <h1 className="text-2xl font-bold leading-snug">{t.auth.authorityHeroTitle}</h1>
            <p className="text-sm text-[#D1FAE5] leading-relaxed">{t.auth.authorityHeroDesc}</p>
          </div>

          <div className="rounded-2xl bg-white/10 p-4 text-xs text-[#E6FFFA] space-y-1.5">
            <div className="font-bold flex items-center gap-1.5">
              <Lock className="h-3.5 w-3.5 shrink-0" />
              {t.auth.securityNoticeTitle}
            </div>
            <p>{t.auth.securityNoticeDesc}</p>
          </div>
        </div>

        {/* Right Form Panel */}
        <div className="md:col-span-7 p-6 sm:p-8 space-y-5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <Logo subtitle={t.common.authorityPortal} />
            <div className="flex items-center gap-2">
              <VoiceLanguageSelector compact />
              <Link
                to="/citizen/login"
                className="text-xs font-semibold text-[#0F766E] hover:underline whitespace-nowrap"
              >
                {t.auth.citizenLoginLink}
              </Link>
            </div>
          </div>

          <div>
            <h2 className="text-xl font-bold text-[#183B36]">{t.auth.officialSignInTitle}</h2>
            <p className="text-xs text-[#64748B] mt-0.5">{t.auth.officialSignInSubtitle}</p>
          </div>

          {errorMsg && (
            <div className="rounded-xl border border-[#F5C6C6] bg-[#FDF0F0] px-4 py-3 text-xs sm:text-sm font-medium text-[#B93838]">
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div>
              <label htmlFor="auth-email" className="block text-xs font-semibold text-[#183B36] mb-1.5">
                {t.auth.officialEmailLabel}
              </label>
              <div className="relative">
                <Mail className="h-4 w-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="auth-email"
                  type="email"
                  placeholder="officer@swasthyasetu.org"
                  {...register('email', { required: t.auth.officialEmailRequired })}
                  className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] pl-10 pr-3.5 py-2.5 text-sm focus:border-[#0F766E] focus:bg-white focus:outline-none"
                />
              </div>
              {errors.email && <p className="mt-1 text-xs text-[#DC5555]">{errors.email.message}</p>}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5 gap-2">
                <label htmlFor="auth-password" className="block text-xs font-semibold text-[#183B36]">
                  {t.auth.passwordLabel}
                </label>
                <button
                  type="button"
                  onClick={() => setForgotOpen((v) => !v)}
                  className="text-xs font-semibold text-[#0F766E] hover:underline"
                >
                  {t.auth.forgotPassword}
                </button>
              </div>
              <div className="relative">
                <KeyRound className="h-4 w-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="auth-password"
                  type="password"
                  placeholder={t.auth.officialPasswordPlaceholder}
                  {...register('password', { required: t.auth.passwordRequired })}
                  className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] pl-10 pr-3.5 py-2.5 text-sm focus:border-[#0F766E] focus:bg-white focus:outline-none"
                />
              </div>
              {errors.password && (
                <p className="mt-1 text-xs text-[#DC5555]">{errors.password.message}</p>
              )}
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full rounded-xl bg-[#0F766E] py-3 text-sm font-semibold text-white hover:bg-[#0D625B] disabled:opacity-60 transition-colors"
            >
              {isSubmitting ? t.auth.verifyingOfficial : t.auth.signInAuthorityBtn}
            </button>
          </form>

          {forgotOpen && (
            <form
              onSubmit={handleForgot}
              className="rounded-xl border border-[#D4EAE3] bg-[#F8FCFA] p-3.5 space-y-2"
            >
              <div className="text-xs font-bold text-[#183B36]">{t.auth.officialPasswordReset}</div>
              <input
                type="email"
                required
                value={forgotEmail}
                onChange={(e) => setForgotEmail(e.target.value)}
                placeholder={t.auth.officialEmailLabel}
                className="w-full rounded-lg border border-[#CFE4DD] bg-white px-3 py-2 text-xs"
              />
              <button
                type="submit"
                className="rounded-lg bg-[#14B8A6] px-3 py-1.5 text-xs font-semibold text-white"
              >
                {t.auth.requestRecovery}
              </button>
              {forgotStatus && <p className="text-xs text-[#0F766E]">{forgotStatus}</p>}
            </form>
          )}

          {/* Demo Official Quick Fill */}
          <div className="rounded-2xl border border-[#CDE7DF] bg-[#EAF7F3]/70 p-3.5 space-y-1.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-xs font-bold text-[#0F766E]">{t.auth.demoAuthorityOfficer}</span>
              <button
                type="button"
                onClick={fillDemoOfficer}
                className="rounded-lg bg-white border border-[#BFE3D8] px-2.5 py-1 text-xs font-semibold text-[#0F766E] hover:bg-[#0F766E] hover:text-white transition-colors"
              >
                {t.auth.fillDemoOfficial}
              </button>
            </div>
            <p className="text-[11px] text-[#476761] break-words">
              {t.auth.emailShort} <code className="break-all">officer.demo@swasthyasetu.org</code> &bull;{' '}
              {t.auth.passShort} <code>Authority@123</code>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { ArrowLeft, KeyRound, Mail, Sparkles } from 'lucide-react';
import { Logo } from '../../components/Logo';
import { useAuth } from '../../context/AuthContext';
import { VoiceLanguageSelector, useVoiceLanguage } from '../../context/VoiceLanguageContext';
import { api, extractErrorMessage } from '../../services/api';

interface LoginFormValues {
  email: string;
  password: string;
}

export const CitizenLoginPage: React.FC = () => {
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
  } = useForm<LoginFormValues>();

  const onSubmit = async (values: LoginFormValues) => {
    setErrorMsg(null);
    try {
      await login(values.email, values.password, 'citizen');
      navigate('/citizen/home', { replace: true });
    } catch (err) {
      setErrorMsg(extractErrorMessage(err, t.auth.citizenLoginError));
    }
  };

  const fillDemoCredentials = () => {
    setValue('email', 'citizen.demo@swasthyasetu.org');
    setValue('password', 'Citizen@123');
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotStatus(null);
    try {
      const res = await api.post<{ message: string }>('/auth/forgot-password', { email: forgotEmail });
      setForgotStatus(res.data.message);
    } catch (err) {
      setForgotStatus(extractErrorMessage(err));
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#EAF7F3] via-[#F8FCFA] to-white flex flex-col justify-center p-4 sm:p-6">
      <div className="mx-auto w-full max-w-md space-y-5">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F766E] hover:underline"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>{t.common.backToHome}</span>
          </Link>
          <div className="flex items-center gap-2">
            <VoiceLanguageSelector compact />
            <Link
              to="/authority/login"
              className="text-xs font-semibold text-[#64748B] hover:text-[#0F766E]"
            >
              {t.auth.authorityPortalLink}
            </Link>
          </div>
        </div>

        <div className="rounded-3xl border border-[#D4EAE3] bg-white p-6 sm:p-8 shadow-soft space-y-6">
          <div className="space-y-2">
            <Logo subtitle={t.common.citizenPortal} />
            <h1 className="text-xl sm:text-2xl font-bold text-[#183B36] pt-2">
              {t.auth.citizenLoginTitle}
            </h1>
            <p className="text-sm text-[#64748B]">{t.auth.citizenLoginSubtitle}</p>
          </div>

          {errorMsg && (
            <div className="rounded-xl border border-[#F5C6C6] bg-[#FDF0F0] px-4 py-3 text-xs sm:text-sm font-medium text-[#B93838]">
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div>
              <label htmlFor="citizen-email" className="block text-xs font-semibold text-[#183B36] mb-1.5">
                {t.auth.emailLabel}
              </label>
              <div className="relative">
                <Mail className="h-4 w-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="citizen-email"
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  {...register('email', { required: t.auth.emailRequired })}
                  className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] pl-10 pr-3.5 py-2.5 text-sm text-[#183B36] focus:border-[#0F766E] focus:bg-white focus:outline-none"
                />
              </div>
              {errors.email && <p className="mt-1 text-xs text-[#DC5555]">{errors.email.message}</p>}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5 gap-2">
                <label htmlFor="citizen-password" className="block text-xs font-semibold text-[#183B36]">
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
                  id="citizen-password"
                  type="password"
                  autoComplete="current-password"
                  placeholder="••••••••"
                  {...register('password', { required: t.auth.passwordRequired })}
                  className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] pl-10 pr-3.5 py-2.5 text-sm text-[#183B36] focus:border-[#0F766E] focus:bg-white focus:outline-none"
                />
              </div>
              {errors.password && (
                <p className="mt-1 text-xs text-[#DC5555]">{errors.password.message}</p>
              )}
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full rounded-xl bg-[#0F766E] py-3 text-sm font-semibold text-white hover:bg-[#0D625B] disabled:opacity-60 transition-colors shadow-sm"
            >
              {isSubmitting ? t.auth.signingIn : t.auth.signInCitizenBtn}
            </button>
          </form>

          {forgotOpen && (
            <form
              onSubmit={handleForgotSubmit}
              className="rounded-2xl border border-[#D4EAE3] bg-[#F8FCFA] p-4 space-y-2.5"
            >
              <div className="text-xs font-bold text-[#183B36]">{t.auth.passwordRecovery}</div>
              <input
                type="email"
                required
                value={forgotEmail}
                onChange={(e) => setForgotEmail(e.target.value)}
                placeholder={t.auth.enterRegisteredEmail}
                className="w-full rounded-xl border border-[#CFE4DD] bg-white px-3 py-2 text-xs text-[#183B36] focus:border-[#0F766E] focus:outline-none"
              />
              <button
                type="submit"
                className="rounded-lg bg-[#14B8A6] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0F766E]"
              >
                {t.auth.requestResetLink}
              </button>
              {forgotStatus && <p className="text-xs text-[#0F766E]">{forgotStatus}</p>}
            </form>
          )}

          {/* Demo Helper */}
          <div className="rounded-2xl border border-[#CDE7DF] bg-[#EAF7F3]/70 p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#0F766E]">
                <Sparkles className="h-3.5 w-3.5" />
                <span>{t.auth.demoCitizenAccount}</span>
              </div>
              <button
                type="button"
                onClick={fillDemoCredentials}
                className="rounded-lg bg-white border border-[#BFE3D8] px-2.5 py-1 text-xs font-semibold text-[#0F766E] hover:bg-[#0F766E] hover:text-white transition-colors"
              >
                {t.auth.fillDemoLogin}
              </button>
            </div>
            <p className="text-[11px] text-[#476761] break-words">
              {t.auth.emailShort} <code className="break-all">citizen.demo@swasthyasetu.org</code> &bull;{' '}
              {t.auth.passShort} <code>Citizen@123</code>
            </p>
          </div>

          <div className="text-center text-sm text-[#64748B]">
            {t.auth.newToSwasthyaSetu}{' '}
            <Link to="/citizen/register" className="font-semibold text-[#0F766E] hover:underline">
              {t.auth.createCitizenAccount}
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};

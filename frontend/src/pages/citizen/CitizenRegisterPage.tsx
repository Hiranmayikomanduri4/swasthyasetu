import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { ArrowLeft, UserPlus } from 'lucide-react';
import { LocationHierarchySelector } from '../../components/LocationHierarchySelector';
import { Logo } from '../../components/Logo';
import { VoiceInputButton } from '../../components/VoiceInputButton';
import { useAuth } from '../../context/AuthContext';
import { VoiceLanguageSelector, useVoiceLanguage } from '../../context/VoiceLanguageContext';
import { extractErrorMessage } from '../../services/api';

interface RegisterFormValues {
  full_name: string;
  email: string;
  password: string;
  confirm_password: string;
  phone: string;
  municipality_id: string;
  ward_id: string;
  address_landmark: string;
  household_size: number;
}

export const CitizenRegisterPage: React.FC = () => {
  const { registerCitizen } = useAuth();
  const { t } = useVoiceLanguage();
  const navigate = useNavigate();
  const [municipalityId, setMunicipalityId] = useState('');
  const [wardId, setWardId] = useState('');
  const [availableWardsCount, setAvailableWardsCount] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues>({
    defaultValues: { household_size: 4, municipality_id: '', ward_id: '' },
  });

  const landmarkValue = watch('address_landmark') || '';

  const onSubmit = async (values: RegisterFormValues) => {
    setErrorMsg(null);
    if (!municipalityId || !wardId) {
      setErrorMsg(t.auth.wardRequiredMsg);
      return;
    }
    try {
      await registerCitizen({
        full_name: values.full_name,
        email: values.email,
        password: values.password,
        phone: values.phone || undefined,
        municipality_id: municipalityId,
        ward_id: wardId,
        address_landmark: values.address_landmark || undefined,
        household_size: Number(values.household_size) || 4,
      });
      navigate('/citizen/home', { replace: true });
    } catch (err) {
      setErrorMsg(extractErrorMessage(err, t.auth.registrationFailed));
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#EAF7F3] via-[#F8FCFA] to-white flex flex-col justify-center p-4 sm:p-6">
      <div className="mx-auto w-full max-w-lg space-y-4">
        <div className="flex items-center justify-between gap-2">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F766E] hover:underline"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>{t.common.backToHome}</span>
          </Link>
          <VoiceLanguageSelector compact />
        </div>

        <div className="rounded-3xl border border-[#D4EAE3] bg-white p-6 sm:p-8 shadow-soft space-y-5">
          <div>
            <Logo subtitle={t.common.citizenRegistration} />
            <h1 className="text-xl sm:text-2xl font-bold text-[#183B36] mt-3">
              {t.auth.registerTitle}
            </h1>
            <p className="text-sm text-[#64748B] mt-1">{t.auth.registerSubtitle}</p>
          </div>

          {errorMsg && (
            <div className="rounded-xl border border-[#F5C6C6] bg-[#FDF0F0] px-4 py-3 text-xs sm:text-sm font-medium text-[#B93838]">
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#183B36] mb-1">
                  {t.auth.fullNameReq}
                </label>
                <input
                  type="text"
                  placeholder={t.auth.fullNamePlaceholder}
                  {...register('full_name', {
                    required: t.auth.fullNameRequiredMsg,
                    minLength: { value: 2, message: t.auth.min2Chars },
                  })}
                  className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3.5 py-2.5 text-sm focus:border-[#0F766E] focus:bg-white focus:outline-none"
                />
                {errors.full_name && (
                  <p className="mt-1 text-xs text-[#DC5555]">{errors.full_name.message}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#183B36] mb-1">
                  {t.auth.phoneNumber}
                </label>
                <input
                  type="tel"
                  placeholder={t.auth.phonePlaceholder}
                  {...register('phone')}
                  className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3.5 py-2.5 text-sm focus:border-[#0F766E] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#183B36] mb-1">
                {t.auth.emailReq}
              </label>
              <input
                type="email"
                placeholder="you@example.com"
                {...register('email', { required: t.auth.emailRequired })}
                className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3.5 py-2.5 text-sm focus:border-[#0F766E] focus:bg-white focus:outline-none"
              />
              {errors.email && <p className="mt-1 text-xs text-[#DC5555]">{errors.email.message}</p>}
            </div>

            <LocationHierarchySelector
              municipalityId={municipalityId}
              wardId={wardId}
              onMunicipalityChange={(mId) => {
                setMunicipalityId(mId);
                setValue('municipality_id', mId);
              }}
              onWardChange={(wId) => {
                setWardId(wId);
                setValue('ward_id', wId, { shouldValidate: true });
              }}
              onWardsLoaded={(list) => setAvailableWardsCount(list.length)}
              showGeolocationHelper
            />

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#183B36] mb-1">
                  {t.auth.householdSize}
                </label>
                <input
                  type="number"
                  min={1}
                  max={30}
                  {...register('household_size', { valueAsNumber: true })}
                  className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3.5 py-2.5 text-sm focus:border-[#0F766E] focus:bg-white focus:outline-none"
                />
              </div>
              <div className="flex items-end">
                <p className="text-[11px] text-[#64748B] leading-snug pb-1">
                  {t.common.location.gpsWardDisclaimer}
                </p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#183B36] mb-1">
                {t.auth.streetLandmarkOpt}
              </label>
              <div className="flex items-start gap-2">
                <input
                  type="text"
                  placeholder={t.auth.streetLandmarkRegPlaceholder}
                  {...register('address_landmark')}
                  className="flex-1 min-w-0 rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3.5 py-2.5 text-sm focus:border-[#0F766E] focus:bg-white focus:outline-none"
                />
                <VoiceInputButton
                  value={landmarkValue}
                  onChangeValue={(val) =>
                    setValue('address_landmark', val, { shouldDirty: true, shouldValidate: true })
                  }
                  fieldLabel={t.citizen.report.landmarkVoiceLabel}
                  showLangToggle
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#183B36] mb-1">
                  {t.auth.passwordReq}
                </label>
                <input
                  type="password"
                  placeholder={t.auth.min6CharsPlaceholder}
                  {...register('password', {
                    required: t.auth.passwordRequired,
                    minLength: { value: 6, message: t.auth.min6CharsMsg },
                  })}
                  className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3.5 py-2.5 text-sm focus:border-[#0F766E] focus:bg-white focus:outline-none"
                />
                {errors.password && (
                  <p className="mt-1 text-xs text-[#DC5555]">{errors.password.message}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#183B36] mb-1">
                  {t.auth.confirmPasswordReq}
                </label>
                <input
                  type="password"
                  placeholder={t.auth.confirmPasswordPlaceholder}
                  {...register('confirm_password', {
                    required: t.auth.confirmPasswordRequiredMsg,
                    validate: (val) => val === watch('password') || t.auth.passwordsDoNotMatch,
                  })}
                  className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3.5 py-2.5 text-sm focus:border-[#0F766E] focus:bg-white focus:outline-none"
                />
                {errors.confirm_password && (
                  <p className="mt-1 text-xs text-[#DC5555]">{errors.confirm_password.message}</p>
                )}
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting || !municipalityId || !wardId || availableWardsCount === 0}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F766E] py-3 text-sm font-semibold text-white hover:bg-[#0D625B] disabled:opacity-60 transition-colors shadow-sm"
            >
              <UserPlus className="h-4 w-4" />
              <span>{isSubmitting ? t.auth.creatingAccount : t.auth.registerBtn}</span>
            </button>
          </form>

          <p className="text-center text-sm text-[#64748B]">
            {t.auth.alreadyRegistered}{' '}
            <Link to="/citizen/login" className="font-semibold text-[#0F766E] hover:underline">
              {t.auth.signInLink}
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { CheckCircle2, LogOut, Save, User as UserIcon } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { LocationHierarchySelector } from '../../components/LocationHierarchySelector';
import { VoiceInputButton } from '../../components/VoiceInputButton';
import { useAuth } from '../../context/AuthContext';
import { useVoiceLanguage } from '../../context/VoiceLanguageContext';
import { api, extractErrorMessage } from '../../services/api';
import { CitizenProfile } from '../../types';

interface ProfileForm {
  full_name: string;
  phone: string;
  municipality_id: string;
  ward_id: string;
  address_landmark: string;
  household_size: number;
  preferred_language: string;
  notification_opt_in: boolean;
}

export const CitizenProfilePage: React.FC = () => {
  const { refreshUser, logout } = useAuth();
  const { language, setLanguage, syncFromProfileLanguage, t } = useVoiceLanguage();
  const navigate = useNavigate();
  const [municipalityId, setMunicipalityId] = useState('');
  const [wardId, setWardId] = useState('');
  const [email, setEmail] = useState('');
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { isSubmitting },
  } = useForm<ProfileForm>();

  const landmarkValue = watch('address_landmark') || '';
  const preferredLanguageValue = watch('preferred_language');

  useEffect(() => {
    api
      .get<CitizenProfile>('/citizen/profile')
      .then((pRes) => {
        setEmail(pRes.data.user.email);
        const prefLang = pRes.data.preferred_language || 'en';
        syncFromProfileLanguage(prefLang);
        const initMuni =
          pRes.data.municipality?.id ||
          pRes.data.user.municipality_id ||
          pRes.data.ward?.municipality_id ||
          '';
        const initWard = pRes.data.user.ward_id || '';
        setMunicipalityId(initMuni);
        setWardId(initWard);
        reset({
          full_name: pRes.data.user.full_name,
          phone: pRes.data.user.phone || '',
          municipality_id: initMuni,
          ward_id: initWard,
          address_landmark: pRes.data.address_landmark || '',
          household_size: pRes.data.household_size || 4,
          preferred_language: prefLang,
          notification_opt_in: pRes.data.notification_opt_in,
        });
      })
      .catch((err) => setErrorMsg(extractErrorMessage(err)));
  }, [reset, syncFromProfileLanguage]);

  // Keep profile select synced when top-bar selector switches language
  useEffect(() => {
    if (preferredLanguageValue && preferredLanguageValue !== language) {
      setValue('preferred_language', language);
    }
  }, [language, preferredLanguageValue, setValue]);

  const onSubmit = async (values: ProfileForm) => {
    setSavedMsg(null);
    setErrorMsg(null);
    if (municipalityId && !wardId) {
      setErrorMsg(t.auth.wardRequiredMsg);
      return;
    }
    try {
      await api.patch('/citizen/profile', {
        full_name: values.full_name,
        phone: values.phone,
        municipality_id: municipalityId || undefined,
        ward_id: wardId || undefined,
        address_landmark: values.address_landmark,
        household_size: Number(values.household_size) || 4,
        preferred_language: values.preferred_language,
        notification_opt_in: values.notification_opt_in,
      });
      syncFromProfileLanguage(values.preferred_language);
      await refreshUser();
      setSavedMsg(t.citizen.profile.savedMsg);
    } catch (err) {
      setErrorMsg(extractErrorMessage(err));
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#183B36] flex items-center gap-2">
            <UserIcon className="h-6 w-6 text-[#0F766E] shrink-0" />
            <span>{t.citizen.profile.title}</span>
          </h1>
          <p className="text-sm text-[#64748B]">{t.citizen.profile.subtitle}</p>
        </div>
        <button
          type="button"
          onClick={() => {
            logout();
            navigate('/citizen/login');
          }}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#F5C6C6] bg-[#FDF0F0] px-3.5 py-2 text-xs font-semibold text-[#B93838]"
        >
          <LogOut className="h-3.5 w-3.5" />
          {t.common.signOut}
        </button>
      </div>

      {savedMsg && (
        <div className="rounded-xl border border-[#B7E8D4] bg-[#E6F7F0] px-4 py-3 text-sm font-medium text-[#1D7A54] flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{savedMsg}</span>
        </div>
      )}
      {errorMsg && (
        <div className="rounded-xl border border-[#F5C6C6] bg-[#FDF0F0] px-4 py-3 text-sm text-[#B93838]">
          {errorMsg}
        </div>
      )}

      <form
        onSubmit={handleSubmit(onSubmit)}
        className="rounded-2xl border border-[#DCEEE8] bg-white p-5 sm:p-6 shadow-card space-y-4"
      >
        <div>
          <label className="block text-xs font-semibold text-[#64748B] mb-1">
            {t.citizen.profile.registeredEmail}
          </label>
          <input
            type="text"
            value={email}
            disabled
            className="w-full rounded-xl border border-[#E2EFEA] bg-slate-50 px-3.5 py-2.5 text-sm text-[#64748B]"
          />
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#183B36] mb-1">
              {t.citizen.profile.fullName}
            </label>
            <input
              type="text"
              required
              {...register('full_name')}
              className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3.5 py-2.5 text-sm focus:border-[#0F766E] focus:bg-white focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#183B36] mb-1">
              {t.citizen.profile.phone}
            </label>
            <input
              type="tel"
              {...register('phone')}
              className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3.5 py-2.5 text-sm focus:border-[#0F766E] focus:bg-white focus:outline-none"
            />
          </div>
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
            setValue('ward_id', wId);
          }}
          showGeolocationHelper={false}
        />

        <div>
          <label className="block text-xs font-semibold text-[#183B36] mb-1">
            {t.citizen.profile.householdSize}
          </label>
          <input
            type="number"
            min={1}
            max={30}
            {...register('household_size', { valueAsNumber: true })}
            className="w-full sm:w-48 rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3.5 py-2.5 text-sm focus:border-[#0F766E] focus:bg-white focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#183B36] mb-1">
            {t.citizen.profile.addressLandmark}
          </label>
          <div className="flex items-start gap-2">
            <input
              type="text"
              {...register('address_landmark')}
              className="flex-1 min-w-0 rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3.5 py-2.5 text-sm focus:border-[#0F766E] focus:bg-white focus:outline-none"
            />
            <VoiceInputButton
              value={landmarkValue}
              onChangeValue={(val) =>
                setValue('address_landmark', val, { shouldDirty: true, shouldValidate: true })
              }
              fieldLabel={t.citizen.profile.landmarkVoiceLabel}
              showLangToggle
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#183B36] mb-1">
            {t.citizen.profile.preferredLanguage}
          </label>
          <select
            {...register('preferred_language', {
              onChange: (e) => {
                const next = e.target.value === 'te' ? 'te' : 'en';
                setLanguage(next);
              },
            })}
            className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3 py-2.5 text-sm focus:border-[#0F766E] focus:bg-white focus:outline-none"
          >
            <option value="en">{t.citizen.profile.langEnOption}</option>
            <option value="te">{t.citizen.profile.langTeOption}</option>
          </select>
        </div>

        <label className="flex items-center gap-2.5 text-sm text-[#183B36] pt-1">
          <input
            type="checkbox"
            {...register('notification_opt_in')}
            className="h-4 w-4 accent-[#0F766E] rounded"
          />
          <span>{t.citizen.profile.notificationOptIn}</span>
        </label>

        <button
          type="submit"
          disabled={isSubmitting || (Boolean(municipalityId) && !wardId)}
          className="inline-flex items-center gap-2 rounded-xl bg-[#0F766E] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0D625B] disabled:opacity-60"
        >
          <Save className="h-4 w-4" />
          <span>{isSubmitting ? t.citizen.profile.saving : t.citizen.profile.saveChanges}</span>
        </button>
      </form>
    </div>
  );
};

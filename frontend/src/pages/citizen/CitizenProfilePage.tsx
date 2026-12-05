import React, { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { CheckCircle2, LogOut, Save, User as UserIcon } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { api, extractErrorMessage } from '../../services/api';
import { CitizenProfile, Ward } from '../../types';

interface ProfileForm {
  full_name: string;
  phone: string;
  ward_id: string;
  address_landmark: string;
  household_size: number;
  notification_opt_in: boolean;
}

export const CitizenProfilePage: React.FC = () => {
  const { refreshUser, logout } = useAuth();
  const navigate = useNavigate();
  const [wards, setWards] = useState<Ward[]>([]);
  const [email, setEmail] = useState('');
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { isSubmitting },
  } = useForm<ProfileForm>();

  useEffect(() => {
    Promise.all([api.get<Ward[]>('/wards'), api.get<CitizenProfile>('/citizen/profile')])
      .then(([wRes, pRes]) => {
        setWards(wRes.data);
        setEmail(pRes.data.user.email);
        reset({
          full_name: pRes.data.user.full_name,
          phone: pRes.data.user.phone || '',
          ward_id: pRes.data.user.ward_id || (wRes.data[0]?.id ?? ''),
          address_landmark: pRes.data.address_landmark || '',
          household_size: pRes.data.household_size || 4,
          notification_opt_in: pRes.data.notification_opt_in,
        });
      })
      .catch((err) => setErrorMsg(extractErrorMessage(err)));
  }, [reset]);

  const onSubmit = async (values: ProfileForm) => {
    setSavedMsg(null);
    setErrorMsg(null);
    try {
      await api.patch('/citizen/profile', {
        full_name: values.full_name,
        phone: values.phone,
        ward_id: values.ward_id,
        address_landmark: values.address_landmark,
        household_size: Number(values.household_size) || 4,
        notification_opt_in: values.notification_opt_in,
      });
      await refreshUser();
      setSavedMsg('Profile and ward preferences updated.');
    } catch (err) {
      setErrorMsg(extractErrorMessage(err));
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#183B36] flex items-center gap-2">
            <UserIcon className="h-6 w-6 text-[#0F766E]" />
            Citizen Profile
          </h1>
          <p className="text-sm text-[#64748B]">Manage your residential ward and contact preferences.</p>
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
          Sign Out
        </button>
      </div>

      {savedMsg && (
        <div className="rounded-xl border border-[#B7E8D4] bg-[#E6F7F0] px-4 py-3 text-sm font-medium text-[#1D7A54] flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4" />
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
          <label className="block text-xs font-semibold text-[#64748B] mb-1">Registered Email</label>
          <input
            type="text"
            value={email}
            disabled
            className="w-full rounded-xl border border-[#E2EFEA] bg-slate-50 px-3.5 py-2.5 text-sm text-[#64748B]"
          />
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#183B36] mb-1">Full Name</label>
            <input
              type="text"
              required
              {...register('full_name')}
              className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3.5 py-2.5 text-sm focus:border-[#0F766E] focus:bg-white focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#183B36] mb-1">Phone</label>
            <input
              type="tel"
              {...register('phone')}
              className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3.5 py-2.5 text-sm focus:border-[#0F766E] focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#183B36] mb-1">Assigned Ward</label>
            <select
              {...register('ward_id')}
              className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3 py-2.5 text-sm focus:border-[#0F766E] focus:bg-white focus:outline-none"
            >
              {wards.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#183B36] mb-1">Household Size</label>
            <input
              type="number"
              min={1}
              max={30}
              {...register('household_size', { valueAsNumber: true })}
              className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3.5 py-2.5 text-sm focus:border-[#0F766E] focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#183B36] mb-1">Address / Landmark</label>
          <input
            type="text"
            {...register('address_landmark')}
            className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3.5 py-2.5 text-sm focus:border-[#0F766E] focus:bg-white focus:outline-none"
          />
        </div>

        <label className="flex items-center gap-2.5 text-sm text-[#183B36] pt-1">
          <input
            type="checkbox"
            {...register('notification_opt_in')}
            className="h-4 w-4 accent-[#0F766E] rounded"
          />
          <span>Opt in to localized ward health advisories</span>
        </label>

        <button
          type="submit"
          disabled={isSubmitting}
          className="inline-flex items-center gap-2 rounded-xl bg-[#0F766E] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0D625B] disabled:opacity-60"
        >
          <Save className="h-4 w-4" />
          <span>{isSubmitting ? 'Saving...' : 'Save Changes'}</span>
        </button>
      </form>
    </div>
  );
};

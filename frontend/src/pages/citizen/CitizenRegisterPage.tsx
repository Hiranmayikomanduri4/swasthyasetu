import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { ArrowLeft, UserPlus } from 'lucide-react';
import { Logo } from '../../components/Logo';
import { useAuth } from '../../context/AuthContext';
import { api, extractErrorMessage } from '../../services/api';
import { Ward } from '../../types';

interface RegisterFormValues {
  full_name: string;
  email: string;
  password: string;
  confirm_password: string;
  phone: string;
  ward_id: string;
  address_landmark: string;
  household_size: number;
}

export const CitizenRegisterPage: React.FC = () => {
  const { registerCitizen } = useAuth();
  const navigate = useNavigate();
  const [wards, setWards] = useState<Ward[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues>({
    defaultValues: { household_size: 4 },
  });

  useEffect(() => {
    api
      .get<Ward[]>('/wards')
      .then((res) => {
        setWards(res.data);
        if (res.data.length > 0) {
          setValue('ward_id', res.data[0].id);
        }
      })
      .catch(() => setErrorMsg('Could not load ward list from server.'));
  }, [setValue]);

  const onSubmit = async (values: RegisterFormValues) => {
    setErrorMsg(null);
    try {
      await registerCitizen({
        full_name: values.full_name,
        email: values.email,
        password: values.password,
        phone: values.phone || undefined,
        ward_id: values.ward_id,
        address_landmark: values.address_landmark || undefined,
        household_size: Number(values.household_size) || 4,
      });
      navigate('/citizen/home', { replace: true });
    } catch (err) {
      setErrorMsg(extractErrorMessage(err, 'Registration failed. Please check your details.'));
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#EAF7F3] via-[#F8FCFA] to-white flex flex-col justify-center p-4 sm:p-6">
      <div className="mx-auto w-full max-w-lg space-y-4">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F766E] hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Home</span>
        </Link>

        <div className="rounded-3xl border border-[#D4EAE3] bg-white p-6 sm:p-8 shadow-soft space-y-5">
          <div>
            <Logo subtitle="Citizen Registration" />
            <h1 className="text-xl sm:text-2xl font-bold text-[#183B36] mt-3">
              Create Your Citizen Account
            </h1>
            <p className="text-sm text-[#64748B] mt-1">
              Select your residential ward to receive localized water and health advisories.
            </p>
          </div>

          {errorMsg && (
            <div className="rounded-xl border border-[#F5C6C6] bg-[#FDF0F0] px-4 py-3 text-xs sm:text-sm font-medium text-[#B93838]">
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#183B36] mb-1">Full Name *</label>
                <input
                  type="text"
                  placeholder="e.g., Ramesh Kumar"
                  {...register('full_name', {
                    required: 'Full name is required',
                    minLength: { value: 2, message: 'At least 2 characters' },
                  })}
                  className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3.5 py-2.5 text-sm focus:border-[#0F766E] focus:bg-white focus:outline-none"
                />
                {errors.full_name && (
                  <p className="mt-1 text-xs text-[#DC5555]">{errors.full_name.message}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#183B36] mb-1">
                  Phone Number
                </label>
                <input
                  type="tel"
                  placeholder="+91 98765 43210"
                  {...register('phone')}
                  className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3.5 py-2.5 text-sm focus:border-[#0F766E] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#183B36] mb-1">
                Email Address *
              </label>
              <input
                type="email"
                placeholder="you@example.com"
                {...register('email', { required: 'Email is required' })}
                className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3.5 py-2.5 text-sm focus:border-[#0F766E] focus:bg-white focus:outline-none"
              />
              {errors.email && <p className="mt-1 text-xs text-[#DC5555]">{errors.email.message}</p>}
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#183B36] mb-1">
                  Residential Ward *
                </label>
                <select
                  {...register('ward_id', { required: 'Please select your ward' })}
                  className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3 py-2.5 text-sm focus:border-[#0F766E] focus:bg-white focus:outline-none"
                >
                  {wards.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))}
                </select>
                {errors.ward_id && (
                  <p className="mt-1 text-xs text-[#DC5555]">{errors.ward_id.message}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#183B36] mb-1">
                  Household Size
                </label>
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
              <label className="block text-xs font-semibold text-[#183B36] mb-1">
                Street / Landmark (Optional)
              </label>
              <input
                type="text"
                placeholder="e.g., Near Panchayat Overhead Tank"
                {...register('address_landmark')}
                className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3.5 py-2.5 text-sm focus:border-[#0F766E] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#183B36] mb-1">Password *</label>
                <input
                  type="password"
                  placeholder="Min. 6 characters"
                  {...register('password', {
                    required: 'Password is required',
                    minLength: { value: 6, message: 'Minimum 6 characters' },
                  })}
                  className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3.5 py-2.5 text-sm focus:border-[#0F766E] focus:bg-white focus:outline-none"
                />
                {errors.password && (
                  <p className="mt-1 text-xs text-[#DC5555]">{errors.password.message}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#183B36] mb-1">
                  Confirm Password *
                </label>
                <input
                  type="password"
                  placeholder="Re-enter password"
                  {...register('confirm_password', {
                    required: 'Please confirm password',
                    validate: (val) => val === watch('password') || 'Passwords do not match',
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
              disabled={isSubmitting}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F766E] py-3 text-sm font-semibold text-white hover:bg-[#0D625B] disabled:opacity-60 transition-colors shadow-sm"
            >
              <UserPlus className="h-4 w-4" />
              <span>{isSubmitting ? 'Creating Account...' : 'Register as Citizen'}</span>
            </button>
          </form>

          <p className="text-center text-sm text-[#64748B]">
            Already registered?{' '}
            <Link to="/citizen/login" className="font-semibold text-[#0F766E] hover:underline">
              Sign In
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
};

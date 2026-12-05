import React, { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Bell, CheckCircle2, Send, ShieldAlert } from 'lucide-react';
import { RiskBadge } from '../../components/RiskBadge';
import { api, extractErrorMessage } from '../../services/api';
import { AlertSeverity, HealthAlert, Ward } from '../../types';

interface AlertForm {
  ward_id: string;
  severity: AlertSeverity;
  title: string;
  description: string;
  actions_text: string;
}

export const AuthorityAlertsPage: React.FC = () => {
  const [wards, setWards] = useState<Ward[]>([]);
  const [alerts, setAlerts] = useState<HealthAlert[]>([]);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<AlertForm>({
    defaultValues: {
      ward_id: '',
      severity: 'High',
      actions_text:
        'Boil drinking water before consumption\nAvoid contaminated water sources\nUse ORS if diarrhoea symptoms appear',
    },
  });

  const loadAlerts = async () => {
    try {
      const [wRes, aRes] = await Promise.all([
        api.get<Ward[]>('/wards'),
        api.get<HealthAlert[]>('/admin/alerts'),
      ]);
      setWards(wRes.data);
      setAlerts(aRes.data);
    } catch (err) {
      setErrorMsg(extractErrorMessage(err));
    }
  };

  useEffect(() => {
    loadAlerts();
  }, []);

  const onSubmit = async (values: AlertForm) => {
    setSuccessMsg(null);
    setErrorMsg(null);
    try {
      const actions = values.actions_text
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await api.post<HealthAlert>('/admin/alerts', {
        ward_id: values.ward_id || null,
        severity: values.severity,
        title: values.title,
        description: values.description,
        recommended_actions: actions,
      });
      setSuccessMsg(`Published alert "${res.data.title}" to ${res.data.ward_name}.`);
      reset({
        ward_id: values.ward_id,
        severity: 'Medium',
        title: '',
        description: '',
        actions_text: '',
      });
      await loadAlerts();
    } catch (err) {
      setErrorMsg(extractErrorMessage(err, 'Failed to publish health advisory.'));
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-[#183B36] flex items-center gap-2">
          <Bell className="h-6 w-6 text-[#0F766E]" />
          <span>Health Advisory &amp; Alert Management</span>
        </h1>
        <p className="text-sm text-[#64748B]">
          Publish ward-specific or district-wide health advisories immediately visible to citizens.
        </p>
      </div>

      {successMsg && (
        <div className="rounded-xl border border-[#B7E8D4] bg-[#E6F7F0] px-4 py-3 text-sm font-medium text-[#1D7A54] flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4" />
          <span>{successMsg}</span>
        </div>
      )}
      {errorMsg && (
        <div className="rounded-xl border border-[#F5C6C6] bg-[#FDF0F0] px-4 py-3 text-sm text-[#B93838]">
          {errorMsg}
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Publish Advisory Form */}
        <form
          onSubmit={handleSubmit(onSubmit)}
          className="lg:col-span-5 rounded-2xl border border-[#DCEEE8] bg-white p-5 sm:p-6 shadow-card space-y-4 h-fit"
        >
          <h2 className="text-base font-bold text-[#183B36]">Create New Advisory</h2>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#183B36] mb-1">Target Ward</label>
              <select
                {...register('ward_id')}
                className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3 py-2.5 text-sm"
              >
                <option value="">All Wards (District-Wide)</option>
                {wards.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#183B36] mb-1">Severity *</label>
              <select
                {...register('severity')}
                className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3 py-2.5 text-sm"
              >
                <option value="High">High Risk Alert</option>
                <option value="Medium">Medium Risk Caution</option>
                <option value="Low">Low Risk Notice</option>
                <option value="Positive">Positive Community Update</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#183B36] mb-1">Advisory Title *</label>
            <input
              type="text"
              placeholder="e.g., Boil Drinking Water Advisory — Ward 2"
              {...register('title', {
                required: 'Title is required',
                minLength: { value: 4, message: 'At least 4 characters' },
              })}
              className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3.5 py-2.5 text-sm"
            />
            {errors.title && <p className="mt-1 text-xs text-[#DC5555]">{errors.title.message}</p>}
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#183B36] mb-1">Description *</label>
            <textarea
              rows={3}
              placeholder="Clear public instructions and reason for advisory..."
              {...register('description', {
                required: 'Description is required',
                minLength: { value: 10, message: 'At least 10 characters' },
              })}
              className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3.5 py-2.5 text-sm"
            />
            {errors.description && (
              <p className="mt-1 text-xs text-[#DC5555]">{errors.description.message}</p>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#183B36] mb-1">
              Recommended Safety Actions (One per line)
            </label>
            <textarea
              rows={3}
              placeholder="Boil drinking water before consumption"
              {...register('actions_text')}
              className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3.5 py-2.5 text-xs sm:text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F766E] py-3 text-sm font-semibold text-white hover:bg-[#0D625B] disabled:opacity-60"
          >
            <Send className="h-4 w-4" />
            <span>{isSubmitting ? 'Publishing...' : 'Publish Health Alert'}</span>
          </button>
        </form>

        {/* Published Alerts List */}
        <div className="lg:col-span-7 space-y-3">
          <h2 className="text-base font-bold text-[#183B36]">
            Published Advisories ({alerts.length})
          </h2>
          {alerts.map((alert) => (
            <article
              key={alert.id}
              className="rounded-2xl border border-[#DCEEE8] bg-white p-4 shadow-card space-y-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <RiskBadge level={alert.severity} size="sm" />
                  <span className="rounded-lg bg-[#EAF7F3] px-2 py-0.5 text-xs font-semibold text-[#0F766E]">
                    {alert.ward_name}
                  </span>
                  {alert.is_demo_data && (
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-[#64748B]">
                      Demo
                    </span>
                  )}
                </div>
                <span className="text-xs text-[#64748B]">
                  {new Date(alert.published_at).toLocaleString()}
                </span>
              </div>

              <h3 className="text-sm sm:text-base font-bold text-[#183B36] flex items-center gap-1.5">
                <ShieldAlert className="h-4 w-4 text-[#0F766E] shrink-0" />
                <span>{alert.title}</span>
              </h3>
              <p className="text-xs sm:text-sm text-[#476761]">{alert.description}</p>
              {alert.recommended_actions.length > 0 && (
                <ul className="list-disc pl-5 text-xs text-[#183B36] space-y-0.5">
                  {alert.recommended_actions.map((a) => (
                    <li key={a}>{a}</li>
                  ))}
                </ul>
              )}
            </article>
          ))}
        </div>
      </div>
    </div>
  );
};

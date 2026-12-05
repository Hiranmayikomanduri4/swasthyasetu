import React, { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Beaker, Droplets, Info, RefreshCw, ShieldAlert } from 'lucide-react';
import { RiskBadge } from '../../components/RiskBadge';
import { VoiceInputButton } from '../../components/VoiceInputButton';
import { useVoiceLanguage } from '../../context/VoiceLanguageContext';
import { translateWaterClassification } from '../../i18n/translations';
import { useAuthorityScope } from '../../layouts/AuthorityLayout';
import { api, extractErrorMessage } from '../../services/api';
import { Ward, WaterQualityRecord, WaterQualityResult } from '../../types';

interface WaterForm {
  ward_id: string;
  sample_location: string;
  ph: number;
  turbidity: number;
  tds: number;
  residual_chlorine?: string;
  dissolved_oxygen?: string;
  nitrates?: string;
}

export const AuthorityWaterQualityPage: React.FC = () => {
  const { t } = useVoiceLanguage();
  const { selectedMunicipalityId } = useAuthorityScope();
  const [wards, setWards] = useState<Ward[]>([]);
  const [records, setRecords] = useState<WaterQualityRecord[]>([]);
  const [prediction, setPrediction] = useState<WaterQualityResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<WaterForm>({
    defaultValues: {
      sample_location: '',
      ph: 7.1,
      turbidity: 2.2,
      tds: 340,
    },
  });

  const sampleLocationValue = watch('sample_location') || '';

  const loadData = async () => {
    setError(null);
    try {
      const params: Record<string, string> = {};
      if (selectedMunicipalityId) params.municipality_id = selectedMunicipalityId;
      const [wRes, rRes] = await Promise.all([
        api.get<Ward[]>('/wards', { params }),
        api.get<WaterQualityRecord[]>('/admin/water-quality', { params }),
      ]);
      const wardList = Array.isArray(wRes.data) ? wRes.data : [];
      setWards(wardList);
      setRecords(Array.isArray(rRes.data) ? rRes.data : []);
      setValue('ward_id', wardList[0]?.id || '');
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedMunicipalityId]);

  const onSubmit = async (values: WaterForm) => {
    setError(null);
    if (!values.ward_id) return;
    try {
      const payload = {
        ward_id: values.ward_id,
        sample_location: values.sample_location,
        ph: Number(values.ph),
        turbidity: Number(values.turbidity),
        tds: Number(values.tds),
        residual_chlorine: values.residual_chlorine ? Number(values.residual_chlorine) : null,
        dissolved_oxygen: values.dissolved_oxygen ? Number(values.dissolved_oxygen) : null,
        nitrates: values.nitrates ? Number(values.nitrates) : null,
        save_record: true,
      };
      const res = await api.post<WaterQualityResult>('/ml/water-quality/predict', payload);
      setPrediction(res.data);
      const params: Record<string, string> = {};
      if (selectedMunicipalityId) params.municipality_id = selectedMunicipalityId;
      const rRes = await api.get<WaterQualityRecord[]>('/admin/water-quality', { params });
      setRecords(rRes.data);
    } catch (err) {
      setError(extractErrorMessage(err, t.authority.waterQuality.predictionFailed));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#183B36] flex items-center gap-2">
            <Droplets className="h-6 w-6 text-[#0F766E] shrink-0" />
            <span>{t.authority.waterQuality.title}</span>
          </h1>
          <p className="text-sm text-[#64748B]">{t.authority.waterQuality.subtitle}</p>
        </div>

        <button
          type="button"
          onClick={loadData}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCEEE8] bg-white px-3.5 py-2 text-xs font-semibold text-[#0F766E] hover:bg-[#EAF7F3]"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          {t.authority.waterQuality.refreshHistory}
        </button>
      </div>

      {/* Explicit Software vs Lab Testing Disclaimer */}
      <div className="flex items-start gap-2.5 rounded-2xl border border-[#F7DCA8] bg-[#FEF7EA] p-4 text-xs sm:text-sm text-[#925B0E]">
        <Info className="h-4 w-4 shrink-0 mt-0.5" />
        <div>
          <strong>{t.authority.waterQuality.disclaimerStrong}</strong>{' '}
          {t.authority.waterQuality.disclaimerBody1}{' '}
          <strong>{t.authority.waterQuality.disclaimerNot}</strong>{' '}
          {t.authority.waterQuality.disclaimerBody2}{' '}
          <strong>{t.authority.waterQuality.disclaimerNot}</strong>{' '}
          {t.authority.waterQuality.disclaimerBody3}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-[#F5C6C6] bg-[#FDF0F0] p-4 text-sm text-[#B93838]">
          {error}
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Parameter Input Form */}
        <form
          onSubmit={handleSubmit(onSubmit)}
          className="lg:col-span-6 rounded-2xl border border-[#DCEEE8] bg-white p-5 sm:p-6 shadow-card space-y-4"
        >
          <div className="flex items-center gap-2 text-base font-bold text-[#183B36]">
            <Beaker className="h-5 w-5 text-[#0F766E]" />
            <span>{t.authority.waterQuality.formTitle}</span>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#183B36] mb-1">
                {t.authority.waterQuality.wardReq}
              </label>
              <select
                {...register('ward_id', { required: true })}
                disabled={wards.length === 0}
                className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3 py-2.5 text-sm disabled:bg-slate-50"
              >
                {wards.length === 0 ? (
                  <option value="">{t.authority.scope.noWardsConfigured}</option>
                ) : (
                  wards.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#183B36] mb-1">
                {t.authority.waterQuality.sampleLocationReq}
              </label>
              <div className="flex items-start gap-2">
                <input
                  type="text"
                  placeholder={t.authority.waterQuality.sampleLocationPlaceholder}
                  {...register('sample_location', {
                    required: t.authority.waterQuality.sampleLocationRequiredMsg,
                  })}
                  className="flex-1 min-w-0 rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3.5 py-2.5 text-sm focus:border-[#0F766E] focus:bg-white focus:outline-none"
                />
                <VoiceInputButton
                  value={sampleLocationValue}
                  onChangeValue={(val) =>
                    setValue('sample_location', val, { shouldDirty: true, shouldValidate: true })
                  }
                  fieldLabel={t.authority.waterQuality.sampleLocationVoiceLabel}
                  showLangToggle
                />
              </div>
              {errors.sample_location && (
                <p className="mt-1 text-xs text-[#DC5555]">{errors.sample_location.message}</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#183B36] mb-1">
                {t.authority.waterQuality.phLabel}
              </label>
              <input
                type="number"
                step="0.01"
                {...register('ph', { required: true, min: 0, max: 14, valueAsNumber: true })}
                className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#183B36] mb-1">
                {t.authority.waterQuality.turbidityLabel}
              </label>
              <input
                type="number"
                step="0.1"
                {...register('turbidity', { required: true, min: 0, max: 500, valueAsNumber: true })}
                className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#183B36] mb-1">
                {t.authority.waterQuality.tdsLabel}
              </label>
              <input
                type="number"
                step="1"
                {...register('tds', { required: true, min: 0, max: 10000, valueAsNumber: true })}
                className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3 py-2.5 text-sm"
              />
            </div>
          </div>

          <div className="pt-1">
            <div className="text-xs font-semibold text-[#64748B] mb-2">
              {t.authority.waterQuality.optionalParamsTitle}
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-[#183B36] mb-1">
                  {t.authority.waterQuality.chlorineLabel}
                </label>
                <input
                  type="number"
                  step="0.01"
                  placeholder={t.authority.waterQuality.chlorinePlaceholder}
                  {...register('residual_chlorine')}
                  className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3 py-2 text-xs sm:text-sm"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#183B36] mb-1">
                  {t.authority.waterQuality.doLabel}
                </label>
                <input
                  type="number"
                  step="0.1"
                  placeholder={t.authority.waterQuality.doPlaceholder}
                  {...register('dissolved_oxygen')}
                  className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3 py-2 text-xs sm:text-sm"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#183B36] mb-1">
                  {t.authority.waterQuality.nitratesLabel}
                </label>
                <input
                  type="number"
                  step="0.1"
                  placeholder={t.authority.waterQuality.nitratesPlaceholder}
                  {...register('nitrates')}
                  className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3 py-2 text-xs sm:text-sm"
                />
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={isSubmitting || wards.length === 0}
            className="w-full rounded-xl bg-[#0F766E] py-3 text-sm font-semibold text-white hover:bg-[#0D625B] disabled:opacity-60"
          >
            {isSubmitting ? t.authority.waterQuality.analyzingBtn : t.authority.waterQuality.analyzeBtn}
          </button>
        </form>

        {/* ML Prediction Output Card */}
        <div className="lg:col-span-6 rounded-2xl border border-[#DCEEE8] bg-white p-5 sm:p-6 shadow-card flex flex-col justify-between">
          {prediction ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
                    {t.authority.waterQuality.mlClassificationLabel}
                  </div>
                  <h2 className="text-lg font-bold text-[#183B36] mt-0.5">
                    {prediction.sample_location}
                  </h2>
                  <div className="text-xs text-[#64748B]">{prediction.ward_name}</div>
                </div>
                <RiskBadge level={prediction.predicted_classification} />
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                {Object.entries(prediction.class_probabilities).map(([cls, prob]) => (
                  <div key={cls} className="rounded-xl bg-[#F8FCFA] border border-[#E2EFEA] p-2.5">
                    <div className="text-[11px] font-semibold text-[#64748B] leading-snug">
                      {translateWaterClassification(cls, t)}
                    </div>
                    <div className="text-sm font-bold text-[#183B36] mt-0.5">
                      {(prob * 100).toFixed(1)}%
                    </div>
                  </div>
                ))}
              </div>

              <div className="rounded-xl bg-[#F8FCFA] border border-[#E2EFEA] p-3.5 space-y-1.5">
                <div className="text-xs font-bold text-[#183B36]">
                  {t.authority.waterQuality.modelExplanation}
                </div>
                <p className="text-xs sm:text-sm text-[#476761] leading-relaxed">
                  {prediction.explanation}
                </p>
              </div>

              <div className="rounded-xl bg-[#EAF7F3] border border-[#BDE4D8] p-3.5 space-y-1">
                <div className="text-xs font-bold text-[#0F766E] flex items-center gap-1.5">
                  <ShieldAlert className="h-4 w-4 shrink-0" />
                  <span>{t.authority.waterQuality.recommendedFollowUp}</span>
                </div>
                <p className="text-xs sm:text-sm text-[#183B36] leading-relaxed">
                  {prediction.recommendation}
                </p>
              </div>

              <p className="text-[11px] text-[#64748B]">{prediction.disclaimer}</p>
            </div>
          ) : (
            <div className="h-full flex flex-col items-center justify-center text-center p-6 space-y-2">
              <Droplets className="h-10 w-10 text-[#94C9BE]" />
              <div className="text-base font-bold text-[#183B36]">
                {t.authority.waterQuality.noSampleTitle}
              </div>
              <p className="text-xs sm:text-sm text-[#64748B] max-w-sm">
                {t.authority.waterQuality.noSampleDesc}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Historical Screening Table */}
      <section className="rounded-2xl border border-[#DCEEE8] bg-white shadow-card overflow-hidden">
        <div className="p-4 border-b border-[#E2EFEA] flex items-center justify-between gap-2 flex-wrap">
          <h2 className="text-base font-bold text-[#183B36]">
            {t.authority.waterQuality.historyTitle}
          </h2>
          <span className="text-xs text-[#64748B]">{t.authority.waterQuality.notCertifiedLab}</span>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-[#E2EFEA] text-left text-xs sm:text-sm">
            <thead className="bg-[#F8FCFA] text-[#64748B] font-semibold">
              <tr>
                <th className="px-4 py-3">{t.authority.waterQuality.colLocationWard}</th>
                <th className="px-4 py-3">{t.authority.waterQuality.colPh}</th>
                <th className="px-4 py-3">{t.authority.waterQuality.colTurbidity}</th>
                <th className="px-4 py-3">{t.authority.waterQuality.colTds}</th>
                <th className="px-4 py-3">{t.authority.waterQuality.colPrediction}</th>
                <th className="px-4 py-3">{t.authority.waterQuality.colDate}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EDF6F2]">
              {records.map((rec) => (
                <tr key={rec.id} className="hover:bg-[#F8FCFA]">
                  <td className="px-4 py-3">
                    <div className="font-semibold text-[#183B36]">{rec.sample_location}</div>
                    <div className="text-xs text-[#64748B]">
                      {rec.ward_name} {rec.is_demo_data ? `• ${t.common.demo}` : ''}
                    </div>
                  </td>
                  <td className="px-4 py-3 font-mono">{rec.ph}</td>
                  <td className="px-4 py-3 font-mono">{rec.turbidity} NTU</td>
                  <td className="px-4 py-3 font-mono">{rec.tds} mg/L</td>
                  <td className="px-4 py-3">
                    <RiskBadge level={rec.predicted_classification} size="sm" />
                  </td>
                  <td className="px-4 py-3 text-xs text-[#64748B] whitespace-nowrap">
                    {new Date(rec.created_at).toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};

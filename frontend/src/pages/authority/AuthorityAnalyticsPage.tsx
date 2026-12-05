import React, { useEffect, useState } from 'react';
import { Activity, AlertTriangle, BrainCircuit, Info, Play, ShieldCheck } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { RiskBadge } from '../../components/RiskBadge';
import { useVoiceLanguage } from '../../context/VoiceLanguageContext';
import { useAuthorityScope } from '../../layouts/AuthorityLayout';
import { api, extractErrorMessage } from '../../services/api';
import { OutbreakPredictionResult, Ward } from '../../types';

interface AnalyticsPayload {
  observations: {
    id: string;
    ward_id: string;
    ward_name: string;
    observation_date: string;
    waterborne_cases: number;
    diarrhoea_cases: number;
    unsafe_water_reports: number;
    sanitation_complaints: number;
    rainfall_mm: number;
    avg_turbidity: number;
    is_demo_data: boolean;
  }[];
  predictions: {
    ward_id: string;
    ward_name: string;
    ward_code: string;
    risk_level: string;
    risk_score: number;
    confidence: number;
    contributing_factors: string[];
    recommended_actions: string[];
    is_demo_prediction: boolean;
    predicted_at: string;
  }[];
  feature_importance: Record<string, number>;
  model_metrics: {
    test_accuracy?: number;
    test_macro_f1?: number;
    cv_5fold_macro_f1_mean?: number;
  };
  disclaimer: string;
}

const FEATURE_LABELS_TE: Record<string, string> = {
  waterborne_cases: 'నీటి ద్వారా వచ్చే కేసులు',
  diarrhoea_cases: 'అతిసారం కేసులు',
  unsafe_water_reports: 'అసురక్షిత నీటి నివేదికలు',
  sanitation_complaints: 'పారిశుధ్య ఫిర్యాదులు',
  avg_turbidity: 'సగటు టర్బిడిటీ',
  avg_ph: 'సగటు pH',
  avg_tds: 'సగటు TDS',
  rainfall_mm: 'వర్షపాతం (mm)',
  avg_temp_c: 'సగటు ఉష్ణోగ్రత',
};

export const AuthorityAnalyticsPage: React.FC = () => {
  const { language, t } = useVoiceLanguage();
  const { selectedMunicipalityId } = useAuthorityScope();
  const [data, setData] = useState<AnalyticsPayload | null>(null);
  const [wards, setWards] = useState<Ward[]>([]);
  const [wardFilter, setWardFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Interactive Outbreak Risk Predictor State
  const [predWardId, setPredWardId] = useState('');
  const [wbCases, setWbCases] = useState(8);
  const [diarCases, setDiarCases] = useState(11);
  const [waterReports, setWaterReports] = useState(5);
  const [sanComplaints, setSanComplaints] = useState(7);
  const [turbidity, setTurbidity] = useState(6.2);
  const [ph, setPh] = useState(6.5);
  const [tds, setTds] = useState(620);
  const [rainfall, setRainfall] = useState(48);
  const [predicting, setPredicting] = useState(false);
  const [liveResult, setLiveResult] = useState<OutbreakPredictionResult | null>(null);

  const loadAnalytics = async (wId = wardFilter) => {
    setError(null);
    try {
      const params: Record<string, string> = {};
      if (selectedMunicipalityId) params.municipality_id = selectedMunicipalityId;
      if (wId) params.ward_id = wId;
      const res = await api.get<AnalyticsPayload>('/admin/analytics', { params });
      setData(res.data);
    } catch (err) {
      setError(extractErrorMessage(err, t.authority.analytics.loadError));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setWardFilter('');
    setPredWardId('');
    setLiveResult(null);
    const params: Record<string, string> = {};
    if (selectedMunicipalityId) params.municipality_id = selectedMunicipalityId;
    api
      .get<Ward[]>('/wards', { params })
      .then((res) => {
        const list = Array.isArray(res.data) ? res.data : [];
        setWards(list);
        if (list.length > 0) setPredWardId(list[0].id);
      })
      .catch(() => setWards([]));
  }, [selectedMunicipalityId]);

  useEffect(() => {
    loadAnalytics(wardFilter);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedMunicipalityId, wardFilter]);

  const handleRunPrediction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!predWardId) return;
    setPredicting(true);
    setError(null);
    try {
      const res = await api.post<OutbreakPredictionResult>('/ml/outbreak/predict', {
        ward_id: predWardId,
        waterborne_cases: Number(wbCases),
        diarrhoea_cases: Number(diarCases),
        unsafe_water_reports: Number(waterReports),
        sanitation_complaints: Number(sanComplaints),
        avg_turbidity: Number(turbidity),
        avg_ph: Number(ph),
        avg_tds: Number(tds),
        rainfall_mm: Number(rainfall),
        avg_temp_c: 30.5,
        save_prediction: true,
      });
      setLiveResult(res.data);
      await loadAnalytics(wardFilter);
    } catch (err) {
      setError(extractErrorMessage(err, t.authority.analytics.predictionFailed));
    } finally {
      setPredicting(false);
    }
  };

  const weeklyObservations = React.useMemo(() => {
    if (!data) return [];
    const weeks = new Map<string, {
      week: string;
      waterborne_cases: number;
      diarrhoea_cases: number;
      unsafe_water_reports: number;
    }>();

    data.observations.forEach((item) => {
      const date = new Date(`${item.observation_date}T00:00:00`);
      const day = (date.getDay() + 6) % 7;
      date.setDate(date.getDate() - day);
      const key = date.toISOString().slice(0, 10);
      const label = `Week of ${key}`;
      const current = weeks.get(key) || {
        week: label,
        waterborne_cases: 0,
        diarrhoea_cases: 0,
        unsafe_water_reports: 0,
      };
      current.waterborne_cases += item.waterborne_cases;
      current.diarrhoea_cases += item.diarrhoea_cases;
      current.unsafe_water_reports += item.unsafe_water_reports;
      weeks.set(key, current);
    });

    return Array.from(weeks.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([, value]) => value);
  }, [data]);

  const importanceData = data
    ? Object.entries(data.feature_importance).map(([feature, weight]) => ({
        feature:
          language === 'te'
            ? FEATURE_LABELS_TE[feature] || feature.replace(/_/g, ' ')
            : feature.replace(/_/g, ' '),
        weight: Math.round(weight * 1000) / 10,
      }))
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#183B36] flex items-center gap-2">
            <Activity className="h-6 w-6 text-[#0F766E] shrink-0" />
            <span>{t.authority.analytics.title}</span>
          </h1>
          <p className="text-sm text-[#64748B]">{t.authority.analytics.subtitle}</p>
        </div>

        <select
          aria-label={t.authority.analytics.filterWardAria}
          value={wardFilter}
          onChange={(e) => setWardFilter(e.target.value)}
          className="rounded-xl border border-[#CFE4DD] bg-white px-3.5 py-2 text-xs sm:text-sm font-medium"
        >
          <option value="">{t.authority.analytics.allWardsObs}</option>
          {wards.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
            </option>
          ))}
        </select>
      </div>

      {error && (
        <div className="rounded-xl border border-[#F5C6C6] bg-[#FDF0F0] p-4 text-sm text-[#B93838]">
          {error}
        </div>
      )}

      {loading || !data ? (
        <div className="h-72 rounded-2xl bg-white border border-[#DCEEE8] animate-pulse" />
      ) : (
        <>
          {/* Disclaimer Banner */}
          <div className="flex items-start gap-2.5 rounded-2xl border border-[#F7DCA8] bg-[#FEF7EA] p-4 text-xs sm:text-sm text-[#925B0E]">
            <Info className="h-4 w-4 shrink-0 mt-0.5" />
            <div>
              <strong>{t.authority.analytics.noticeStrong}</strong>{' '}
              {language === 'te' ? t.authority.analytics.disclaimerFallback : data.disclaimer}{' '}
              {data.model_metrics.test_accuracy !== undefined && (
                <span>
                  ({t.authority.analytics.modelAccuracyPrefix}{' '}
                  {(data.model_metrics.test_accuracy * 100).toFixed(1)}%,{' '}
                  {t.authority.analytics.macroF1Label}{' '}
                  {((data.model_metrics.cv_5fold_macro_f1_mean || 0) * 100).toFixed(1)}%)
                </span>
              )}
            </div>
          </div>

          {/* Charts */}
          <div className="grid lg:grid-cols-12 gap-5">
            <section className="lg:col-span-7 rounded-2xl border border-[#DCEEE8] bg-white p-5 shadow-card space-y-3">
              <h2 className="text-base font-bold text-[#183B36]">
                {t.authority.analytics.chartCasesTitle}
              </h2>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={weeklyObservations}
                    margin={{ top: 10, right: 10, left: -18, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2EFEA" />
                    <XAxis dataKey="week" tick={{ fontSize: 10, fill: '#64748B' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                    <Tooltip />
                    <Line
                      type="monotone"
                      dataKey="waterborne_cases"
                      name={t.authority.analytics.seriesWaterborne}
                      stroke="#DC5555"
                      strokeWidth={2}
                    />
                    <Line
                      type="monotone"
                      dataKey="diarrhoea_cases"
                      name={t.authority.analytics.seriesDiarrhoea}
                      stroke="#E9A23B"
                      strokeWidth={2}
                    />
                    <Line
                      type="monotone"
                      dataKey="unsafe_water_reports"
                      name={t.authority.analytics.seriesUnsafeWater}
                      stroke="#0F766E"
                      strokeWidth={2}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="lg:col-span-5 rounded-2xl border border-[#DCEEE8] bg-white p-5 shadow-card space-y-3">
              <h2 className="text-base font-bold text-[#183B36]">
                {t.authority.analytics.chartImportanceTitle}
              </h2>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={importanceData}
                    layout="vertical"
                    margin={{ top: 5, right: 16, left: 30, bottom: 5 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2EFEA" />
                    <XAxis type="number" tick={{ fontSize: 10, fill: '#64748B' }} />
                    <YAxis
                      dataKey="feature"
                      type="category"
                      width={125}
                      tick={{ fontSize: 10, fill: '#183B36' }}
                    />
                    <Tooltip />
                    <Bar
                      dataKey="weight"
                      name={t.authority.analytics.importanceLabel}
                      fill="#14B8A6"
                      radius={[0, 6, 6, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          </div>

          {/* Interactive ML Outbreak Risk Simulator */}
          <section className="rounded-2xl border border-[#BFE3D8] bg-white p-5 sm:p-6 shadow-card space-y-4">
            <div className="flex items-center gap-2">
              <BrainCircuit className="h-5 w-5 text-[#0F766E] shrink-0" />
              <h2 className="text-base sm:text-lg font-bold text-[#183B36]">
                {t.authority.analytics.simulatorTitle}
              </h2>
            </div>

            <form onSubmit={handleRunPrediction} className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div className="sm:col-span-2 lg:col-span-1">
                <label className="block text-xs font-semibold text-[#183B36] mb-1">
                  {t.authority.analytics.targetWard}
                </label>
                <select
                  value={predWardId}
                  onChange={(e) => setPredWardId(e.target.value)}
                  className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3 py-2 text-xs sm:text-sm"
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
                  {t.authority.analytics.waterborneCases}
                </label>
                <input
                  type="number"
                  min={0}
                  value={wbCases}
                  onChange={(e) => setWbCases(Number(e.target.value))}
                  className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#183B36] mb-1">
                  {t.authority.analytics.diarrhoeaCases}
                </label>
                <input
                  type="number"
                  min={0}
                  value={diarCases}
                  onChange={(e) => setDiarCases(Number(e.target.value))}
                  className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#183B36] mb-1">
                  {t.authority.analytics.unsafeWaterReports}
                </label>
                <input
                  type="number"
                  min={0}
                  value={waterReports}
                  onChange={(e) => setWaterReports(Number(e.target.value))}
                  className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#183B36] mb-1">
                  {t.authority.analytics.sanitationComplaints}
                </label>
                <input
                  type="number"
                  min={0}
                  value={sanComplaints}
                  onChange={(e) => setSanComplaints(Number(e.target.value))}
                  className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#183B36] mb-1">
                  {t.authority.analytics.avgTurbidity}
                </label>
                <input
                  type="number"
                  step="0.1"
                  min={0}
                  value={turbidity}
                  onChange={(e) => setTurbidity(Number(e.target.value))}
                  className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#183B36] mb-1">
                  {t.authority.analytics.avgPh}
                </label>
                <input
                  type="number"
                  step="0.1"
                  min={0}
                  max={14}
                  value={ph}
                  onChange={(e) => setPh(Number(e.target.value))}
                  className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#183B36] mb-1">
                  {t.authority.analytics.avgTds}
                </label>
                <input
                  type="number"
                  min={0}
                  value={tds}
                  onChange={(e) => setTds(Number(e.target.value))}
                  className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#183B36] mb-1">
                  {t.authority.analytics.rainfallMm}
                </label>
                <input
                  type="number"
                  step="0.1"
                  min={0}
                  value={rainfall}
                  onChange={(e) => setRainfall(Number(e.target.value))}
                  className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3 py-2 text-sm"
                />
              </div>

              <div className="flex items-end">
                <button
                  type="submit"
                  disabled={predicting || !predWardId}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F766E] py-2.5 px-4 text-xs sm:text-sm font-semibold text-white hover:bg-[#0D625B] disabled:opacity-60"
                >
                  <Play className="h-4 w-4 shrink-0" />
                  <span>
                    {predicting ? t.authority.analytics.predicting : t.authority.analytics.predictBtn}
                  </span>
                </button>
              </div>
            </form>

            {liveResult && (
              <div className="rounded-2xl border border-[#CFE4DD] bg-[#F8FCFA] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-[#183B36]">{liveResult.ward_name}</span>
                    <RiskBadge level={`${liveResult.risk_level} Risk`} />
                  </div>
                  <span className="text-xs font-semibold text-[#0F766E]">
                    {t.authority.analytics.riskScorePrefix} {liveResult.risk_score}/100 &bull;{' '}
                    {t.authority.analytics.confidenceLabel} {(liveResult.confidence * 100).toFixed(1)}%
                  </span>
                </div>
                <div className="grid sm:grid-cols-2 gap-3 text-xs">
                  <div className="space-y-1">
                    <div className="font-bold text-[#64748B]">
                      {t.authority.analytics.contributingFactors}
                    </div>
                    {liveResult.contributing_factors.map((f) => (
                      <div key={f} className="flex items-start gap-1.5">
                        <AlertTriangle className="h-3.5 w-3.5 text-[#E9A23B] shrink-0 mt-0.5" />
                        <span>{f}</span>
                      </div>
                    ))}
                  </div>
                  <div className="space-y-1">
                    <div className="font-bold text-[#0F766E]">
                      {t.authority.analytics.recommendedActions}
                    </div>
                    {liveResult.recommended_actions.map((a) => (
                      <div key={a} className="flex items-start gap-1.5">
                        <ShieldCheck className="h-3.5 w-3.5 text-[#36A477] shrink-0 mt-0.5" />
                        <span>{a}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* Ward AI Predictions Grid */}
          <section className="space-y-3">
            <h2 className="text-base font-bold text-[#183B36]">
              {t.authority.analytics.latestPredictionsHeading}
            </h2>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {data.predictions.map((p) => (
                <div
                  key={p.ward_id}
                  className="rounded-2xl border border-[#DCEEE8] bg-white p-4 shadow-card space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-[#183B36]">{p.ward_name}</span>
                    <RiskBadge level={`${p.risk_level} Risk`} size="sm" />
                  </div>
                  <div className="text-xs text-[#64748B]">
                    {t.authority.analytics.scoreWord}{' '}
                    <strong className="text-[#183B36]">{p.risk_score}/100</strong> &bull;{' '}
                    {t.authority.analytics.confidenceLabel} {(p.confidence * 100).toFixed(0)}%
                  </div>
                  <div className="text-xs text-[#476761] space-y-1">
                    {p.contributing_factors.slice(0, 2).map((f) => (
                      <div key={f}>&bull; {f}</div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
};

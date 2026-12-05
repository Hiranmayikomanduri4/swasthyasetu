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

export const AuthorityAnalyticsPage: React.FC = () => {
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
      if (wId) params.ward_id = wId;
      const res = await api.get<AnalyticsPayload>('/admin/analytics', { params });
      setData(res.data);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load outbreak analytics.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    api.get<Ward[]>('/wards').then((res) => {
      setWards(res.data);
      if (res.data.length > 0) setPredWardId(res.data[1]?.id || res.data[0].id);
    });
  }, []);

  useEffect(() => {
    loadAnalytics(wardFilter);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wardFilter]);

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
      setError(extractErrorMessage(err, 'Outbreak prediction failed.'));
    } finally {
      setPredicting(false);
    }
  };

  const importanceData = data
    ? Object.entries(data.feature_importance).map(([feature, weight]) => ({
        feature: feature.replace(/_/g, ' '),
        weight: Math.round(weight * 1000) / 10,
      }))
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#183B36] flex items-center gap-2">
            <Activity className="h-6 w-6 text-[#0F766E]" />
            <span>AI Outbreak Risk Analytics</span>
          </h1>
          <p className="text-sm text-[#64748B]">
            Historical epidemiological observations, sanitation indicators, and Scikit-learn risk predictions.
          </p>
        </div>

        <select
          aria-label="Filter analytics by ward"
          value={wardFilter}
          onChange={(e) => setWardFilter(e.target.value)}
          className="rounded-xl border border-[#CFE4DD] bg-white px-3.5 py-2 text-xs sm:text-sm font-medium"
        >
          <option value="">All Wards (Observations)</option>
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
              <strong>Demonstration ML Surveillance Notice:</strong> {data.disclaimer}{' '}
              {data.model_metrics.test_accuracy !== undefined && (
                <span>
                  (Model Validation Accuracy: {(data.model_metrics.test_accuracy * 100).toFixed(1)}%,
                  5-Fold Macro F1: {((data.model_metrics.cv_5fold_macro_f1_mean || 0) * 100).toFixed(1)}%)
                </span>
              )}
            </div>
          </div>

          {/* Charts */}
          <div className="grid lg:grid-cols-12 gap-5">
            <section className="lg:col-span-7 rounded-2xl border border-[#DCEEE8] bg-white p-5 shadow-card space-y-3">
              <h2 className="text-base font-bold text-[#183B36]">
                Disease Cases &amp; Environmental Indicators
              </h2>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={data.observations.slice(-24)} margin={{ top: 10, right: 10, left: -18, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2EFEA" />
                    <XAxis dataKey="observation_date" tick={{ fontSize: 10, fill: '#64748B' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                    <Tooltip />
                    <Line type="monotone" dataKey="waterborne_cases" name="Waterborne Cases" stroke="#DC5555" strokeWidth={2} />
                    <Line type="monotone" dataKey="diarrhoea_cases" name="Diarrhoea Cases" stroke="#E9A23B" strokeWidth={2} />
                    <Line type="monotone" dataKey="unsafe_water_reports" name="Unsafe Water Reports" stroke="#0F766E" strokeWidth={2} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="lg:col-span-5 rounded-2xl border border-[#DCEEE8] bg-white p-5 shadow-card space-y-3">
              <h2 className="text-base font-bold text-[#183B36]">
                ML Model Feature Importance (%)
              </h2>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={importanceData} layout="vertical" margin={{ top: 5, right: 16, left: 30, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2EFEA" />
                    <XAxis type="number" tick={{ fontSize: 10, fill: '#64748B' }} />
                    <YAxis dataKey="feature" type="category" width={115} tick={{ fontSize: 10, fill: '#183B36' }} />
                    <Tooltip />
                    <Bar dataKey="weight" name="Importance %" fill="#14B8A6" radius={[0, 6, 6, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          </div>

          {/* Interactive ML Outbreak Risk Simulator */}
          <section className="rounded-2xl border border-[#BFE3D8] bg-white p-5 sm:p-6 shadow-card space-y-4">
            <div className="flex items-center gap-2">
              <BrainCircuit className="h-5 w-5 text-[#0F766E]" />
              <h2 className="text-base sm:text-lg font-bold text-[#183B36]">
                Run AI Ward Outbreak Risk Prediction
              </h2>
            </div>

            <form onSubmit={handleRunPrediction} className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div className="sm:col-span-2 lg:col-span-1">
                <label className="block text-xs font-semibold text-[#183B36] mb-1">Target Ward</label>
                <select
                  value={predWardId}
                  onChange={(e) => setPredWardId(e.target.value)}
                  className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3 py-2 text-xs sm:text-sm"
                >
                  {wards.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#183B36] mb-1">Waterborne Cases</label>
                <input type="number" min={0} value={wbCases} onChange={(e) => setWbCases(Number(e.target.value))} className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#183B36] mb-1">Diarrhoea Cases</label>
                <input type="number" min={0} value={diarCases} onChange={(e) => setDiarCases(Number(e.target.value))} className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#183B36] mb-1">Unsafe Water Reports</label>
                <input type="number" min={0} value={waterReports} onChange={(e) => setWaterReports(Number(e.target.value))} className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#183B36] mb-1">Sanitation Complaints</label>
                <input type="number" min={0} value={sanComplaints} onChange={(e) => setSanComplaints(Number(e.target.value))} className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3 py-2 text-sm" />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#183B36] mb-1">Avg Turbidity (NTU)</label>
                <input type="number" step="0.1" min={0} value={turbidity} onChange={(e) => setTurbidity(Number(e.target.value))} className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#183B36] mb-1">Avg Water pH</label>
                <input type="number" step="0.1" min={0} max={14} value={ph} onChange={(e) => setPh(Number(e.target.value))} className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#183B36] mb-1">Avg TDS (mg/L)</label>
                <input type="number" min={0} value={tds} onChange={(e) => setTds(Number(e.target.value))} className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#183B36] mb-1">Rainfall (mm)</label>
                <input type="number" step="0.1" min={0} value={rainfall} onChange={(e) => setRainfall(Number(e.target.value))} className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3 py-2 text-sm" />
              </div>

              <div className="flex items-end">
                <button
                  type="submit"
                  disabled={predicting}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F766E] py-2.5 px-4 text-xs sm:text-sm font-semibold text-white hover:bg-[#0D625B] disabled:opacity-60"
                >
                  <Play className="h-4 w-4" />
                  <span>{predicting ? 'Predicting...' : 'Predict & Update Ward'}</span>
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
                    Risk Score: {liveResult.risk_score}/100 &bull; Confidence: {(liveResult.confidence * 100).toFixed(1)}%
                  </span>
                </div>
                <div className="grid sm:grid-cols-2 gap-3 text-xs">
                  <div className="space-y-1">
                    <div className="font-bold text-[#64748B]">Contributing Factors</div>
                    {liveResult.contributing_factors.map((f) => (
                      <div key={f} className="flex items-start gap-1.5">
                        <AlertTriangle className="h-3.5 w-3.5 text-[#E9A23B] shrink-0 mt-0.5" />
                        <span>{f}</span>
                      </div>
                    ))}
                  </div>
                  <div className="space-y-1">
                    <div className="font-bold text-[#0F766E]">Recommended Actions</div>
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
            <h2 className="text-base font-bold text-[#183B36]">Latest AI Risk Predictions by Ward</h2>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {data.predictions.map((p) => (
                <div key={p.ward_id} className="rounded-2xl border border-[#DCEEE8] bg-white p-4 shadow-card space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-[#183B36]">{p.ward_name}</span>
                    <RiskBadge level={`${p.risk_level} Risk`} size="sm" />
                  </div>
                  <div className="text-xs text-[#64748B]">
                    Score: <strong className="text-[#183B36]">{p.risk_score}/100</strong> &bull; Confidence:{' '}
                    {(p.confidence * 100).toFixed(0)}%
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

import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  Bell,
  CheckCircle2,
  ClipboardList,
  Info,
  MapPin,
  RefreshCw,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { RiskBadge, StatusBadge } from '../../components/RiskBadge';
import { useVoiceLanguage } from '../../context/VoiceLanguageContext';
import { translateActionType, translateCategory } from '../../i18n/translations';
import { useAuthorityScope } from '../../layouts/AuthorityLayout';
import { api, extractErrorMessage } from '../../services/api';
import { MunicipalitySummary, ReportItem, Ward } from '../../types';

interface OverviewPayload {
  active_municipality?: MunicipalitySummary | null;
  kpis: {
    total_wards: number;
    total_population: number;
    high_risk_wards: number;
    reports_this_week: number;
    pending_reports: number;
    reports_resolved: number;
    alerts_sent_today: number;
    unsafe_water_samples: number;
    total_reports: number;
  };
  risk_trend: {
    date: string;
    waterborne_cases: number;
    diarrhoea_cases: number;
    sanitation_complaints: number;
    avg_turbidity: number;
  }[];
  ward_comparison: {
    ward_id: string;
    code: string;
    name: string;
    risk_level: string;
    risk_score: number;
    open_reports: number;
    population: number;
  }[];
  priority_wards: Ward[];
  incoming_reports: ReportItem[];
  recent_activities: {
    id: string;
    actor_name: string;
    action_type: string;
    entity_type: string;
    details: Record<string, unknown>;
    created_at: string;
  }[];
  demo_notice: string;
}

export const AuthorityDashboardPage: React.FC = () => {
  const { language, t } = useVoiceLanguage();
  const { selectedMunicipalityId } = useAuthorityScope();
  const [data, setData] = useState<OverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadOverview = async () => {
    setError(null);
    try {
      const params: Record<string, string> = {};
      if (selectedMunicipalityId) params.municipality_id = selectedMunicipalityId;
      const res = await api.get<OverviewPayload>('/admin/overview', { params });
      setData(res.data);
    } catch (err) {
      setError(extractErrorMessage(err, t.authority.dashboard.loadError));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setLoading(true);
    loadOverview();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedMunicipalityId]);

  if (loading) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-24 rounded-2xl bg-white border border-[#DCEEE8]" />
          ))}
        </div>
        <div className="h-72 rounded-2xl bg-white border border-[#DCEEE8]" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-2xl border border-[#F5C6C6] bg-[#FDF0F0] p-6 text-center space-y-3">
        <p className="text-sm font-semibold text-[#B93838]">{error}</p>
        <button
          type="button"
          onClick={loadOverview}
          className="rounded-xl bg-[#0F766E] px-4 py-2 text-xs font-semibold text-white"
        >
          {t.common.retry}
        </button>
      </div>
    );
  }

  const kpiCards = [
    {
      label: t.authority.dashboard.kpiMonitoredWards,
      value: data.kpis.total_wards,
      icon: MapPin,
      tone: 'text-[#0F766E] bg-[#EAF7F3]',
    },
    {
      label: t.authority.dashboard.kpiTotalPopulation,
      value: data.kpis.total_population.toLocaleString(),
      icon: Activity,
      tone: 'text-[#0F766E] bg-[#EAF7F3]',
    },
    {
      label: t.authority.dashboard.kpiHighRiskWards,
      value: data.kpis.high_risk_wards,
      icon: AlertTriangle,
      tone: 'text-[#DC5555] bg-[#FDF0F0]',
    },
    {
      label: t.authority.dashboard.kpiPendingReports,
      value: data.kpis.pending_reports,
      icon: ClipboardList,
      tone: 'text-[#E9A23B] bg-[#FEF7EA]',
    },
    {
      label: t.authority.dashboard.kpiReportsResolved,
      value: data.kpis.reports_resolved,
      icon: CheckCircle2,
      tone: 'text-[#36A477] bg-[#E6F7F0]',
    },
    {
      label: t.authority.dashboard.kpiAlertsToday,
      value: data.kpis.alerts_sent_today,
      icon: Bell,
      tone: 'text-[#0F766E] bg-[#EAF7F3]',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#183B36]">
            {t.authority.dashboard.title}
          </h1>
          <p className="text-sm text-[#64748B]">{t.authority.dashboard.subtitle}</p>
        </div>

        <button
          type="button"
          onClick={() => {
            setLoading(true);
            loadOverview();
          }}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCEEE8] bg-white px-3.5 py-2 text-xs font-semibold text-[#0F766E] hover:bg-[#EAF7F3]"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          {t.authority.dashboard.refreshData}
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3.5">
        {kpiCards.map((kpi) => (
          <div
            key={kpi.label}
            className="rounded-2xl border border-[#DCEEE8] bg-white p-4 shadow-card flex items-center justify-between gap-3"
          >
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[#64748B] leading-snug">{kpi.label}</div>
              <div className="mt-1 text-2xl font-extrabold text-[#183B36]">{kpi.value}</div>
            </div>
            <div className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 ${kpi.tone}`}>
              <kpi.icon className="h-5 w-5" />
            </div>
          </div>
        ))}
      </div>

      {/* Charts Row */}
      <div className="grid lg:grid-cols-12 gap-5">
        {/* Outbreak Trend Chart */}
        <section className="lg:col-span-7 rounded-2xl border border-[#DCEEE8] bg-white p-5 shadow-card space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-[#183B36]">
                {t.authority.dashboard.trendTitle}
              </h2>
              <p className="text-xs text-[#64748B]">{t.authority.dashboard.trendSubtitle}</p>
            </div>
            <Activity className="h-5 w-5 text-[#0F766E]" />
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.risk_trend} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2EFEA" />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip />
                <Area
                  type="monotone"
                  dataKey="diarrhoea_cases"
                  name={t.authority.dashboard.seriesDiarrhoea}
                  stroke="#DC5555"
                  fill="#FDF0F0"
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="waterborne_cases"
                  name={t.authority.dashboard.seriesWaterborne}
                  stroke="#E9A23B"
                  fill="#FEF7EA"
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="sanitation_complaints"
                  name={t.authority.dashboard.seriesSanitation}
                  stroke="#0F766E"
                  fill="#EAF7F3"
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Ward-Wise Risk Comparison */}
        <section className="lg:col-span-5 rounded-2xl border border-[#DCEEE8] bg-white p-5 shadow-card space-y-3">
          <div>
            <h2 className="text-base font-bold text-[#183B36]">
              {t.authority.dashboard.wardCompTitle}
            </h2>
            <p className="text-xs text-[#64748B]">{t.authority.dashboard.wardCompSubtitle}</p>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.ward_comparison} margin={{ top: 10, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2EFEA" />
                <XAxis dataKey="code" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip />
                <Bar
                  dataKey="risk_score"
                  name={t.authority.dashboard.riskScoreLabel}
                  fill="#0F766E"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Priority Wards + Incoming Reports + Recent Activities */}
      <div className="grid lg:grid-cols-12 gap-5">
        {/* Priority Wards */}
        <section className="lg:col-span-4 rounded-2xl border border-[#DCEEE8] bg-white p-5 shadow-card space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-[#183B36]">
              {t.authority.dashboard.priorityWards}
            </h2>
            <Link to="/authority/wards" className="text-xs font-semibold text-[#0F766E] hover:underline">
              {t.authority.dashboard.wardMapLink}
            </Link>
          </div>
          <div className="space-y-2.5">
            {data.priority_wards.map((w) => (
              <div
                key={w.id}
                className="rounded-xl border border-[#E2EFEA] bg-[#F8FCFA] p-3 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-sm font-bold text-[#183B36] truncate">{w.name}</div>
                  <div className="text-xs text-[#64748B]">
                    {t.authority.dashboard.popPrefix} {w.population.toLocaleString()} &bull;{' '}
                    {t.authority.dashboard.scorePrefix} {w.current_risk_score}
                  </div>
                </div>
                <RiskBadge level={w.current_risk_level} size="sm" />
              </div>
            ))}
          </div>
        </section>

        {/* Incoming Reports */}
        <section className="lg:col-span-5 rounded-2xl border border-[#DCEEE8] bg-white p-5 shadow-card space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-[#183B36]">
              {t.authority.dashboard.incomingReports}
            </h2>
            <Link to="/authority/reports" className="text-xs font-semibold text-[#0F766E] hover:underline">
              {t.authority.dashboard.manageQueueLink}
            </Link>
          </div>
          <div className="space-y-2.5">
            {data.incoming_reports.length === 0 ? (
              <p className="text-xs text-[#64748B]">{t.authority.dashboard.noPendingReports}</p>
            ) : (
              data.incoming_reports.slice(0, 5).map((r) => (
                <div
                  key={r.id}
                  className="rounded-xl border border-[#E2EFEA] bg-[#F8FCFA] p-3 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-bold text-[#0F766E]">
                      {r.report_code}
                    </span>
                    <StatusBadge status={r.status} />
                  </div>
                  <div className="text-xs sm:text-sm font-semibold text-[#183B36] truncate">
                    {r.title}
                  </div>
                  <div className="text-[11px] text-[#64748B] truncate">
                    {r.ward_name} &bull; {translateCategory(r.category, t)}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Recent Activities */}
        <section className="lg:col-span-3 rounded-2xl border border-[#DCEEE8] bg-white p-5 shadow-card space-y-3">
          <h2 className="text-base font-bold text-[#183B36]">
            {t.authority.dashboard.recentActivities}
          </h2>
          <div className="space-y-2.5">
            {data.recent_activities.slice(0, 6).map((act) => (
              <div key={act.id} className="border-l-2 border-[#14B8A6] pl-3 py-0.5 space-y-0.5">
                <div className="text-xs font-bold text-[#183B36]">
                  {translateActionType(act.action_type, t)}
                </div>
                <div className="text-[11px] text-[#64748B]">{act.actor_name}</div>
                <div className="text-[10px] text-[#64748B]">
                  {new Date(act.created_at).toLocaleString()}
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      <div className="flex items-start gap-2 rounded-2xl border border-[#DCEEE8] bg-[#EAF7F3]/70 p-3.5 text-xs text-[#0F766E]">
        <Info className="h-4 w-4 shrink-0 mt-0.5" />
        <span>{language === 'te' ? t.authority.dashboard.demoNotice : data.demo_notice}</span>
      </div>
    </div>
  );
};

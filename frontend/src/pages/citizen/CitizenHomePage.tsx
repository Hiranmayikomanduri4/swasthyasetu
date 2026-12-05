import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Bell,
  ClipboardList,
  Clock,
  Droplets,
  Info,
  MapPin,
  PlusCircle,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { RiskBadge } from '../../components/RiskBadge';
import { api, extractErrorMessage } from '../../services/api';
import { CitizenHomeData } from '../../types';

export const CitizenHomePage: React.FC = () => {
  const [data, setData] = useState<CitizenHomeData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadHome = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get<CitizenHomeData>('/citizen/home');
      setData(res.data);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load home dashboard.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadHome();
  }, []);

  if (loading) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="h-28 rounded-2xl bg-white border border-[#DCEEE8]" />
        <div className="h-40 rounded-2xl bg-white border border-[#DCEEE8]" />
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 rounded-2xl bg-white border border-[#DCEEE8]" />
          ))}
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-2xl border border-[#F5C6C6] bg-[#FDF0F0] p-6 text-center space-y-3">
        <p className="text-sm font-semibold text-[#B93838]">{error || 'Dashboard unavailable'}</p>
        <button
          type="button"
          onClick={loadHome}
          className="inline-flex items-center gap-2 rounded-xl bg-[#0F766E] px-4 py-2 text-xs font-semibold text-white"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Retry
        </button>
      </div>
    );
  }

  const riskLevel = data.risk_banner.risk_level;
  const bannerStyle =
    riskLevel === 'High'
      ? 'border-[#F5C6C6] bg-gradient-to-br from-[#FDF0F0] to-white'
      : riskLevel === 'Medium'
      ? 'border-[#F7DCA8] bg-gradient-to-br from-[#FEF7EA] to-white'
      : 'border-[#B7E8D4] bg-gradient-to-br from-[#E6F7F0] to-white';

  const updatedDate = new Date(data.risk_banner.last_updated).toLocaleString();

  return (
    <div className="space-y-5">
      {/* Welcome & Ward Header */}
      <section className="rounded-2xl border border-[#D8ECE5] bg-white p-4 sm:p-5 shadow-card flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="min-w-0">
          <div className="text-xs font-semibold uppercase tracking-wider text-[#0F766E]">
            SwasthyaSetu Community Health
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#183B36] mt-0.5 truncate">
            Welcome, {data.citizen_name}
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs sm:text-sm text-[#64748B]">
            <span className="inline-flex items-center gap-1 font-medium text-[#183B36]">
              <MapPin className="h-4 w-4 text-[#0F766E]" />
              {data.ward ? data.ward.name : 'Ward not set'}
            </span>
            {data.ward && (
              <span>
                &bull; {data.ward.district}, {data.ward.state}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="rounded-xl bg-[#EAF7F3] px-3 py-2 text-center">
            <div className="text-xs text-[#64748B] font-medium">My Reports</div>
            <div className="text-base font-bold text-[#0F766E]">
              {data.report_summary.total}{' '}
              <span className="text-xs font-medium text-[#64748B]">
                ({data.report_summary.pending} open)
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={loadHome}
            title="Refresh dashboard"
            className="rounded-xl border border-[#DCEEE8] bg-[#F8FCFA] p-2.5 text-[#0F766E] hover:bg-[#EAF7F3]"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>
      </section>

      {/* Prominent Ward Outbreak Risk Banner */}
      <section className={`rounded-2xl border-2 p-5 shadow-soft ${bannerStyle}`}>
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
                Current Ward Outbreak Risk
              </span>
              <RiskBadge level={`${riskLevel} Risk`} />
              {data.risk_banner.is_demo_prediction && (
                <span className="rounded-full bg-white/90 border border-[#D4EAE3] px-2 py-0.5 text-[10px] font-semibold text-[#64748B]">
                  Demo AI Baseline
                </span>
              )}
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-[#183B36]">
              {data.ward?.name || 'Your Ward'} — Risk Score {data.risk_banner.risk_score}/100
            </h2>
            <p className="text-sm text-[#476761] leading-relaxed">{data.risk_banner.summary}</p>
          </div>
          <div className="shrink-0 flex items-center gap-1.5 text-xs text-[#64748B] bg-white/80 rounded-xl px-3 py-1.5 border border-[#E2EFEA]">
            <Clock className="h-3.5 w-3.5 text-[#0F766E]" />
            <span>Updated: {updatedDate}</span>
          </div>
        </div>

        {data.risk_banner.contributing_factors?.length > 0 && (
          <div className="mt-3 pt-3 border-t border-black/5 flex flex-wrap gap-2">
            {data.risk_banner.contributing_factors.slice(0, 3).map((f) => (
              <span
                key={f}
                className="inline-flex items-center gap-1 rounded-lg bg-white/90 border border-[#DCEEE8] px-2.5 py-1 text-xs text-[#183B36]"
              >
                <AlertTriangle className="h-3 w-3 text-[#E9A23B] shrink-0" />
                <span>{f}</span>
              </span>
            ))}
          </div>
        )}
      </section>

      {/* Four Quick Action Cards */}
      <section aria-label="Quick Actions">
        <h2 className="text-sm font-bold uppercase tracking-wider text-[#64748B] mb-3">
          Quick Actions
        </h2>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <Link
            to="/citizen/report"
            className="group rounded-2xl border border-[#BFE3D8] bg-white p-4 shadow-card hover:border-[#0F766E] hover:shadow-soft transition-all flex flex-col justify-between"
          >
            <div className="h-11 w-11 rounded-xl bg-[#0F766E] text-white flex items-center justify-center mb-3 group-hover:scale-105 transition-transform">
              <PlusCircle className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm sm:text-base font-bold text-[#183B36]">Report an Issue</div>
              <p className="text-xs text-[#64748B] mt-0.5">
                Snap photo &amp; pin unsafe water or sanitation hazards
              </p>
            </div>
          </Link>

          <Link
            to="/citizen/feed"
            className="group rounded-2xl border border-[#DCEEE8] bg-white p-4 shadow-card hover:border-[#0F766E] hover:shadow-soft transition-all flex flex-col justify-between"
          >
            <div className="h-11 w-11 rounded-xl bg-[#EAF7F3] text-[#0F766E] flex items-center justify-center mb-3 group-hover:scale-105 transition-transform">
              <MapPin className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm sm:text-base font-bold text-[#183B36]">Community Feed</div>
              <p className="text-xs text-[#64748B] mt-0.5">
                Explore nearby issues on the interactive ward map
              </p>
            </div>
          </Link>

          <Link
            to="/citizen/my-reports"
            className="group rounded-2xl border border-[#DCEEE8] bg-white p-4 shadow-card hover:border-[#0F766E] hover:shadow-soft transition-all flex flex-col justify-between"
          >
            <div className="h-11 w-11 rounded-xl bg-[#EAF7F3] text-[#0F766E] flex items-center justify-center mb-3 group-hover:scale-105 transition-transform">
              <ClipboardList className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm sm:text-base font-bold text-[#183B36]">My Reports</div>
              <p className="text-xs text-[#64748B] mt-0.5">
                Track 4-stage resolution &amp; official remarks
              </p>
            </div>
          </Link>

          <Link
            to="/citizen/alerts"
            className="group relative rounded-2xl border border-[#DCEEE8] bg-white p-4 shadow-card hover:border-[#0F766E] hover:shadow-soft transition-all flex flex-col justify-between"
          >
            {data.unread_alert_count > 0 && (
              <span className="absolute top-3 right-3 rounded-full bg-[#DC5555] px-2 py-0.5 text-[11px] font-bold text-white">
                {data.unread_alert_count} new
              </span>
            )}
            <div className="h-11 w-11 rounded-xl bg-[#EAF7F3] text-[#0F766E] flex items-center justify-center mb-3 group-hover:scale-105 transition-transform">
              <Bell className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm sm:text-base font-bold text-[#183B36]">Health Alerts</div>
              <p className="text-xs text-[#64748B] mt-0.5">
                Read verified advisories &amp; medical camp updates
              </p>
            </div>
          </Link>
        </div>
      </section>

      {/* Latest Health Advisory + Important Guidance */}
      <div className="grid lg:grid-cols-12 gap-5">
        <section className="lg:col-span-7 rounded-2xl border border-[#DCEEE8] bg-white p-5 shadow-card space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-[#183B36] flex items-center gap-2">
              <Bell className="h-4 w-4 text-[#0F766E]" />
              Latest Health Advisory
            </h2>
            <Link to="/citizen/alerts" className="text-xs font-semibold text-[#0F766E] hover:underline">
              View All Alerts &rarr;
            </Link>
          </div>

          {data.latest_alert ? (
            <div className="rounded-xl border border-[#DCEEE8] bg-[#F8FCFA] p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <RiskBadge level={data.latest_alert.severity} />
                <span className="text-xs text-[#64748B]">
                  {new Date(data.latest_alert.published_at).toLocaleString()}
                </span>
              </div>
              <h3 className="text-sm sm:text-base font-bold text-[#183B36]">
                {data.latest_alert.title}
              </h3>
              <p className="text-xs sm:text-sm text-[#476761] leading-relaxed">
                {data.latest_alert.description}
              </p>
              {data.latest_alert.recommended_actions.length > 0 && (
                <ul className="space-y-1 pt-1">
                  {data.latest_alert.recommended_actions.map((act) => (
                    <li key={act} className="flex items-start gap-2 text-xs text-[#183B36]">
                      <ShieldCheck className="h-3.5 w-3.5 text-[#36A477] mt-0.5 shrink-0" />
                      <span>{act}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : (
            <div className="rounded-xl bg-[#F8FCFA] p-4 text-sm text-[#64748B]">
              No active advisories for your ward right now.
            </div>
          )}
        </section>

        <section className="lg:col-span-5 rounded-2xl border border-[#DCEEE8] bg-white p-5 shadow-card space-y-3">
          <h2 className="text-base font-bold text-[#183B36] flex items-center gap-2">
            <Droplets className="h-4 w-4 text-[#0F766E]" />
            Essential Health &amp; Sanitation Tips
          </h2>
          <div className="space-y-2.5">
            {data.health_tips.map((tip) => (
              <div key={tip.title} className="rounded-xl border border-[#E2EFEA] bg-[#F8FCFA] p-3">
                <div className="text-xs font-bold text-[#0F766E]">{tip.title}</div>
                <p className="mt-0.5 text-xs text-[#476761] leading-relaxed">{tip.detail}</p>
              </div>
            ))}
          </div>
          <div className="flex items-start gap-2 rounded-xl bg-[#EAF7F3] p-3 text-[11px] text-[#0F766E]">
            <Info className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{data.demo_notice}</span>
          </div>
        </section>
      </div>
    </div>
  );
};

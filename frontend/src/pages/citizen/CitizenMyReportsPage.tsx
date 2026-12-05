import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Calendar, ClipboardList, MapPin, MessageSquare, PlusCircle, RefreshCw } from 'lucide-react';
import { ReportProgressTracker } from '../../components/ReportProgressTracker';
import { RiskBadge, StatusBadge } from '../../components/RiskBadge';
import { useVoiceLanguage } from '../../context/VoiceLanguageContext';
import { translateCategory, translateStatus } from '../../i18n/translations';
import { api, extractErrorMessage } from '../../services/api';
import { isSupabaseRealtimeConfigured, supabaseClient } from '../../services/supabase';
import { PaginatedReports, ReportItem } from '../../types';

export const CitizenMyReportsPage: React.FC = () => {
  const { t } = useVoiceLanguage();
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [stats, setStats] = useState({ total: 0, pending: 0, resolved: 0 });
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadReports = async () => {
    setError(null);
    try {
      const params: Record<string, string> = {};
      if (statusFilter) params.status = statusFilter;
      const res = await api.get<PaginatedReports>('/citizen/reports', { params });
      setReports(res.data.items);
      if (res.data.stats) {
        setStats(res.data.stats);
      }
    } catch (err) {
      setError(extractErrorMessage(err, t.citizen.myReports.loadError));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReports();
    const interval = setInterval(loadReports, 20000);

    let channel: ReturnType<NonNullable<typeof supabaseClient>['channel']> | null = null;
    if (isSupabaseRealtimeConfigured && supabaseClient) {
      channel = supabaseClient
        .channel('citizen-my-reports-live')
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'reports' }, () => {
          loadReports();
        })
        .subscribe();
    }

    return () => {
      clearInterval(interval);
      if (channel && supabaseClient) {
        supabaseClient.removeChannel(channel);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#183B36]">
            {t.citizen.myReports.title}
          </h1>
          <p className="text-sm text-[#64748B]">{t.citizen.myReports.subtitle}</p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              loadReports();
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCEEE8] bg-white px-3 py-2 text-xs font-semibold text-[#0F766E] hover:bg-[#EAF7F3]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            {t.common.refresh}
          </button>
          <Link
            to="/citizen/report"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F766E] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0D625B]"
          >
            <PlusCircle className="h-3.5 w-3.5" />
            {t.citizen.myReports.newReport}
          </Link>
        </div>
      </div>

      {/* Statistics Cards */}
      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-2xl border border-[#DCEEE8] bg-white p-4 shadow-card">
          <div className="text-xs font-semibold text-[#64748B]">
            {t.citizen.myReports.totalReports}
          </div>
          <div className="mt-1 text-2xl font-extrabold text-[#183B36]">{stats.total}</div>
        </div>
        <div className="rounded-2xl border border-[#F7DCA8] bg-[#FEF7EA]/70 p-4 shadow-card">
          <div className="text-xs font-semibold text-[#B57214]">{t.citizen.myReports.pending}</div>
          <div className="mt-1 text-2xl font-extrabold text-[#B57214]">{stats.pending}</div>
        </div>
        <div className="rounded-2xl border border-[#B7E8D4] bg-[#E6F7F0]/70 p-4 shadow-card">
          <div className="text-xs font-semibold text-[#1D7A54]">{t.citizen.myReports.resolved}</div>
          <div className="mt-1 text-2xl font-extrabold text-[#1D7A54]">{stats.resolved}</div>
        </div>
      </div>

      {/* Status Filter */}
      <div className="flex flex-wrap items-center gap-2">
        {['', 'Reported', 'Verified by Official', 'Action Scheduled', 'Resolved', 'Rejected'].map(
          (st) => (
            <button
              key={st || 'ALL'}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                statusFilter === st
                  ? 'bg-[#0F766E] text-white'
                  : 'border border-[#DCEEE8] bg-white text-[#64748B] hover:border-[#14B8A6]'
              }`}
            >
              {st ? translateStatus(st, t) : t.common.all}
            </button>
          )
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-[#F5C6C6] bg-[#FDF0F0] p-4 text-sm text-[#B93838]">
          {error}
        </div>
      )}

      {/* Personal Report Cards */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2].map((i) => (
            <div key={i} className="h-44 rounded-2xl bg-white border border-[#DCEEE8] animate-pulse" />
          ))}
        </div>
      ) : reports.length === 0 ? (
        <div className="rounded-2xl border border-[#DCEEE8] bg-white p-8 text-center space-y-3">
          <ClipboardList className="h-10 w-10 text-[#94C9BE] mx-auto" />
          <div className="text-base font-bold text-[#183B36]">{t.citizen.myReports.emptyTitle}</div>
          <p className="text-sm text-[#64748B]">{t.citizen.myReports.emptyDesc}</p>
          <Link
            to="/citizen/report"
            className="inline-flex items-center gap-2 rounded-xl bg-[#0F766E] px-4 py-2.5 text-xs font-semibold text-white"
          >
            <PlusCircle className="h-4 w-4" />
            {t.citizen.myReports.reportIssueBtn}
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {reports.map((report) => (
            <article
              key={report.id}
              className="rounded-2xl border border-[#DCEEE8] bg-white p-4 sm:p-5 shadow-card space-y-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-[#0F766E] bg-[#EAF7F3] px-2.5 py-0.5 rounded-lg">
                      {report.report_code}
                    </span>
                    <span className="text-xs font-semibold text-[#183B36]">
                      {translateCategory(report.category, t)}
                    </span>
                    <RiskBadge level={report.severity} size="sm" />
                    {report.is_demo_data && (
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-[#64748B]">
                        {t.common.demoRecord}
                      </span>
                    )}
                  </div>
                  <h2 className="text-base sm:text-lg font-bold text-[#183B36]">{report.title}</h2>
                </div>

                <StatusBadge status={report.status} />
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs text-[#64748B]">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5 text-[#0F766E]" />
                  {report.location_text} &bull; {report.ward_name}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5" />
                  {t.citizen.myReports.submittedPrefix} {new Date(report.created_at).toLocaleString()}
                </span>
              </div>

              {report.images.length > 0 && (
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {report.images.map((img) => (
                    <img
                      key={img.id}
                      src={img.public_url}
                      alt={img.file_name}
                      className="h-24 w-32 rounded-xl object-cover border border-[#DCEEE8] shrink-0"
                    />
                  ))}
                </div>
              )}

              {/* 4-Stage Progress Tracker */}
              <div className="rounded-xl bg-[#F8FCFA] border border-[#E5F2ED] p-3">
                <ReportProgressTracker
                  status={report.status}
                  rejectionReason={report.rejection_reason}
                />
              </div>

              {/* Official Remarks */}
              {report.remarks.length > 0 && (
                <div className="rounded-xl border border-[#DCEEE8] bg-[#EAF7F3]/50 p-3 space-y-2">
                  <div className="text-xs font-bold text-[#0F766E] flex items-center gap-1.5">
                    <MessageSquare className="h-3.5 w-3.5" />
                    {t.citizen.myReports.officialRemarks}
                  </div>
                  {report.remarks.map((rem) => (
                    <div key={rem.id} className="text-xs text-[#183B36]">
                      <span className="font-semibold">{rem.official_name}:</span> {rem.remark}
                    </div>
                  ))}
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
};

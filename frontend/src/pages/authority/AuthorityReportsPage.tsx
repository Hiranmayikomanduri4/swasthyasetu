import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Eye,
  MapPin,
  MessageSquarePlus,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { RiskBadge, StatusBadge } from '../../components/RiskBadge';
import { VoiceInputButton } from '../../components/VoiceInputButton';
import { useVoiceLanguage } from '../../context/VoiceLanguageContext';
import { translateCategory, translateStatus } from '../../i18n/translations';
import { useAuthorityScope } from '../../layouts/AuthorityLayout';
import { api, extractErrorMessage } from '../../services/api';
import { PaginatedReports, ReportItem, Ward } from '../../types';

export const AuthorityReportsPage: React.FC = () => {
  const { t } = useVoiceLanguage();
  const { selectedMunicipalityId } = useAuthorityScope();
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [wards, setWards] = useState<Ward[]>([]);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');
  const [wardFilter, setWardFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [severityFilter, setSeverityFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selected, setSelected] = useState<ReportItem | null>(null);
  const [actionNotes, setActionNotes] = useState('');
  const [rejectionReason, setRejectionReason] = useState('');
  const [rejectingMode, setRejectingMode] = useState(false);
  const [newRemark, setNewRemark] = useState('');
  const [updating, setUpdating] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const loadReports = async () => {
    setError(null);
    try {
      const params: Record<string, string | number> = { page: 1, page_size: 50 };
      if (selectedMunicipalityId) params.municipality_id = selectedMunicipalityId;
      if (search.trim()) params.q = search.trim();
      if (wardFilter) params.ward_id = wardFilter;
      if (categoryFilter) params.category = categoryFilter;
      if (severityFilter) params.severity = severityFilter;
      if (statusFilter) params.status = statusFilter;

      const res = await api.get<PaginatedReports>('/admin/reports', { params });
      setReports(res.data.items);
      setTotal(res.data.total);
      if (selected) {
        const updated = res.data.items.find((r) => r.id === selected.id);
        if (updated) setSelected(updated);
      }
    } catch (err) {
      setError(extractErrorMessage(err, t.authority.reports.loadError));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setWardFilter('');
    const params: Record<string, string> = {};
    if (selectedMunicipalityId) params.municipality_id = selectedMunicipalityId;
    api
      .get<Ward[]>('/wards', { params })
      .then((res) => setWards(Array.isArray(res.data) ? res.data : []))
      .catch(() => setWards([]));
  }, [selectedMunicipalityId]);

  useEffect(() => {
    loadReports();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedMunicipalityId, wardFilter, categoryFilter, severityFilter, statusFilter]);

  const handleExportCsv = async () => {
    try {
      const params: Record<string, string> = {};
      if (selectedMunicipalityId) params.municipality_id = selectedMunicipalityId;
      if (search.trim()) params.q = search.trim();
      if (wardFilter) params.ward_id = wardFilter;
      if (categoryFilter) params.category = categoryFilter;
      if (severityFilter) params.severity = severityFilter;
      if (statusFilter) params.status = statusFilter;

      const res = await api.get('/admin/reports/export', { params, responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'text/csv' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = 'swasthyasetu_reports.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setError(extractErrorMessage(err, t.authority.reports.csvError));
    }
  };

  const changeStatus = async (nextStatus: ReportItem['status']) => {
    if (!selected) return;
    if (nextStatus === 'Rejected' && !rejectionReason.trim()) {
      setRejectingMode(true);
      return;
    }
    setUpdating(true);
    setError(null);
    try {
      const res = await api.patch<ReportItem>(`/admin/reports/${selected.id}/status`, {
        status: nextStatus,
        notes: actionNotes.trim() || undefined,
        rejection_reason: nextStatus === 'Rejected' ? rejectionReason.trim() : undefined,
      });
      setSelected(res.data);
      setActionNotes('');
      setRejectionReason('');
      setRejectingMode(false);
      setToast(
        `${t.authority.reports.toastStatusUpdatedPrefix} ${res.data.report_code} ${t.authority.reports.toastStatusUpdatedMid} "${translateStatus(nextStatus, t)}".`
      );
      await loadReports();
    } catch (err) {
      setError(extractErrorMessage(err, t.authority.reports.statusUpdateError));
    } finally {
      setUpdating(false);
    }
  };

  const submitRemark = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !newRemark.trim()) return;
    setUpdating(true);
    try {
      await api.post(`/admin/reports/${selected.id}/remarks`, { remark: newRemark.trim() });
      setNewRemark('');
      setToast(t.authority.reports.toastRemarkAdded);
      await loadReports();
    } catch (err) {
      setError(extractErrorMessage(err, t.authority.reports.remarkError));
    } finally {
      setUpdating(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#183B36]">
            {t.authority.reports.titlePrefix} ({total})
          </h1>
          <p className="text-sm text-[#64748B]">{t.authority.reports.subtitle}</p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#BFE3D8] bg-[#EAF7F3] px-3.5 py-2 text-xs font-semibold text-[#0F766E] hover:bg-[#D5EFE7]"
          >
            <Download className="h-3.5 w-3.5" />
            {t.authority.reports.exportCsv}
          </button>
          <button
            type="button"
            onClick={loadReports}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCEEE8] bg-white px-3.5 py-2 text-xs font-semibold text-[#0F766E] hover:bg-[#EAF7F3]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            {t.common.refresh}
          </button>
        </div>
      </div>

      {toast && (
        <div className="rounded-xl border border-[#B7E8D4] bg-[#E6F7F0] px-4 py-2.5 text-xs sm:text-sm font-medium text-[#1D7A54] flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {toast}
          </span>
          <button type="button" onClick={() => setToast(null)} className="text-xs underline shrink-0">
            {t.common.dismiss}
          </button>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-[#F5C6C6] bg-[#FDF0F0] px-4 py-3 text-sm text-[#B93838]">
          {error}
        </div>
      )}

      {/* Search & Filters */}
      <div className="rounded-2xl border border-[#DCEEE8] bg-white p-4 shadow-card grid sm:grid-cols-2 lg:grid-cols-6 gap-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            loadReports();
          }}
          className="lg:col-span-2 relative flex items-start gap-2"
        >
          <div className="relative flex-1 min-w-0">
            <Search className="h-4 w-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.authority.reports.searchPlaceholder}
              aria-label={t.authority.reports.searchAria}
              className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] pl-9 pr-3 py-2 text-xs sm:text-sm focus:border-[#0F766E] focus:outline-none"
            />
          </div>
          <VoiceInputButton
            value={search}
            onChangeValue={setSearch}
            fieldLabel={t.authority.reports.searchVoiceLabel}
            showLangToggle
            size="sm"
          />
          <button
            type="submit"
            className="rounded-xl bg-[#0F766E] px-3 py-2 text-xs font-semibold text-white shrink-0"
          >
            {t.common.search}
          </button>
        </form>

        <select
          aria-label={t.common.allWards}
          value={wardFilter}
          onChange={(e) => setWardFilter(e.target.value)}
          className="rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3 py-2 text-xs sm:text-sm"
        >
          <option value="">{t.common.allWards}</option>
          {wards.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
            </option>
          ))}
        </select>

        <select
          aria-label={t.common.allCategories}
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3 py-2 text-xs sm:text-sm"
        >
          <option value="">{t.common.allCategories}</option>
          <option value="Unsafe Water">{t.common.categories['Unsafe Water']}</option>
          <option value="Garbage Pileup">{t.common.categories['Garbage Pileup']}</option>
          <option value="Open Drainage">{t.common.categories['Open Drainage']}</option>
          <option value="Other Hazard">{t.common.categories['Other Hazard']}</option>
        </select>

        <select
          aria-label={t.common.allSeverities}
          value={severityFilter}
          onChange={(e) => setSeverityFilter(e.target.value)}
          className="rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3 py-2 text-xs sm:text-sm"
        >
          <option value="">{t.common.allSeverities}</option>
          <option value="High">{t.common.riskLevels.High}</option>
          <option value="Medium">{t.common.riskLevels.Medium}</option>
          <option value="Low">{t.common.riskLevels.Low}</option>
        </select>

        <select
          aria-label={t.common.allStatuses}
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3 py-2 text-xs sm:text-sm"
        >
          <option value="">{t.common.allStatuses}</option>
          <option value="Reported">{t.common.statuses.Reported}</option>
          <option value="Verified by Official">{t.common.statuses['Verified by Official']}</option>
          <option value="Action Scheduled">{t.common.statuses['Action Scheduled']}</option>
          <option value="Resolved">{t.common.statuses.Resolved}</option>
          <option value="Rejected">{t.common.statuses.Rejected}</option>
        </select>
      </div>

      {/* Responsive Table / Card List */}
      <div className="rounded-2xl border border-[#DCEEE8] bg-white shadow-card overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-[#64748B]">
            {t.authority.reports.loadingQueue}
          </div>
        ) : reports.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#64748B]">
            {t.authority.reports.emptyQueue}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-[#E2EFEA] text-left text-xs sm:text-sm">
              <thead className="bg-[#F8FCFA] text-[#64748B] font-semibold">
                <tr>
                  <th className="px-4 py-3">{t.authority.reports.colReportId}</th>
                  <th className="px-4 py-3">{t.authority.reports.colIssueLocation}</th>
                  <th className="px-4 py-3">{t.authority.reports.colWard}</th>
                  <th className="px-4 py-3">{t.authority.reports.colSeverity}</th>
                  <th className="px-4 py-3">{t.authority.reports.colStatus}</th>
                  <th className="px-4 py-3 text-right">{t.authority.reports.colInspect}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDF6F2]">
                {reports.map((rep) => (
                  <tr key={rep.id} className="hover:bg-[#F8FCFA]">
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="font-mono text-xs font-bold text-[#0F766E]">
                        {rep.report_code}
                      </div>
                      <div className="text-[11px] text-[#64748B]">
                        {new Date(rep.created_at).toLocaleDateString()}
                      </div>
                    </td>
                    <td className="px-4 py-3 min-w-[200px] max-w-[300px]">
                      <div className="font-semibold text-[#183B36] truncate">{rep.title}</div>
                      <div className="text-xs text-[#64748B] truncate">
                        {translateCategory(rep.category, t)} &bull; {rep.location_text}
                      </div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-xs text-[#183B36]">
                      {rep.ward_name}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <RiskBadge level={rep.severity} size="sm" />
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <StatusBadge status={rep.status} />
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setSelected(rep);
                          setRejectingMode(false);
                        }}
                        className="inline-flex items-center gap-1 rounded-xl bg-[#EAF7F3] px-3 py-1.5 text-xs font-semibold text-[#0F766E] hover:bg-[#0F766E] hover:text-white transition-colors"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        {t.authority.reports.reviewBtn}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Report Review Modal */}
      {selected && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl border border-[#D4EAE3] bg-white p-5 sm:p-6 shadow-xl space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-bold text-[#0F766E] bg-[#EAF7F3] px-2.5 py-0.5 rounded-lg">
                    {selected.report_code}
                  </span>
                  <StatusBadge status={selected.status} />
                  <RiskBadge level={selected.severity} size="sm" />
                </div>
                <h2 className="mt-2 text-lg sm:text-xl font-bold text-[#183B36]">{selected.title}</h2>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                aria-label={t.authority.reports.closeModalAria}
                className="rounded-xl p-2 text-[#64748B] hover:bg-[#EAF7F3]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid sm:grid-cols-2 gap-3 rounded-2xl bg-[#F8FCFA] border border-[#E2EFEA] p-4 text-xs">
              <div>
                <span className="text-[#64748B]">{t.authority.reports.categoryLabel}</span>{' '}
                <strong className="text-[#183B36]">
                  {translateCategory(selected.category, t)}
                </strong>
              </div>
              <div>
                <span className="text-[#64748B]">{t.authority.reports.wardLabel}</span>{' '}
                <strong className="text-[#183B36]">{selected.ward_name}</strong>
              </div>
              <div>
                <span className="text-[#64748B]">{t.authority.reports.reporterLabel}</span>{' '}
                <strong className="text-[#183B36]">
                  {selected.citizen_name || t.common.resident}
                </strong>
              </div>
              <div>
                <span className="text-[#64748B]">{t.authority.reports.coordinatesLabel}</span>{' '}
                <strong className="font-mono text-[#0F766E]">
                  {selected.latitude.toFixed(5)}, {selected.longitude.toFixed(5)}
                </strong>
              </div>
              <div className="sm:col-span-2 flex items-start gap-1">
                <MapPin className="h-3.5 w-3.5 text-[#0F766E] mt-0.5 shrink-0" />
                <span>{selected.location_text}</span>
              </div>
              {selected.description && (
                <div className="sm:col-span-2 text-[#476761] pt-1 border-t border-[#E2EFEA]">
                  {selected.description}
                </div>
              )}
            </div>

            {selected.images.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-xs font-bold text-[#183B36]">
                  {t.authority.reports.uploadedPhoto}
                </div>
                <div className="flex flex-wrap gap-3">
                  {selected.images.map((img) => (
                    <a key={img.id} href={img.public_url} target="_blank" rel="noreferrer">
                      <img
                        src={img.public_url}
                        alt={img.file_name}
                        className="h-44 w-64 rounded-2xl object-cover border border-[#DCEEE8]"
                      />
                    </a>
                  ))}
                </div>
              </div>
            )}

            {/* Official Action Controls */}
            <div className="rounded-2xl border border-[#DCEEE8] bg-[#F8FCFA] p-4 space-y-3">
              <div className="text-xs font-bold uppercase tracking-wider text-[#0F766E]">
                {t.authority.reports.updateActionHeading}
              </div>
              <div className="flex items-start gap-2">
                <input
                  type="text"
                  value={actionNotes}
                  onChange={(e) => setActionNotes(e.target.value)}
                  placeholder={t.authority.reports.actionNotesPlaceholder}
                  aria-label={t.authority.reports.actionNotesAria}
                  className="flex-1 min-w-0 rounded-xl border border-[#CFE4DD] bg-white px-3.5 py-2 text-xs sm:text-sm focus:border-[#0F766E] focus:outline-none"
                />
                <VoiceInputButton
                  value={actionNotes}
                  onChangeValue={setActionNotes}
                  fieldLabel={t.authority.reports.actionNotesVoiceLabel}
                  size="sm"
                />
              </div>

              {rejectingMode && (
                <div className="space-y-2 rounded-xl border border-[#F5C6C6] bg-[#FDF0F0] p-3">
                  <label className="block text-xs font-bold text-[#B93838]">
                    {t.authority.reports.rejectionRequiredLabel}
                  </label>
                  <div className="flex items-start gap-2">
                    <input
                      type="text"
                      value={rejectionReason}
                      onChange={(e) => setRejectionReason(e.target.value)}
                      placeholder={t.authority.reports.rejectionPlaceholder}
                      aria-label={t.authority.reports.rejectionAria}
                      className="flex-1 min-w-0 rounded-lg border border-[#F5C6C6] bg-white px-3 py-2 text-xs"
                    />
                    <VoiceInputButton
                      value={rejectionReason}
                      onChangeValue={setRejectionReason}
                      fieldLabel={t.authority.reports.rejectionVoiceLabel}
                      size="sm"
                    />
                  </div>
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={updating}
                  onClick={() => changeStatus('Verified by Official')}
                  className="rounded-xl bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-50"
                >
                  {t.authority.reports.verifyBtn}
                </button>
                <button
                  type="button"
                  disabled={updating}
                  onClick={() => changeStatus('Action Scheduled')}
                  className="rounded-xl bg-[#E9A23B] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#D48D25] disabled:opacity-50"
                >
                  {t.authority.reports.scheduleBtn}
                </button>
                <button
                  type="button"
                  disabled={updating}
                  onClick={() => changeStatus('Resolved')}
                  className="rounded-xl bg-[#36A477] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#2B8A63] disabled:opacity-50"
                >
                  {t.authority.reports.resolveBtn}
                </button>
                <button
                  type="button"
                  disabled={updating}
                  onClick={() => changeStatus('Rejected')}
                  className="rounded-xl border border-[#F5C6C6] bg-[#FDF0F0] px-3.5 py-2 text-xs font-semibold text-[#B93838] hover:bg-[#FBE2E2] disabled:opacity-50"
                >
                  {t.authority.reports.rejectBtn}
                </button>
              </div>
            </div>

            {/* Official Remarks */}
            <form onSubmit={submitRemark} className="space-y-2">
              <label className="block text-xs font-bold text-[#183B36]">
                {t.authority.reports.addRemarkLabel}
              </label>
              <div className="flex items-start gap-2">
                <input
                  type="text"
                  value={newRemark}
                  onChange={(e) => setNewRemark(e.target.value)}
                  placeholder={t.authority.reports.remarkPlaceholder}
                  aria-label={t.authority.reports.remarkAria}
                  className="flex-1 min-w-0 rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3.5 py-2 text-xs sm:text-sm focus:border-[#0F766E] focus:bg-white focus:outline-none"
                />
                <VoiceInputButton
                  value={newRemark}
                  onChangeValue={setNewRemark}
                  fieldLabel={t.authority.reports.remarkVoiceLabel}
                  showLangToggle
                  size="sm"
                />
                <button
                  type="submit"
                  disabled={updating || !newRemark.trim()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F766E] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 shrink-0"
                >
                  <MessageSquarePlus className="h-4 w-4" />
                  {t.authority.reports.postBtn}
                </button>
              </div>
              {selected.remarks.length > 0 && (
                <div className="pt-2 space-y-1.5">
                  {selected.remarks.map((rm) => (
                    <div key={rm.id} className="rounded-xl bg-[#EAF7F3]/60 px-3 py-2 text-xs">
                      <strong>{rm.official_name}:</strong> {rm.remark}
                    </div>
                  ))}
                </div>
              )}
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

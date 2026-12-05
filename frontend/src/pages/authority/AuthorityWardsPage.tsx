import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  Edit3,
  MapPin,
  Plus,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { LeafletMap, MapMarkerItem } from '../../components/LeafletMap';
import { RiskBadge, StatusBadge } from '../../components/RiskBadge';
import { useAuth } from '../../context/AuthContext';
import { useVoiceLanguage } from '../../context/VoiceLanguageContext';
import { translateCategory, translateRiskLevel, translateStatus } from '../../i18n/translations';
import { useAuthorityScope } from '../../layouts/AuthorityLayout';
import { api, extractErrorMessage } from '../../services/api';
import { HealthAlert, PublicFeedItem, ReportItem, Ward } from '../../types';

interface WardSummaryItem {
  ward: Ward;
  total_reports: number;
  open_reports: number;
  resolved_reports: number;
  high_severity_reports: number;
  contributing_factors: string[];
  recommended_actions: string[];
}

interface WardDetailResponse {
  ward: Ward;
  recent_reports: ReportItem[];
  latest_prediction?: {
    risk_level: string;
    risk_score: number;
    confidence: number;
    contributing_factors: string[];
    recommended_actions: string[];
  } | null;
}

export const AuthorityWardsPage: React.FC = () => {
  const { user } = useAuth();
  const { t } = useVoiceLanguage();
  const {
    selectedMunicipalityId,
    activeMunicipality,
    municipalities,
    refreshMunicipalities,
  } = useAuthorityScope();

  const isAdmin = user?.role === 'ADMIN';

  const [wardSummaries, setWardSummaries] = useState<WardSummaryItem[]>([]);
  const [feedMarkers, setFeedMarkers] = useState<PublicFeedItem[]>([]);
  const [alertsInScope, setAlertsInScope] = useState<HealthAlert[]>([]);
  const [selectedWardId, setSelectedWardId] = useState<string>('');
  const [wardDetail, setWardDetail] = useState<WardDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Add/Edit Ward Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingWard, setEditingWard] = useState<Ward | null>(null);
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [formMuniId, setFormMuniId] = useState('');
  const [formName, setFormName] = useState('');
  const [formCode, setFormCode] = useState('');
  const [formNumber, setFormNumber] = useState('');
  const [formPopulation, setFormPopulation] = useState('5000');
  const [formLat, setFormLat] = useState('');
  const [formLng, setFormLng] = useState('');
  const [formVerified, setFormVerified] = useState(false);
  const [formActive, setFormActive] = useState(true);

  const loadWards = async () => {
    setLoading(true);
    setError(null);
    try {
      const params: Record<string, string | boolean> = {};
      if (selectedMunicipalityId) params.municipality_id = selectedMunicipalityId;

      const [wRes, fRes, aRes] = await Promise.all([
        api.get<WardSummaryItem[]>('/admin/wards', {
          params: { ...params, include_inactive: isAdmin },
        }),
        api.get<PublicFeedItem[]>('/citizen/feed', { params }),
        api.get<HealthAlert[]>('/admin/alerts', { params }),
      ]);
      const nextWards = Array.isArray(wRes.data) ? wRes.data : [];
      setWardSummaries(nextWards);
      setFeedMarkers(Array.isArray(fRes.data) ? fRes.data : []);
      setAlertsInScope(Array.isArray(aRes.data) ? aRes.data : []);

      if (nextWards.length > 0) {
        setSelectedWardId((prev) =>
          nextWards.some((x) => x.ward.id === prev) ? prev : nextWards[0].ward.id
        );
      } else {
        setSelectedWardId('');
        setWardDetail(null);
      }
    } catch (err) {
      setError(extractErrorMessage(err, t.authority.wards.loadError));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setSelectedWardId('');
    setWardDetail(null);
    loadWards();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedMunicipalityId]);

  useEffect(() => {
    if (!selectedWardId) {
      setWardDetail(null);
      return;
    }
    api
      .get<WardDetailResponse>(`/admin/wards/${selectedWardId}`)
      .then((res) => setWardDetail(res.data))
      .catch(() => setWardDetail(null));
  }, [selectedWardId]);

  const mapMarkers: MapMarkerItem[] = useMemo(() => {
    const wardCircles: MapMarkerItem[] = wardSummaries
      .filter((ws) => ws.ward.center_lat != null && ws.ward.center_lng != null)
      .map((ws) => ({
        id: `ward-${ws.ward.id}`,
        lat: ws.ward.center_lat as number,
        lng: ws.ward.center_lng as number,
        color:
          ws.ward.current_risk_level === 'High'
            ? 'red'
            : ws.ward.current_risk_level === 'Medium'
            ? 'amber'
            : 'green',
        title: ws.ward.name,
        subtitle: `${t.authority.wards.scoreLabel} ${ws.ward.current_risk_score}/100 • ${t.authority.wards.openIssuesPrefix} ${ws.open_reports}`,
        badge: translateRiskLevel(`${ws.ward.current_risk_level} Risk`, t),
        meta: ws.ward.municipality_name || undefined,
        radiusMeters: 420,
        onClick: () => setSelectedWardId(ws.ward.id),
      }));

    const reportPins: MapMarkerItem[] = feedMarkers.map((r) => ({
      id: `rep-${r.id}`,
      lat: r.latitude,
      lng: r.longitude,
      color:
        r.status === 'Resolved' || r.severity === 'Low'
          ? 'green'
          : r.severity === 'High'
          ? 'red'
          : 'amber',
      title: `${translateCategory(r.category, t)} (${r.report_code})`,
      subtitle: r.location_text,
      badge: translateStatus(r.status, t),
      meta: r.ward_name,
    }));

    return [...wardCircles, ...reportPins];
  }, [wardSummaries, feedMarkers, t]);

  const centerCoords: [number, number] | null = useMemo(() => {
    const selected = wardSummaries.find((w) => w.ward.id === selectedWardId);
    if (selected && selected.ward.center_lat != null && selected.ward.center_lng != null) {
      return [selected.ward.center_lat, selected.ward.center_lng];
    }
    const anyWardWithCoords = wardSummaries.find(
      (w) => w.ward.center_lat != null && w.ward.center_lng != null
    );
    if (
      anyWardWithCoords &&
      anyWardWithCoords.ward.center_lat != null &&
      anyWardWithCoords.ward.center_lng != null
    ) {
      return [anyWardWithCoords.ward.center_lat, anyWardWithCoords.ward.center_lng];
    }
    if (activeMunicipality?.center_lat != null && activeMunicipality?.center_lng != null) {
      return [activeMunicipality.center_lat, activeMunicipality.center_lng];
    }
    if (feedMarkers.length > 0) {
      return [feedMarkers[0].latitude, feedMarkers[0].longitude];
    }
    return null;
  }, [wardSummaries, selectedWardId, activeMunicipality, feedMarkers]);

  const openCreateWard = () => {
    setEditingWard(null);
    setModalError(null);
    setFormMuniId(selectedMunicipalityId || municipalities.find((m) => m.is_active)?.id || '');
    setFormName('');
    setFormCode('');
    setFormNumber('');
    setFormPopulation('5000');
    setFormLat('');
    setFormLng('');
    setFormVerified(false);
    setFormActive(true);
    setModalOpen(true);
  };

  const openEditWard = (w: Ward) => {
    setEditingWard(w);
    setModalError(null);
    setFormMuniId(w.municipality_id || '');
    setFormName(w.name);
    setFormCode(w.code);
    setFormNumber(w.ward_number != null ? String(w.ward_number) : '');
    setFormPopulation(String(w.population));
    setFormLat(w.center_lat != null ? String(w.center_lat) : '');
    setFormLng(w.center_lng != null ? String(w.center_lng) : '');
    setFormVerified(w.is_verified);
    setFormActive(w.is_active);
    setModalOpen(true);
  };

  const handleSaveWard = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setModalError(null);
    try {
      const latNum = formLat.trim() ? Number(formLat) : null;
      const lngNum = formLng.trim() ? Number(formLng) : null;
      const wardNum = formNumber.trim() ? Number(formNumber) : null;
      const popNum = Number(formPopulation) || 0;

      if (editingWard) {
        await api.put(`/wards/${editingWard.id}`, {
          name: formName.trim(),
          code: formCode.trim().toUpperCase(),
          ward_number: wardNum,
          population: popNum,
          center_lat: latNum,
          center_lng: lngNum,
          is_verified: formVerified,
          is_active: formActive,
        });
        setToast(t.authority.wards.wardUpdatedMsg);
      } else {
        await api.post('/wards', {
          municipality_id: formMuniId,
          name: formName.trim(),
          code: formCode.trim().toUpperCase(),
          ward_number: wardNum,
          population: popNum,
          center_lat: latNum,
          center_lng: lngNum,
          is_verified: formVerified,
          is_active: formActive,
        });
        setToast(t.authority.wards.wardCreatedMsg);
      }
      setModalOpen(false);
      await Promise.all([loadWards(), refreshMunicipalities()]);
    } catch (err) {
      setModalError(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#183B36]">{t.authority.wards.title}</h1>
          <p className="text-sm text-[#64748B]">{t.authority.wards.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={loadWards}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCEEE8] bg-white px-3.5 py-2 text-xs font-semibold text-[#0F766E] hover:bg-[#EAF7F3]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            {t.authority.wards.refreshMap}
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={openCreateWard}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F766E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0D625B] shadow-sm"
            >
              <Plus className="h-4 w-4" />
              {t.authority.wards.addWardBtn}
            </button>
          )}
        </div>
      </div>

      {toast && (
        <div className="rounded-xl border border-[#B7E8D4] bg-[#E6F7F0] px-4 py-2.5 text-xs sm:text-sm font-medium text-[#1D7A54] flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {toast}
          </span>
          <button type="button" onClick={() => setToast(null)} className="text-xs underline">
            {t.common.dismiss}
          </button>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-[#F5C6C6] bg-[#FDF0F0] p-4 text-sm text-[#B93838]">
          {error}
        </div>
      )}

      {/* Map + Ward Selector */}
      <div className="grid lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 rounded-2xl border border-[#DCEEE8] bg-white p-4 shadow-card space-y-3">
          {centerCoords ? (
            <LeafletMap center={centerCoords} zoom={13} markers={mapMarkers} heightClass="h-80 sm:h-[440px]" />
          ) : (
            <div className="h-72 sm:h-[440px] rounded-2xl border border-dashed border-[#CFE4DD] bg-[#F8FCFA] flex flex-col items-center justify-center p-6 text-center space-y-2">
              <MapPin className="h-8 w-8 text-[#0F766E]" />
              <div className="text-sm font-bold text-[#183B36]">{t.authority.wards.emptyMapTitle}</div>
              <p className="text-xs text-[#64748B] max-w-md">{t.authority.wards.emptyMapDesc}</p>
            </div>
          )}

          {alertsInScope.length > 0 && (
            <div className="rounded-xl border border-[#F7DCA8] bg-[#FEF7EA]/70 px-3.5 py-2.5 flex flex-wrap items-center gap-2 text-xs text-[#925B0E]">
              <Bell className="h-4 w-4 shrink-0" />
              <span className="font-bold">
                {t.authority.scope.municipalityAlertsCount} {alertsInScope.filter((a) => a.is_active).length}
              </span>
              <span className="truncate">&mdash; {alertsInScope[0].title}</span>
            </div>
          )}
        </div>

        <div className="lg:col-span-4 space-y-2.5 max-h-[480px] overflow-y-auto pr-1">
          {loading ? (
            <div className="h-40 rounded-2xl bg-white border border-[#DCEEE8] animate-pulse" />
          ) : wardSummaries.length === 0 ? (
            <div className="rounded-2xl border border-[#F7DCA8] bg-[#FEF7EA] p-5 text-xs sm:text-sm text-[#925B0E] space-y-1.5">
              <div className="font-bold">{t.authority.wards.emptyWardsTitle}</div>
              <p className="text-xs leading-relaxed">{t.authority.wards.emptyWardsDesc}</p>
            </div>
          ) : (
            wardSummaries.map((ws) => {
              const active = ws.ward.id === selectedWardId;
              return (
                <div
                  key={ws.ward.id}
                  onClick={() => setSelectedWardId(ws.ward.id)}
                  className={`cursor-pointer rounded-2xl border p-4 transition-all ${
                    active
                      ? 'border-[#0F766E] bg-[#EAF7F3]/70 ring-2 ring-[#14B8A6]/25'
                      : 'border-[#DCEEE8] bg-white hover:border-[#14B8A6]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-[#183B36] truncate">{ws.ward.name}</div>
                      <div className="text-[11px] text-[#64748B] truncate">
                        {ws.ward.code}
                        {ws.ward.municipality_name ? ` • ${ws.ward.municipality_name}` : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <RiskBadge level={ws.ward.current_risk_level} size="sm" />
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openEditWard(ws.ward);
                          }}
                          title={t.authority.wards.editWardBtn}
                          className="rounded-lg border border-[#DCEEE8] bg-white p-1.5 text-[#64748B] hover:text-[#0F766E]"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="mt-2 grid grid-cols-3 gap-2 text-xs text-[#64748B]">
                    <div>
                      {t.authority.wards.scoreLabel}{' '}
                      <strong className="text-[#183B36]">{ws.ward.current_risk_score}</strong>
                    </div>
                    <div>
                      {t.authority.wards.openLabel}{' '}
                      <strong className="text-[#183B36]">{ws.open_reports}</strong>
                    </div>
                    <div>
                      {t.authority.wards.resolvedLabel}{' '}
                      <strong className="text-[#36A477]">{ws.resolved_reports}</strong>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Selected Ward Details */}
      {wardDetail && (
        <section className="rounded-2xl border border-[#DCEEE8] bg-white p-5 shadow-card space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-[#183B36] flex items-center gap-2">
                <MapPin className="h-5 w-5 text-[#0F766E]" />
                {wardDetail.ward.name}
              </h2>
              <p className="text-xs text-[#64748B]">
                {t.authority.wards.populationPrefix} {wardDetail.ward.population.toLocaleString()}{' '}
                &bull; {wardDetail.ward.municipality_name || wardDetail.ward.district},{' '}
                {wardDetail.ward.state}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <RiskBadge level={`${wardDetail.ward.current_risk_level} Risk`} />
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => openEditWard(wardDetail.ward)}
                  className="inline-flex items-center gap-1 rounded-xl border border-[#DCEEE8] bg-[#F8FCFA] px-3 py-1.5 text-xs font-semibold text-[#0F766E] hover:bg-[#EAF7F3]"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  {t.authority.wards.editWardBtn}
                </button>
              )}
            </div>
          </div>

          {wardDetail.latest_prediction && (
            <div className="grid md:grid-cols-2 gap-4">
              <div className="rounded-xl bg-[#F8FCFA] border border-[#E2EFEA] p-4 space-y-2">
                <div className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
                  {t.authority.wards.keyRiskFactors}
                </div>
                {wardDetail.latest_prediction.contributing_factors.map((f) => (
                  <div key={f} className="flex items-start gap-2 text-xs text-[#183B36]">
                    <AlertTriangle className="h-3.5 w-3.5 text-[#E9A23B] shrink-0 mt-0.5" />
                    <span>{f}</span>
                  </div>
                ))}
              </div>
              <div className="rounded-xl bg-[#F8FCFA] border border-[#E2EFEA] p-4 space-y-2">
                <div className="text-xs font-bold uppercase tracking-wider text-[#0F766E]">
                  {t.authority.wards.recommendedActions}
                </div>
                {wardDetail.latest_prediction.recommended_actions.map((a) => (
                  <div key={a} className="flex items-start gap-2 text-xs text-[#183B36]">
                    <ShieldCheck className="h-3.5 w-3.5 text-[#36A477] shrink-0 mt-0.5" />
                    <span>{a}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-2">
            <h3 className="text-sm font-bold text-[#183B36]">
              {t.authority.wards.recentIssuesIn} {wardDetail.ward.code}
            </h3>
            {wardDetail.recent_reports.length === 0 ? (
              <p className="text-xs text-[#64748B]">{t.authority.wards.noRecentIssues}</p>
            ) : (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {wardDetail.recent_reports.slice(0, 6).map((r) => (
                  <div key={r.id} className="rounded-xl border border-[#DCEEE8] bg-[#F8FCFA] p-3 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-bold text-[#0F766E]">
                        {r.report_code}
                      </span>
                      <StatusBadge status={r.status} />
                    </div>
                    <div className="text-xs font-bold text-[#183B36] line-clamp-1">{r.title}</div>
                    <div className="text-[11px] text-[#64748B] truncate">{r.location_text}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {/* Admin Add/Edit Ward Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4">
          <div className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-3xl border border-[#DCEEE8] bg-white p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-[#183B36]">
                {editingWard ? t.authority.wards.modalEditTitle : t.authority.wards.modalAddTitle}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-[#64748B] hover:bg-[#F8FCFA]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {modalError && (
              <div className="rounded-xl border border-[#F5C6C6] bg-[#FDF0F0] p-3 text-xs text-[#B93838]">
                {modalError}
              </div>
            )}

            <form onSubmit={handleSaveWard} className="space-y-3.5">
              {!editingWard && (
                <div>
                  <label className="block text-xs font-semibold text-[#183B36] mb-1">
                    {t.common.location.municipalityLabel}
                  </label>
                  <select
                    required
                    value={formMuniId}
                    onChange={(e) => setFormMuniId(e.target.value)}
                    className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3 py-2 text-sm"
                  >
                    <option value="">{t.common.location.selectMunicipality}</option>
                    {municipalities
                      .filter((m) => m.is_active)
                      .map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name} ({m.code})
                        </option>
                      ))}
                  </select>
                </div>
              )}

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#183B36] mb-1">
                    {t.authority.wards.wardNameLabel}
                  </label>
                  <input
                    type="text"
                    required
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#183B36] mb-1">
                    {t.authority.wards.wardCodeLabel}
                  </label>
                  <input
                    type="text"
                    required
                    value={formCode}
                    onChange={(e) => setFormCode(e.target.value)}
                    className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3 py-2 text-sm uppercase"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#183B36] mb-1">
                    {t.authority.wards.wardNumberLabel}
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={formNumber}
                    onChange={(e) => setFormNumber(e.target.value)}
                    className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#183B36] mb-1">
                    {t.authority.wards.wardPopLabel}
                  </label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={formPopulation}
                    onChange={(e) => setFormPopulation(e.target.value)}
                    className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#183B36] mb-1">
                    {t.authority.wards.wardLatLabel}
                  </label>
                  <input
                    type="number"
                    step="0.000001"
                    value={formLat}
                    onChange={(e) => setFormLat(e.target.value)}
                    className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#183B36] mb-1">
                    {t.authority.wards.wardLngLabel}
                  </label>
                  <input
                    type="number"
                    step="0.000001"
                    value={formLng}
                    onChange={(e) => setFormLng(e.target.value)}
                    className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-4 pt-1 text-xs text-[#183B36]">
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={formVerified}
                    onChange={(e) => setFormVerified(e.target.checked)}
                    className="h-4 w-4 accent-[#0F766E]"
                  />
                  <span>{t.authority.wards.wardVerifiedLabel}</span>
                </label>
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={formActive}
                    onChange={(e) => setFormActive(e.target.checked)}
                    className="h-4 w-4 accent-[#0F766E]"
                  />
                  <span>{t.authority.wards.wardActiveLabel}</span>
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-[#DCEEE8] bg-white px-4 py-2 text-xs font-semibold text-[#64748B]"
                >
                  {t.authority.municipalities.cancelBtn}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-[#0F766E] px-5 py-2 text-xs font-semibold text-white hover:bg-[#0D625B] disabled:opacity-60"
                >
                  {saving ? t.authority.wards.savingWardBtn : t.authority.wards.saveWardBtn}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

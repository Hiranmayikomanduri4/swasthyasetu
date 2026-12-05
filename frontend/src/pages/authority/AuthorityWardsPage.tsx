import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, MapPin, RefreshCw, ShieldCheck } from 'lucide-react';
import { LeafletMap, MapMarkerItem } from '../../components/LeafletMap';
import { RiskBadge, StatusBadge } from '../../components/RiskBadge';
import { api, extractErrorMessage } from '../../services/api';
import { PublicFeedItem, ReportItem, Ward } from '../../types';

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
  const [wardSummaries, setWardSummaries] = useState<WardSummaryItem[]>([]);
  const [feedMarkers, setFeedMarkers] = useState<PublicFeedItem[]>([]);
  const [selectedWardId, setSelectedWardId] = useState<string>('');
  const [wardDetail, setWardDetail] = useState<WardDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadWards = async () => {
    setError(null);
    try {
      const [wRes, fRes] = await Promise.all([
        api.get<WardSummaryItem[]>('/admin/wards'),
        api.get<PublicFeedItem[]>('/citizen/feed'),
      ]);
      setWardSummaries(wRes.data);
      setFeedMarkers(fRes.data);
      if (wRes.data.length > 0 && !selectedWardId) {
        setSelectedWardId(wRes.data[0].ward.id);
      }
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load ward map data.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadWards();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!selectedWardId) return;
    api
      .get<WardDetailResponse>(`/admin/wards/${selectedWardId}`)
      .then((res) => setWardDetail(res.data))
      .catch(() => {});
  }, [selectedWardId]);

  const mapMarkers: MapMarkerItem[] = useMemo(() => {
    const wardCircles: MapMarkerItem[] = wardSummaries.map((ws) => ({
      id: `ward-${ws.ward.id}`,
      lat: ws.ward.center_lat,
      lng: ws.ward.center_lng,
      color:
        ws.ward.current_risk_level === 'High'
          ? 'red'
          : ws.ward.current_risk_level === 'Medium'
          ? 'amber'
          : 'green',
      title: ws.ward.name,
      subtitle: `Risk Score: ${ws.ward.current_risk_score}/100 • Open Issues: ${ws.open_reports}`,
      badge: `${ws.ward.current_risk_level} Risk`,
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
      title: `${r.category} (${r.report_code})`,
      subtitle: r.location_text,
      badge: r.status,
      meta: r.ward_name,
    }));

    return [...wardCircles, ...reportPins];
  }, [wardSummaries, feedMarkers]);

  const centerCoords: [number, number] = useMemo(() => {
    const selected = wardSummaries.find((w) => w.ward.id === selectedWardId);
    if (selected) return [selected.ward.center_lat, selected.ward.center_lng];
    return [17.39, 78.488];
  }, [wardSummaries, selectedWardId]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#183B36]">
            Ward Risk &amp; Issue Map
          </h1>
          <p className="text-sm text-[#64748B]">
            Select any ward circle or list card to inspect localized risk factors and recent reports.
          </p>
        </div>

        <button
          type="button"
          onClick={loadWards}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCEEE8] bg-white px-3.5 py-2 text-xs font-semibold text-[#0F766E] hover:bg-[#EAF7F3]"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh Map
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-[#F5C6C6] bg-[#FDF0F0] p-4 text-sm text-[#B93838]">
          {error}
        </div>
      )}

      {/* Map + Ward Selector */}
      <div className="grid lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 rounded-2xl border border-[#DCEEE8] bg-white p-4 shadow-card space-y-3">
          <LeafletMap center={centerCoords} zoom={13} markers={mapMarkers} heightClass="h-80 sm:h-[440px]" />
        </div>

        <div className="lg:col-span-4 space-y-2.5 max-h-[480px] overflow-y-auto pr-1">
          {loading ? (
            <div className="h-40 rounded-2xl bg-white border border-[#DCEEE8] animate-pulse" />
          ) : (
            wardSummaries.map((ws) => {
              const active = ws.ward.id === selectedWardId;
              return (
                <button
                  key={ws.ward.id}
                  type="button"
                  onClick={() => setSelectedWardId(ws.ward.id)}
                  className={`w-full text-left rounded-2xl border p-4 transition-all ${
                    active
                      ? 'border-[#0F766E] bg-[#EAF7F3]/70 ring-2 ring-[#14B8A6]/25'
                      : 'border-[#DCEEE8] bg-white hover:border-[#14B8A6]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-[#183B36]">{ws.ward.name}</span>
                    <RiskBadge level={ws.ward.current_risk_level} size="sm" />
                  </div>
                  <div className="mt-2 grid grid-cols-3 gap-2 text-xs text-[#64748B]">
                    <div>
                      Score: <strong className="text-[#183B36]">{ws.ward.current_risk_score}</strong>
                    </div>
                    <div>
                      Open: <strong className="text-[#183B36]">{ws.open_reports}</strong>
                    </div>
                    <div>
                      Resolved: <strong className="text-[#36A477]">{ws.resolved_reports}</strong>
                    </div>
                  </div>
                </button>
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
                Population {wardDetail.ward.population.toLocaleString()} &bull; {wardDetail.ward.district}
              </p>
            </div>
            <RiskBadge level={`${wardDetail.ward.current_risk_level} Risk`} />
          </div>

          {wardDetail.latest_prediction && (
            <div className="grid md:grid-cols-2 gap-4">
              <div className="rounded-xl bg-[#F8FCFA] border border-[#E2EFEA] p-4 space-y-2">
                <div className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
                  Key Risk Factors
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
                  Recommended Official Actions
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
            <h3 className="text-sm font-bold text-[#183B36]">Recent Issues in {wardDetail.ward.code}</h3>
            {wardDetail.recent_reports.length === 0 ? (
              <p className="text-xs text-[#64748B]">No recent reports filed in this ward.</p>
            ) : (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {wardDetail.recent_reports.slice(0, 6).map((r) => (
                  <div key={r.id} className="rounded-xl border border-[#DCEEE8] bg-[#F8FCFA] p-3 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-bold text-[#0F766E]">{r.report_code}</span>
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
    </div>
  );
};

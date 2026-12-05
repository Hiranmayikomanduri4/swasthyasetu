import React, { useEffect, useMemo, useState } from 'react';
import { Calendar, Filter, MapPin, RefreshCw } from 'lucide-react';
import { LeafletMap, MapMarkerItem } from '../../components/LeafletMap';
import { RiskBadge, StatusBadge } from '../../components/RiskBadge';
import { api, extractErrorMessage } from '../../services/api';
import { PublicFeedItem, Ward } from '../../types';

export const CitizenFeedPage: React.FC = () => {
  const [items, setItems] = useState<PublicFeedItem[]>([]);
  const [wards, setWards] = useState<Ward[]>([]);
  const [wardFilter, setWardFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadFeed = async () => {
    setLoading(true);
    setError(null);
    try {
      const params: Record<string, string> = {};
      if (wardFilter) params.ward_id = wardFilter;
      if (categoryFilter) params.category = categoryFilter;
      if (statusFilter) params.status = statusFilter;
      const res = await api.get<PublicFeedItem[]>('/citizen/feed', { params });
      setItems(res.data);
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not load community feed.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    api.get<Ward[]>('/wards').then((res) => setWards(res.data));
  }, []);

  useEffect(() => {
    loadFeed();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wardFilter, categoryFilter, statusFilter]);

  const mapCenter: [number, number] = useMemo(() => {
    if (wardFilter) {
      const w = wards.find((x) => x.id === wardFilter);
      if (w) return [w.center_lat, w.center_lng];
    }
    if (items.length > 0) return [items[0].latitude, items[0].longitude];
    return [17.392, 78.488];
  }, [wardFilter, wards, items]);

  const markers: MapMarkerItem[] = useMemo(
    () =>
      items.map((r) => {
        const color: MapMarkerItem['color'] =
          r.status === 'Resolved' || r.severity === 'Low'
            ? 'green'
            : r.severity === 'High'
            ? 'red'
            : 'amber';
        return {
          id: r.id,
          lat: r.latitude,
          lng: r.longitude,
          color,
          title: `${r.category}: ${r.title}`,
          subtitle: `${r.location_text} (${r.ward_name})`,
          badge: `${r.severity} Severity • ${r.status}`,
          meta: new Date(r.created_at).toLocaleString(),
          onClick: () => setSelectedId(r.id),
        };
      }),
    [items]
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#183B36]">Community Feed</h1>
          <p className="text-sm text-[#64748B]">
            Anonymized neighborhood water &amp; sanitation reports across monitored wards.
          </p>
        </div>
        <button
          type="button"
          onClick={loadFeed}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCEEE8] bg-white px-3.5 py-2 text-xs font-semibold text-[#0F766E] hover:bg-[#EAF7F3]"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </button>
      </div>

      {/* Filters */}
      <div className="rounded-2xl border border-[#DCEEE8] bg-white p-3.5 shadow-card grid sm:grid-cols-3 gap-3">
        <div className="flex items-center gap-2">
          <Filter className="h-4 w-4 text-[#0F766E] shrink-0" />
          <select
            aria-label="Filter by ward"
            value={wardFilter}
            onChange={(e) => setWardFilter(e.target.value)}
            className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3 py-2 text-xs sm:text-sm focus:border-[#0F766E] focus:outline-none"
          >
            <option value="">All Wards</option>
            {wards.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
        </div>

        <select
          aria-label="Filter by category"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3 py-2 text-xs sm:text-sm focus:border-[#0F766E] focus:outline-none"
        >
          <option value="">All Categories</option>
          <option value="Unsafe Water">Unsafe Water</option>
          <option value="Garbage Pileup">Garbage Pileup</option>
          <option value="Open Drainage">Open Drainage</option>
          <option value="Other Hazard">Other Hazard</option>
        </select>

        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3 py-2 text-xs sm:text-sm focus:border-[#0F766E] focus:outline-none"
        >
          <option value="">All Statuses</option>
          <option value="Reported">Reported</option>
          <option value="Verified by Official">Verified by Official</option>
          <option value="Action Scheduled">Action Scheduled</option>
          <option value="Resolved">Resolved</option>
        </select>
      </div>

      {/* Interactive Map */}
      <div className="rounded-2xl border border-[#DCEEE8] bg-white p-3 sm:p-4 shadow-card space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-bold text-[#183B36]">Interactive Ward Map ({items.length} reports)</span>
          <div className="flex flex-wrap items-center gap-3 text-[#64748B]">
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-[#DC5555]" /> High Severity
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-[#E9A23B]" /> Medium Severity
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-[#36A477]" /> Low / Resolved
            </span>
          </div>
        </div>
        <LeafletMap center={mapCenter} zoom={13} markers={markers} heightClass="h-72 sm:h-96" />
      </div>

      {error && (
        <div className="rounded-xl border border-[#F5C6C6] bg-[#FDF0F0] p-4 text-sm text-[#B93838]">
          {error}
        </div>
      )}

      {/* Nearby Reports List */}
      <div className="space-y-3">
        <h2 className="text-sm font-bold uppercase tracking-wider text-[#64748B]">
          Nearby Community Reports
        </h2>

        {loading ? (
          <div className="grid sm:grid-cols-2 gap-3">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-32 rounded-2xl bg-white border border-[#DCEEE8] animate-pulse" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-2xl border border-[#DCEEE8] bg-white p-8 text-center text-sm text-[#64748B]">
            No community reports match the selected filters.
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 gap-3.5">
            {items.map((item) => (
              <article
                key={item.id}
                onClick={() => setSelectedId(item.id)}
                className={`rounded-2xl border bg-white p-4 shadow-card transition-all cursor-pointer ${
                  selectedId === item.id
                    ? 'border-[#0F766E] ring-2 ring-[#14B8A6]/30'
                    : 'border-[#DCEEE8] hover:border-[#14B8A6]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-lg bg-[#EAF7F3] px-2 py-0.5 text-xs font-bold text-[#0F766E]">
                      {item.category}
                    </span>
                    <RiskBadge level={item.severity} size="sm" />
                    {item.is_demo_data && (
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-[#64748B]">
                        Demo
                      </span>
                    )}
                  </div>
                  <StatusBadge status={item.status} />
                </div>

                <h3 className="mt-2.5 text-sm sm:text-base font-bold text-[#183B36] line-clamp-2">
                  {item.title}
                </h3>

                {item.description && (
                  <p className="mt-1 text-xs text-[#64748B] line-clamp-2">{item.description}</p>
                )}

                {item.thumbnail_url && (
                  <img
                    src={item.thumbnail_url}
                    alt={item.title}
                    className="mt-2.5 h-32 w-full rounded-xl object-cover border border-[#E2EFEA]"
                  />
                )}

                <div className="mt-3 pt-2.5 border-t border-[#EDF6F2] flex flex-wrap items-center justify-between gap-2 text-xs text-[#64748B]">
                  <span className="inline-flex items-center gap-1 truncate max-w-[60%]">
                    <MapPin className="h-3.5 w-3.5 text-[#0F766E] shrink-0" />
                    <span className="truncate">
                      {item.location_text} &bull; {item.ward_name}
                    </span>
                  </span>
                  <span className="inline-flex items-center gap-1 shrink-0">
                    <Calendar className="h-3.5 w-3.5" />
                    {new Date(item.created_at).toLocaleDateString()}
                  </span>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

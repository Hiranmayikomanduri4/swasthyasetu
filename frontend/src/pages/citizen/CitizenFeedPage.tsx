import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Calendar, Filter, MapPin, RefreshCw, Search } from 'lucide-react';
import { LeafletMap, MapMarkerItem } from '../../components/LeafletMap';
import { RiskBadge, StatusBadge } from '../../components/RiskBadge';
import { VoiceInputButton } from '../../components/VoiceInputButton';
import { useAuth } from '../../context/AuthContext';
import { useVoiceLanguage } from '../../context/VoiceLanguageContext';
import { translateCategory, translateRiskLevel, translateStatus } from '../../i18n/translations';
import { api, extractErrorMessage } from '../../services/api';
import { Municipality, PaginatedMunicipalities, PublicFeedItem, Ward } from '../../types';

export const CitizenFeedPage: React.FC = () => {
  const { user } = useAuth();
  const { t } = useVoiceLanguage();
  const [searchParams] = useSearchParams();
  const [items, setItems] = useState<PublicFeedItem[]>([]);
  const [municipalities, setMunicipalities] = useState<Municipality[]>([]);
  const [wards, setWards] = useState<Ward[]>([]);
  const [searchQuery, setSearchQuery] = useState(() => searchParams.get('q') || '');
  const [municipalityFilter, setMunicipalityFilter] = useState(() => user?.municipality_id || '');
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
      if (municipalityFilter) params.municipality_id = municipalityFilter;
      if (wardFilter) params.ward_id = wardFilter;
      if (categoryFilter) params.category = categoryFilter;
      if (statusFilter) params.status = statusFilter;
      const res = await api.get<PublicFeedItem[]>('/citizen/feed', { params });
      setItems(res.data);
    } catch (err) {
      setError(extractErrorMessage(err, t.citizen.feed.loadError));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    api
      .get<PaginatedMunicipalities>('/municipalities', {
        params: { active_only: true, page_size: 200 },
      })
      .then((res) => setMunicipalities(Array.isArray(res.data?.items) ? res.data.items : []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    const params: Record<string, string> = {};
    if (municipalityFilter) params.municipality_id = municipalityFilter;
    api
      .get<Ward[]>('/wards', { params })
      .then((res) => setWards(Array.isArray(res.data) ? res.data : []))
      .catch(() => setWards([]));
  }, [municipalityFilter]);

  useEffect(() => {
    loadFeed();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [municipalityFilter, wardFilter, categoryFilter, statusFilter]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (r) =>
        r.title.toLowerCase().includes(q) ||
        r.location_text.toLowerCase().includes(q) ||
        r.ward_name.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q) ||
        (r.description && r.description.toLowerCase().includes(q)) ||
        r.report_code.toLowerCase().includes(q)
    );
  }, [items, searchQuery]);

  const mapCenter: [number, number] | null = useMemo(() => {
    if (wardFilter) {
      const w = wards.find((x) => x.id === wardFilter);
      if (w && w.center_lat != null && w.center_lng != null) return [w.center_lat, w.center_lng];
    }
    if (filteredItems.length > 0) return [filteredItems[0].latitude, filteredItems[0].longitude];
    const wWithCoords = wards.find((x) => x.center_lat != null && x.center_lng != null);
    if (wWithCoords && wWithCoords.center_lat != null && wWithCoords.center_lng != null) {
      return [wWithCoords.center_lat, wWithCoords.center_lng];
    }
    const m = municipalities.find((x) => x.id === municipalityFilter);
    if (m && m.center_lat != null && m.center_lng != null) return [m.center_lat, m.center_lng];
    return null;
  }, [wardFilter, wards, filteredItems, municipalities, municipalityFilter]);

  const markers: MapMarkerItem[] = useMemo(
    () =>
      filteredItems.map((r) => {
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
          title: `${translateCategory(r.category, t)}: ${r.title}`,
          subtitle: `${r.location_text} (${r.ward_name})`,
          badge: `${translateRiskLevel(r.severity, t)} ${t.citizen.feed.severitySuffix} • ${translateStatus(r.status, t)}`,
          meta: new Date(r.created_at).toLocaleString(),
          onClick: () => setSelectedId(r.id),
        };
      }),
    [filteredItems, t]
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#183B36]">{t.citizen.feed.title}</h1>
          <p className="text-sm text-[#64748B]">{t.citizen.feed.subtitle}</p>
        </div>
        <button
          type="button"
          onClick={loadFeed}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCEEE8] bg-white px-3.5 py-2 text-xs font-semibold text-[#0F766E] hover:bg-[#EAF7F3]"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          {t.common.refresh}
        </button>
      </div>

      {/* Search & Filters */}
      <div className="rounded-2xl border border-[#DCEEE8] bg-white p-3.5 shadow-card space-y-3">
        <div className="flex items-center gap-2">
          <div className="relative flex-1 min-w-0">
            <Search className="h-4 w-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.citizen.feed.searchPlaceholder}
              aria-label={t.citizen.feed.searchAria}
              className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] pl-9 pr-3 py-2 text-xs sm:text-sm focus:border-[#0F766E] focus:bg-white focus:outline-none"
            />
          </div>
          <VoiceInputButton
            value={searchQuery}
            onChangeValue={setSearchQuery}
            fieldLabel={t.citizen.feed.searchVoiceLabel}
            showLangToggle
          />
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="flex items-center gap-2">
            <Filter className="h-4 w-4 text-[#0F766E] shrink-0" />
            <select
              aria-label={t.common.location.municipalityLabel}
              value={municipalityFilter}
              onChange={(e) => {
                setMunicipalityFilter(e.target.value);
                setWardFilter('');
              }}
              className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3 py-2 text-xs sm:text-sm focus:border-[#0F766E] focus:outline-none"
            >
              <option value="">{t.common.allMunicipalities}</option>
              {municipalities.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>

          <select
            aria-label={t.citizen.feed.filterWardAria}
            value={wardFilter}
            onChange={(e) => setWardFilter(e.target.value)}
            className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3 py-2 text-xs sm:text-sm focus:border-[#0F766E] focus:outline-none"
          >
            <option value="">{t.common.allWards}</option>
            {wards.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>

          <select
            aria-label={t.citizen.feed.filterCategoryAria}
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3 py-2 text-xs sm:text-sm focus:border-[#0F766E] focus:outline-none"
          >
            <option value="">{t.common.allCategories}</option>
            <option value="Unsafe Water">{t.common.categories['Unsafe Water']}</option>
            <option value="Garbage Pileup">{t.common.categories['Garbage Pileup']}</option>
            <option value="Open Drainage">{t.common.categories['Open Drainage']}</option>
            <option value="Other Hazard">{t.common.categories['Other Hazard']}</option>
          </select>

          <select
            aria-label={t.citizen.feed.filterStatusAria}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3 py-2 text-xs sm:text-sm focus:border-[#0F766E] focus:outline-none"
          >
            <option value="">{t.common.allStatuses}</option>
            <option value="Reported">{t.common.statuses.Reported}</option>
            <option value="Verified by Official">{t.common.statuses['Verified by Official']}</option>
            <option value="Action Scheduled">{t.common.statuses['Action Scheduled']}</option>
            <option value="Resolved">{t.common.statuses.Resolved}</option>
          </select>
        </div>
      </div>

      {/* Interactive Map */}
      <div className="rounded-2xl border border-[#DCEEE8] bg-white p-3 sm:p-4 shadow-card space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-bold text-[#183B36]">
            {t.citizen.feed.mapTitle} ({filteredItems.length} {t.citizen.feed.reportsUnit})
          </span>
          <div className="flex flex-wrap items-center gap-3 text-[#64748B]">
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-[#DC5555]" /> {t.citizen.feed.legendHigh}
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-[#E9A23B]" /> {t.citizen.feed.legendMedium}
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-[#36A477]" /> {t.citizen.feed.legendLowResolved}
            </span>
          </div>
        </div>
        {mapCenter ? (
          <LeafletMap center={mapCenter} zoom={13} markers={markers} heightClass="h-72 sm:h-96" />
        ) : (
          <div className="h-56 rounded-2xl border border-dashed border-[#CFE4DD] bg-[#F8FCFA] flex flex-col items-center justify-center p-6 text-center text-xs sm:text-sm text-[#64748B] space-y-1">
            <MapPin className="h-6 w-6 text-[#0F766E]" />
            <div className="font-semibold text-[#183B36]">{t.authority.wards.emptyMapTitle}</div>
            <div>{t.common.coordinatesUnavailable}</div>
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-[#F5C6C6] bg-[#FDF0F0] p-4 text-sm text-[#B93838]">
          {error}
        </div>
      )}

      {/* Nearby Reports List */}
      <div className="space-y-3">
        <h2 className="text-sm font-bold uppercase tracking-wider text-[#64748B]">
          {t.citizen.feed.nearbyHeading}
        </h2>

        {loading ? (
          <div className="grid sm:grid-cols-2 gap-3">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-32 rounded-2xl bg-white border border-[#DCEEE8] animate-pulse" />
            ))}
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="rounded-2xl border border-[#DCEEE8] bg-white p-8 text-center text-sm text-[#64748B]">
            {t.citizen.feed.empty}
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 gap-3.5">
            {filteredItems.map((item) => (
              <article
                key={item.id}
                onClick={() => setSelectedId(item.id)}
                className={`rounded-2xl border bg-white p-4 shadow-card transition-all cursor-pointer ${
                  selectedId === item.id
                    ? 'border-[#0F766E] ring-2 ring-[#14B8A6]/30'
                    : 'border-[#DCEEE8] hover:border-[#14B8A6]'
                }`}
              >
                <div className="flex items-start justify-between gap-2 flex-wrap">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-lg bg-[#EAF7F3] px-2 py-0.5 text-xs font-bold text-[#0F766E]">
                      {translateCategory(item.category, t)}
                    </span>
                    <RiskBadge level={item.severity} size="sm" />
                    {item.is_demo_data && (
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-[#64748B]">
                        {t.common.demo}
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

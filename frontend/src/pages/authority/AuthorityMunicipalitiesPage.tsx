import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import {
  Building2,
  CheckCircle2,
  Edit3,
  MapPin,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useVoiceLanguage } from '../../context/VoiceLanguageContext';
import { useAuthorityScope } from '../../layouts/AuthorityLayout';
import { api, extractErrorMessage } from '../../services/api';
import {
  DistrictItem,
  LocalBodyType,
  Municipality,
  PaginatedMunicipalities,
  StateItem,
} from '../../types';

const LOCAL_BODY_TYPES: LocalBodyType[] = [
  'Municipal Corporation',
  'Municipality',
  'Nagar Panchayat',
  'Rural Block',
];

export const AuthorityMunicipalitiesPage: React.FC = () => {
  const { user } = useAuth();
  const { t } = useVoiceLanguage();
  const { setSelectedMunicipalityId, refreshMunicipalities } = useAuthorityScope();
  const navigate = useNavigate();

  const isAdmin = user?.role === 'ADMIN';

  const [items, setItems] = useState<Municipality[]>([]);
  const [weeklyCharts, setWeeklyCharts] = useState<Record<string, { week: string; cases: number; diarrhoea: number }[]>>({});
  const [states, setStates] = useState<StateItem[]>([]);
  const [districts, setDistricts] = useState<DistrictItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [weeklyGraphData, setWeeklyGraphData] = useState<
    Array<{ week: string; guntur: number; vijayawada: number }>
  >([]);
  const [weeklyGraphLoading, setWeeklyGraphLoading] = useState(false);


  const [search, setSearch] = useState('');
  const [stateFilter, setStateFilter] = useState('');
  const [districtFilter, setDistrictFilter] = useState('');
  const [includeInactive, setIncludeInactive] = useState(true);

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Municipality | null>(null);
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const [formStateId, setFormStateId] = useState('');
  const [newStateName, setNewStateName] = useState('');
  const [newStateCode, setNewStateCode] = useState('');
  const [formDistrictId, setFormDistrictId] = useState('');
  const [newDistrictName, setNewDistrictName] = useState('');
  const [newDistrictCode, setNewDistrictCode] = useState('');
  const [formName, setFormName] = useState('');
  const [formCode, setFormCode] = useState('');
  const [formType, setFormType] = useState<LocalBodyType>('Municipality');
  const [formLat, setFormLat] = useState('');
  const [formLng, setFormLng] = useState('');
  const [formVerified, setFormVerified] = useState(false);
  const [formDemo, setFormDemo] = useState(false);
  const [formActive, setFormActive] = useState(true);

  const loadHierarchyMeta = async () => {
    try {
      const [sRes, dRes] = await Promise.all([
        api.get<StateItem[]>('/states'),
        api.get<DistrictItem[]>('/districts'),
      ]);
      setStates(Array.isArray(sRes.data) ? sRes.data : []);
      setDistricts(Array.isArray(dRes.data) ? dRes.data : []);
    } catch {
      // handled on list fetch
    }
  };

  const loadList = async () => {
    setLoading(true);
    setError(null);
    try {
      const params: Record<string, string | boolean | number> = {
        page: 1,
        page_size: 200,
        active_only: !includeInactive,
        include_inactive: includeInactive,
      };
      if (search.trim()) params.q = search.trim();
      if (stateFilter) params.state_id = stateFilter;
      if (districtFilter) params.district_id = districtFilter;

      const res = await api.get<PaginatedMunicipalities>('/municipalities', { params });
      let list = Array.isArray(res.data?.items) ? res.data.items : [];
      if (!isAdmin && user?.municipality_id) {
        list = list.filter((m) => m.id === user.municipality_id);
      }
      setItems(list);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadHierarchyMeta();
  }, []);

  useEffect(() => {
    loadList();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stateFilter, districtFilter, includeInactive]);

  useEffect(() => {
    const targets = items.filter((m) => m.code === 'AP-GMC' || m.code === 'AP-VMC');
    if (targets.length === 0) {
      setWeeklyGraphData([]);
      return;
    }

    let cancelled = false;
    setWeeklyGraphLoading(true);

    Promise.all(
      targets.map(async (municipality) => {
        const response = await api.get<{
          observations: Array<{
            observation_date: string;
            waterborne_cases: number;
            diarrhoea_cases: number;
          }>;
        }>('/admin/analytics', { params: { municipality_id: municipality.id } });

        const weeks = new Map<string, number>();
        (response.data.observations || []).forEach((item) => {
          const date = new Date(`${item.observation_date}T00:00:00Z`);
          const day = (date.getUTCDay() + 6) % 7;
          date.setUTCDate(date.getUTCDate() - day);
          const key = date.toISOString().slice(0, 10);
          weeks.set(
            key,
            (weeks.get(key) || 0) +
              Number(item.waterborne_cases || 0) +
              Number(item.diarrhoea_cases || 0)
          );
        });

        return { code: municipality.code, weeks };
      })
    )
      .then((results) => {
        if (cancelled) return;
        const allWeeks = new Set<string>();
        results.forEach((result) => result.weeks.forEach((_, week) => allWeeks.add(week)));

        const rows = Array.from(allWeeks)
          .sort()
          .map((week) => {
            const row = { week: `Week of ${week}`, guntur: 0, vijayawada: 0 };
            results.forEach((result) => {
              if (result.code === 'AP-GMC') row.guntur = result.weeks.get(week) || 0;
              if (result.code === 'AP-VMC') row.vijayawada = result.weeks.get(week) || 0;
            });
            return row;
          });
        setWeeklyGraphData(rows);
      })
      .catch(() => {
        if (!cancelled) setWeeklyGraphData([]);
      })
      .finally(() => {
        if (!cancelled) setWeeklyGraphLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [items]);

  const filterDistricts = stateFilter
    ? districts.filter((d) => d.state_id === stateFilter)
    : districts;

  const modalDistricts =
    formStateId && formStateId !== '__NEW__'
      ? districts.filter((d) => d.state_id === formStateId)
      : [];

  const openCreateModal = () => {
    setEditing(null);
    setModalError(null);
    setFormStateId(states[0]?.id || '__NEW__');
    setNewStateName('');
    setNewStateCode('');
    const firstDist = states[0] ? districts.find((d) => d.state_id === states[0].id) : undefined;
    setFormDistrictId(firstDist?.id || '__NEW__');
    setNewDistrictName('');
    setNewDistrictCode('');
    setFormName('');
    setFormCode('');
    setFormType('Municipality');
    setFormLat('');
    setFormLng('');
    setFormVerified(false);
    setFormDemo(false);
    setFormActive(true);
    setModalOpen(true);
  };

  const openEditModal = (m: Municipality) => {
    setEditing(m);
    setModalError(null);
    setFormStateId(m.state_id || '');
    setNewStateName('');
    setNewStateCode('');
    setFormDistrictId(m.district_id);
    setNewDistrictName('');
    setNewDistrictCode('');
    setFormName(m.name);
    setFormCode(m.code);
    setFormType(m.local_body_type);
    setFormLat(m.center_lat != null ? String(m.center_lat) : '');
    setFormLng(m.center_lng != null ? String(m.center_lng) : '');
    setFormVerified(m.is_verified);
    setFormDemo(m.is_demo_data);
    setFormActive(m.is_active);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setModalError(null);
    try {
      const latNum = formLat.trim() ? Number(formLat) : null;
      const lngNum = formLng.trim() ? Number(formLng) : null;

      if (editing) {
        await api.put(`/municipalities/${editing.id}`, {
          name: formName.trim(),
          code: formCode.trim().toUpperCase(),
          district_id: formDistrictId && formDistrictId !== '__NEW__' ? formDistrictId : undefined,
          local_body_type: formType,
          center_lat: latNum,
          center_lng: lngNum,
          is_verified: formVerified,
          is_demo_data: formDemo,
          is_active: formActive,
        });
        setToast(t.authority.municipalities.updatedMsg);
      } else {
        const body: Record<string, unknown> = {
          name: formName.trim(),
          code: formCode.trim().toUpperCase(),
          local_body_type: formType,
          center_lat: latNum,
          center_lng: lngNum,
          is_verified: formVerified,
          is_demo_data: formDemo,
          is_active: formActive,
        };
        if (formStateId === '__NEW__') {
          body.state_name = newStateName.trim();
          body.state_code = newStateCode.trim().toUpperCase();
        } else {
          body.state_id = formStateId;
        }
        if (formDistrictId === '__NEW__' || formStateId === '__NEW__') {
          body.district_name = newDistrictName.trim();
          if (newDistrictCode.trim()) body.district_code = newDistrictCode.trim().toUpperCase();
        } else {
          body.district_id = formDistrictId;
        }
        await api.post('/municipalities', body);
        setToast(t.authority.municipalities.createdMsg);
      }

      setModalOpen(false);
      await Promise.all([loadHierarchyMeta(), loadList(), refreshMunicipalities()]);
    } catch (err) {
      setModalError(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (m: Municipality) => {
    setError(null);
    try {
      await api.put(`/municipalities/${m.id}`, { is_active: !m.is_active });
      setToast(t.authority.municipalities.updatedMsg);
      await Promise.all([loadList(), refreshMunicipalities()]);
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#183B36] flex items-center gap-2">
            <Building2 className="h-6 w-6 text-[#0F766E] shrink-0" />
            <span>{t.authority.municipalities.title}</span>
          </h1>
          <p className="text-sm text-[#64748B]">{t.authority.municipalities.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={loadList}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCEEE8] bg-white px-3.5 py-2 text-xs font-semibold text-[#0F766E] hover:bg-[#EAF7F3]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>{t.authority.municipalities.refreshBtn}</span>
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F766E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0D625B] shadow-sm"
            >
              <Plus className="h-4 w-4" />
              <span>{t.authority.municipalities.addBtn}</span>
            </button>
          )}
        </div>
      </div>

      {!isAdmin && (
        <div className="rounded-xl border border-[#DCEEE8] bg-[#EAF7F3]/60 px-4 py-2.5 text-xs text-[#0F766E] flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 shrink-0" />
          <span>{t.authority.municipalities.readOnlyNotice}</span>
        </div>
      )}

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

      {/* Search & Filters */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          loadList();
        }}
        className="rounded-2xl border border-[#DCEEE8] bg-white p-4 shadow-card grid sm:grid-cols-2 lg:grid-cols-5 gap-3"
      >
        <div className="lg:col-span-2 relative flex items-center gap-2">
          <div className="relative flex-1 min-w-0">
            <Search className="h-4 w-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.authority.municipalities.searchPlaceholder}
              className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] pl-9 pr-3 py-2 text-xs sm:text-sm focus:border-[#0F766E] focus:bg-white focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="rounded-xl bg-[#0F766E] px-3 py-2 text-xs font-semibold text-white shrink-0"
          >
            {t.common.search}
          </button>
        </div>

        <select
          value={stateFilter}
          onChange={(e) => {
            setStateFilter(e.target.value);
            setDistrictFilter('');
          }}
          className="rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3 py-2 text-xs sm:text-sm"
        >
          <option value="">{t.authority.municipalities.filterStateAll}</option>
          {states.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>

        <select
          value={districtFilter}
          onChange={(e) => setDistrictFilter(e.target.value)}
          className="rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3 py-2 text-xs sm:text-sm"
        >
          <option value="">{t.authority.municipalities.filterDistrictAll}</option>
          {filterDistricts.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>

        <select
          value={includeInactive ? 'all' : 'active'}
          onChange={(e) => setIncludeInactive(e.target.value === 'all')}
          className="rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3 py-2 text-xs sm:text-sm"
        >
          <option value="all">{t.authority.municipalities.filterIncludeInactive}</option>
          <option value="active">{t.authority.municipalities.filterActiveOnly}</option>
        </select>
      </form>

      {isAdmin && (
      <section className="space-y-3">
        <div>
          <h2 className="text-base font-bold text-[#183B36]">Weekly Outbreak Trends</h2>
          <p className="text-xs text-[#64748B]">Guntur and Vijayawada ? Six-week demonstration data</p>
        </div>
        <div className="grid lg:grid-cols-2 gap-5">
          {[
            { code: 'AP-GMC', name: 'Guntur Municipal Corporation' },
            { code: 'AP-VMC', name: 'Vijayawada Municipal Corporation' },
          ].map((municipality) => (
            <div key={municipality.code} className="rounded-2xl border border-[#DCEEE8] bg-white p-5 shadow-card space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-bold text-[#183B36]">{municipality.name}</h3>
                <span className="rounded-full bg-amber-50 px-2.5 py-1 text-[10px] font-bold text-amber-700">DEMO DATA</span>
              </div>
              <div className="h-64 w-full">
                {(weeklyCharts[municipality.code] || []).length ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={weeklyCharts[municipality.code]} margin={{ top: 10, right: 12, left: -18, bottom: 4 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2EFEA" />
                      <XAxis dataKey="week" tick={{ fontSize: 9 }} />
                      <YAxis tick={{ fontSize: 10 }} />
                      <Tooltip />
                      <Line type="monotone" dataKey="cases" name="Waterborne cases" stroke="#DC5555" strokeWidth={2} />
                      <Line type="monotone" dataKey="diarrhoea" name="Diarrhoea cases" stroke="#E9A23B" strokeWidth={2} />
                    </LineChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-xs text-[#64748B]">Loading weekly observations...</div>
                )}
              </div>
            </div>
          ))}
        </div>
        <p className="text-[11px] text-[#64748B]">These fictional demonstration observations are not actual municipal health statistics.</p>
      </section>

      )}

      {/* Responsive Table / Cards */}
      {loading ? (
        <div className="h-48 rounded-2xl bg-white border border-[#DCEEE8] animate-pulse" />
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-[#DCEEE8] bg-white p-8 text-center text-sm text-[#64748B]">
          {t.authority.municipalities.emptyState}
        </div>
      ) : (
        <div className="rounded-2xl border border-[#DCEEE8] bg-white shadow-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E2EFEA] bg-[#F8FCFA] text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                  <th className="px-4 py-3">{t.authority.municipalities.colNameCode}</th>
                  <th className="px-4 py-3">{t.authority.municipalities.colType}</th>
                  <th className="px-4 py-3">{t.authority.municipalities.colLocation}</th>
                  <th className="px-4 py-3">{t.authority.municipalities.colWards}</th>
                  <th className="px-4 py-3">{t.authority.municipalities.colCoords}</th>
                  <th className="px-4 py-3">{t.authority.municipalities.colStatus}</th>
                  <th className="px-4 py-3 text-right">{t.authority.municipalities.colActions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDF6F2] text-xs sm:text-sm">
                {items.map((m) => (
                  <tr key={m.id} className="hover:bg-[#F8FCFA]/80">
                    <td className="px-4 py-3">
                      <div className="font-bold text-[#183B36]">{m.name}</div>
                      <div className="font-mono text-[11px] text-[#0F766E]">{m.code}</div>
                    </td>
                    <td className="px-4 py-3 text-xs text-[#476761]">{m.local_body_type}</td>
                    <td className="px-4 py-3 text-xs text-[#476761]">
                      <div>{m.district_name}</div>
                      <div className="text-[11px] text-[#64748B]">
                        {m.state_name}, {m.country_code}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-semibold text-[#183B36]">
                      {m.active_ward_count}{' '}
                      <span className="text-[11px] font-normal text-[#64748B]">
                        ({m.ward_count})
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-[#64748B]">
                      {m.center_lat != null && m.center_lng != null ? (
                        <span className="inline-flex items-center gap-1 font-mono text-[11px]">
                          <MapPin className="h-3 w-3 text-[#0F766E]" />
                          {m.center_lat.toFixed(3)}, {m.center_lng.toFixed(3)}
                        </span>
                      ) : (
                        <span>{t.authority.municipalities.noCoords}</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            m.is_active
                              ? 'bg-[#E6F7F0] text-[#1D7A54]'
                              : 'bg-slate-200 text-slate-600'
                          }`}
                        >
                          {m.is_active ? t.common.activeBadge : t.common.inactiveBadge}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            m.is_verified
                              ? 'bg-[#EAF7F3] text-[#0F766E]'
                              : 'bg-[#FEF7EA] text-[#925B0E]'
                          }`}
                        >
                          {m.is_verified ? t.common.verifiedBadge : t.common.unverifiedBadge}
                        </span>
                        {m.is_demo_data && (
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-[#64748B]">
                            {t.common.demo}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            if (isAdmin) setSelectedMunicipalityId(m.id);
                            navigate('/authority/wards');
                          }}
                          className="rounded-lg border border-[#BFE3D8] bg-[#EAF7F3] px-2.5 py-1 text-[11px] font-semibold text-[#0F766E] hover:bg-[#D5EFE7]"
                        >
                          {t.authority.municipalities.manageWardsBtn}
                        </button>
                        {isAdmin && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEditModal(m)}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#DCEEE8] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#183B36] hover:bg-[#F8FCFA]"
                            >
                              <Edit3 className="h-3 w-3" />
                              {t.authority.municipalities.editBtn}
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleActive(m)}
                              className="rounded-lg border border-[#DCEEE8] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#64748B] hover:text-[#B93838]"
                            >
                              {m.is_active
                                ? t.authority.municipalities.deactivateBtn
                                : t.authority.municipalities.reactivateBtn}
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl border border-[#DCEEE8] bg-white p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-[#183B36]">
                {editing
                  ? t.authority.municipalities.modalEditTitle
                  : t.authority.municipalities.modalAddTitle}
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

            <form onSubmit={handleSave} className="space-y-3.5">
              {!editing && (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-[#183B36] mb-1">
                      {t.authority.municipalities.stateSelectLabel}
                    </label>
                    <select
                      value={formStateId}
                      onChange={(e) => {
                        const val = e.target.value;
                        setFormStateId(val);
                        if (val === '__NEW__') {
                          setFormDistrictId('__NEW__');
                        } else {
                          const firstD = districts.find((d) => d.state_id === val);
                          setFormDistrictId(firstD?.id || '__NEW__');
                        }
                      }}
                      className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3 py-2 text-sm"
                    >
                      {states.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({s.code})
                        </option>
                      ))}
                      <option value="__NEW__">{t.authority.municipalities.newStateOption}</option>
                    </select>
                  </div>

                  {formStateId === '__NEW__' && (
                    <div className="grid sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-[#183B36] mb-1">
                          {t.authority.municipalities.newStateNameLabel}
                        </label>
                        <input
                          type="text"
                          required
                          value={newStateName}
                          onChange={(e) => setNewStateName(e.target.value)}
                          className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#183B36] mb-1">
                          {t.authority.municipalities.newStateCodeLabel}
                        </label>
                        <input
                          type="text"
                          required
                          value={newStateCode}
                          onChange={(e) => setNewStateCode(e.target.value)}
                          className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3 py-2 text-sm uppercase"
                        />
                      </div>
                    </div>
                  )}
                </>
              )}

              {formStateId !== '__NEW__' && (
                <div>
                  <label className="block text-xs font-semibold text-[#183B36] mb-1">
                    {t.authority.municipalities.districtSelectLabel}
                  </label>
                  <select
                    value={formDistrictId}
                    onChange={(e) => setFormDistrictId(e.target.value)}
                    className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3 py-2 text-sm"
                  >
                    {(editing ? districts : modalDistricts).map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} ({d.state_name})
                      </option>
                    ))}
                    {!editing && (
                      <option value="__NEW__">{t.authority.municipalities.newDistrictOption}</option>
                    )}
                  </select>
                </div>
              )}

              {!editing && (formStateId === '__NEW__' || formDistrictId === '__NEW__') && (
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#183B36] mb-1">
                      {t.authority.municipalities.newDistrictNameLabel}
                    </label>
                    <input
                      type="text"
                      required
                      value={newDistrictName}
                      onChange={(e) => setNewDistrictName(e.target.value)}
                      className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#183B36] mb-1">
                      {t.authority.municipalities.newDistrictCodeLabel}
                    </label>
                    <input
                      type="text"
                      value={newDistrictCode}
                      onChange={(e) => setNewDistrictCode(e.target.value)}
                      className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3 py-2 text-sm uppercase"
                    />
                  </div>
                </div>
              )}

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#183B36] mb-1">
                    {t.authority.municipalities.nameLabel}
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
                    {t.authority.municipalities.codeLabel}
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

              <div>
                <label className="block text-xs font-semibold text-[#183B36] mb-1">
                  {t.authority.municipalities.typeLabel}
                </label>
                <select
                  value={formType}
                  onChange={(e) => setFormType(e.target.value as LocalBodyType)}
                  className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3 py-2 text-sm"
                >
                  {LOCAL_BODY_TYPES.map((tp) => (
                    <option key={tp} value={tp}>
                      {tp}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#183B36] mb-1">
                    {t.authority.municipalities.latLabel}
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
                    {t.authority.municipalities.lngLabel}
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
                  <span>{t.authority.municipalities.verifiedLabel}</span>
                </label>
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={formDemo}
                    onChange={(e) => setFormDemo(e.target.checked)}
                    className="h-4 w-4 accent-[#0F766E]"
                  />
                  <span>{t.authority.municipalities.demoLabel}</span>
                </label>
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={formActive}
                    onChange={(e) => setFormActive(e.target.checked)}
                    className="h-4 w-4 accent-[#0F766E]"
                  />
                  <span>{t.authority.municipalities.activeLabel}</span>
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
                  {saving ? t.authority.municipalities.savingBtn : t.authority.municipalities.saveBtn}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

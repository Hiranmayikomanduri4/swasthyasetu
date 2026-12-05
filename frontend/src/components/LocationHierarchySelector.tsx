import React, { useEffect, useState } from 'react';
import { AlertCircle, Loader2, MapPin, Navigation } from 'lucide-react';
import { useVoiceLanguage } from '../context/VoiceLanguageContext';
import { api, extractErrorMessage } from '../services/api';
import { DistrictItem, Municipality, PaginatedMunicipalities, StateItem, Ward } from '../types';

interface LocationHierarchySelectorProps {
  municipalityId: string;
  wardId: string;
  onMunicipalityChange: (municipalityId: string, municipality?: Municipality) => void;
  onWardChange: (wardId: string, ward?: Ward) => void;
  allowEmptyWard?: boolean;
  emptyWardLabel?: string;
  showGeolocationHelper?: boolean;
  disabled?: boolean;
  onWardsLoaded?: (wards: Ward[]) => void;
}

export const LocationHierarchySelector: React.FC<LocationHierarchySelectorProps> = ({
  municipalityId,
  wardId,
  onMunicipalityChange,
  onWardChange,
  allowEmptyWard = false,
  emptyWardLabel,
  showGeolocationHelper = true,
  disabled = false,
  onWardsLoaded,
}) => {
  const { t } = useVoiceLanguage();

  const [states, setStates] = useState<StateItem[]>([]);
  const [districts, setDistricts] = useState<DistrictItem[]>([]);
  const [municipalities, setMunicipalities] = useState<Municipality[]>([]);
  const [wards, setWards] = useState<Ward[]>([]);

  const [stateId, setStateId] = useState('');
  const [districtId, setDistrictId] = useState('');

  const [loadingStates, setLoadingStates] = useState(true);
  const [loadingDistricts, setLoadingDistricts] = useState(false);
  const [loadingMunis, setLoadingMunis] = useState(false);
  const [loadingWards, setLoadingWards] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [geoStatus, setGeoStatus] = useState<string | null>(null);
  const [suggestingGeo, setSuggestingGeo] = useState(false);
  const [hydratedMuniId, setHydratedMuniId] = useState<string>('');

  // 1. Load States
  useEffect(() => {
    let active = true;
    setLoadingStates(true);
    api
      .get<StateItem[]>('/states')
      .then((res) => {
        if (!active) return;
        setStates(Array.isArray(res.data) ? res.data : []);
      })
      .catch((err) => {
        if (!active) return;
        setErrorMsg(extractErrorMessage(err));
      })
      .finally(() => {
        if (active) setLoadingStates(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Hydrate parent State & District when initial municipalityId is provided (e.g., Profile / Report)
  useEffect(() => {
    if (!municipalityId || municipalityId === hydratedMuniId) return;
    let active = true;
    api
      .get<Municipality>(`/municipalities/${municipalityId}`)
      .then((res) => {
        if (!active) return;
        if (res.data.state_id) setStateId(res.data.state_id);
        if (res.data.district_id) setDistrictId(res.data.district_id);
        setHydratedMuniId(municipalityId);
      })
      .catch(() => {
        // ignore if initial ID no longer exists
      });
    return () => {
      active = false;
    };
  }, [municipalityId, hydratedMuniId]);

  // 2. Load Districts for State
  useEffect(() => {
    if (!stateId) {
      setDistricts([]);
      return;
    }
    let active = true;
    setLoadingDistricts(true);
    api
      .get<DistrictItem[]>('/districts', { params: { state_id: stateId } })
      .then((res) => {
        if (!active) return;
        setDistricts(Array.isArray(res.data) ? res.data : []);
      })
      .catch((err) => {
        if (!active) return;
        setErrorMsg(extractErrorMessage(err));
      })
      .finally(() => {
        if (active) setLoadingDistricts(false);
      });
    return () => {
      active = false;
    };
  }, [stateId]);

  // 3. Load Municipalities for District
  useEffect(() => {
    if (!districtId) {
      setMunicipalities([]);
      return;
    }
    let active = true;
    setLoadingMunis(true);
    api
      .get<PaginatedMunicipalities>('/municipalities', {
        params: { district_id: districtId, active_only: true, page_size: 200 },
      })
      .then((res) => {
        if (!active) return;
        setMunicipalities(Array.isArray(res.data?.items) ? res.data.items : []);
      })
      .catch((err) => {
        if (!active) return;
        setErrorMsg(extractErrorMessage(err));
      })
      .finally(() => {
        if (active) setLoadingMunis(false);
      });
    return () => {
      active = false;
    };
  }, [districtId]);

  // 4. Load Wards strictly for selected Municipality
  useEffect(() => {
    if (!municipalityId) {
      setWards([]);
      onWardsLoaded?.([]);
      return;
    }
    let active = true;
    setLoadingWards(true);
    api
      .get<Ward[]>(`/municipalities/${municipalityId}/wards`)
      .then((res) => {
        if (!active) return;
        const list = Array.isArray(res.data) ? res.data : [];
        setWards(list);
        onWardsLoaded?.(list);
      })
      .catch((err) => {
        if (!active) return;
        setWards([]);
        onWardsLoaded?.([]);
        setErrorMsg(extractErrorMessage(err));
      })
      .finally(() => {
        if (active) setLoadingWards(false);
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [municipalityId]);

  const handleStateSelect = (nextStateId: string) => {
    setErrorMsg(null);
    setStateId(nextStateId);
    setDistrictId('');
    setMunicipalities([]);
    setWards([]);
    setHydratedMuniId('');
    onMunicipalityChange('');
    onWardChange('');
  };

  const handleDistrictSelect = (nextDistrictId: string) => {
    setErrorMsg(null);
    setDistrictId(nextDistrictId);
    setWards([]);
    setHydratedMuniId('');
    onMunicipalityChange('');
    onWardChange('');
  };

  const handleMunicipalitySelect = (nextMuniId: string) => {
    setErrorMsg(null);
    setHydratedMuniId(nextMuniId);
    const chosen = municipalities.find((m) => m.id === nextMuniId);
    onMunicipalityChange(nextMuniId, chosen);
    onWardChange('');
  };

  const handleWardSelect = (nextWardId: string) => {
    const chosen = wards.find((w) => w.id === nextWardId);
    onWardChange(nextWardId, chosen);
  };

  const handleSuggestLocation = () => {
    if (!navigator.geolocation) {
      setGeoStatus(t.common.location.suggestDenied);
      return;
    }
    setSuggestingGeo(true);
    setGeoStatus(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        let matchedStateName = '';
        let matchedDistrictHint = '';

        // Broad regional bounding boxes only to suggest State/District; never assign a ward
        if (lat >= 15.6 && lat <= 19.9 && lng >= 77.2 && lng <= 81.4) {
          if (lat >= 16.0 && lat <= 16.95 && lng >= 80.1 && lng <= 81.2) {
            matchedStateName = 'Andhra Pradesh';
            matchedDistrictHint = lat >= 16.46 ? 'NTR' : 'Guntur';
          } else if (lat >= 17.0 && lat <= 19.8 && lng >= 77.2 && lng <= 81.0) {
            matchedStateName = 'Telangana';
          } else {
            matchedStateName = 'Andhra Pradesh';
          }
        }

        const matchedState = states.find(
          (s) => s.name.toLowerCase() === matchedStateName.toLowerCase()
        );
        if (matchedState) {
          handleStateSelect(matchedState.id);
          setGeoStatus(
            `${t.common.location.suggestMatchedPrefix} ${matchedState.name}${
              matchedDistrictHint ? ` (${matchedDistrictHint})` : ''
            }.`
          );
        } else {
          setGeoStatus(t.common.location.suggestNoMatch);
        }
        setSuggestingGeo(false);
      },
      () => {
        setGeoStatus(t.common.location.suggestDenied);
        setSuggestingGeo(false);
      },
      { enableHighAccuracy: false, timeout: 7000 }
    );
  };

  return (
    <div className="rounded-2xl border border-[#DCEEE8] bg-[#F8FCFA] p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#0F766E]">
          <MapPin className="h-3.5 w-3.5 shrink-0" />
          <span>{t.common.location.hierarchyHeading}</span>
        </div>

        {showGeolocationHelper && (
          <button
            type="button"
            disabled={disabled || suggestingGeo || loadingStates}
            onClick={handleSuggestLocation}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#BFE3D8] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0F766E] hover:bg-[#EAF7F3] disabled:opacity-60"
          >
            {suggestingGeo ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : (
              <Navigation className="h-3 w-3" />
            )}
            <span>
              {suggestingGeo ? t.common.location.suggestingLocation : t.common.location.suggestLocationBtn}
            </span>
          </button>
        )}
      </div>

      {geoStatus && (
        <div className="rounded-xl border border-[#DCEEE8] bg-white px-3 py-2 text-[11px] text-[#476761]">
          <div>{geoStatus}</div>
          <div className="mt-0.5 text-[#64748B]">{t.common.location.gpsWardDisclaimer}</div>
        </div>
      )}

      {errorMsg && (
        <div className="rounded-xl border border-[#F5C6C6] bg-[#FDF0F0] px-3 py-2 text-xs text-[#B93838]">
          {errorMsg}
        </div>
      )}

      <div className="grid sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-semibold text-[#183B36] mb-1">
            {t.common.location.countryLabel}
          </label>
          <input
            type="text"
            value={t.common.location.countryValue}
            disabled
            className="w-full rounded-xl border border-[#E2EFEA] bg-slate-50 px-3 py-2 text-xs sm:text-sm text-[#64748B]"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#183B36] mb-1">
            {t.common.location.stateLabel}
          </label>
          <select
            value={stateId}
            disabled={disabled || loadingStates}
            onChange={(e) => handleStateSelect(e.target.value)}
            className="w-full rounded-xl border border-[#CFE4DD] bg-white px-3 py-2 text-xs sm:text-sm focus:border-[#0F766E] focus:outline-none disabled:bg-slate-50"
          >
            <option value="">
              {loadingStates ? t.common.location.loadingStates : t.common.location.selectState}
            </option>
            {states.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.code})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#183B36] mb-1">
            {t.common.location.districtLabel}
          </label>
          <select
            value={districtId}
            disabled={disabled || !stateId || loadingDistricts}
            onChange={(e) => handleDistrictSelect(e.target.value)}
            className="w-full rounded-xl border border-[#CFE4DD] bg-white px-3 py-2 text-xs sm:text-sm focus:border-[#0F766E] focus:outline-none disabled:bg-slate-50"
          >
            <option value="">
              {loadingDistricts
                ? t.common.location.loadingDistricts
                : stateId && districts.length === 0
                ? t.common.location.noDistricts
                : t.common.location.selectDistrict}
            </option>
            {districts.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#183B36] mb-1">
            {t.common.location.municipalityLabel}
          </label>
          <select
            value={municipalityId}
            disabled={disabled || !districtId || loadingMunis}
            onChange={(e) => handleMunicipalitySelect(e.target.value)}
            className="w-full rounded-xl border border-[#CFE4DD] bg-white px-3 py-2 text-xs sm:text-sm focus:border-[#0F766E] focus:outline-none disabled:bg-slate-50"
          >
            <option value="">
              {loadingMunis
                ? t.common.location.loadingMunicipalities
                : districtId && municipalities.length === 0
                ? t.common.location.noMunicipalities
                : t.common.location.selectMunicipality}
            </option>
            {municipalities.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} {m.is_demo_data ? `(${t.common.demo})` : ''}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Ward Select */}
      <div>
        <label className="block text-xs font-semibold text-[#183B36] mb-1">
          {t.common.location.wardLabel}
        </label>
        <select
          value={wardId}
          disabled={disabled || !municipalityId || loadingWards || (wards.length === 0 && !allowEmptyWard)}
          onChange={(e) => handleWardSelect(e.target.value)}
          className="w-full rounded-xl border border-[#CFE4DD] bg-white px-3 py-2 text-xs sm:text-sm focus:border-[#0F766E] focus:outline-none disabled:bg-slate-50"
        >
          <option value="">
            {loadingWards
              ? t.common.location.loadingWards
              : allowEmptyWard && emptyWardLabel
              ? emptyWardLabel
              : t.common.location.selectWard}
          </option>
          {wards.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name} ({w.code})
            </option>
          ))}
        </select>

        {municipalityId && !loadingWards && wards.length === 0 && (
          <div className="mt-2 flex items-start gap-2 rounded-xl border border-[#F7DCA8] bg-[#FEF7EA] px-3 py-2.5 text-xs text-[#925B0E]">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold">{t.common.location.noVerifiedWardsTitle}</div>
              <div className="mt-0.5 leading-relaxed">{t.common.location.noVerifiedWardsDesc}</div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

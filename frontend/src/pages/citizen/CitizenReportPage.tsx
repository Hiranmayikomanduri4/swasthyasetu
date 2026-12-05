import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Droplets,
  MapPin,
  Navigation,
  Trash2,
  Upload,
  Waves,
  X,
} from 'lucide-react';
import { LeafletMap } from '../../components/LeafletMap';
import { LocationHierarchySelector } from '../../components/LocationHierarchySelector';
import { VoiceInputButton } from '../../components/VoiceInputButton';
import { useAuth } from '../../context/AuthContext';
import { useVoiceLanguage } from '../../context/VoiceLanguageContext';
import { translateCategory, translateStatus } from '../../i18n/translations';
import { api, extractErrorMessage } from '../../services/api';
import { Municipality, PaginatedMunicipalities, ReportCategory, ReportItem, ReportSeverity, Ward } from '../../types';

interface ReportFormValues {
  ward_id: string;
  category: ReportCategory;
  severity: ReportSeverity;
  location_text: string;
  title: string;
  description: string;
}

type GpsStatusKey = 'detecting' | 'unsupported' | 'requesting' | 'captured' | 'denied' | 'customPin';

const CATEGORY_ICONS: Record<ReportCategory, React.FC<{ className?: string }>> = {
  'Unsafe Water': Droplets,
  'Garbage Pileup': Trash2,
  'Open Drainage': Waves,
  'Other Hazard': AlertTriangle,
};

export const CitizenReportPage: React.FC = () => {
  const { user } = useAuth();
  const { t } = useVoiceLanguage();
  const [municipalities, setMunicipalities] = useState<Municipality[]>([]);
  const [municipalityId, setMunicipalityId] = useState<string>(() => user?.municipality_id || '');
  const [wards, setWards] = useState<Ward[]>([]);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsStatusKey, setGpsStatusKey] = useState<GpsStatusKey>('detecting');
  const [gpsManualMode, setGpsManualMode] = useState(false);

  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submittedReport, setSubmittedReport] = useState<ReportItem | null>(null);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ReportFormValues>({
    defaultValues: {
      ward_id: user?.ward_id || '',
      category: 'Unsafe Water',
      severity: 'High',
      location_text: '',
      title: '',
      description: '',
    },
  });

  const selectedWardId = watch('ward_id');
  const selectedCategory = watch('category');
  const locationTextValue = watch('location_text') || '';
  const titleValue = watch('title') || '';
  const descriptionValue = watch('description') || '';

  useEffect(() => {
    api
      .get<PaginatedMunicipalities>('/municipalities', {
        params: { active_only: true, page_size: 200 },
      })
      .then((res) => {
        const list = Array.isArray(res.data?.items) ? res.data.items : [];
        setMunicipalities(list);
        if (!municipalityId && user?.municipality_id) {
          setMunicipalityId(user.municipality_id);
        }
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.municipality_id]);

  useEffect(() => {
    if (!municipalityId) {
      setWards([]);
      return;
    }
    api
      .get<Ward[]>(`/municipalities/${municipalityId}/wards`)
      .then((res) => {
        const list = Array.isArray(res.data) ? res.data : [];
        setWards(list);
        const matchUserWard = list.find((w) => w.id === user?.ward_id);
        const nextWard = matchUserWard || list[0];
        if (nextWard) {
          setValue('ward_id', nextWard.id);
          if (
            gpsManualMode &&
            nextWard.center_lat != null &&
            nextWard.center_lng != null
          ) {
            setCoords({ lat: nextWard.center_lat, lng: nextWard.center_lng });
          }
        } else {
          setValue('ward_id', '');
        }
      })
      .catch(() => setWards([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [municipalityId, user?.ward_id]);

  const requestGps = () => {
    if (!navigator.geolocation) {
      setGpsStatusKey('unsupported');
      setGpsManualMode(true);
      return;
    }
    setGpsStatusKey('requesting');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        });
        setGpsStatusKey('captured');
        setGpsManualMode(false);
      },
      () => {
        setGpsStatusKey('denied');
        setGpsManualMode(true);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  useEffect(() => {
    requestGps();
  }, []);

  const gpsStatusTextMap: Record<GpsStatusKey, string> = {
    detecting: t.citizen.report.gpsDetecting,
    unsupported: t.citizen.report.gpsUnsupported,
    requesting: t.citizen.report.gpsRequesting,
    captured: t.citizen.report.gpsCaptured,
    denied: t.citizen.report.gpsDenied,
    customPin: t.citizen.report.gpsCustomPin,
  };

  const handleWardChange = (wardId: string) => {
    setValue('ward_id', wardId);
    const ward = wards.find((w) => w.id === wardId);
    if (ward && gpsManualMode && ward.center_lat != null && ward.center_lng != null) {
      setCoords({ lat: ward.center_lat, lng: ward.center_lng });
    }
  };

  const activeWardObj = wards.find((w) => w.id === selectedWardId);
  const activeMuniObj = municipalities.find((m) => m.id === municipalityId);
  const mapCenter: [number, number] = coords
    ? [coords.lat, coords.lng]
    : activeWardObj?.center_lat != null && activeWardObj?.center_lng != null
    ? [activeWardObj.center_lat, activeWardObj.center_lng]
    : activeMuniObj?.center_lat != null && activeMuniObj?.center_lng != null
    ? [activeMuniObj.center_lat, activeMuniObj.center_lng]
    : [16.5062, 80.648];

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoFile(file);
    const reader = new FileReader();
    reader.onload = () => setPhotoPreview(String(reader.result));
    reader.readAsDataURL(file);
  };

  const clearPhoto = () => {
    setPhotoFile(null);
    setPhotoPreview(null);
  };

  const onSubmit = async (values: ReportFormValues) => {
    setSubmitError(null);
    if (!values.ward_id) {
      setSubmitError(t.auth.wardRequiredMsg);
      return;
    }
    if (!coords) {
      setSubmitError(t.common.coordinatesUnavailable);
      return;
    }
    try {
      const formData = new FormData();
      if (municipalityId) formData.append('municipality_id', municipalityId);
      formData.append('ward_id', values.ward_id);
      formData.append('category', values.category);
      formData.append('severity', values.severity);
      formData.append('location_text', values.location_text);
      formData.append('latitude', String(coords.lat));
      formData.append('longitude', String(coords.lng));
      if (values.title.trim()) formData.append('title', values.title.trim());
      if (values.description.trim()) formData.append('description', values.description.trim());
      if (photoFile) formData.append('photo', photoFile);

      const res = await api.post<ReportItem>('/citizen/reports', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setSubmittedReport(res.data);
      clearPhoto();
      reset({
        ward_id: values.ward_id,
        category: 'Unsafe Water',
        severity: 'Medium',
        location_text: '',
        title: '',
        description: '',
      });
    } catch (err) {
      setSubmitError(extractErrorMessage(err, t.citizen.report.submitError));
    }
  };

  if (submittedReport) {
    return (
      <div className="mx-auto max-w-xl rounded-3xl border border-[#B7E8D4] bg-white p-6 sm:p-8 shadow-soft text-center space-y-5">
        <div className="mx-auto h-14 w-14 rounded-2xl bg-[#E6F7F0] text-[#36A477] flex items-center justify-center">
          <CheckCircle2 className="h-8 w-8" />
        </div>
        <div className="space-y-1">
          <span className="inline-block rounded-full bg-[#EAF7F3] px-3 py-1 text-xs font-bold text-[#0F766E]">
            {t.citizen.report.successReportId} {submittedReport.report_code}
          </span>
          <h1 className="text-2xl font-bold text-[#183B36] pt-1">
            {t.citizen.report.successTitle}
          </h1>
          <p className="text-sm text-[#64748B]">
            {t.citizen.report.successBodyPrefix} <strong>{submittedReport.ward_name}</strong>{' '}
            {t.citizen.report.successBodySuffix}
          </p>
        </div>

        <div className="rounded-2xl border border-[#DCEEE8] bg-[#F8FCFA] p-4 text-left text-xs sm:text-sm space-y-1.5">
          <div>
            <span className="font-semibold text-[#64748B]">{t.citizen.report.successCategory}</span>{' '}
            <span className="font-semibold text-[#183B36]">
              {translateCategory(submittedReport.category, t)}
            </span>
          </div>
          <div>
            <span className="font-semibold text-[#64748B]">{t.citizen.report.successLocation}</span>{' '}
            <span className="text-[#183B36]">{submittedReport.location_text}</span>
          </div>
          <div>
            <span className="font-semibold text-[#64748B]">{t.citizen.report.successStatus}</span>{' '}
            <span className="font-semibold text-[#0F766E]">
              {translateStatus(submittedReport.status, t)}
            </span>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
          <Link
            to="/citizen/my-reports"
            className="rounded-xl bg-[#0F766E] px-5 py-3 text-sm font-semibold text-white hover:bg-[#0D625B]"
          >
            {t.citizen.report.trackInMyReports}
          </Link>
          <button
            type="button"
            onClick={() => setSubmittedReport(null)}
            className="rounded-xl border border-[#CFE4DD] bg-white px-5 py-3 text-sm font-semibold text-[#0F766E] hover:bg-[#EAF7F3]"
          >
            {t.citizen.report.submitAnother}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-[#183B36]">{t.citizen.report.title}</h1>
        <p className="text-sm text-[#64748B] mt-1">{t.citizen.report.subtitle}</p>
      </div>

      {submitError && (
        <div className="rounded-xl border border-[#F5C6C6] bg-[#FDF0F0] px-4 py-3 text-xs sm:text-sm font-medium text-[#B93838]">
          {submitError}
        </div>
      )}

      <form
        onSubmit={handleSubmit(onSubmit)}
        className="rounded-3xl border border-[#D8ECE5] bg-white p-4 sm:p-6 shadow-card space-y-6"
      >
        {/* Step 1: Issue Category */}
        <div className="space-y-2.5">
          <label className="block text-sm font-bold text-[#183B36]">{t.citizen.report.step1}</label>
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
            {t.citizen.report.categories.map((cat) => {
              const catVal = cat.value as ReportCategory;
              const Icon = CATEGORY_ICONS[catVal];
              const active = selectedCategory === catVal;
              return (
                <button
                  key={cat.value}
                  type="button"
                  onClick={() => {
                    setValue('category', catVal);
                    setValue(
                      'severity',
                      catVal === 'Unsafe Water' || catVal === 'Open Drainage'
                        ? 'High'
                        : catVal === 'Garbage Pileup'
                          ? 'Medium'
                          : 'Low'
                    );
                  }}
                  className={`rounded-2xl border p-3.5 text-left transition-all ${active
                      ? 'border-[#0F766E] bg-[#EAF7F3] ring-2 ring-[#14B8A6]/30'
                      : 'border-[#DCEEE8] bg-[#F8FCFA] hover:border-[#14B8A6]'
                    }`}
                >
                  <Icon
                    className={`h-5 w-5 mb-1.5 ${active ? 'text-[#0F766E]' : 'text-[#64748B]'}`}
                  />
                  <div className="text-xs sm:text-sm font-bold text-[#183B36]">{cat.label}</div>
                  <div className="text-[11px] text-[#64748B] mt-0.5 leading-snug">{cat.desc}</div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Step 2: Photo Upload / Camera Capture */}
        <div className="space-y-2.5">
          <label className="block text-sm font-bold text-[#183B36]">{t.citizen.report.step2}</label>
          {photoPreview ? (
            <div className="relative rounded-2xl border border-[#CFE4DD] overflow-hidden bg-[#F8FCFA]">
              <img
                src={photoPreview}
                alt={t.citizen.report.selectedPreviewAlt}
                className="w-full max-h-64 object-cover"
              />
              <button
                type="button"
                onClick={clearPhoto}
                aria-label={t.citizen.report.removePhotoAria}
                className="absolute top-3 right-3 rounded-full bg-white/90 p-2 text-[#DC5555] shadow hover:bg-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 gap-3">
              <label className="flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[#BFE3D8] bg-[#F8FCFA] p-5 cursor-pointer hover:bg-[#EAF7F3]/60 transition-colors text-center">
                <Camera className="h-6 w-6 text-[#0F766E]" />
                <span className="text-xs sm:text-sm font-semibold text-[#0F766E]">
                  {t.citizen.report.takePhoto}
                </span>
                <span className="text-[11px] text-[#64748B]">{t.citizen.report.opensCamera}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  capture="environment"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>

              <label className="flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[#CFE4DD] bg-[#F8FCFA] p-5 cursor-pointer hover:bg-[#EAF7F3]/60 transition-colors text-center">
                <Upload className="h-6 w-6 text-[#14B8A6]" />
                <span className="text-xs sm:text-sm font-semibold text-[#183B36]">
                  {t.citizen.report.chooseGallery}
                </span>
                <span className="text-[11px] text-[#64748B]">{t.citizen.report.galleryHint}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
            </div>
          )}
        </div>

        {/* Step 3: Ward, Location & GPS */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-sm font-bold text-[#183B36]">{t.citizen.report.step3}</label>
            <button
              type="button"
              onClick={requestGps}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#EAF7F3] px-3 py-1.5 text-xs font-semibold text-[#0F766E] hover:bg-[#D5EFE7]"
            >
              <Navigation className="h-3.5 w-3.5" />
              <span>{t.citizen.report.detectGps}</span>
            </button>
          </div>

          <div className="rounded-xl border border-[#DCEEE8] bg-[#F8FCFA] px-3.5 py-2.5 text-xs text-[#476761] flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="h-4 w-4 text-[#0F766E] shrink-0" />
              <span>{gpsStatusTextMap[gpsStatusKey]}</span>
            </span>
            <span className="font-mono text-[11px] text-[#0F766E]">
              {coords ? `${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}` : t.common.coordinatesUnavailable}
            </span>
          </div>

          {!user?.municipality_id ? (
            <LocationHierarchySelector
              municipalityId={municipalityId}
              wardId={selectedWardId}
              onMunicipalityChange={(mId) => {
                setMunicipalityId(mId);
                setValue('ward_id', '');
              }}
              onWardChange={(wId) => handleWardChange(wId)}
              showGeolocationHelper={false}
            />
          ) : (
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#183B36] mb-1">
                  {t.common.location.municipalityLabel}
                </label>
                <select
                  value={municipalityId}
                  onChange={(e) => {
                    setMunicipalityId(e.target.value);
                    setValue('ward_id', '');
                  }}
                  className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3 py-2.5 text-sm focus:border-[#0F766E] focus:bg-white focus:outline-none"
                >
                  <option value="">{t.common.location.selectMunicipality}</option>
                  {municipalities.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#183B36] mb-1">
                  {t.citizen.report.wardLabel}
                </label>
                <select
                  value={selectedWardId}
                  disabled={!municipalityId || wards.length === 0}
                  onChange={(e) => handleWardChange(e.target.value)}
                  className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3 py-2.5 text-sm focus:border-[#0F766E] focus:bg-white focus:outline-none disabled:bg-slate-50"
                >
                  {wards.length === 0 ? (
                    <option value="">{t.common.location.noVerifiedWardsTitle}</option>
                  ) : (
                    wards.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name}
                      </option>
                    ))
                  )}
                </select>
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-[#183B36] mb-1">
              {t.citizen.report.severityLabel}
            </label>
            <select
              {...register('severity')}
              className="w-full sm:w-56 rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3 py-2.5 text-sm focus:border-[#0F766E] focus:bg-white focus:outline-none"
            >
              <option value="High">{t.citizen.report.severityHigh}</option>
              <option value="Medium">{t.citizen.report.severityMedium}</option>
              <option value="Low">{t.citizen.report.severityLow}</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#183B36] mb-1">
              {t.citizen.report.landmarkLabel}
            </label>
            <div className="flex items-start gap-2">
              <input
                type="text"
                placeholder={t.citizen.report.landmarkPlaceholder}
                {...register('location_text', {
                  required: t.citizen.report.landmarkRequired,
                  minLength: { value: 3, message: t.citizen.report.landmarkMinLength },
                })}
                className="flex-1 min-w-0 rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3.5 py-2.5 text-sm focus:border-[#0F766E] focus:bg-white focus:outline-none"
              />
              <VoiceInputButton
                value={locationTextValue}
                onChangeValue={(val) =>
                  setValue('location_text', val, { shouldDirty: true, shouldValidate: true })
                }
                fieldLabel={t.citizen.report.landmarkVoiceLabel}
                showLangToggle
              />
            </div>
            {errors.location_text && (
              <p className="mt-1 text-xs text-[#DC5555]">{errors.location_text.message}</p>
            )}
          </div>

          <div>
            <div className="text-xs text-[#64748B] mb-1.5">{t.citizen.report.mapHint}</div>
            <LeafletMap
              center={mapCenter}
              zoom={coords ? 15 : 11}
              pickable
              pickedCoords={coords}
              onPickLocation={(lat, lng) => {
                setCoords({ lat, lng });
                setGpsStatusKey('customPin');
              }}
              heightClass="h-52 sm:h-60"
            />
          </div>
        </div>

        {/* Step 4: Details */}
        <div className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-[#183B36] mb-1">
              {t.citizen.report.titleLabel}
            </label>
            <div className="flex items-start gap-2">
              <input
                type="text"
                placeholder={t.citizen.report.titlePlaceholder}
                {...register('title')}
                className="flex-1 min-w-0 rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3.5 py-2.5 text-sm focus:border-[#0F766E] focus:bg-white focus:outline-none"
              />
              <VoiceInputButton
                value={titleValue}
                onChangeValue={(val) =>
                  setValue('title', val, { shouldDirty: true, shouldValidate: true })
                }
                fieldLabel={t.citizen.report.titleVoiceLabel}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#183B36] mb-1">
              {t.citizen.report.detailsLabel}
            </label>
            <div className="flex items-start gap-2">
              <textarea
                rows={3}
                placeholder={t.citizen.report.detailsPlaceholder}
                {...register('description')}
                className="flex-1 min-w-0 rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3.5 py-2.5 text-sm focus:border-[#0F766E] focus:bg-white focus:outline-none"
              />
              <VoiceInputButton
                value={descriptionValue}
                onChangeValue={(val) =>
                  setValue('description', val, { shouldDirty: true, shouldValidate: true })
                }
                fieldLabel={t.citizen.report.detailsVoiceLabel}
                showLangToggle
              />
            </div>
          </div>
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full rounded-xl bg-[#0F766E] py-3.5 text-sm sm:text-base font-semibold text-white hover:bg-[#0D625B] disabled:opacity-60 transition-colors shadow-soft"
        >
          {isSubmitting ? t.citizen.report.submittingBtn : t.citizen.report.submitBtn}
        </button>
      </form>
    </div>
  );
};

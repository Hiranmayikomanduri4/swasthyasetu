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
import { useAuth } from '../../context/AuthContext';
import { api, extractErrorMessage } from '../../services/api';
import { ReportCategory, ReportItem, ReportSeverity, Ward } from '../../types';

interface ReportFormValues {
  ward_id: string;
  category: ReportCategory;
  severity: ReportSeverity;
  location_text: string;
  title: string;
  description: string;
}

const CATEGORIES: { value: ReportCategory; label: string; desc: string; icon: React.FC<{ className?: string }> }[] = [
  { value: 'Unsafe Water', label: 'Unsafe Water', desc: 'Muddy, smelly, or contaminated tap/well', icon: Droplets },
  { value: 'Garbage Pileup', label: 'Garbage Pileup', desc: 'Overflowing bins or uncollected waste', icon: Trash2 },
  { value: 'Open Drainage', label: 'Open Drainage', desc: 'Blocked drain or sewage overflow', icon: Waves },
  { value: 'Other Hazard', label: 'Other Hazard', desc: 'Stagnant puddles or vector breeding', icon: AlertTriangle },
];

export const CitizenReportPage: React.FC = () => {
  const { user } = useAuth();
  const [wards, setWards] = useState<Ward[]>([]);
  const [coords, setCoords] = useState<{ lat: number; lng: number }>({ lat: 17.392, lng: 78.481 });
  const [gpsStatus, setGpsStatus] = useState<string>('Detecting GPS location...');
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

  useEffect(() => {
    api.get<Ward[]>('/wards').then((res) => {
      setWards(res.data);
      const defaultWard = res.data.find((w) => w.id === user?.ward_id) || res.data[0];
      if (defaultWard) {
        setValue('ward_id', defaultWard.id);
        setCoords({ lat: defaultWard.center_lat, lng: defaultWard.center_lng });
      }
    });
  }, [setValue, user?.ward_id]);

  const requestGps = () => {
    if (!navigator.geolocation) {
      setGpsStatus('GPS is not supported on this browser. Please tap the map or select your ward.');
      setGpsManualMode(true);
      return;
    }
    setGpsStatus('Requesting device GPS coordinates...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        });
        setGpsStatus('GPS coordinates captured accurately.');
        setGpsManualMode(false);
      },
      () => {
        setGpsStatus('Location permission denied or unavailable. Tap the map below to set location manually.');
        setGpsManualMode(true);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  useEffect(() => {
    requestGps();
  }, []);

  const handleWardChange = (wardId: string) => {
    setValue('ward_id', wardId);
    const ward = wards.find((w) => w.id === wardId);
    if (ward && gpsManualMode) {
      setCoords({ lat: ward.center_lat, lng: ward.center_lng });
    }
  };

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
    try {
      const formData = new FormData();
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
      setSubmitError(extractErrorMessage(err, 'Failed to submit report. Please try again.'));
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
            Report ID: {submittedReport.report_code}
          </span>
          <h1 className="text-2xl font-bold text-[#183B36] pt-1">
            Issue Submitted Successfully
          </h1>
          <p className="text-sm text-[#64748B]">
            Your report has been logged for <strong>{submittedReport.ward_name}</strong> and queued
            for official verification.
          </p>
        </div>

        <div className="rounded-2xl border border-[#DCEEE8] bg-[#F8FCFA] p-4 text-left text-xs sm:text-sm space-y-1.5">
          <div>
            <span className="font-semibold text-[#64748B]">Category:</span>{' '}
            <span className="font-semibold text-[#183B36]">{submittedReport.category}</span>
          </div>
          <div>
            <span className="font-semibold text-[#64748B]">Location:</span>{' '}
            <span className="text-[#183B36]">{submittedReport.location_text}</span>
          </div>
          <div>
            <span className="font-semibold text-[#64748B]">Current Status:</span>{' '}
            <span className="font-semibold text-[#0F766E]">{submittedReport.status}</span>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
          <Link
            to="/citizen/my-reports"
            className="rounded-xl bg-[#0F766E] px-5 py-3 text-sm font-semibold text-white hover:bg-[#0D625B]"
          >
            Track in My Reports
          </Link>
          <button
            type="button"
            onClick={() => setSubmittedReport(null)}
            className="rounded-xl border border-[#CFE4DD] bg-white px-5 py-3 text-sm font-semibold text-[#0F766E] hover:bg-[#EAF7F3]"
          >
            Submit Another Report
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-[#183B36]">Report an Issue</h1>
        <p className="text-sm text-[#64748B] mt-1">
          Share water quality or sanitation hazards with local health authorities.
        </p>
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
          <label className="block text-sm font-bold text-[#183B36]">1. Select Issue Category *</label>
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
            {CATEGORIES.map((cat) => {
              const active = selectedCategory === cat.value;
              return (
                <button
                  key={cat.value}
                  type="button"
                  onClick={() => {
                    setValue('category', cat.value);
                    setValue(
                      'severity',
                      cat.value === 'Unsafe Water' || cat.value === 'Open Drainage'
                        ? 'High'
                        : cat.value === 'Garbage Pileup'
                        ? 'Medium'
                        : 'Low'
                    );
                  }}
                  className={`rounded-2xl border p-3.5 text-left transition-all ${
                    active
                      ? 'border-[#0F766E] bg-[#EAF7F3] ring-2 ring-[#14B8A6]/30'
                      : 'border-[#DCEEE8] bg-[#F8FCFA] hover:border-[#14B8A6]'
                  }`}
                >
                  <cat.icon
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
          <label className="block text-sm font-bold text-[#183B36]">
            2. Upload Photograph / Camera Capture
          </label>
          {photoPreview ? (
            <div className="relative rounded-2xl border border-[#CFE4DD] overflow-hidden bg-[#F8FCFA]">
              <img
                src={photoPreview}
                alt="Selected issue preview"
                className="w-full max-h-64 object-cover"
              />
              <button
                type="button"
                onClick={clearPhoto}
                aria-label="Remove photograph"
                className="absolute top-3 right-3 rounded-full bg-white/90 p-2 text-[#DC5555] shadow hover:bg-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 gap-3">
              <label className="flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[#BFE3D8] bg-[#F8FCFA] p-5 cursor-pointer hover:bg-[#EAF7F3]/60 transition-colors">
                <Camera className="h-6 w-6 text-[#0F766E]" />
                <span className="text-xs sm:text-sm font-semibold text-[#0F766E]">
                  Take Photo (Mobile Camera)
                </span>
                <span className="text-[11px] text-[#64748B]">Opens device camera</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  capture="environment"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>

              <label className="flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[#CFE4DD] bg-[#F8FCFA] p-5 cursor-pointer hover:bg-[#EAF7F3]/60 transition-colors">
                <Upload className="h-6 w-6 text-[#14B8A6]" />
                <span className="text-xs sm:text-sm font-semibold text-[#183B36]">
                  Choose from Gallery
                </span>
                <span className="text-[11px] text-[#64748B]">JPG, PNG, WEBP up to 8 MB</span>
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
            <label className="text-sm font-bold text-[#183B36]">3. Location &amp; Ward *</label>
            <button
              type="button"
              onClick={requestGps}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#EAF7F3] px-3 py-1.5 text-xs font-semibold text-[#0F766E] hover:bg-[#D5EFE7]"
            >
              <Navigation className="h-3.5 w-3.5" />
              <span>Detect GPS</span>
            </button>
          </div>

          <div className="rounded-xl border border-[#DCEEE8] bg-[#F8FCFA] px-3.5 py-2.5 text-xs text-[#476761] flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="h-4 w-4 text-[#0F766E] shrink-0" />
              <span>{gpsStatus}</span>
            </span>
            <span className="font-mono text-[11px] text-[#0F766E]">
              {coords.lat.toFixed(5)}, {coords.lng.toFixed(5)}
            </span>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#183B36] mb-1">Ward *</label>
              <select
                value={selectedWardId}
                onChange={(e) => handleWardChange(e.target.value)}
                className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3 py-2.5 text-sm focus:border-[#0F766E] focus:bg-white focus:outline-none"
              >
                {wards.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#183B36] mb-1">
                Perceived Severity
              </label>
              <select
                {...register('severity')}
                className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3 py-2.5 text-sm focus:border-[#0F766E] focus:bg-white focus:outline-none"
              >
                <option value="High">High — Urgent health risk</option>
                <option value="Medium">Medium — Needs timely attention</option>
                <option value="Low">Low — Preventive cleanup</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#183B36] mb-1">
              Street / Landmark / Spot Description *
            </label>
            <input
              type="text"
              placeholder="e.g., Handpump #4 near Primary School Gate"
              {...register('location_text', {
                required: 'Please provide a specific street or landmark',
                minLength: { value: 3, message: 'At least 3 characters' },
              })}
              className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3.5 py-2.5 text-sm focus:border-[#0F766E] focus:bg-white focus:outline-none"
            />
            {errors.location_text && (
              <p className="mt-1 text-xs text-[#DC5555]">{errors.location_text.message}</p>
            )}
          </div>

          <div>
            <div className="text-xs text-[#64748B] mb-1.5">
              Tap anywhere on the map to adjust the exact pin location:
            </div>
            <LeafletMap
              center={[coords.lat, coords.lng]}
              zoom={15}
              pickable
              pickedCoords={coords}
              onPickLocation={(lat, lng) => {
                setCoords({ lat, lng });
                setGpsStatus('Custom pin location selected on map.');
              }}
              heightClass="h-52 sm:h-60"
            />
          </div>
        </div>

        {/* Step 4: Details */}
        <div className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-[#183B36] mb-1">
              Short Summary Title (Optional)
            </label>
            <input
              type="text"
              placeholder="Auto-generated if left blank"
              {...register('title')}
              className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3.5 py-2.5 text-sm focus:border-[#0F766E] focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#183B36] mb-1">
              Additional Details (Optional)
            </label>
            <textarea
              rows={3}
              placeholder="Describe odor, color, duration, or number of households affected..."
              {...register('description')}
              className="w-full rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3.5 py-2.5 text-sm focus:border-[#0F766E] focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full rounded-xl bg-[#0F766E] py-3.5 text-sm sm:text-base font-semibold text-white hover:bg-[#0D625B] disabled:opacity-60 transition-colors shadow-soft"
        >
          {isSubmitting ? 'Submitting Report...' : 'Submit Report to Health Authority'}
        </button>
      </form>
    </div>
  );
};

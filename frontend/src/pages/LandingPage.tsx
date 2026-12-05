import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  Bell,
  CheckCircle2,
  Droplets,
  HeartPulse,
  MapPin,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import { Logo } from '../components/Logo';
import { VoiceLanguageSelector, useVoiceLanguage } from '../context/VoiceLanguageContext';
import { useAuth } from '../context/AuthContext';

interface HotspotConfig {
  id: 'healthcare' | 'clean-water' | 'sanitation' | 'community-safety';
  citizenPath: string;
  authorityPath: string;
  icon: React.FC<{ className?: string }>;
  imageUrl: string;
  positionClass: string;
}

interface FeatureConfig {
  id: 'geo-reporting' | 'ai-outbreak' | 'water-screening' | 'sanitation-alerts';
  icon: React.FC<{ className?: string }>;
  citizenPath: string;
  authorityPath: string;
  imageUrl: string;
  imageSrcSet: string;
}

const HERO_BG_URL =
  'https://images.unsplash.com/photo-1621781753671-27ff5af295e7?auto=format&fit=crop&w=1600&q=80';
const HERO_BG_SRCSET =
  'https://images.unsplash.com/photo-1621781753671-27ff5af295e7?auto=format&fit=crop&w=800&q=75 800w, https://images.unsplash.com/photo-1621781753671-27ff5af295e7?auto=format&fit=crop&w=1200&q=80 1200w, https://images.unsplash.com/photo-1621781753671-27ff5af295e7?auto=format&fit=crop&w=1600&q=80 1600w';

const HOTSPOT_CONFIGS: HotspotConfig[] = [
  {
    id: 'healthcare',
    citizenPath: '/citizen/alerts',
    authorityPath: '/authority/analytics',
    icon: HeartPulse,
    imageUrl: 'https://images.unsplash.com/photo-1576091160399-112ba8d25d1d?auto=format&fit=crop&w=1200&q=80',
    positionClass: 'top-[18%] left-[14%]',
  },
  {
    id: 'clean-water',
    citizenPath: '/citizen/report',
    authorityPath: '/authority/water-quality',
    icon: Droplets,
    imageUrl: 'https://images.unsplash.com/photo-1548839140-29a749e1cf4d?auto=format&fit=crop&w=1200&q=80',
    positionClass: 'top-[22%] right-[12%]',
  },
  {
    id: 'sanitation',
    citizenPath: '/citizen/feed',
    authorityPath: '/authority/reports',
    icon: Trash2,
    imageUrl: 'https://images.unsplash.com/photo-1758599668949-5118d71838fd?auto=format&fit=crop&w=1200&q=80',
    positionClass: 'bottom-[26%] left-[18%]',
  },
  {
    id: 'community-safety',
    citizenPath: '/citizen/home',
    authorityPath: '/authority/wards',
    icon: ShieldCheck,
    imageUrl: 'https://images.unsplash.com/photo-1621781753671-27ff5af295e7?auto=format&fit=crop&w=1200&q=80',
    positionClass: 'bottom-[24%] right-[14%]',
  },
];

const FEATURE_CONFIGS: FeatureConfig[] = [
  {
    id: 'geo-reporting',
    icon: MapPin,
    citizenPath: '/citizen/report',
    authorityPath: '/authority/reports',
    imageUrl: 'https://images.unsplash.com/photo-1672559987535-1b18331cfb6a?auto=format&fit=crop&w=900&q=80',
    imageSrcSet:
      'https://images.unsplash.com/photo-1672559987535-1b18331cfb6a?auto=format&fit=crop&w=480&q=75 480w, https://images.unsplash.com/photo-1672559987535-1b18331cfb6a?auto=format&fit=crop&w=900&q=80 900w',
  },
  {
    id: 'ai-outbreak',
    icon: Activity,
    citizenPath: '/citizen/home',
    authorityPath: '/authority/analytics',
    imageUrl: 'https://images.unsplash.com/photo-1519494026892-80bbd2d6fd0d?auto=format&fit=crop&w=900&q=80',
    imageSrcSet:
      'https://images.unsplash.com/photo-1519494026892-80bbd2d6fd0d?auto=format&fit=crop&w=480&q=75 480w, https://images.unsplash.com/photo-1519494026892-80bbd2d6fd0d?auto=format&fit=crop&w=900&q=80 900w',
  },
  {
    id: 'water-screening',
    icon: Droplets,
    citizenPath: '/citizen/feed',
    authorityPath: '/authority/water-quality',
    imageUrl: 'https://images.unsplash.com/photo-1538300342682-cf57afb97285?auto=format&fit=crop&w=900&q=80',
    imageSrcSet:
      'https://images.unsplash.com/photo-1538300342682-cf57afb97285?auto=format&fit=crop&w=480&q=75 480w, https://images.unsplash.com/photo-1538300342682-cf57afb97285?auto=format&fit=crop&w=900&q=80 900w',
  },
  {
    id: 'sanitation-alerts',
    icon: Bell,
    citizenPath: '/citizen/alerts',
    authorityPath: '/authority/alerts',
    imageUrl: 'https://images.unsplash.com/photo-1758599668234-68f52db62425?auto=format&fit=crop&w=900&q=80',
    imageSrcSet:
      'https://images.unsplash.com/photo-1758599668234-68f52db62425?auto=format&fit=crop&w=480&q=75 480w, https://images.unsplash.com/photo-1758599668234-68f52db62425?auto=format&fit=crop&w=900&q=80 900w',
  },
];

const AWARENESS_ICONS = [Droplets, Trash2, CheckCircle2, Users];

export const LandingPage: React.FC = () => {
  const { user } = useAuth();
  const { t } = useVoiceLanguage();
  const navigate = useNavigate();
  const [activeHotspotId, setActiveHotspotId] = useState<HotspotConfig['id']>('clean-water');

  const isAuthority = user?.role === 'AUTHORITY' || user?.role === 'ADMIN';

  const resolveDestination = (citizenPath: string, authorityPath: string) =>
    isAuthority ? authorityPath : citizenPath;

  const activeHotspot = useMemo(
    () => HOTSPOT_CONFIGS.find((h) => h.id === activeHotspotId) || HOTSPOT_CONFIGS[0],
    [activeHotspotId]
  );

  const activeHotspotCopy = t.landing.hotspots[activeHotspot.id];

  return (
    <div className="min-h-screen bg-[#F8FCFA] text-[#183B36] flex flex-col">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-[#D9EDE6] bg-white/95 backdrop-blur">
        <div className="mx-auto max-w-7xl px-3 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2 sm:gap-4">
          <Logo subtitle={t.common.brandSubtitleDefault} size="sm" />
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#64748B]">
            <a href="#features" className="hover:text-[#0F766E] transition-colors">
              {t.landing.navFeatures}
            </a>
            <a href="#workflow" className="hover:text-[#0F766E] transition-colors">
              {t.landing.navWorkflow}
            </a>
            <a href="#awareness" className="hover:text-[#0F766E] transition-colors">
              {t.landing.navAwareness}
            </a>
          </nav>
          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <VoiceLanguageSelector compact />
            <Link
              to="/citizen/login"
              className="rounded-xl px-2.5 sm:px-3.5 py-2 text-[11px] sm:text-sm font-semibold text-[#0F766E] bg-[#EAF7F3] hover:bg-[#D7F0E8] transition-colors whitespace-nowrap"
            >
              {t.common.citizenLogin}
            </Link>
            <Link
              to="/authority/login"
              className="rounded-xl px-2.5 sm:px-3.5 py-2 text-[11px] sm:text-sm font-semibold text-white bg-[#0F766E] hover:bg-[#0D625B] transition-colors shadow-sm whitespace-nowrap"
            >
              {t.common.authorityLogin}
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Section with Real Community Environment Photograph Background */}
        <section className="relative overflow-hidden py-12 sm:py-16 lg:py-20 border-b border-[#DCEEE8]">
          <img
            src={HERO_BG_URL}
            srcSet={HERO_BG_SRCSET}
            sizes="100vw"
            alt={t.landing.heroBgAlt}
            loading="eager"
            decoding="async"
            className="absolute inset-0 h-full w-full object-cover object-center"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-br from-[#F8FCFA]/95 via-[#EAF7F3]/90 to-[#0F766E]/35 backdrop-blur-[1px]"
          />

          <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 grid lg:grid-cols-12 gap-8 lg:gap-10 items-center">
            <div className="lg:col-span-6 space-y-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#BDE4D8] bg-white/95 px-3.5 py-1.5 text-xs font-semibold text-[#0F766E] shadow-sm">
                <Sparkles className="h-3.5 w-3.5 text-[#14B8A6] shrink-0" />
                <span>{t.landing.heroBadge}</span>
              </div>

              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-[#183B36] leading-tight">
                {t.landing.heroTitleLead}{' '}
                <span className="text-[#0F766E]">{t.landing.heroTitleAccent}</span>
              </h1>

              <p className="text-base sm:text-lg text-[#355650] max-w-2xl leading-relaxed">
                {t.landing.heroSubtitle}
              </p>

              <div className="flex flex-col sm:flex-row flex-wrap gap-3 pt-1">
                <Link
                  to="/citizen/register"
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-6 py-3.5 text-sm font-semibold text-white shadow-soft hover:bg-[#0D625B] transition-all"
                >
                  <span>{t.common.citizenRegistration}</span>
                  <ArrowRight className="h-4 w-4 shrink-0" />
                </Link>
                <Link
                  to="/citizen/login"
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#BFE3D8] bg-white px-6 py-3.5 text-sm font-semibold text-[#0F766E] hover:bg-[#EAF7F3] transition-all"
                >
                  <span>{t.common.citizenLogin}</span>
                </Link>
                <Link
                  to="/authority/login"
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-6 py-3.5 text-sm font-semibold text-[#183B36] hover:border-[#0F766E] hover:text-[#0F766E] transition-all"
                >
                  <ShieldCheck className="h-4 w-4 text-[#0F766E] shrink-0" />
                  <span>{t.common.authorityLogin}</span>
                </Link>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2 max-w-sm">
                <div className="rounded-xl bg-white/95 border border-[#DCEEE8] p-3 text-center shadow-card">
                  <div className="text-base sm:text-lg font-bold text-[#0F766E]">
                    {t.landing.statMlValue}
                  </div>
                  <div className="text-[11px] text-[#64748B] font-medium">
                    {t.landing.statMlLabel}
                  </div>
                </div>
                <div className="rounded-xl bg-white/95 border border-[#DCEEE8] p-3 text-center shadow-card">
                  <div className="text-base sm:text-lg font-bold text-[#0F766E]">
                    {t.landing.statWardValue}
                  </div>
                  <div className="text-[11px] text-[#64748B] font-medium">
                    {t.landing.statWardLabel}
                  </div>
                </div>
              </div>
            </div>

            {/* Interactive Photographic Homepage Visual */}
            <div className="lg:col-span-6">
              <div className="rounded-3xl border border-[#CFE8DF] bg-white/95 p-4 sm:p-5 shadow-soft space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#0F766E]">
                    {t.landing.explorerTitle}
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EAF7F3] px-2.5 py-1 text-xs font-semibold text-[#0F766E]">
                    <span className="h-2 w-2 rounded-full bg-[#36A477]" />
                    {t.landing.explorerHint}
                  </span>
                </div>

                {/* Real Photograph Stage with React Hotspot Overlays */}
                <div className="relative aspect-[16/10] w-full overflow-hidden rounded-2xl border border-[#DCEEE8] bg-[#183B36]">
                  <img
                    key={activeHotspot.id}
                    src={activeHotspot.imageUrl}
                    alt={activeHotspotCopy.imageAlt}
                    loading="eager"
                    decoding="async"
                    className="h-full w-full object-cover transition-opacity duration-300"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-[#0F2F2A]/85 via-[#0F2F2A]/25 to-[#0F2F2A]/20"
                  />

                  {/* Clickable Interactive Hotspots (Desktop & Tablet Overlay) */}
                  {HOTSPOT_CONFIGS.map((spot) => {
                    const copy = t.landing.hotspots[spot.id];
                    const isActive = spot.id === activeHotspot.id;
                    const dest = resolveDestination(spot.citizenPath, spot.authorityPath);
                    return (
                      <button
                        key={spot.id}
                        type="button"
                        onMouseEnter={() => setActiveHotspotId(spot.id)}
                        onFocus={() => setActiveHotspotId(spot.id)}
                        onClick={() => navigate(dest)}
                        aria-label={`${copy.label}: ${copy.shortDesc}. ${t.landing.hotspotOpenSuffix}`}
                        className={`hidden sm:inline-flex absolute ${spot.positionClass} items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold shadow-md transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-white ${
                          isActive
                            ? 'bg-[#0F766E] text-white scale-105 ring-2 ring-[#99F6E4]'
                            : 'bg-white/95 text-[#183B36] hover:bg-[#0F766E] hover:text-white hover:scale-105'
                        }`}
                      >
                        <spot.icon className="h-3.5 w-3.5 shrink-0" />
                        <span>{copy.label}</span>
                      </button>
                    );
                  })}

                  {/* Active Hotspot Caption Overlay */}
                  <div className="absolute inset-x-0 bottom-0 p-3.5 sm:p-4 text-white flex items-end justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-[#99F6E4]">
                        {activeHotspotCopy.label} &bull; {activeHotspotCopy.shortDesc}
                      </div>
                      <p className="text-xs sm:text-sm text-white/95 line-clamp-2 mt-0.5">
                        {activeHotspotCopy.detail}
                      </p>
                    </div>
                    <Link
                      to={resolveDestination(activeHotspot.citizenPath, activeHotspot.authorityPath)}
                      className="shrink-0 inline-flex items-center gap-1 rounded-xl bg-[#14B8A6] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#0F766E] transition-colors"
                    >
                      <span>{t.landing.exploreBtn}</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>

                {/* Mobile-Friendly & Accessible Interactive Hotspot Cards */}
                <div className="grid grid-cols-2 gap-2.5">
                  {HOTSPOT_CONFIGS.map((spot) => {
                    const copy = t.landing.hotspots[spot.id];
                    const isActive = spot.id === activeHotspot.id;
                    const dest = resolveDestination(spot.citizenPath, spot.authorityPath);
                    return (
                      <Link
                        key={spot.id}
                        to={dest}
                        onMouseEnter={() => setActiveHotspotId(spot.id)}
                        onFocus={() => setActiveHotspotId(spot.id)}
                        className={`group rounded-2xl border p-3 transition-all flex items-start gap-2.5 ${
                          isActive
                            ? 'border-[#0F766E] bg-[#EAF7F3] shadow-sm'
                            : 'border-[#DCEEE8] bg-[#F8FCFA] hover:border-[#14B8A6] hover:bg-white'
                        }`}
                      >
                        <div
                          className={`h-9 w-9 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                            isActive
                              ? 'bg-[#0F766E] text-white'
                              : 'bg-white text-[#0F766E] border border-[#DCEEE8] group-hover:bg-[#0F766E] group-hover:text-white'
                          }`}
                        >
                          <spot.icon className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs sm:text-sm font-bold text-[#183B36] flex items-center gap-1">
                            <span className="leading-snug">{copy.label}</span>
                            <ArrowRight className="h-3 w-3 text-[#0F766E] opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                          </div>
                          <div className="text-[11px] text-[#64748B] leading-snug">
                            {copy.shortDesc}
                          </div>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Features Overview with Real Photographs */}
        <section id="features" className="py-14 bg-white border-b border-[#E2F1EC]">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <span className="text-xs font-bold uppercase tracking-wider text-[#0F766E]">
                {t.landing.featuresKicker}
              </span>
              <h2 className="mt-2 text-2xl sm:text-3xl font-bold text-[#183B36]">
                {t.landing.featuresHeading}
              </h2>
            </div>

            <div className="mt-8 grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {FEATURE_CONFIGS.map((feat) => {
                const copy = t.landing.features[feat.id];
                const dest = resolveDestination(feat.citizenPath, feat.authorityPath);
                return (
                  <Link
                    key={feat.id}
                    to={dest}
                    className="group rounded-2xl border border-[#DCEEE8] bg-[#F8FCFA] overflow-hidden hover:border-[#14B8A6] hover:shadow-soft transition-all flex flex-col"
                  >
                    <div className="relative h-44 w-full overflow-hidden bg-[#EAF7F3]">
                      <img
                        src={feat.imageUrl}
                        srcSet={feat.imageSrcSet}
                        sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
                        alt={copy.imageAlt}
                        loading="lazy"
                        decoding="async"
                        className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                      <div
                        aria-hidden="true"
                        className="absolute inset-0 bg-gradient-to-t from-[#183B36]/60 via-transparent to-transparent"
                      />
                      <span className="absolute bottom-2.5 left-3 inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-0.5 text-[11px] font-bold text-[#0F766E] shadow-sm">
                        <feat.icon className="h-3 w-3 shrink-0" />
                        <span>{copy.badge}</span>
                      </span>
                    </div>

                    <div className="p-5 flex-1 flex flex-col justify-between space-y-3">
                      <div>
                        <h3 className="text-base font-bold text-[#183B36] group-hover:text-[#0F766E] transition-colors">
                          {copy.title}
                        </h3>
                        <p className="mt-2 text-sm text-[#64748B] leading-relaxed">{copy.desc}</p>
                      </div>
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0F766E]">
                        <span>{copy.actionLabel}</span>
                        <ArrowRight className="h-3.5 w-3.5 group-hover:translate-x-0.5 transition-transform" />
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section id="workflow" className="py-14 bg-[#F8FCFA]">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-2xl mx-auto">
              <span className="text-xs font-bold uppercase tracking-wider text-[#0F766E]">
                {t.landing.workflowKicker}
              </span>
              <h2 className="mt-2 text-2xl sm:text-3xl font-bold text-[#183B36]">
                {t.landing.workflowHeading}
              </h2>
            </div>

            <div className="mt-10 grid sm:grid-cols-2 lg:grid-cols-5 gap-4">
              {t.landing.workflowSteps.map((s) => (
                <div
                  key={s.step}
                  className="rounded-2xl border border-[#DCEEE8] bg-white p-5 shadow-card"
                >
                  <span className="inline-block rounded-lg bg-[#EAF7F3] px-2.5 py-1 text-xs font-extrabold text-[#0F766E]">
                    {t.landing.stepPrefix} {s.step}
                  </span>
                  <h3 className="mt-3 text-base font-bold text-[#183B36]">{s.title}</h3>
                  <p className="mt-1.5 text-sm text-[#64748B]">{s.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Public Health Awareness Section with Real Community Photography */}
        <section id="awareness" className="py-14 bg-white border-t border-[#E2F1EC]">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 grid lg:grid-cols-2 gap-8 items-center">
            <div className="space-y-5">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-[#0F766E]">
                  {t.landing.awarenessKicker}
                </span>
                <h2 className="mt-2 text-2xl sm:text-3xl font-bold text-[#183B36]">
                  {t.landing.awarenessHeading}
                </h2>
                <p className="mt-3 text-sm sm:text-base text-[#64748B] leading-relaxed">
                  {t.landing.awarenessBody}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="relative overflow-hidden rounded-2xl border border-[#DCEEE8] h-36 sm:h-40">
                  <img
                    src="https://images.unsplash.com/photo-1548839140-29a749e1cf4d?auto=format&fit=crop&w=700&q=80"
                    alt={t.landing.awarenessPhotoWaterAlt}
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full object-cover"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#183B36]/80 to-transparent px-3 py-2 text-xs font-semibold text-white">
                    {t.landing.awarenessPhotoWater}
                  </div>
                </div>
                <div className="relative overflow-hidden rounded-2xl border border-[#DCEEE8] h-36 sm:h-40">
                  <img
                    src="https://images.unsplash.com/photo-1758599668949-5118d71838fd?auto=format&fit=crop&w=700&q=80"
                    alt={t.landing.awarenessPhotoCleanAlt}
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full object-cover"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#183B36]/80 to-transparent px-3 py-2 text-xs font-semibold text-white">
                    {t.landing.awarenessPhotoClean}
                  </div>
                </div>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              {t.landing.awarenessTips.map((tip, idx) => {
                const TipIcon = AWARENESS_ICONS[idx] || Droplets;
                return (
                  <div
                    key={tip.title}
                    className="rounded-2xl border border-[#DCEEE8] bg-[#F8FCFA] p-4"
                  >
                    <TipIcon className="h-5 w-5 text-[#0F766E] mb-2" />
                    <h3 className="text-sm font-bold text-[#183B36]">{tip.title}</h3>
                    <p className="mt-1 text-xs text-[#64748B] leading-relaxed">{tip.text}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#D9EDE6] bg-[#EAF7F3]/60 py-6">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#64748B]">
          <div>
            <strong className="text-[#183B36]">SwasthyaSetu</strong> — {t.landing.footerBrandDesc}
          </div>
          <div>{t.landing.footerNotice}</div>
        </div>
      </footer>
    </div>
  );
};

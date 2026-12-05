import React from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  Bell,
  CheckCircle2,
  Droplets,
  MapPin,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import { Logo } from '../components/Logo';

export const LandingPage: React.FC = () => {
  return (
    <div className="min-h-screen bg-[#F8FCFA] text-[#183B36] flex flex-col">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-[#D9EDE6] bg-white/95 backdrop-blur">
        <div className="mx-auto max-w-7xl px-3 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2 sm:gap-4">
          <Logo subtitle="Public Health & Sanitation" size="sm" />
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#64748B]">
            <a href="#features" className="hover:text-[#0F766E] transition-colors">
              Features
            </a>
            <a href="#workflow" className="hover:text-[#0F766E] transition-colors">
              How It Works
            </a>
            <a href="#awareness" className="hover:text-[#0F766E] transition-colors">
              Health Guidance
            </a>
          </nav>
          <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
            <Link
              to="/citizen/login"
              className="rounded-xl px-2.5 sm:px-3.5 py-2 text-[11px] sm:text-sm font-semibold text-[#0F766E] bg-[#EAF7F3] hover:bg-[#D7F0E8] transition-colors whitespace-nowrap"
            >
              Citizen Login
            </Link>
            <Link
              to="/authority/login"
              className="rounded-xl px-2.5 sm:px-3.5 py-2 text-[11px] sm:text-sm font-semibold text-white bg-[#0F766E] hover:bg-[#0D625B] transition-colors shadow-sm whitespace-nowrap"
            >
              Authority Login
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Section */}
        <section className="relative overflow-hidden bg-gradient-to-b from-[#EAF7F3] via-[#F8FCFA] to-[#F8FCFA] py-12 sm:py-20">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 grid lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-7 space-y-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#BDE4D8] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#0F766E] shadow-sm">
                <Sparkles className="h-3.5 w-3.5 text-[#14B8A6]" />
                <span>AI-Integrated Community Health &amp; Sanitation Platform</span>
              </div>

              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-[#183B36] leading-tight">
                Connecting Communities.{' '}
                <span className="text-[#0F766E]">Preventing Health Risks.</span>
              </h1>

              <p className="text-base sm:text-lg text-[#476761] max-w-2xl leading-relaxed">
                SwasthyaSetu empowers semi-urban and rural communities to report unsafe drinking
                water and sanitation hazards in seconds—while helping public health authorities
                detect outbreak risks early using Machine Learning and issue ward-level advisories.
              </p>

              <div className="flex flex-col sm:flex-row flex-wrap gap-3 pt-2">
                <Link
                  to="/citizen/register"
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-6 py-3.5 text-sm font-semibold text-white shadow-soft hover:bg-[#0D625B] transition-all"
                >
                  <span>Citizen Registration</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  to="/citizen/login"
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#BFE3D8] bg-white px-6 py-3.5 text-sm font-semibold text-[#0F766E] hover:bg-[#EAF7F3] transition-all"
                >
                  <span>Citizen Login</span>
                </Link>
                <Link
                  to="/authority/login"
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-6 py-3.5 text-sm font-semibold text-[#183B36] hover:border-[#0F766E] hover:text-[#0F766E] transition-all"
                >
                  <ShieldCheck className="h-4 w-4 text-[#0F766E]" />
                  <span>Authority Login</span>
                </Link>
              </div>

              <div className="grid grid-cols-3 gap-3 pt-4 max-w-lg">
                <div className="rounded-xl bg-white border border-[#DCEEE8] p-3 text-center shadow-card">
                  <div className="text-lg sm:text-xl font-bold text-[#0F766E]">5 Screens</div>
                  <div className="text-[11px] text-[#64748B] font-medium">Citizen Mobile App</div>
                </div>
                <div className="rounded-xl bg-white border border-[#DCEEE8] p-3 text-center shadow-card">
                  <div className="text-lg sm:text-xl font-bold text-[#0F766E]">2 ML Models</div>
                  <div className="text-[11px] text-[#64748B] font-medium">Outbreak &amp; Water</div>
                </div>
                <div className="rounded-xl bg-white border border-[#DCEEE8] p-3 text-center shadow-card">
                  <div className="text-lg sm:text-xl font-bold text-[#0F766E]">Ward-Wise</div>
                  <div className="text-[11px] text-[#64748B] font-medium">Live Advisories</div>
                </div>
              </div>
            </div>

            {/* Visual Preview Card */}
            <div className="lg:col-span-5">
              <div className="rounded-3xl border border-[#CFE8DF] bg-white p-5 sm:p-6 shadow-soft space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#0F766E]">
                    Live Platform Snapshot
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#EAF7F3] px-2.5 py-1 text-xs font-semibold text-[#0F766E]">
                    <span className="h-2 w-2 rounded-full bg-[#36A477]" />
                    Community Service Project
                  </span>
                </div>

                <div className="rounded-2xl border border-[#F5C6C6] bg-[#FDF0F0] p-4">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-semibold text-[#B93838]">
                        WARD RISK MONITORING
                      </div>
                      <div className="text-base font-bold text-[#183B36] mt-0.5">
                        Ward-Level AI Outbreak Early Warning
                      </div>
                    </div>
                    <span className="rounded-full bg-[#DC5555] px-3 py-1 text-xs font-bold text-white shrink-0">
                      Low / Med / High
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-[#64748B] leading-relaxed">
                    Combines citizen sanitation reports, water turbidity/pH screening, and local
                    case observations into actionable ward risk scores.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-2xl bg-[#F8FCFA] border border-[#DCEEE8] p-3.5">
                    <Droplets className="h-5 w-5 text-[#0F766E] mb-2" />
                    <div className="text-sm font-bold">Water Screening</div>
                    <div className="text-xs text-[#64748B] mt-0.5">
                      ML classification of pH, turbidity &amp; TDS samples
                    </div>
                  </div>
                  <div className="rounded-2xl bg-[#F8FCFA] border border-[#DCEEE8] p-3.5">
                    <MapPin className="h-5 w-5 text-[#14B8A6] mb-2" />
                    <div className="text-sm font-bold">Geo-Tagged Issues</div>
                    <div className="text-xs text-[#64748B] mt-0.5">
                      GPS + photo capture with 4-stage resolution tracking
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Features Overview */}
        <section id="features" className="py-14 bg-white border-y border-[#E2F1EC]">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <span className="text-xs font-bold uppercase tracking-wider text-[#0F766E]">
                Platform Capabilities
              </span>
              <h2 className="mt-2 text-2xl sm:text-3xl font-bold text-[#183B36]">
                Designed for Semi-Urban &amp; Rural Public Health Resilience
              </h2>
            </div>

            <div className="mt-8 grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {[
                {
                  icon: MapPin,
                  title: 'Geo-Tagged Reporting',
                  desc: 'Citizens capture photos and GPS coordinates for unsafe water, open drainage, or garbage pileups in under 60 seconds.',
                },
                {
                  icon: Activity,
                  title: 'AI Outbreak Prediction',
                  desc: 'Scikit-learn models analyze sanitation complaints, water quality, and symptom trends to flag high-risk wards early.',
                },
                {
                  icon: Droplets,
                  title: 'ML Water Screening',
                  desc: 'Health officials screen pH, turbidity, and TDS values into Safe, Needs Further Testing, or Unsafe triage categories.',
                },
                {
                  icon: Bell,
                  title: 'Localized Health Alerts',
                  desc: 'Targeted boil-water advisories, ORS guidance, and sanitation camp updates reach residents in affected wards.',
                },
              ].map((feat) => (
                <div
                  key={feat.title}
                  className="rounded-2xl border border-[#DCEEE8] bg-[#F8FCFA] p-5 hover:border-[#14B8A6] transition-colors"
                >
                  <div className="h-10 w-10 rounded-xl bg-[#EAF7F3] text-[#0F766E] flex items-center justify-center mb-4">
                    <feat.icon className="h-5 w-5" />
                  </div>
                  <h3 className="text-base font-bold text-[#183B36]">{feat.title}</h3>
                  <p className="mt-2 text-sm text-[#64748B] leading-relaxed">{feat.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section id="workflow" className="py-14 bg-[#F8FCFA]">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-2xl mx-auto">
              <span className="text-xs font-bold uppercase tracking-wider text-[#0F766E]">
                End-to-End Workflow
              </span>
              <h2 className="mt-2 text-2xl sm:text-3xl font-bold text-[#183B36]">
                From Community Report to Preventive Public Action
              </h2>
            </div>

            <div className="mt-10 grid sm:grid-cols-2 lg:grid-cols-5 gap-4">
              {[
                { step: '01', title: 'Citizen Reports', text: 'Photo, category & GPS logged securely.' },
                { step: '02', title: 'Data Stored', text: 'Saved in PostgreSQL with ward mapping.' },
                { step: '03', title: 'AI/ML Analysis', text: 'Outbreak & water risk indicators computed.' },
                { step: '04', title: 'Official Action', text: 'Authority verifies, schedules & resolves.' },
                { step: '05', title: 'Ward Advisories', text: 'Citizens receive alerts & live tracker updates.' },
              ].map((s) => (
                <div
                  key={s.step}
                  className="rounded-2xl border border-[#DCEEE8] bg-white p-5 shadow-card"
                >
                  <span className="inline-block rounded-lg bg-[#EAF7F3] px-2.5 py-1 text-xs font-extrabold text-[#0F766E]">
                    STEP {s.step}
                  </span>
                  <h3 className="mt-3 text-base font-bold text-[#183B36]">{s.title}</h3>
                  <p className="mt-1.5 text-sm text-[#64748B]">{s.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Public Health Awareness Section */}
        <section id="awareness" className="py-14 bg-white border-t border-[#E2F1EC]">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 grid lg:grid-cols-2 gap-8 items-center">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-[#0F766E]">
                Public Health &amp; Sanitation Awareness
              </span>
              <h2 className="mt-2 text-2xl sm:text-3xl font-bold text-[#183B36]">
                Simple Preventive Steps Protect Entire Wards
              </h2>
              <p className="mt-3 text-sm sm:text-base text-[#64748B] leading-relaxed">
                Waterborne illnesses such as acute diarrhoea, cholera, and typhoid spread rapidly
                when contaminated water mixes with open drainage. Community vigilance paired with
                timely municipal sanitation prevents outbreaks before they escalate.
              </p>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              {[
                {
                  icon: Droplets,
                  title: 'Boil Unsafe Water',
                  text: 'Bring doubtful tap or borewell water to a rolling boil for at least 1 minute before drinking.',
                },
                {
                  icon: Trash2,
                  title: 'Report Open Drains',
                  text: 'Flag clogged drains and garbage pileups promptly so sanitation crews can clear them.',
                },
                {
                  icon: CheckCircle2,
                  title: 'Use ORS Early',
                  text: 'Administer Oral Rehydration Salts promptly for dehydration and visit a health clinic.',
                },
                {
                  icon: Users,
                  title: 'Verify Advisories',
                  text: 'Check SwasthyaSetu ward alerts regularly after heavy rainfall or water-line repairs.',
                },
              ].map((tip) => (
                <div
                  key={tip.title}
                  className="rounded-2xl border border-[#DCEEE8] bg-[#F8FCFA] p-4"
                >
                  <tip.icon className="h-5 w-5 text-[#0F766E] mb-2" />
                  <h3 className="text-sm font-bold text-[#183B36]">{tip.title}</h3>
                  <p className="mt-1 text-xs text-[#64748B] leading-relaxed">{tip.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#D9EDE6] bg-[#EAF7F3]/60 py-6">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#64748B]">
          <div>
            <strong className="text-[#183B36]">SwasthyaSetu</strong> — AI-Integrated Health and
            Sanitation Monitoring Platform for Community Wellbeing.
          </div>
          <div>Community Service Project • Demonstration datasets clearly labelled in-app</div>
        </div>
      </footer>
    </div>
  );
};

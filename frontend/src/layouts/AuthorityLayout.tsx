import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Activity,
  Bell,
  Building2,
  ClipboardCheck,
  Droplets,
  LayoutDashboard,
  Lock,
  LogOut,
  Map,
  Menu,
  ShieldCheck,
  User as UserIcon,
  X,
} from 'lucide-react';
import { Logo } from '../components/Logo';
import { useAuth } from '../context/AuthContext';
import { VoiceLanguageSelector, useVoiceLanguage } from '../context/VoiceLanguageContext';
import { translateRole } from '../i18n/translations';
import { api } from '../services/api';
import { Municipality, PaginatedMunicipalities } from '../types';

export interface AuthorityScopeContextValue {
  selectedMunicipalityId: string;
  setSelectedMunicipalityId: (id: string) => void;
  municipalities: Municipality[];
  loadingMunicipalities: boolean;
  refreshMunicipalities: () => Promise<void>;
  isLockedToMunicipality: boolean;
  activeMunicipality: Municipality | null;
}

const AuthorityScopeContext = createContext<AuthorityScopeContextValue | undefined>(undefined);

export function useAuthorityScope(): AuthorityScopeContextValue {
  const ctx = useContext(AuthorityScopeContext);
  if (!ctx) {
    throw new Error('useAuthorityScope must be used inside AuthorityLayout');
  }
  return ctx;
}

export const AuthorityLayout: React.FC = () => {
  const { user, logout } = useAuth();
  const { t } = useVoiceLanguage();
  const navigate = useNavigate();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const isLockedToMunicipality = user?.role === 'AUTHORITY';
  const [municipalities, setMunicipalities] = useState<Municipality[]>([]);
  const [loadingMunicipalities, setLoadingMunicipalities] = useState(true);
  const [selectedMunicipalityId, setSelectedMunicipalityIdState] = useState<string>(
    () => (user?.role === 'AUTHORITY' && user?.municipality_id ? user.municipality_id : '')
  );

  const refreshMunicipalities = useCallback(async () => {
    setLoadingMunicipalities(true);
    try {
      const res = await api.get<PaginatedMunicipalities>('/municipalities', {
        params: { active_only: false, include_inactive: true, page_size: 200 },
      });
      setMunicipalities(Array.isArray(res.data?.items) ? res.data.items : []);
    } catch {
      setMunicipalities([]);
    } finally {
      setLoadingMunicipalities(false);
    }
  }, []);

  useEffect(() => {
    refreshMunicipalities();
  }, [refreshMunicipalities]);

  useEffect(() => {
    if (isLockedToMunicipality) {
      setSelectedMunicipalityIdState(user?.municipality_id || '');
    }
  }, [isLockedToMunicipality, user?.municipality_id]);

  const setSelectedMunicipalityId = useCallback(
    (nextId: string) => {
      if (isLockedToMunicipality) return;
      setSelectedMunicipalityIdState(nextId);
    },
    [isLockedToMunicipality]
  );

  const activeMunicipality =
    municipalities.find((m) => m.id === selectedMunicipalityId) || null;

  const sidebarItems = [
    { to: '/authority/dashboard', label: t.authority.nav.overview, icon: LayoutDashboard },
    { to: '/authority/municipalities', label: t.authority.nav.municipalities, icon: Building2 },
    { to: '/authority/wards', label: t.authority.nav.wardMap, icon: Map },
    { to: '/authority/reports', label: t.authority.nav.reportsQueue, icon: ClipboardCheck },
    { to: '/authority/analytics', label: t.authority.nav.analytics, icon: Activity },
    { to: '/authority/water-quality', label: t.authority.nav.waterQuality, icon: Droplets },
    { to: '/authority/alerts', label: t.authority.nav.alertsSent, icon: Bell },
    { to: '/authority/profile', label: t.authority.nav.profile, icon: UserIcon },
  ];

  const handleLogout = () => {
    logout();
    navigate('/authority/login');
  };

  const roleLabel = user?.role ? translateRole(user.role, t) : '';

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between p-4">
      <div className="space-y-6">
        <div className="flex items-center justify-between gap-2">
          <Logo subtitle={t.common.authorityConsole} size="sm" />
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            className="lg:hidden rounded-lg p-1.5 text-[#64748B] hover:bg-[#EAF7F3]"
            aria-label={t.authority.nav.closeSidebarAria}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="space-y-1" aria-label={t.authority.nav.sidebarAria}>
          {sidebarItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setDrawerOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-colors ${
                  isActive
                    ? 'bg-[#0F766E] text-white shadow-sm'
                    : 'text-[#476761] hover:bg-[#EAF7F3] hover:text-[#0F766E]'
                }`
              }
            >
              <item.icon className="h-4 w-4 shrink-0" />
              <span className="leading-snug">{item.label}</span>
            </NavLink>
          ))}
        </nav>
      </div>

      <div className="space-y-3 pt-4 border-t border-[#E2EFEA]">
        <div className="flex items-center justify-between gap-2 px-1">
          <span className="text-[11px] font-semibold text-[#64748B]">{t.voice.voiceInputLabel}</span>
          <VoiceLanguageSelector compact />
        </div>

        <div className="rounded-xl bg-[#F8FCFA] border border-[#DCEEE8] p-3">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#0F766E]">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
            <span>{roleLabel}</span>
          </div>
          <div className="mt-1 text-xs font-bold text-[#183B36] truncate">{user?.full_name}</div>
          <div className="text-[11px] text-[#64748B] truncate">
            {user?.municipality_name || user?.designation || t.authority.nav.defaultDesignation}
          </div>
        </div>

        <button
          type="button"
          onClick={handleLogout}
          className="w-full flex items-center justify-center gap-2 rounded-xl border border-[#F5C6C6] bg-[#FDF0F0] px-3 py-2.5 text-xs font-semibold text-[#B93838] hover:bg-[#FBE2E2] transition-colors"
        >
          <LogOut className="h-4 w-4" />
          <span>{t.common.logout}</span>
        </button>
      </div>
    </div>
  );

  return (
    <AuthorityScopeContext.Provider
      value={{
        selectedMunicipalityId,
        setSelectedMunicipalityId,
        municipalities,
        loadingMunicipalities,
        refreshMunicipalities,
        isLockedToMunicipality,
        activeMunicipality,
      }}
    >
      <div className="min-h-screen bg-[#F8FCFA] text-[#183B36] flex">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:block w-64 shrink-0 border-r border-[#D8ECE5] bg-white sticky top-0 h-screen overflow-y-auto">
          {sidebarContent}
        </aside>

        {/* Mobile/Tablet Drawer */}
        {drawerOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div
              className="fixed inset-0 bg-slate-900/30 backdrop-blur-sm"
              onClick={() => setDrawerOpen(false)}
            />
            <aside className="relative z-10 w-72 max-w-[85vw] bg-white h-full border-r border-[#D8ECE5] overflow-y-auto">
              {sidebarContent}
            </aside>
          </div>
        )}

        {/* Main Content */}
        <div className="flex-1 min-w-0 flex flex-col">
          {/* Mobile/Tablet Header */}
          <header className="lg:hidden sticky top-0 z-30 border-b border-[#D8ECE5] bg-white/95 backdrop-blur px-3 sm:px-4 h-14 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label={t.authority.nav.openNavAria}
              className="rounded-xl border border-[#DCEEE8] p-2 text-[#0F766E] hover:bg-[#EAF7F3] shrink-0"
            >
              <Menu className="h-5 w-5" />
            </button>
            <Logo subtitle={t.common.authorityConsole} size="sm" />
            <div className="flex items-center gap-1.5 shrink-0">
              <VoiceLanguageSelector compact />
              <span className="hidden sm:inline-flex rounded-full bg-[#EAF7F3] px-2.5 py-1 text-[11px] font-bold text-[#0F766E]">
                {roleLabel}
              </span>
            </div>
          </header>

          {/* Global Municipality Scope Bar */}
          <div className="border-b border-[#DCEEE8] bg-white px-4 sm:px-6 lg:px-8 py-2.5">
            <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <span className="text-xs font-bold text-[#0F766E] inline-flex items-center gap-1.5">
                  <Building2 className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    {isLockedToMunicipality
                      ? t.authority.scope.lockedLabel
                      : t.authority.scope.activeLabel}
                  </span>
                </span>

                {isLockedToMunicipality ? (
                  <span className="inline-flex items-center gap-1.5 rounded-xl border border-[#BFE3D8] bg-[#EAF7F3] px-3 py-1 text-xs font-bold text-[#183B36]">
                    <Lock className="h-3 w-3 text-[#0F766E]" />
                    <span>
                      {activeMunicipality?.name ||
                        user?.municipality_name ||
                        t.authority.scope.unassignedAuthority}
                    </span>
                  </span>
                ) : (
                  <select
                    aria-label={t.authority.scope.activeLabel}
                    value={selectedMunicipalityId}
                    onChange={(e) => setSelectedMunicipalityId(e.target.value)}
                    disabled={loadingMunicipalities}
                    className="rounded-xl border border-[#CFE4DD] bg-[#F8FCFA] px-3 py-1.5 text-xs sm:text-sm font-semibold text-[#183B36] focus:border-[#0F766E] focus:outline-none max-w-full"
                  >
                    <option value="">{t.authority.scope.allMunicipalities}</option>
                    {municipalities.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} ({m.district_name || m.code})
                        {m.is_demo_data ? ` • ${t.common.demo}` : ''}
                      </option>
                    ))}
                  </select>
                )}

                {activeMunicipality && (
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span
                      className={`rounded-full px-2 py-0.5 font-semibold ${
                        activeMunicipality.is_verified
                          ? 'bg-[#E6F7F0] text-[#1D7A54]'
                          : 'bg-[#FEF7EA] text-[#925B0E]'
                      }`}
                    >
                      {activeMunicipality.is_verified
                        ? t.common.verifiedBadge
                        : t.common.unverifiedBadge}
                    </span>
                    {activeMunicipality.is_demo_data && (
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 font-semibold text-[#64748B]">
                        {t.common.demo}
                      </span>
                    )}
                    <span className="text-[#64748B]">
                      {activeMunicipality.district_name}, {activeMunicipality.state_name}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>

          <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
            <Outlet />
          </main>
        </div>
      </div>
    </AuthorityScopeContext.Provider>
  );
};

import React, { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { Bell, ClipboardList, Home, LogOut, MapPin, PlusCircle, User as UserIcon } from 'lucide-react';
import { Logo } from '../components/Logo';
import { useAuth } from '../context/AuthContext';
import { VoiceLanguageSelector, useVoiceLanguage } from '../context/VoiceLanguageContext';
import { api } from '../services/api';
import { isSupabaseRealtimeConfigured, supabaseClient } from '../services/supabase';

export const CitizenLayout: React.FC = () => {
  const { user, logout } = useAuth();
  const { t } = useVoiceLanguage();
  const navigate = useNavigate();
  const [unreadAlerts, setUnreadAlerts] = useState(0);

  const fetchUnread = async () => {
    try {
      const res = await api.get<{ unread_count: number }>('/citizen/alerts');
      setUnreadAlerts(res.data.unread_count || 0);
    } catch {
      // ignore transient poll error
    }
  };

  useEffect(() => {
    fetchUnread();
    const interval = setInterval(fetchUnread, 25000);

    let channel: ReturnType<NonNullable<typeof supabaseClient>['channel']> | null = null;
    if (isSupabaseRealtimeConfigured && supabaseClient) {
      channel = supabaseClient
        .channel('citizen-alerts-live')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'health_alerts' }, () => {
          fetchUnread();
        })
        .subscribe();
    }

    return () => {
      clearInterval(interval);
      if (channel && supabaseClient) {
        supabaseClient.removeChannel(channel);
      }
    };
  }, []);

  const navItems = [
    { to: '/citizen/home', label: t.citizen.nav.home, icon: Home },
    { to: '/citizen/report', label: t.citizen.nav.report, icon: PlusCircle },
    { to: '/citizen/feed', label: t.citizen.nav.feed, icon: MapPin },
    { to: '/citizen/my-reports', label: t.citizen.nav.myReports, icon: ClipboardList },
    { to: '/citizen/alerts', label: t.citizen.nav.alerts, icon: Bell, badge: unreadAlerts },
  ];

  const handleLogout = () => {
    logout();
    navigate('/citizen/login');
  };

  return (
    <div className="min-h-screen bg-[#F8FCFA] text-[#183B36] pb-24 md:pb-8">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[#D8ECE5] bg-white/95 backdrop-blur">
        <div className="mx-auto max-w-6xl px-3 sm:px-6 h-16 flex items-center justify-between gap-2">
          <NavLink to="/citizen/home" className="min-w-0">
            <Logo subtitle={t.common.citizenPortal} size="sm" />
          </NavLink>

          {/* Desktop Navigation */}
          <nav className="hidden md:flex items-center gap-1 flex-wrap">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `relative inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs lg:text-sm font-semibold transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-[#EAF7F3] text-[#0F766E]'
                      : 'text-[#64748B] hover:bg-[#F3FAF7] hover:text-[#183B36]'
                  }`
                }
              >
                <item.icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
                {item.badge ? (
                  <span className="ml-0.5 inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#DC5555] px-1.5 text-[11px] font-bold text-white">
                    {item.badge}
                  </span>
                ) : null}
              </NavLink>
            ))}
          </nav>

          {/* Right User Actions */}
          <div className="flex items-center gap-2 shrink-0">
            <VoiceLanguageSelector compact />
            <NavLink
              to="/citizen/alerts"
              aria-label={t.citizen.nav.alertsAria}
              className="relative md:hidden rounded-xl p-2 text-[#183B36] hover:bg-[#EAF7F3]"
            >
              <Bell className="h-5 w-5 text-[#0F766E]" />
              {unreadAlerts > 0 && (
                <span className="absolute -top-0.5 -right-0.5 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#DC5555] px-1 text-[10px] font-bold text-white">
                  {unreadAlerts}
                </span>
              )}
            </NavLink>

            <NavLink
              to="/citizen/profile"
              className={({ isActive }) =>
                `inline-flex items-center gap-2 rounded-xl border px-2.5 py-1.5 text-xs sm:text-sm font-semibold transition-colors ${
                  isActive
                    ? 'border-[#0F766E] bg-[#EAF7F3] text-[#0F766E]'
                    : 'border-[#DCEEE8] bg-white text-[#183B36] hover:border-[#14B8A6]'
                }`
              }
            >
              <UserIcon className="h-4 w-4 text-[#0F766E] shrink-0" />
              <span className="hidden sm:inline max-w-[120px] truncate">
                {user?.full_name.split(' ')[0]}
              </span>
            </NavLink>

            <button
              type="button"
              onClick={handleLogout}
              title={t.common.logout}
              className="inline-flex items-center gap-1 rounded-xl border border-[#DCEEE8] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#64748B] hover:border-[#F5C6C6] hover:text-[#DC5555] transition-colors"
            >
              <LogOut className="h-4 w-4 shrink-0" />
              <span className="hidden sm:inline">{t.common.logout}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Page Body */}
      <main className="mx-auto max-w-6xl px-3 sm:px-6 py-5 sm:py-6">
        <Outlet context={{ refreshUnreadAlerts: fetchUnread }} />
      </main>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label={t.citizen.nav.mobileNavAria}
        className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-[#D8ECE5] bg-white/95 backdrop-blur px-1 py-1.5"
      >
        <div className="grid grid-cols-5 gap-1">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `relative flex flex-col items-center justify-center rounded-xl py-1.5 px-1 text-[10px] leading-tight text-center font-semibold transition-colors ${
                  isActive ? 'text-[#0F766E] bg-[#EAF7F3]' : 'text-[#64748B]'
                }`
              }
            >
              <item.icon className="h-5 w-5 mb-0.5 shrink-0" />
              <span className="break-words max-w-full">{item.label}</span>
              {item.badge ? (
                <span className="absolute top-1 right-2 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#DC5555] px-1 text-[9px] font-bold text-white">
                  {item.badge}
                </span>
              ) : null}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
};

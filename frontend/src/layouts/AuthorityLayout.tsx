import React, { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Activity,
  Bell,
  ClipboardCheck,
  Droplets,
  LayoutDashboard,
  LogOut,
  Map,
  Menu,
  ShieldCheck,
  User as UserIcon,
  X,
} from 'lucide-react';
import { Logo } from '../components/Logo';
import { useAuth } from '../context/AuthContext';

const SIDEBAR_ITEMS = [
  { to: '/authority/dashboard', label: 'Overview', icon: LayoutDashboard },
  { to: '/authority/wards', label: 'Ward Map', icon: Map },
  { to: '/authority/reports', label: 'Reports Queue', icon: ClipboardCheck },
  { to: '/authority/analytics', label: 'Outbreak Analytics', icon: Activity },
  { to: '/authority/water-quality', label: 'Water Quality', icon: Droplets },
  { to: '/authority/alerts', label: 'Alerts Sent', icon: Bell },
  { to: '/authority/profile', label: 'Official Profile', icon: UserIcon },
];

export const AuthorityLayout: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const handleLogout = () => {
    logout();
    navigate('/authority/login');
  };

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between p-4">
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <Logo subtitle="Authority Console" size="sm" />
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            className="lg:hidden rounded-lg p-1.5 text-[#64748B] hover:bg-[#EAF7F3]"
            aria-label="Close sidebar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="space-y-1" aria-label="Authority sidebar navigation">
          {SIDEBAR_ITEMS.map((item) => (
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
              <span className="truncate">{item.label}</span>
            </NavLink>
          ))}
        </nav>
      </div>

      <div className="space-y-3 pt-4 border-t border-[#E2EFEA]">
        <div className="rounded-xl bg-[#F8FCFA] border border-[#DCEEE8] p-3">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#0F766E]">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>{user?.role}</span>
          </div>
          <div className="mt-1 text-xs font-bold text-[#183B36] truncate">{user?.full_name}</div>
          <div className="text-[11px] text-[#64748B] truncate">
            {user?.designation || 'Public Health Authority'}
          </div>
        </div>

        <button
          type="button"
          onClick={handleLogout}
          className="w-full flex items-center justify-center gap-2 rounded-xl border border-[#F5C6C6] bg-[#FDF0F0] px-3 py-2.5 text-xs font-semibold text-[#B93838] hover:bg-[#FBE2E2] transition-colors"
        >
          <LogOut className="h-4 w-4" />
          <span>Logout</span>
        </button>
      </div>
    </div>
  );

  return (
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
        <header className="lg:hidden sticky top-0 z-30 border-b border-[#D8ECE5] bg-white/95 backdrop-blur px-4 h-14 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="Open navigation menu"
            className="rounded-xl border border-[#DCEEE8] p-2 text-[#0F766E] hover:bg-[#EAF7F3]"
          >
            <Menu className="h-5 w-5" />
          </button>
          <Logo subtitle="Authority Console" size="sm" />
          <span className="rounded-full bg-[#EAF7F3] px-2.5 py-1 text-[11px] font-bold text-[#0F766E]">
            {user?.role}
          </span>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
};

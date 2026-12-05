import React from 'react';
import { LogOut, ShieldCheck, User as UserIcon } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

export const AuthorityProfilePage: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-xl sm:text-2xl font-bold text-[#183B36] flex items-center gap-2">
          <UserIcon className="h-6 w-6 text-[#0F766E]" />
          <span>Official Profile</span>
        </h1>
        <button
          type="button"
          onClick={() => {
            logout();
            navigate('/authority/login');
          }}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#F5C6C6] bg-[#FDF0F0] px-3.5 py-2 text-xs font-semibold text-[#B93838]"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign Out
        </button>
      </div>

      <div className="rounded-2xl border border-[#DCEEE8] bg-white p-6 shadow-card space-y-4">
        <div className="inline-flex items-center gap-2 rounded-full bg-[#EAF7F3] px-3 py-1 text-xs font-bold text-[#0F766E]">
          <ShieldCheck className="h-4 w-4" />
          <span>Role: {user?.role}</span>
        </div>

        <div className="grid sm:grid-cols-2 gap-4 text-sm">
          <div>
            <div className="text-xs text-[#64748B]">Official Name</div>
            <div className="font-bold text-[#183B36]">{user?.full_name}</div>
          </div>
          <div>
            <div className="text-xs text-[#64748B]">Designation</div>
            <div className="font-semibold text-[#183B36]">
              {user?.designation || 'Public Health Officer'}
            </div>
          </div>
          <div>
            <div className="text-xs text-[#64748B]">Official Email</div>
            <div className="font-medium text-[#183B36]">{user?.email}</div>
          </div>
          <div>
            <div className="text-xs text-[#64748B]">Assigned Ward</div>
            <div className="font-medium text-[#183B36]">{user?.ward_name || 'District-Wide'}</div>
          </div>
        </div>
      </div>
    </div>
  );
};

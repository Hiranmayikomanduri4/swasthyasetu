import React from 'react';
import { LogOut, ShieldCheck, User as UserIcon } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useVoiceLanguage } from '../../context/VoiceLanguageContext';
import { translateRole } from '../../i18n/translations';

export const AuthorityProfilePage: React.FC = () => {
  const { user, logout } = useAuth();
  const { t } = useVoiceLanguage();
  const navigate = useNavigate();

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <h1 className="text-xl sm:text-2xl font-bold text-[#183B36] flex items-center gap-2">
          <UserIcon className="h-6 w-6 text-[#0F766E] shrink-0" />
          <span>{t.authority.profile.title}</span>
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
          {t.common.signOut}
        </button>
      </div>

      <div className="rounded-2xl border border-[#DCEEE8] bg-white p-6 shadow-card space-y-4">
        <div className="inline-flex items-center gap-2 rounded-full bg-[#EAF7F3] px-3 py-1 text-xs font-bold text-[#0F766E]">
          <ShieldCheck className="h-4 w-4 shrink-0" />
          <span>
            {t.authority.profile.rolePrefix} {user?.role ? translateRole(user.role, t) : ''}
          </span>
        </div>

        <div className="grid sm:grid-cols-2 gap-4 text-sm">
          <div>
            <div className="text-xs text-[#64748B]">{t.authority.profile.officialName}</div>
            <div className="font-bold text-[#183B36]">{user?.full_name}</div>
          </div>
          <div>
            <div className="text-xs text-[#64748B]">{t.authority.profile.designation}</div>
            <div className="font-semibold text-[#183B36]">
              {user?.designation || t.authority.profile.defaultDesignation}
            </div>
          </div>
          <div>
            <div className="text-xs text-[#64748B]">{t.authority.profile.officialEmail}</div>
            <div className="font-medium text-[#183B36]">{user?.email}</div>
          </div>
          <div>
            <div className="text-xs text-[#64748B]">{t.authority.profile.assignedMunicipality}</div>
            <div className="font-medium text-[#183B36]">
              {user?.municipality_name || t.common.allMunicipalities}
            </div>
          </div>
          <div>
            <div className="text-xs text-[#64748B]">{t.authority.profile.assignedWard}</div>
            <div className="font-medium text-[#183B36]">
              {user?.ward_name || t.common.districtWide}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

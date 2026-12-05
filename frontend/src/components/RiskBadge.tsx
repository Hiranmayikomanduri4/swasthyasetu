import React from 'react';
import { useVoiceLanguage } from '../context/VoiceLanguageContext';
import { translateRiskLevel, translateStatus } from '../i18n/translations';

export const RiskBadge: React.FC<{ level: string; size?: 'sm' | 'md' }> = ({
  level,
  size = 'md',
}) => {
  const { t } = useVoiceLanguage();
  const norm = level.toLowerCase();
  let cls = 'bg-[#E6F7F0] text-[#1D7A54] border-[#B7E8D4]';
  if (norm.includes('high') || norm === 'unsafe') {
    cls = 'bg-[#FDF0F0] text-[#B93838] border-[#F5C6C6]';
  } else if (norm.includes('medium') || norm.includes('further') || norm === 'pending') {
    cls = 'bg-[#FEF7EA] text-[#B57214] border-[#F7DCA8]';
  } else if (norm === 'positive') {
    cls = 'bg-[#EAF7F3] text-[#0F766E] border-[#B4E4D8]';
  }

  const pad = size === 'sm' ? 'px-2 py-0.5 text-xs' : 'px-2.5 py-1 text-xs';
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border font-semibold ${pad} ${cls}`}>
      <span
        className={`h-1.5 w-1.5 rounded-full shrink-0 ${
          norm.includes('high') || norm === 'unsafe'
            ? 'bg-[#DC5555]'
            : norm.includes('medium') || norm.includes('further')
            ? 'bg-[#E9A23B]'
            : 'bg-[#36A477]'
        }`}
      />
      {translateRiskLevel(level, t)}
    </span>
  );
};

export const StatusBadge: React.FC<{ status: string }> = ({ status }) => {
  const { t } = useVoiceLanguage();
  const styles: Record<string, string> = {
    Reported: 'bg-slate-100 text-slate-700 border-slate-200',
    'Verified by Official': 'bg-sky-50 text-sky-700 border-sky-200',
    'Action Scheduled': 'bg-[#FEF7EA] text-[#B57214] border-[#F7DCA8]',
    Resolved: 'bg-[#E6F7F0] text-[#1D7A54] border-[#B7E8D4]',
    Rejected: 'bg-[#FDF0F0] text-[#B93838] border-[#F5C6C6]',
  };
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
        styles[status] || styles.Reported
      }`}
    >
      {translateStatus(status, t)}
    </span>
  );
};

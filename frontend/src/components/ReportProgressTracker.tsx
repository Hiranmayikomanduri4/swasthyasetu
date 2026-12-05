import React from 'react';
import { Check, Clock, AlertCircle } from 'lucide-react';
import { useVoiceLanguage } from '../context/VoiceLanguageContext';
import { translateStatus } from '../i18n/translations';

const STAGES = [
  'Reported',
  'Verified by Official',
  'Action Scheduled',
  'Resolved',
] as const;

export const ReportProgressTracker: React.FC<{ status: string; rejectionReason?: string | null }> = ({
  status,
  rejectionReason,
}) => {
  const { t } = useVoiceLanguage();

  if (status === 'Rejected') {
    return (
      <div className="rounded-xl border border-[#F5C6C6] bg-[#FDF0F0] p-3 text-xs text-[#B93838]">
        <div className="flex items-center gap-2 font-semibold">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{t.common.progress.rejectedByOfficial}</span>
        </div>
        {rejectionReason && (
          <p className="mt-1 text-[#8E2A2A]">
            {t.common.progress.reasonLabel} {rejectionReason}
          </p>
        )}
      </div>
    );
  }

  const currentIdx = Math.max(
    0,
    STAGES.findIndex((s) => s === status)
  );

  return (
    <div className="w-full pt-2 pb-1">
      <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
        {STAGES.map((stage, idx) => {
          const completed = idx < currentIdx || (idx === 3 && status === 'Resolved');
          const active = idx === currentIdx && status !== 'Resolved';
          return (
            <div key={stage} className="flex flex-col items-center text-center">
              <div className="relative flex w-full items-center justify-center">
                {idx > 0 && (
                  <div
                    className={`absolute left-0 right-1/2 top-1/2 -translate-y-1/2 h-0.5 ${
                      idx <= currentIdx ? 'bg-[#0F766E]' : 'bg-slate-200'
                    }`}
                  />
                )}
                {idx < STAGES.length - 1 && (
                  <div
                    className={`absolute left-1/2 right-0 top-1/2 -translate-y-1/2 h-0.5 ${
                      idx < currentIdx ? 'bg-[#0F766E]' : 'bg-slate-200'
                    }`}
                  />
                )}
                <div
                  className={`relative z-10 flex h-7 w-7 items-center justify-center rounded-full border text-xs font-bold transition-colors ${
                    completed
                      ? 'border-[#0F766E] bg-[#0F766E] text-white'
                      : active
                      ? 'border-[#14B8A6] bg-[#EAF7F3] text-[#0F766E] ring-4 ring-[#14B8A6]/15'
                      : 'border-slate-200 bg-white text-slate-400'
                  }`}
                >
                  {completed ? <Check className="h-3.5 w-3.5" /> : active ? <Clock className="h-3.5 w-3.5" /> : idx + 1}
                </div>
              </div>
              <span
                className={`mt-1.5 text-[10px] sm:text-xs leading-tight font-medium ${
                  completed || active ? 'text-[#183B36]' : 'text-[#64748B]'
                }`}
              >
                {translateStatus(stage, t)}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

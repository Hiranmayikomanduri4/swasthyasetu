import React from 'react';

interface LogoProps {
  subtitle?: string;
  size?: 'sm' | 'md' | 'lg';
}

export const Logo: React.FC<LogoProps> = ({ subtitle, size = 'md' }) => {
  const iconBox =
    size === 'sm' ? 'h-8 w-8 rounded-lg' : size === 'lg' ? 'h-12 w-12 rounded-2xl' : 'h-10 w-10 rounded-xl';
  const titleClass =
    size === 'sm' ? 'text-base' : size === 'lg' ? 'text-2xl' : 'text-lg';

  return (
    <div className="flex items-center gap-2.5 min-w-0">
      <div
        className={`${iconBox} bg-[#0F766E] flex items-center justify-center shrink-0 shadow-sm`}
      >
        <svg viewBox="0 0 64 64" className="w-3/4 h-3/4" fill="none" aria-hidden="true">
          <path
            d="M32 8C32 8 18 24 18 35C18 42.732 24.268 49 32 49C39.732 49 46 42.732 46 35C46 24 32 8 32 8Z"
            fill="#EAF7F3"
          />
          <path d="M32 25V41M24 33H40" stroke="#0F766E" strokeWidth="4.5" strokeLinecap="round" />
          <path d="M12 55C20 51 26 51 32 53.5C38 56 44 56 52 52" stroke="#EAF7F3" strokeWidth="3.5" strokeLinecap="round" />
        </svg>
      </div>
      <div className="min-w-0">
        <div className={`${titleClass} font-bold tracking-tight text-[#183B36] truncate`}>
          Swasthya<span className="text-[#0F766E]">Setu</span>
        </div>
        {subtitle && (
          <div className="text-[11px] font-medium text-[#64748B] truncate">{subtitle}</div>
        )}
      </div>
    </div>
  );
};

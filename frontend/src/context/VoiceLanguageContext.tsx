import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { AppLanguage, TRANSLATIONS, TranslationDictionary } from '../i18n/translations';

export type VoiceLang = 'en-IN' | 'te-IN';

export const VOICE_LANGUAGE_LABELS: Record<VoiceLang, { short: string; label: string; native: string }> = {
  'en-IN': { short: 'EN', label: 'English (India)', native: 'English' },
  'te-IN': { short: 'తెలుగు', label: 'Telugu (India)', native: 'తెలుగు' },
};

const STORAGE_KEY = 'swasthyasetu_voice_lang';

interface VoiceLanguageContextValue {
  language: AppLanguage;
  setLanguage: (lang: AppLanguage) => void;
  voiceLang: VoiceLang;
  setVoiceLang: (lang: VoiceLang) => void;
  syncFromProfileLanguage: (preferredLanguage?: string | null) => void;
  t: TranslationDictionary;
}

const VoiceLanguageContext = createContext<VoiceLanguageContextValue | undefined>(undefined);

function readInitialLang(): VoiceLang {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'te-IN' || saved === 'en-IN') return saved;
  } catch {
    // ignore storage restrictions
  }
  return 'en-IN';
}

export const VoiceLanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [voiceLang, setVoiceLangState] = useState<VoiceLang>(readInitialLang);
  const language: AppLanguage = voiceLang === 'te-IN' ? 'te' : 'en';

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  const setVoiceLang = useCallback((lang: VoiceLang) => {
    setVoiceLangState(lang);
    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      // ignore storage restrictions
    }
  }, []);

  const setLanguage = useCallback(
    (lang: AppLanguage) => {
      setVoiceLang(lang === 'te' ? 'te-IN' : 'en-IN');
    },
    [setVoiceLang]
  );

  const syncFromProfileLanguage = useCallback(
    (preferredLanguage?: string | null) => {
      if (!preferredLanguage) return;
      const normalized = preferredLanguage.trim().toLowerCase();
      if (normalized === 'te' || normalized === 'te-in' || normalized === 'telugu') {
        setVoiceLang('te-IN');
      } else if (normalized === 'en' || normalized === 'en-in' || normalized === 'english') {
        setVoiceLang('en-IN');
      }
    },
    [setVoiceLang]
  );

  const t = TRANSLATIONS[language];

  return (
    <VoiceLanguageContext.Provider
      value={{ language, setLanguage, voiceLang, setVoiceLang, syncFromProfileLanguage, t }}
    >
      {children}
    </VoiceLanguageContext.Provider>
  );
};

export function useVoiceLanguage(): VoiceLanguageContextValue {
  const ctx = useContext(VoiceLanguageContext);
  if (!ctx) {
    throw new Error('useVoiceLanguage must be used inside VoiceLanguageProvider');
  }
  return ctx;
}

export const VoiceLanguageSelector: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { voiceLang, setVoiceLang, t } = useVoiceLanguage();

  return (
    <div
      className="inline-flex items-center rounded-xl border border-[#DCEEE8] bg-[#F8FCFA] p-0.5 shrink-0"
      role="group"
      aria-label={t.voice.groupAriaLabel}
      title={t.voice.groupTitle}
    >
      {(['en-IN', 'te-IN'] as VoiceLang[]).map((lang) => {
        const active = voiceLang === lang;
        const meta = VOICE_LANGUAGE_LABELS[lang];
        return (
          <button
            key={lang}
            type="button"
            onClick={() => setVoiceLang(lang)}
            aria-pressed={active}
            title={meta.label}
            className={`rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
              active
                ? 'bg-[#0F766E] text-white shadow-sm'
                : 'text-[#64748B] hover:text-[#0F766E]'
            }`}
          >
            {compact ? meta.short : meta.native}
          </button>
        );
      })}
    </div>
  );
};

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { AlertCircle, Mic, Square } from 'lucide-react';
import { VOICE_LANGUAGE_LABELS, VoiceLang, useVoiceLanguage } from '../context/VoiceLanguageContext';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionResultListLike {
  length: number;
  [index: number]: SpeechRecognitionResultLike;
}

interface SpeechRecognitionEventLike extends Event {
  resultIndex: number;
  results: SpeechRecognitionResultListLike;
}

interface SpeechRecognitionErrorEventLike extends Event {
  error: string;
  message?: string;
}

interface SpeechRecognitionInstance extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onstart: ((this: SpeechRecognitionInstance, ev: Event) => void) | null;
  onresult: ((this: SpeechRecognitionInstance, ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((this: SpeechRecognitionInstance, ev: SpeechRecognitionErrorEventLike) => void) | null;
  onend: ((this: SpeechRecognitionInstance, ev: Event) => void) | null;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

interface WindowWithSpeech extends Window {
  SpeechRecognition?: SpeechRecognitionConstructor;
  webkitSpeechRecognition?: SpeechRecognitionConstructor;
}

function getSpeechRecognitionConstructor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const w = window as WindowWithSpeech;
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export interface VoiceInputButtonProps {
  /** Current text value of the target field */
  value: string;
  /** Callback to update the target field with editable recognized text */
  onChangeValue: (nextValue: string) => void;
  /** Accessible label describing the target field */
  fieldLabel?: string;
  /** Optional explicit recognition language override */
  lang?: VoiceLang;
  /** Show compact EN / తె language switcher alongside the microphone button */
  showLangToggle?: boolean;
  /** Disable the voice button */
  disabled?: boolean;
  /** Visual size variant */
  size?: 'sm' | 'md';
  /** Optional wrapper class */
  className?: string;
}

export const VoiceInputButton: React.FC<VoiceInputButtonProps> = ({
  value,
  onChangeValue,
  fieldLabel = 'text field',
  lang,
  showLangToggle = false,
  disabled = false,
  size = 'md',
  className = '',
}) => {
  const { voiceLang, setVoiceLang, t } = useVoiceLanguage();
  const activeLang: VoiceLang = lang || voiceLang;
  const location = useLocation();

  const [isListening, setIsListening] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [interimPreview, setInterimPreview] = useState<string>('');

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const baseValueRef = useRef<string>('');
  const latestValueRef = useRef<string>(value);
  const onChangeRef = useRef(onChangeValue);
  const errorTimerRef = useRef<number | null>(null);

  latestValueRef.current = value;
  onChangeRef.current = onChangeValue;

  const isSupported = Boolean(getSpeechRecognitionConstructor());

  const clearErrorSoon = useCallback(() => {
    if (errorTimerRef.current !== null) {
      window.clearTimeout(errorTimerRef.current);
    }
    errorTimerRef.current = window.setTimeout(() => {
      setStatusError(null);
      errorTimerRef.current = null;
    }, 6500);
  }, []);

  const stopRecognition = useCallback((abort = false) => {
    const rec = recognitionRef.current;
    if (rec) {
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      rec.onstart = null;
      try {
        if (abort) {
          rec.abort();
        } else {
          rec.stop();
        }
      } catch {
        // ignore stop/abort when already ended
      }
      recognitionRef.current = null;
    }
    setIsListening(false);
    setInterimPreview('');
  }, []);

  // Stop listening on unmount
  useEffect(() => {
    return () => {
      stopRecognition(true);
      if (errorTimerRef.current !== null) {
        window.clearTimeout(errorTimerRef.current);
      }
    };
  }, [stopRecognition]);

  // Stop listening on navigation
  useEffect(() => {
    stopRecognition(true);
  }, [location.pathname, stopRecognition]);

  // Stop listening if tab loses visibility
  useEffect(() => {
    const handleVisibility = () => {
      if (document.hidden && recognitionRef.current) {
        stopRecognition(true);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [stopRecognition]);

  const mapErrorMessage = (errorCode: string, selectedLang: VoiceLang): string => {
    switch (errorCode) {
      case 'not-allowed':
      case 'service-not-allowed':
        return t.voice.errors.notAllowed;
      case 'language-not-supported':
        return selectedLang === 'te-IN'
          ? t.voice.errors.teNotSupported
          : t.voice.errors.langNotSupported;
      case 'no-speech':
        return t.voice.errors.noSpeech;
      case 'audio-capture':
        return t.voice.errors.audioCapture;
      case 'network':
        return t.voice.errors.network;
      case 'aborted':
        return '';
      default:
        return t.voice.errors.unexpected;
    }
  };

  const handleToggle = () => {
    if (disabled) return;

    if (isListening) {
      stopRecognition(false);
      return;
    }

    const RecognitionCtor = getSpeechRecognitionConstructor();
    if (!RecognitionCtor) {
      setStatusError(t.voice.errors.unsupported);
      clearErrorSoon();
      return;
    }

    setStatusError(null);
    baseValueRef.current = latestValueRef.current || '';

    try {
      const recognition = new RecognitionCtor();
      recognition.lang = activeLang;
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;

      recognition.onstart = () => {
        setIsListening(true);
        setInterimPreview('');
      };

      recognition.onresult = (event: SpeechRecognitionEventLike) => {
        let finalText = '';
        let interimText = '';

        for (let i = 0; i < event.results.length; i += 1) {
          const result = event.results[i];
          const transcript = result[0]?.transcript || '';
          if (result.isFinal) {
            finalText += transcript;
          } else {
            interimText += transcript;
          }
        }

        const spoken = `${finalText} ${interimText}`.replace(/\s+/g, ' ').trim();
        setInterimPreview(interimText.trim());

        const prefix = baseValueRef.current.trimEnd();
        const combined = spoken ? (prefix ? `${prefix} ${spoken}` : spoken) : baseValueRef.current;
        onChangeRef.current(combined);
      };

      recognition.onerror = (event: SpeechRecognitionErrorEventLike) => {
        const msg = mapErrorMessage(event.error, activeLang);
        if (msg) {
          setStatusError(msg);
          clearErrorSoon();
        }
        stopRecognition(true);
      };

      recognition.onend = () => {
        recognitionRef.current = null;
        setIsListening(false);
        setInterimPreview('');
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      setStatusError(t.voice.errors.startFailed);
      clearErrorSoon();
      stopRecognition(true);
    }
  };

  const btnSizeClass = size === 'sm' ? 'h-8 px-2 text-xs' : 'h-9 px-2.5 text-xs';
  const langShort = activeLang === 'te-IN' ? 'తె' : 'EN';

  return (
    <div className={`inline-flex flex-col items-end gap-1 ${className}`}>
      <div className="inline-flex items-center gap-1">
        {showLangToggle && !isListening && (
          <button
            type="button"
            onClick={() => setVoiceLang(activeLang === 'en-IN' ? 'te-IN' : 'en-IN')}
            disabled={disabled}
            title={`${t.voice.switchLangTitlePrefix} ${VOICE_LANGUAGE_LABELS[activeLang].native}. ${t.voice.clickToSwitch}`}
            aria-label={`${t.voice.switchLangAriaPrefix} ${VOICE_LANGUAGE_LABELS[activeLang].native})`}
            className="rounded-lg border border-[#CFE4DD] bg-[#F8FCFA] px-1.5 py-1 text-[10px] font-bold text-[#0F766E] hover:bg-[#EAF7F3] transition-colors"
          >
            {langShort}
          </button>
        )}

        <button
          type="button"
          onClick={handleToggle}
          disabled={disabled}
          aria-pressed={isListening}
          aria-label={
            isListening
              ? `${t.voice.stopPrefix} ${fieldLabel}`
              : `${t.voice.startPrefix} ${fieldLabel} (${VOICE_LANGUAGE_LABELS[activeLang].native})`
          }
          title={
            !isSupported
              ? t.voice.notSupportedTitle
              : isListening
              ? t.voice.clickToStop
              : `${t.voice.speakIn} ${VOICE_LANGUAGE_LABELS[activeLang].native}`
          }
          className={`relative inline-flex items-center justify-center gap-1.5 rounded-xl border font-semibold transition-all focus:outline-none focus:ring-2 focus:ring-[#14B8A6]/40 disabled:opacity-50 ${btnSizeClass} ${
            isListening
              ? 'border-[#DC5555] bg-[#FDF0F0] text-[#B93838] shadow-sm'
              : isSupported
              ? 'border-[#CFE4DD] bg-[#EAF7F3] text-[#0F766E] hover:bg-[#D7F0E8] hover:border-[#0F766E]'
              : 'border-slate-200 bg-slate-100 text-slate-500 hover:bg-slate-200'
          }`}
        >
          {isListening ? (
            <>
              <span className="relative flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#DC5555] opacity-75" />
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#DC5555]" />
              </span>
              <Square className="h-3 w-3 fill-current" />
              <span className="hidden sm:inline">{t.voice.stopShort} ({langShort})</span>
            </>
          ) : (
            <>
              <Mic className="h-3.5 w-3.5" />
              <span className="sr-only sm:not-sr-only sm:text-[11px]">{langShort}</span>
            </>
          )}
        </button>
      </div>

      {isListening && (
        <div
          role="status"
          aria-live="polite"
          className="text-[11px] font-medium text-[#0F766E] bg-[#EAF7F3] border border-[#BDE4D8] rounded-lg px-2 py-0.5 max-w-[260px] truncate"
        >
          {interimPreview
            ? `${t.voice.hearing} "${interimPreview}"`
            : `${t.voice.listening} (${VOICE_LANGUAGE_LABELS[activeLang].native})...`}
        </div>
      )}

      {statusError && (
        <div
          role="alert"
          className="flex items-start gap-1.5 rounded-lg border border-[#F5C6C6] bg-[#FDF0F0] px-2.5 py-1.5 text-[11px] text-[#B93838] max-w-[280px] text-left shadow-sm"
        >
          <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
          <span>{statusError}</span>
        </div>
      )}
    </div>
  );
};

import { Languages } from 'lucide-react';
import type React from 'react';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { cn } from '@/lib/utils';

export type AppLang = 'vi' | 'en';

const STORAGE_KEY = 'badee_lang';

function readStoredLang(): AppLang {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === 'en' || raw === 'vi') return raw;
  } catch {
    /* ignore storage restrictions */
  }
  return 'vi';
}

export function getCurrentLang(): AppLang {
  if (typeof document !== 'undefined') {
    const attr = document.documentElement.getAttribute('data-lang');
    if (attr === 'en' || attr === 'vi') return attr;
  }
  return readStoredLang();
}

/** Utility for non-React modules (e.g. `slicer-profile-io.ts` error messages) */
export function biStatic(vi: string, en: string): string {
  return getCurrentLang() === 'en' ? en : vi;
}

export interface BiFn {
  (vi: string, en: string): string;
  (vi: React.ReactNode, en: React.ReactNode): React.ReactNode;
}

interface I18nContextValue {
  lang: AppLang;
  setLang: (lang: AppLang) => void;
  toggleLang: () => void;
  bi: BiFn;
}

const I18nContext = createContext<I18nContextValue>({
  lang: 'vi',
  setLang: () => {},
  toggleLang: () => {},
  bi: ((vi: React.ReactNode) => vi) as BiFn,
});

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<AppLang>(() => {
    const init = readStoredLang();
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-lang', init);
      document.documentElement.lang = init;
    }
    return init;
  });

  const setLang = useCallback((next: AppLang) => {
    setLangState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* ignore */
    }
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-lang', next);
      document.documentElement.lang = next;
    }
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-lang', lang);
    document.documentElement.lang = lang;
  }, [lang]);

  const toggleLang = useCallback(() => {
    setLang(lang === 'vi' ? 'en' : 'vi');
  }, [lang, setLang]);

  const bi = useCallback(((vi: React.ReactNode, en: React.ReactNode) => (lang === 'en' ? en : vi)) as BiFn, [
    lang,
  ]);

  const value = useMemo(() => ({ lang, setLang, toggleLang, bi }), [lang, setLang, toggleLang, bi]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
};

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}

interface LanguageToggleProps {
  className?: string;
  compact?: boolean;
}

export const LanguageToggle: React.FC<LanguageToggleProps> = ({ className, compact = false }) => {
  const { lang, setLang } = useI18n();
  return (
    <fieldset
      aria-label="Language switcher"
      className={cn(
        'm-0 inline-flex items-center gap-0.5 rounded-md bg-muted/80 p-0.5 text-[11px] font-medium',
        className,
      )}
    >
      <Languages className="mx-1 h-3 w-3 text-muted-foreground" aria-hidden="true" />
      {(['vi', 'en'] as const).map((code) => {
        const active = lang === code;
        return (
          <button
            key={code}
            type="button"
            onClick={() => setLang(code)}
            title={code === 'vi' ? 'Tiếng Việt' : 'English'}
            className={cn(
              'rounded px-1.5 py-0.5 uppercase transition-colors cursor-pointer',
              compact ? 'text-[10px]' : 'text-[11px]',
              active
                ? 'bg-background text-foreground font-semibold'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {code}
          </button>
        );
      })}
    </fieldset>
  );
};

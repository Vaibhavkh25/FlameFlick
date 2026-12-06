// FlameFlick — theme (dark-first, optional light)
import { createContext, ReactNode, useContext, useEffect, useState } from 'react';
import { KEYS } from '../lib/storage';

type Theme = 'dark' | 'light';
interface ThemeCtx {
    theme: Theme;
    isDark: boolean;
    toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeCtx>({ theme: 'dark', isDark: true, toggleTheme: () => {} });

export function ThemeProvider({ children }: { children: ReactNode }) {
    const [theme, setTheme] = useState<Theme>('dark');
    useEffect(() => {
        try {
            const saved = localStorage.getItem(KEYS.theme);
            if (saved === 'light' || saved === 'dark') setTheme(saved);
        } catch {
            /* ignore */
        }
    }, []);

    useEffect(() => {
        document.documentElement.setAttribute('data-theme', theme);
    }, [theme]);

    // Saved only when the user changes it, so the default never overwrites a saved choice on load.
    const toggleTheme = () =>
        setTheme((t) => {
            const next = t === 'dark' ? 'light' : 'dark';
            try {
                localStorage.setItem(KEYS.theme, next);
            } catch {
                /* ignore */
            }
            return next;
        });

    return (
        <ThemeContext.Provider value={{ theme, isDark: theme === 'dark', toggleTheme }}>
            {children}
        </ThemeContext.Provider>
    );
}

export const useTheme = () => useContext(ThemeContext);

// FlameFlick — gesture settings shared by the gesture layer, the guide and the pages:
// on/off, and the style (hand cursor with fist-to-click, or finger-count navigation).
import { createContext, ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import { DEFAULT_GESTURE_STYLE, GestureStyle } from '../lib/gestures';
import { KEYS, readJSON, writeJSON } from '../lib/storage';

interface GestureCtx {
    enabled: boolean;
    style: GestureStyle;
    toggle: () => void;
    setStyle: (style: GestureStyle) => void;
    guideOpen: boolean;
    openGuide: () => void;
    closeGuide: () => void;
}

const GestureContext = createContext<GestureCtx>(null as unknown as GestureCtx);

export function GestureProvider({ children }: { children: ReactNode }) {
    const [enabled, setEnabled] = useState(false);
    const [style, setStyleState] = useState<GestureStyle>(DEFAULT_GESTURE_STYLE);
    const [guideOpen, setGuideOpen] = useState(false);

    useEffect(() => {
        setEnabled(readJSON(KEYS.gestures, false));
        const saved = readJSON<string>(KEYS.gestureStyle, DEFAULT_GESTURE_STYLE);
        setStyleState(saved === 'fingers' ? 'fingers' : 'pointer');
    }, []);

    const toggle = useCallback(() => {
        setEnabled((was) => {
            const next = !was;
            writeJSON(KEYS.gestures, next);
            if (next && !readJSON(KEYS.guideSeen, false)) {
                setGuideOpen(true);
                writeJSON(KEYS.guideSeen, true);
            }
            return next;
        });
    }, []);

    const setStyle = useCallback((next: GestureStyle) => {
        setStyleState(next);
        writeJSON(KEYS.gestureStyle, next);
    }, []);

    useEffect(() => {
        document.documentElement.dataset.gestures = enabled ? style : 'off';
    }, [enabled, style]);

    return (
        <GestureContext.Provider value={{ enabled, style, toggle, setStyle, guideOpen, openGuide: () => setGuideOpen(true), closeGuide: () => setGuideOpen(false) }}>
            {children}
        </GestureContext.Provider>
    );
}

export const useGestures = () => useContext(GestureContext);

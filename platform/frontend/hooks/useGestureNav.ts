// FlameFlick — gesture navigation controller.
//
// Connects to the CV server's WebSocket, and turns each gesture event into a UI action:
//   ☝️ 1 PREV    move the highlight to the previous control
//   ✌️ 2 NEXT    move the highlight to the next control
//   🤟 3 SELECT  activate the highlighted control (open card / ADD to cart)
//   🖖 4 BACK    on a cart line: remove one; otherwise go back a page
//   🖐️ 5 CONFIRM click the page's primary action ([data-gesture-confirm]) or open the cart
//   ✊ 0 CANCEL  close the open dialog and clear the highlight
//
// In pointer mode (the default) the server also streams palm positions and fist "clicks"; those
// are forwarded to <HandCursor> as POINTER_EVENT and the finger-count actions above are ignored.
//
// Markup conventions: [data-gesture-ignore] excludes a subtree; an open [role=dialog] limits
// navigation to itself; [data-cart-line] + [data-gesture-remove] power the BACK-to-remove action.
// Alt+0…Alt+5 simulate gestures from a keyboard (handy for demos and testing without a camera).
import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/router';
import { config } from '../lib/config';
import { GestureAction, GestureStyle, parseGestureMessage, parsePointerMessage, ACTION_BY_FINGERS } from '../lib/gestures';
import { POINTER_EVENT } from '../components/HandCursor';

export const GESTURE_EVENT = 'flameflick:gesture';

export interface GestureState {
    connected: boolean;
    lastAction: GestureAction | null;
    lastFingers: number | null;
    lastAt: number;
    feedback: string | null;
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type=hidden]), [data-gesture-target]';
const HIGHLIGHT = 'gesture-highlight';

function scope(): ParentNode {
    const dialogs = Array.from(document.querySelectorAll<HTMLElement>('[role="dialog"]'));
    return dialogs.length ? dialogs[dialogs.length - 1] : document;
}

function visible(el: HTMLElement) {
    if (el.closest('[data-gesture-ignore]')) return false;
    const style = window.getComputedStyle(el);
    if (style.visibility === 'hidden' || style.display === 'none') return false;
    return el.getClientRects().length > 0;
}

export function getGestureTargets(): HTMLElement[] {
    return Array.from(scope().querySelectorAll<HTMLElement>(FOCUSABLE)).filter(visible);
}

export function useGestureNav(enabled: boolean, style: GestureStyle = 'fingers'): GestureState {
    const router = useRouter();
    const styleRef = useRef(style);
    styleRef.current = style;
    const currentRef = useRef<HTMLElement | null>(null);
    const [state, setState] = useState<GestureState>({ connected: false, lastAction: null, lastFingers: null, lastAt: 0, feedback: null });

    const clearHighlight = useCallback(() => {
        currentRef.current?.classList.remove(HIGHLIGHT);
        currentRef.current = null;
    }, []);

    const highlight = useCallback(
        (el: HTMLElement | undefined) => {
            clearHighlight();
            if (!el) return;
            currentRef.current = el;
            el.classList.add(HIGHLIGHT);
            el.focus({ preventScroll: true });
            el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
        },
        [clearHighlight],
    );

    const perform = useCallback(
        (action: GestureAction, fingers: number) => {
            const targets = getGestureTargets();
            let current = currentRef.current;
            if (current && !targets.includes(current)) {
                clearHighlight();
                current = null;
            }
            const index = current ? targets.indexOf(current) : -1;
            let feedback: string | null = null;

            switch (action) {
                case 'NEXT':
                    if (targets.length) highlight(targets[(index + 1) % targets.length]);
                    break;
                case 'PREV':
                    if (targets.length) highlight(targets[index <= 0 ? targets.length - 1 : index - 1]);
                    break;
                case 'SELECT':
                    if (current) {
                        current.classList.add('gesture-pressed');
                        const el = current;
                        setTimeout(() => {
                            el.classList.remove('gesture-pressed');
                            el.click();
                        }, 160);
                    } else if (targets.length) {
                        highlight(targets[0]);
                        feedback = 'Highlighted the first option — show three fingers again to select it';
                    }
                    break;
                case 'BACK': {
                    const line = current?.closest<HTMLElement>('[data-cart-line]');
                    const remove = line?.querySelector<HTMLElement>('[data-gesture-remove]');
                    if (remove) {
                        remove.click();
                        feedback = 'Removed one';
                    } else if (router.pathname !== '/') {
                        clearHighlight();
                        router.back();
                    } else feedback = 'Already on the home screen';
                    break;
                }
                case 'CONFIRM': {
                    const primary = Array.from(scope().querySelectorAll<HTMLElement>('[data-gesture-confirm]')).find(visible);
                    if (primary && !(primary as HTMLButtonElement).disabled) {
                        highlight(primary);
                        setTimeout(() => primary.click(), 200);
                    } else if (router.pathname !== '/cart') {
                        router.push('/cart');
                    } else feedback = 'Nothing to confirm yet';
                    break;
                }
                case 'CANCEL':
                    clearHighlight();
                    window.dispatchEvent(new CustomEvent(GESTURE_EVENT, { detail: { action: 'CANCEL' } }));
                    break;
            }
            window.dispatchEvent(new CustomEvent(GESTURE_EVENT, { detail: { action, fingers, handled: true } }));
            setState((s) => ({ ...s, lastAction: action, lastFingers: fingers, lastAt: Date.now(), feedback }));
        },
        [router, highlight, clearHighlight],
    );

    // Forget the highlight on navigation.
    useEffect(() => {
        const onRoute = () => clearHighlight();
        router.events.on('routeChangeStart', onRoute);
        return () => router.events.off('routeChangeStart', onRoute);
    }, [router.events, clearHighlight]);

    // WebSocket connection with exponential back-off.
    useEffect(() => {
        if (!enabled) {
            clearHighlight();
            setState((s) => ({ ...s, connected: false }));
            return;
        }
        let socket: WebSocket | null = null;
        let retry: ReturnType<typeof setTimeout> | null = null;
        let attempts = 0;
        let disposed = false;

        const connect = () => {
            if (disposed) return;
            try {
                socket = new WebSocket(config.gestureWsUrl);
            } catch {
                scheduleRetry();
                return;
            }
            socket.onopen = () => {
                attempts = 0;
                setState((s) => ({ ...s, connected: true }));
            };
            socket.onmessage = (event) => {
                try {
                    const data = JSON.parse(event.data);
                    const pointer = parsePointerMessage(data);
                    if (pointer) {
                        if (styleRef.current === 'pointer') window.dispatchEvent(new CustomEvent(POINTER_EVENT, { detail: pointer }));
                        return;
                    }
                    if (styleRef.current !== 'fingers') return; // pointer mode: a fist clicks, counts are ignored
                    const parsed = parseGestureMessage(data);
                    if (parsed) perform(parsed.action, parsed.fingers);
                } catch {
                    /* ignore malformed frames */
                }
            };
            socket.onclose = () => {
                setState((s) => ({ ...s, connected: false }));
                scheduleRetry();
            };
            socket.onerror = () => socket?.close();
        };
        const scheduleRetry = () => {
            if (disposed) return;
            attempts += 1;
            retry = setTimeout(connect, Math.min(1000 * 2 ** Math.min(attempts, 4), 15000));
        };

        connect();
        return () => {
            disposed = true;
            if (retry) clearTimeout(retry);
            if (socket) {
                socket.onclose = null;
                socket.close();
            }
            clearHighlight();
        };
    }, [enabled, perform, clearHighlight]);

    // Switching to pointer mode hands highlighting over to the cursor.
    useEffect(() => {
        if (style === 'pointer') clearHighlight();
    }, [style, clearHighlight]);

    // Keyboard simulation: Alt+0 … Alt+5.
    useEffect(() => {
        if (!enabled) return;
        const onKey = (e: KeyboardEvent) => {
            if (!e.altKey || !/^Digit[0-5]$/.test(e.code)) return;
            e.preventDefault();
            const fingers = Number(e.code.slice(5));
            perform(ACTION_BY_FINGERS[fingers], fingers);
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [enabled, perform]);

    return state;
}

/** Subscribe to the CANCEL (fist) gesture — e.g. to close a dialog. */
export function useGestureCancel(onCancel: () => void, active = true) {
    useEffect(() => {
        if (!active) return;
        const handler = (e: Event) => {
            const detail = (e as CustomEvent).detail;
            if (detail?.action === 'CANCEL' && !detail.handled) onCancel();
        };
        const esc = (e: KeyboardEvent) => e.key === 'Escape' && onCancel();
        window.addEventListener(GESTURE_EVENT, handler);
        window.addEventListener('keydown', esc);
        return () => {
            window.removeEventListener(GESTURE_EVENT, handler);
            window.removeEventListener('keydown', esc);
        };
    }, [onCancel, active]);
}

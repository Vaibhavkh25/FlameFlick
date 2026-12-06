// FlameFlick — on-screen hand cursor (pointer mode).
// The CV server tracks the palm and sends its position (0–1 of the screen) every camera frame,
// plus a "click" when the hand closes into a fist. This component glides a cursor towards the
// latest position (so a 10–30 fps camera still looks smooth), highlights the control under it,
// clicks that control on a fist, and scrolls the page while the cursor rests near the top or
// bottom edge.
import { useEffect, useRef } from 'react';
import type { PointerMessage } from '../lib/gestures';

export const POINTER_EVENT = 'flameflick:pointer';

const CLICKABLE = 'a[href], button, input, select, textarea, label, summary, [role="button"], [role="radio"], [role="switch"], [role="tab"], [data-gesture-target]';
const HIGHLIGHT = 'gesture-highlight';
const EDGE = 0.12; // fraction of the viewport height that scrolls
const MAX_SCROLL = 900; // px per second at the very edge
const HIDE_AFTER_MS = 600;
const SCROLL_DWELL_MS = 400; // the cursor must rest in an edge zone this long before scrolling

function topDialog(): HTMLElement | null {
    const dialogs = document.querySelectorAll<HTMLElement>('[role="dialog"]');
    return dialogs.length ? dialogs[dialogs.length - 1] : null;
}

/** The control a click at (x, y) would activate, or null. */
export function controlAt(x: number, y: number): HTMLElement | null {
    const hit = document.elementFromPoint(x, y) as HTMLElement | null;
    const el = hit?.closest<HTMLElement>(CLICKABLE);
    if (!el || el.closest('[data-gesture-ignore]')) return null;
    if ((el as HTMLButtonElement).disabled || el.getAttribute('aria-disabled') === 'true') return null;
    const dialog = topDialog();
    if (dialog && !dialog.contains(el)) return null; // a dialog is open: only its controls count
    return el;
}

export function activate(el: HTMLElement) {
    el.classList.add('gesture-pressed');
    setTimeout(() => el.classList.remove('gesture-pressed'), 180);
    if (el.matches('input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]), textarea, select')) el.focus();
    else el.click();
}

export default function HandCursor({ active }: { active: boolean }) {
    const ref = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const node = ref.current;
        if (!active || !node) return;

        let target = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
        const cur = { ...target };
        let lastSeen = -Infinity;
        let closed = false;
        let hovered: HTMLElement | null = null;
        let raf = 0;
        let last = performance.now();
        let zoneSince = 0;

        const setHover = (el: HTMLElement | null) => {
            if (el === hovered) return;
            hovered?.classList.remove(HIGHLIGHT);
            hovered = el;
            el?.classList.add(HIGHLIGHT);
        };

        const onPointer = (e: Event) => {
            const msg = (e as CustomEvent<PointerMessage>).detail;
            if (msg.kind === 'pointer') {
                if (!msg.hand) {
                    lastSeen = -Infinity;
                    return;
                }
                lastSeen = performance.now();
                closed = msg.closed;
                target = { x: msg.x * window.innerWidth, y: msg.y * window.innerHeight };
                return;
            }
            // Click: snap to the exact spot the server froze when the fist closed.
            const x = msg.x * window.innerWidth;
            const y = msg.y * window.innerHeight;
            target = { x, y };
            cur.x = x;
            cur.y = y;
            lastSeen = performance.now();
            node.classList.remove('hand-cursor--click');
            void node.offsetWidth; // restart the pulse animation
            node.classList.add('hand-cursor--click');
            const el = controlAt(x, y);
            if (el) activate(el);
        };

        const tick = (now: number) => {
            const dt = Math.min(0.05, (now - last) / 1000);
            last = now;
            const k = 1 - Math.pow(0.0005, dt); // exponential glide, ~130 ms time constant
            cur.x += (target.x - cur.x) * k;
            cur.y += (target.y - cur.y) * k;

            const visible = now - lastSeen < HIDE_AFTER_MS;
            node.style.transform = `translate3d(${cur.x}px, ${cur.y}px, 0)`;
            node.classList.toggle('hand-cursor--visible', visible);
            node.classList.toggle('hand-cursor--closed', visible && closed);

            const over = visible ? controlAt(cur.x, cur.y) : null;
            setHover(over);

            // Edge scrolling, only when not resting on a control (e.g. the bottom navigation).
            if (visible && !over && !closed) {
                const h = window.innerHeight;
                const zone = h * EDGE;
                let speed = 0;
                if (cur.y < zone) speed = -MAX_SCROLL * (1 - cur.y / zone);
                else if (cur.y > h - zone) speed = MAX_SCROLL * (1 - (h - cur.y) / zone);
                if (!speed) zoneSince = 0;
                else if (!zoneSince) zoneSince = now;
                const scrolling = speed !== 0 && now - zoneSince >= SCROLL_DWELL_MS;
                if (scrolling) (topDialog() ?? window).scrollBy({ top: speed * dt });
                node.classList.toggle('hand-cursor--scroll', scrolling);
            } else {
                zoneSince = 0;
                node.classList.remove('hand-cursor--scroll');
            }

            raf = requestAnimationFrame(tick);
        };

        window.addEventListener(POINTER_EVENT, onPointer);
        raf = requestAnimationFrame(tick);
        return () => {
            window.removeEventListener(POINTER_EVENT, onPointer);
            cancelAnimationFrame(raf);
            setHover(null);
            node.classList.remove('hand-cursor--visible', 'hand-cursor--closed', 'hand-cursor--scroll');
        };
    }, [active]);

    if (!active) return null;
    return (
        <div ref={ref} className="hand-cursor" aria-hidden onAnimationEnd={(e) => e.currentTarget.classList.remove('hand-cursor--click')}>
            <span className="hand-cursor__ring" />
            <span className="hand-cursor__dot" />
        </div>
    );
}

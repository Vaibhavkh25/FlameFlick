// FlameFlick — gesture vocabulary. Mirrors ACTIONS in cv-backend/gesture_engine.py.
export type GestureAction = 'CANCEL' | 'PREV' | 'NEXT' | 'SELECT' | 'BACK' | 'CONFIRM';

export interface GestureDef {
    fingers: number;
    action: GestureAction;
    emoji: string;
    title: string;
    hint: string;
}

export const GESTURES: GestureDef[] = [
    { fingers: 1, action: 'PREV', emoji: '☝️', title: 'Previous', hint: 'Move the highlight back / scroll up' },
    { fingers: 2, action: 'NEXT', emoji: '✌️', title: 'Next', hint: 'Move the highlight forward / scroll down' },
    { fingers: 3, action: 'SELECT', emoji: '🤟', title: 'Select', hint: 'Open the highlighted card or add it to your cart' },
    { fingers: 4, action: 'BACK', emoji: '🖖', title: 'Remove / back', hint: 'Remove one of the highlighted cart item, otherwise go back' },
    { fingers: 5, action: 'CONFIRM', emoji: '🖐️', title: 'Confirm', hint: 'Hold an open palm to go to your cart, checkout or pay' },
    { fingers: 0, action: 'CANCEL', emoji: '✊', title: 'Cancel', hint: 'Close the open dialog and clear the highlight' },
];

export const ACTION_BY_FINGERS: Record<number, GestureAction> = Object.fromEntries(GESTURES.map((g) => [g.fingers, g.action]));

export function gestureFor(action: GestureAction | null | undefined): GestureDef | undefined {
    return GESTURES.find((g) => g.action === action);
}

/** Parse a CV-server WebSocket message into an action (accepts `action` or legacy finger-count `gesture`). */
export function parseGestureMessage(data: unknown): { action: GestureAction; fingers: number } | null {
    if (!data || typeof data !== 'object') return null;
    const msg = data as Record<string, unknown>;
    if (msg.type && msg.type !== 'gesture') return null;
    const fingers = Number(msg.fingers ?? msg.gesture);
    const action = (typeof msg.action === 'string' ? msg.action : ACTION_BY_FINGERS[fingers]) as GestureAction | undefined;
    if (!action || !GESTURES.some((g) => g.action === action)) return null;
    return { action, fingers: Number.isFinite(fingers) ? fingers : gestureFor(action)!.fingers };
}

// ── Pointer mode (default): palm-tracking cursor, fist to click ──
export type GestureStyle = 'pointer' | 'fingers';
export const DEFAULT_GESTURE_STYLE: GestureStyle = 'pointer';

export type PointerMessage =
    | { kind: 'pointer'; hand: false }
    | { kind: 'pointer'; hand: true; x: number; y: number; closed: boolean }
    | { kind: 'click'; x: number; y: number };

const unit = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1;

/** Parse a CV-server pointer/click message (coordinates are 0–1 of the screen). */
export function parsePointerMessage(data: unknown): PointerMessage | null {
    if (!data || typeof data !== 'object') return null;
    const msg = data as Record<string, unknown>;
    if (msg.type === 'pointer') {
        // inside: false = the hand is resting outside the pointing area; treat it as no hand.
        if (msg.hand === false || msg.inside === false) return { kind: 'pointer', hand: false };
        if (msg.hand === true && unit(msg.x) && unit(msg.y)) return { kind: 'pointer', hand: true, x: msg.x as number, y: msg.y as number, closed: msg.closed === true };
        return null;
    }
    if (msg.type === 'click' && unit(msg.x) && unit(msg.y)) return { kind: 'click', x: msg.x as number, y: msg.y as number };
    return null;
}

export const POINTER_GUIDE = [
    { emoji: '🖐️', title: 'Move', hint: 'Hold up an open hand and move it. The cursor follows your palm.' },
    { emoji: '✊', title: 'Click', hint: 'Close your hand into a fist over what you want, then open it again.' },
    { emoji: '↕️', title: 'Scroll', hint: 'Hold the cursor near the top or bottom edge of the screen.' },
];

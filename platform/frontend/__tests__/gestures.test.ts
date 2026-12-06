import { ACTION_BY_FINGERS, GESTURES, parseGestureMessage, parsePointerMessage } from '../lib/gestures';

describe('gesture vocabulary', () => {
    it('matches the documented mapping', () => {
        expect(ACTION_BY_FINGERS).toEqual({ 0: 'CANCEL', 1: 'PREV', 2: 'NEXT', 3: 'SELECT', 4: 'BACK', 5: 'CONFIRM' });
        expect(GESTURES).toHaveLength(6);
    });

    it('parses CV-server events', () => {
        expect(parseGestureMessage({ type: 'gesture', gesture: '3', fingers: 3, action: 'SELECT' })).toEqual({ action: 'SELECT', fingers: 3 });
        expect(parseGestureMessage({ gesture: '0' })).toEqual({ action: 'CANCEL', fingers: 0 });
    });

    it('ignores other messages', () => {
        expect(parseGestureMessage({ type: 'status', camera: true })).toBeNull();
        expect(parseGestureMessage({ type: 'gesture', fingers: 9 })).toBeNull();
        expect(parseGestureMessage(null)).toBeNull();
        expect(parseGestureMessage('5')).toBeNull();
    });
});

describe('pointer messages', () => {
    it('parses cursor updates and clicks', () => {
        expect(parsePointerMessage({ type: 'pointer', hand: true, x: 0.25, y: 0.5, closed: false })).toEqual({ kind: 'pointer', hand: true, x: 0.25, y: 0.5, closed: false });
        expect(parsePointerMessage({ type: 'pointer', hand: false })).toEqual({ kind: 'pointer', hand: false });
        expect(parsePointerMessage({ type: 'pointer', hand: true, inside: false })).toEqual({ kind: 'pointer', hand: false });
        expect(parsePointerMessage({ type: 'click', x: 1, y: 0 })).toEqual({ kind: 'click', x: 1, y: 0 });
    });

    it('rejects out-of-range or unrelated messages', () => {
        expect(parsePointerMessage({ type: 'pointer', hand: true, x: 1.5, y: 0.5 })).toBeNull();
        expect(parsePointerMessage({ type: 'click', x: 'a', y: 0 })).toBeNull();
        expect(parsePointerMessage({ type: 'gesture', fingers: 3 })).toBeNull();
        expect(parsePointerMessage(null)).toBeNull();
    });
});

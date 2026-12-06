// FlameFlick — floating camera preview + gesture HUD.
// Polls the CV server's /health, shows the MJPEG stream when the camera is live, and lights the
// "flame pip" for the most recent gesture (fist, 1–5).
import { useEffect, useState } from 'react';
import { config } from '../lib/config';
import { GESTURES, gestureFor, GestureAction, GestureStyle } from '../lib/gestures';
import { IconExpand, IconHelp, IconMinimize } from './Icons';

interface Health {
    camera: boolean;
    cameraError: string | null;
    mode: 'camera' | 'simulate';
    handVisible: boolean;
    fingers: number | null;
    fps: number;
}

type ServerState = { kind: 'checking' } | { kind: 'offline' } | { kind: 'online'; health: Health };

interface CameraDockProps {
    socketConnected: boolean;
    style: GestureStyle;
    lastAction: GestureAction | null;
    lastAt: number;
    feedback: string | null;
    onHelp: () => void;
}

export default function CameraDock({ socketConnected, style, lastAction, lastAt, feedback, onHelp }: CameraDockProps) {
    const [server, setServer] = useState<ServerState>({ kind: 'checking' });
    const [minimized, setMinimized] = useState(false);
    // On phone-sized screens the preview would cover the menu, so start collapsed.
    useEffect(() => {
        if (window.matchMedia('(max-width: 640px)').matches) setMinimized(true);
    }, []);
    const [streamKey, setStreamKey] = useState(0);
    const [now, setNow] = useState(Date.now());

    useEffect(() => {
        let cancelled = false;
        const check = async () => {
            try {
                const ctrl = new AbortController();
                const t = setTimeout(() => ctrl.abort(), 2500);
                const res = await fetch(`${config.cameraUrl}/health`, { signal: ctrl.signal, cache: 'no-store' });
                clearTimeout(t);
                const health = (await res.json()) as Health;
                if (!cancelled) setServer((prev) => {
                    if (prev.kind === 'online' && !prev.health.camera && health.camera) setStreamKey((k) => k + 1); // camera came back
                    return { kind: 'online', health };
                });
            } catch {
                if (!cancelled) setServer({ kind: 'offline' });
            }
        };
        check();
        const id = setInterval(check, 3000);
        return () => {
            cancelled = true;
            clearInterval(id);
        };
    }, []);

    useEffect(() => {
        const id = setInterval(() => setNow(Date.now()), 400);
        return () => clearInterval(id);
    }, []);

    const recent = lastAction && now - lastAt < 1500 ? gestureFor(lastAction) : undefined;
    const health = server.kind === 'online' ? server.health : null;
    const liveFingers = health?.handVisible ? health.fingers : null;
    const litFingers = recent?.fingers ?? liveFingers;

    let status = 'Connecting…';
    let dot = '';
    if (server.kind === 'offline') {
        status = 'Gesture server offline';
        dot = 'dock__dot--warn';
    } else if (health && !socketConnected) {
        status = 'Connecting to gestures…';
        dot = 'dock__dot--warn';
    } else if (health?.mode === 'simulate') {
        status = 'Simulation mode';
        dot = 'dock__dot--live';
    } else if (health && !health.camera) {
        status = 'Camera unavailable';
        dot = 'dock__dot--warn';
    } else if (health) {
        status = `Live${health.fps ? ` at ${Math.round(health.fps)} fps` : ''}`;
        dot = 'dock__dot--live';
    }

    const caption =
        style === 'pointer'
            ? health?.handVisible
                ? 'Move your hand to point. Make a fist to click.'
                : 'Show an open hand to get a cursor'
            : feedback && now - lastAt < 2500
              ? feedback
              : recent
                ? `${recent.emoji} ${recent.title}`
                : health?.handVisible
                  ? 'Hand detected — hold a gesture'
                  : 'Show your hand to the camera';

    return (
        <aside className={`dock${minimized ? ' dock--min' : ''}`} data-gesture-ignore aria-label="Gesture camera">
            <div className="dock__bar">
                <span className={`dock__dot ${dot}`} aria-hidden />
                <span role="status">{status}</span>
                <button type="button" onClick={onHelp} aria-label="Gesture guide" title="Gesture guide">
                    <IconHelp size={16} />
                </button>
                <button type="button" onClick={() => setMinimized((m) => !m)} aria-label={minimized ? 'Expand camera preview' : 'Minimise camera preview'}>
                    {minimized ? <IconExpand size={15} /> : <IconMinimize size={16} />}
                </button>
            </div>

            <div className="dock__feed">
                {health?.camera ? (
                    <img key={streamKey} src={`${config.cameraUrl}/stream`} alt="Live camera preview with hand tracking" onError={() => setTimeout(() => setStreamKey((k) => k + 1), 2000)} />
                ) : (
                    <div className="dock__empty">
                        {server.kind === 'offline' && (
                            <>
                                <span>Start the gesture server on this kiosk:</span>
                                <code>python cv_server.py</code>
                            </>
                        )}
                        {server.kind === 'checking' && <span>Looking for the gesture server…</span>}
                        {health && !health.camera && (
                            <>
                                <span>{health.mode === 'simulate' ? 'No camera in simulation mode. Type 0–5 in the server console.' : 'No camera feed.'}</span>
                                {health.mode !== 'simulate' && <span style={{ fontSize: '0.78rem', opacity: 0.8 }}>{health.cameraError || 'Check the cable or camera permissions, then wait for a retry.'}</span>}
                            </>
                        )}
                    </div>
                )}
            </div>

            <div className="pips" aria-hidden>
                {[...GESTURES].sort((a, b) => a.fingers - b.fingers).map((g) => (
                    <span key={g.fingers} className={`pip${litFingers === g.fingers ? ' pip--lit' : ''}`}>
                        <span className="pip__flame" />
                        {g.fingers === 0 ? '✊' : g.fingers}
                    </span>
                ))}
            </div>
            <div className="dock__caption" aria-live="polite">
                {caption}
            </div>
        </aside>
    );
}

// FlameFlick — REST API client. Every call is optional: when NEXT_PUBLIC_API_URL is unset or the
// API is unreachable, the kiosk falls back to offline demo mode (bundled catalogue, local orders).
import { config } from './config';

export class ApiError extends Error {
    constructor(
        message: string,
        public status: number,
    ) {
        super(message);
    }
}

let token: string | null = null;
export function setAuthToken(t: string | null) {
    token = t;
}

export async function api<T = any>(path: string, init: RequestInit & { json?: unknown; timeoutMs?: number } = {}): Promise<T> {
    if (!config.apiUrl) throw new ApiError('API not configured (offline demo mode)', 0);
    const { json, timeoutMs = 8000, ...rest } = init;
    const headers: Record<string, string> = { Accept: 'application/json', ...(rest.headers as Record<string, string>) };
    if (json !== undefined) headers['Content-Type'] = 'application/json';
    if (token) headers.Authorization = `Bearer ${token}`;

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    let res: Response;
    try {
        res = await fetch(`${config.apiUrl}/api${path}`, {
            ...rest,
            headers,
            body: json !== undefined ? JSON.stringify(json) : rest.body,
            signal: ctrl.signal,
        });
    } catch {
        throw new ApiError('Cannot reach the FlameFlick API', 0);
    } finally {
        clearTimeout(timer);
    }
    const body = await res.json().catch(() => null);
    if (!res.ok) {
        const msg = Array.isArray(body?.message) ? body.message.join('; ') : body?.message || `Request failed (${res.status})`;
        throw new ApiError(msg, res.status);
    }
    return body as T;
}

/** True when the API answers /health with a reachable database. */
export async function checkApiHealth(): Promise<boolean> {
    if (!config.apiUrl) return false;
    try {
        const h = await api<{ status: string }>('/health', { timeoutMs: 3000 });
        return h.status === 'ok';
    } catch {
        return false;
    }
}

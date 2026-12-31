const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * Browsers attach Origin to every cross-site write and a page cannot forge it,
 * so a write whose Origin is another host is rejected. Requests without one
 * (cron, scripts, server-to-server) carry no browser cookies to abuse.
 */
export function isCrossSiteWrite(method: string, headers: Headers, appUrl?: string): boolean {
    if (SAFE_METHODS.has(method.toUpperCase())) return false;
    const origin = headers.get("origin");
    if (!origin) return false;
    let host: string;
    try {
        host = new URL(origin).host;
    } catch {
        return true;
    }
    const own = [headers.get("host"), headers.get("x-forwarded-host")];
    if (appUrl) {
        try {
            own.push(new URL(appUrl).host);
        } catch {
            // A malformed setting allows nothing extra
        }
    }
    return !own.includes(host);
}

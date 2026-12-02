export function assertNonLiveDatabase(dbUrl = process.env.DATABASE_URL || "", port = process.env.PORT || ""): void {
    const clean = dbUrl.split("?")[0];
    if (/\/elitedental$/i.test(clean) && process.env.ALLOW_LIVE_DB !== "1") {
        throw new Error(`REFUSED: DATABASE_URL targets live 'elitedental' (${clean}). Use elitedental_dev or elitedental_phase6_test.`);
    }
    if ((port === "4000" || port === "3000") && process.env.NODE_ENV !== "production" && process.env.ALLOW_LIVE_PORT !== "1") {
        throw new Error(`REFUSED: PORT=${port} is reserved for live clinic processes. Use dev ports 4100/3100.`);
    }
}

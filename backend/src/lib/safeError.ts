import { logger } from "./logger";
import { MoneyRuleError } from "./moneyRules";

/**
 * The text of an error that is safe to show a user. Only messages the app wrote itself pass:
 * database, library and system errors are subclasses of Error or carry a `code`.
 */
export function safeMessage(err: unknown, fallback: string): string {
    if (err instanceof Error) {
        if (err.name === "ZodError") {
            return (err as Error & { issues?: { message: string }[] }).issues?.[0]?.message || fallback;
        }
        if (err instanceof MoneyRuleError || (err.constructor === Error && !("code" in err))) {
            return err.message || fallback;
        }
    }
    logger.error({ err }, fallback);
    return fallback;
}

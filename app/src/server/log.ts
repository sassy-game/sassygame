// Failure logging without personal data. Error messages are never logged: a query error carries its parameters
// (e-mails), a provider error can quote the recipient. Only the error class, a short code and an HTTP status are kept.

const SHORT_CODE = /^[A-Za-z0-9_.-]{1,40}$/;

type Inspectable = { name?: unknown; code?: unknown; status?: unknown; statusCode?: unknown; cause?: unknown };

function className(e: unknown): string {
  if (e instanceof Error) {
    const own = e.name;
    if (typeof own === "string" && own !== "Error" && SHORT_CODE.test(own)) return own;
    const ctor = e.constructor?.name;
    return typeof ctor === "string" && ctor !== "Error" && SHORT_CODE.test(ctor) ? ctor : "Error";
  }
  const name = typeof e === "object" && e !== null ? (e as Inspectable).name : undefined;
  if (typeof name === "string" && SHORT_CODE.test(name)) return name;
  return e === null ? "null" : typeof e;
}

const shortCode = (v: unknown) => (typeof v === "string" && SHORT_CODE.test(v) ? v : typeof v === "number" ? String(v) : undefined);
const status = (v: unknown) => (typeof v === "number" && Number.isInteger(v) ? v : undefined);

/** "DrizzleQueryError (code 42P01)", "TimeoutError" — never the message. */
export function errorSummary(e: unknown): string {
  const outer = (typeof e === "object" && e !== null ? e : {}) as Inspectable;
  const cause = (typeof outer.cause === "object" && outer.cause !== null ? outer.cause : {}) as Inspectable;
  const code = shortCode(outer.code) ?? shortCode(cause.code);
  const http = status(outer.status) ?? status(outer.statusCode) ?? status(cause.status) ?? status(cause.statusCode);
  const details = [code && `code ${code}`, http && `status ${http}`].filter(Boolean).join(", ");
  return details ? `${className(e)} (${details})` : className(e);
}

export function logFailure(where: string, e: unknown): void {
  console.error(`${where}: ${errorSummary(e)}`);
}

export function logNote(message: string): void {
  console.error(message);
}

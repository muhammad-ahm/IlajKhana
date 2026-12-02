/** Tells a real network failure apart from a server error, so the message is honest. */
export function errorKey(e: unknown): "network" | "server" {
  if (process.env.NODE_ENV !== "production") console.error(e);
  return (typeof navigator !== "undefined" && !navigator.onLine) || e instanceof TypeError ? "network" : "server";
}

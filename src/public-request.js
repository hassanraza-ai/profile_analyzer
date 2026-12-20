// Use one controller per request so older browsers without AbortSignal.any
// can still cancel a lookup and enforce a deadline while reading the body.
export function checkAbort(signal) {
  if (signal.aborted)
    throw signal.reason || new DOMException("Cancelled", "AbortError");
}

export async function load(
  url,
  signal,
  { html = false, timeout = 10000, rpc } = {},
) {
  checkAbort(signal);
  const controller = new AbortController();
  const cancel = () => controller.abort();
  signal.addEventListener("abort", cancel, { once: true });
  const deadline = setTimeout(cancel, timeout);
  try {
    const res = await fetch(url, {
      credentials: "omit",
      referrerPolicy: "no-referrer",
      signal: controller.signal,
      headers: html
        ? { "X-Return-Format": "html" }
        : rpc
          ? {
              "Content-Type": "application/json",
              Accept: "application/json, text/event-stream",
            }
          : {},
      ...(rpc && { method: "POST", body: JSON.stringify(rpc) }),
    });
    if (!res.ok)
      throw Object.assign(Error("Public source returned " + res.status), {
        status: res.status,
        retryAfter: res.headers.get("retry-after"),
      });
    if (+res.headers.get("content-length") > 9000000)
      throw Error("Response too large");
    return await (html ? res.text() : res.json());
  } catch (e) {
    checkAbort(signal);
    if (controller.signal.aborted)
      throw new DOMException("Request timed out", "TimeoutError");
    throw e;
  } finally {
    clearTimeout(deadline);
    signal.removeEventListener("abort", cancel);
  }
}

export function failure(e) {
  if (e.status === 429) return "rate limited (429)";
  if (e.status) return "HTTP " + e.status;
  if (e.name === "TimeoutError") return "timed out";
  if (e.name === "TypeError") return "unreachable from this browser";
  return "unreadable response";
}

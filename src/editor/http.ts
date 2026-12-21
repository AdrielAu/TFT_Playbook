// The editor page's one way to talk to its server: JSON in and out, and the server's own error
// message when it refuses (a stale page, a blocked publish, a bad patch label).

export { errorMessage } from "../core/message";

export async function request<T = { ok: true }>(
  path: string,
  method: "GET" | "POST" | "PUT" = "GET",
  body?: unknown,
  headers: Record<string, string> = {},
): Promise<T> {
  const res = await fetch(path, {
    method,
    headers: { "content-type": "application/json", ...headers },
    ...(method === "GET" || body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const json = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!res.ok || !json) throw new Error(json?.error ?? `request failed (${res.status})`);
  return json;
}

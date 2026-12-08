import { API_BASE_URL } from "@/app/config";

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
    body?: unknown;
    token?: string | null;
    signal?: AbortSignal;
  } = {},
): Promise<T> {
  const { method = "GET", body, token, signal } = options;

  const headers: Record<string, string> = {};
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    signal,
    cache: "no-store",
  });

  const text = await response.text();
  let parsed: { message?: string | string[] } | null = null;
  if (text) {
    try {
      parsed = JSON.parse(text) as { message?: string | string[] };
    } catch {
      parsed = null;
    }
  }

  if (!response.ok) {
    const message =
      (parsed && typeof parsed.message === "string" && parsed.message) ||
      (Array.isArray(parsed?.message) && parsed.message.join(", ")) ||
      `Request failed with status ${response.status}`;
    throw new ApiError(message, response.status);
  }

  return parsed as T;
}

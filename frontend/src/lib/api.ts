import { tg } from "./telegram";

export class HttpError extends Error {
  readonly status: number;

  constructor(status: number) {
    super(`HTTP ${status}`);
    this.name = "HttpError";
    this.status = status;
  }
}

export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(path, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      Authorization: `tma ${tg.initData}`,
      ...options.headers,
    },
  });
  if (!res.ok) throw new HttpError(res.status);
  return res.json() as Promise<T>;
}

export const jsonBody = (data: unknown): string => JSON.stringify(data);

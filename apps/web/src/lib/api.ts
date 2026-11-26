import type { OverviewResponse } from "@hybrid/contracts";

export const API_BASE = (process.env.NEXT_PUBLIC_API_URL ?? "").replace(/\/+$/, "");

function apiUrl(path: string): string {
  return API_BASE ? `${API_BASE}${path}` : path;
}

export async function fetchOverview(): Promise<OverviewResponse> {
  const res = await fetch(apiUrl("/api/overview"), { cache: "no-store" });
  if (!res.ok) {
    throw new Error(`Overview API 返回 HTTP ${res.status}`);
  }
  return (await res.json()) as OverviewResponse;
}

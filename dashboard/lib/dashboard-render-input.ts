import { readDashboardData } from "./data";

// Capture the clock with the request data so SSR and hydration share a value.
export async function getDashboardRenderInput() {
  const data = await readDashboardData();
  return { data, renderedAt: Date.now() };
}

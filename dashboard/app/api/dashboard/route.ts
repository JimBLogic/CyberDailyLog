import { readDashboardData } from "@/lib/data";

// The native updater owns all collection and writes. This endpoint only reads.
export async function GET() {
  return Response.json(await readDashboardData(), {
    headers: {
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex, nofollow",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

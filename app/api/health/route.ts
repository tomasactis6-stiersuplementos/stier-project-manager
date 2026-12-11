import { query } from "../../../lib/db";
export const dynamic = "force-dynamic";
export async function GET() {
  await query("SELECT 1");
  return Response.json({ ok: true });
}

export const dynamic = "force-dynamic";

export function GET() {
  const revision = process.env.RENDER_GIT_COMMIT ?? "";
  const commit = /^[0-9a-f]{40}$/i.test(revision) ? revision : null;
  return Response.json({ commit }, { headers: { "Cache-Control": "no-store" } });
}

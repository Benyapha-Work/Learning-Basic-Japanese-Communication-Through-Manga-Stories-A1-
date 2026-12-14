export default async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204 });
  }
  if (req.method !== "POST") {
    return Response.json({ error: "Method not allowed" }, { status: 405 });
  }

  const expected = process.env.ADMIN_PASSWORD || "nihongo2026";
  const provided = req.headers.get("x-admin-password") || "";

  if (!provided || provided !== expected) {
    return Response.json({ ok: false, error: "รหัสผ่านไม่ถูกต้อง" }, { status: 401 });
  }

  return Response.json({ ok: true });
};

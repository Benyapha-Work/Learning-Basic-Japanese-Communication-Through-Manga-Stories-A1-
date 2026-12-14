import { getStore } from "@netlify/blobs";

const STORE_NAME = "nihongo-store";
const DATA_KEY = "site-data";

export default async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204 });
  }

  const store = getStore(STORE_NAME);

  if (req.method === "GET") {
    try {
      const data = await store.get(DATA_KEY, { type: "json" });
      if (!data) {
        return Response.json({ initialized: false }, { status: 200 });
      }
      return Response.json(
        { initialized: true, data },
        {
          status: 200,
          headers: {
            "Cache-Control": "no-store, max-age=0",
          },
        }
      );
    } catch (err) {
      return Response.json(
        { initialized: false, error: err.message },
        { status: 200 }
      );
    }
  }

  if (req.method === "POST") {
    const expected = process.env.ADMIN_PASSWORD || "nihongo2026";
    const provided = req.headers.get("x-admin-password") || "";

    if (!provided || provided !== expected) {
      return Response.json({ error: "รหัสผ่านแอดมินไม่ถูกต้อง" }, { status: 401 });
    }

    try {
      const payload = await req.json();
      await store.setJSON(DATA_KEY, payload);
      return Response.json({ ok: true, savedAt: new Date().toISOString() });
    } catch (err) {
      return Response.json({ error: err.message }, { status: 500 });
    }
  }

  return Response.json({ error: "Method not allowed" }, { status: 405 });
};

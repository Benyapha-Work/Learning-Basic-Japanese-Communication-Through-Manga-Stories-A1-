import { getStore } from "@netlify/blobs";

const MEDIA_STORE = "nihongo-media";

export default async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204 });
  }

  const store = getStore(MEDIA_STORE);

  if (req.method === "GET") {
    const url = new URL(req.url);
    const key = url.searchParams.get("key");
    if (!key) {
      return Response.json({ error: "Missing key" }, { status: 400 });
    }

    try {
      const entry = await store.getWithMetadata(key, { type: "arrayBuffer" });
      if (!entry || !entry.data) {
        return new Response("Not found", { status: 404 });
      }
      const contentType =
        (entry.metadata && entry.metadata.contentType) || "application/octet-stream";

      return new Response(entry.data, {
        status: 200,
        headers: {
          "Content-Type": contentType,
          "Cache-Control": "public, max-age=31536000, immutable",
        },
      });
    } catch (err) {
      return Response.json({ error: err.message }, { status: 500 });
    }
  }

  if (req.method === "POST") {
    const expected = process.env.ADMIN_PASSWORD || "nihongo2026";
    const provided = req.headers.get("x-admin-password") || "";

    if (!provided || provided !== expected) {
      return Response.json({ error: "รหัสผ่านแอดมินไม่ถูกต้อง" }, { status: 401 });
    }

    try {
      const body = await req.json();
      const { filename, mimeType, dataBase64 } = body;
      if (!dataBase64 || !mimeType) {
        return Response.json({ error: "Missing file data" }, { status: 400 });
      }

      const safeName = (filename || "file")
        .replace(/[^a-zA-Z0-9._-]/g, "_")
        .slice(0, 60);
      const key = `media-${Date.now()}-${Math.random().toString(36).slice(2, 7)}-${safeName}`;

      const binary = Buffer.from(dataBase64, "base64");
      await store.set(key, binary, {
        metadata: { contentType: mimeType, filename: safeName },
      });

      return Response.json({
        ok: true,
        key,
        url: `/.netlify/functions/media?key=${encodeURIComponent(key)}`,
      });
    } catch (err) {
      return Response.json({ error: err.message }, { status: 500 });
    }
  }

  return Response.json({ error: "Method not allowed" }, { status: 405 });
};

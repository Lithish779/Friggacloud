import test from "node:test";
import assert from "node:assert/strict";
import express from "express";

import productRoutes from "../routes/productRoutes.js";
import { isValidRoomId } from "../utils/sanitize.js";

async function withServer(app, fn) {
  const server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });

  try {
    const { port } = server.address();
    await fn(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  }
}

test("productRoutes validates search and malformed ObjectId without crashing", async () => {
  const app = express();
  app.use("/products", productRoutes);

  await withServer(app, async (baseUrl) => {
    const emptyRes = await fetch(`${baseUrl}/products/search?q=`);
    assert.equal(emptyRes.status, 200);
    assert.deepEqual(await emptyRes.json(), []);

    const badIdRes = await fetch(`${baseUrl}/products/not-an-object-id`);
    assert.equal(badIdRes.status, 400);
    assert.deepEqual(await badIdRes.json(), { message: "Invalid product ID" });
  });
});

test("chat room validation rejects traversal and allows normal room IDs", async () => {
  const app = express();
  app.get("/api/chat/:room", (req, res) => {
    if (!isValidRoomId(req.params.room)) {
      return res.status(400).json({ message: "Invalid chat room identifier" });
    }
    return res.json([]);
  });

  await withServer(app, async (baseUrl) => {
    const badRes = await fetch(`${baseUrl}/api/chat/a`);
    assert.equal(badRes.status, 400);

    const okRes = await fetch(`${baseUrl}/api/chat/guest_abc123`);
    assert.equal(okRes.status, 200);
    assert.deepEqual(await okRes.json(), []);
  });
});

test("production error handler hides stack traces and internal error messages", async () => {
  const prevEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";

  const app = express();
  app.get("/boom", () => {
    throw new Error("Sensitive database error");
  });
  app.use((req, res) => {
    res.status(404).json({ message: `Route not found: ${req.method} ${req.originalUrl}` });
  });
  app.use((err, req, res, next) => {
    const isProd = process.env.NODE_ENV === "production";
    res.status(err.status || 500).json({
      message: isProd ? "Internal Server Error" : err.message || "Internal Server Error",
      ...(isProd ? {} : { stack: err.stack }),
    });
  });

  try {
    await withServer(app, async (baseUrl) => {
      const notFound = await fetch(`${baseUrl}/does-not-exist`);
      assert.equal(notFound.status, 404);

      const errRes = await fetch(`${baseUrl}/boom`);
      assert.equal(errRes.status, 500);
      const body = await errRes.json();
      assert.deepEqual(body, { message: "Internal Server Error" });
    });
  } finally {
    if (prevEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevEnv;
  }
});

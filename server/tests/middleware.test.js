import test from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";

import { protect } from "../middleware/authMiddleware.js";
import { adminAuth } from "../middleware/adminAuth.js";

function createMockRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

test("protect rejects missing Authorization header with 401", () => {
  const req = { headers: {} };
  const res = createMockRes();
  let nextCalled = false;

  protect(req, res, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 401);
  assert.deepEqual(res.body, { message: "Not authorized" });
});

test("protect rejects invalid JWT with 401", () => {
  process.env.JWT_SECRET = "test-secret";
  const req = { headers: { authorization: "Bearer not-a-real-token" } };
  const res = createMockRes();
  let nextCalled = false;

  protect(req, res, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 401);
  assert.deepEqual(res.body, { message: "Invalid token" });
});

test("protect accepts valid JWT and populates req.userId", () => {
  process.env.JWT_SECRET = "test-secret";
  const token = jwt.sign({ id: "user_42" }, process.env.JWT_SECRET);
  const req = { headers: { authorization: `Bearer ${token}` } };
  const res = createMockRes();
  let nextCalled = false;

  protect(req, res, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, true);
  assert.equal(req.userId, "user_42");
});

test("adminAuth rejects missing user and non-admin with 403", () => {
  const resMissing = createMockRes();
  adminAuth({}, resMissing, () => assert.fail("should not call next"));
  assert.equal(resMissing.statusCode, 403);

  const resUser = createMockRes();
  adminAuth({ user: { role: "customer" } }, resUser, () => assert.fail("should not call next"));
  assert.equal(resUser.statusCode, 403);
});

test("adminAuth allows admin role", () => {
  let nextCalled = false;
  adminAuth({ user: { role: "admin" } }, createMockRes(), () => {
    nextCalled = true;
  });
  assert.equal(nextCalled, true);
});

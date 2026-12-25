import test from "node:test";
import assert from "node:assert/strict";

import { generateOTP, hashOTP } from "../utils/otp.js";
import { escapeRegex, isValidRoomId } from "../utils/sanitize.js";
import { getAllowedOrigins } from "../config/cors.js";

test("generateOTP returns a 6-digit numeric string", () => {
  for (let i = 0; i < 20; i += 1) {
    const otp = generateOTP();
    assert.match(otp, /^\d{6}$/);
  }
});

test("hashOTP is deterministic SHA-256 hex", () => {
  const hashA = hashOTP("123456");
  const hashB = hashOTP("123456");
  const hashC = hashOTP("654321");

  assert.equal(hashA, hashB);
  assert.notEqual(hashA, hashC);
  assert.match(hashA, /^[a-f0-9]{64}$/);
});

test("escapeRegex escapes special regex metacharacters", () => {
  assert.equal(escapeRegex("vitamin c (10%)+[test]"), "vitamin c \\(10%\\)\\+\\[test\\]");
  assert.equal(escapeRegex("serum"), "serum");
  assert.equal(escapeRegex(""), "");
});

test("isValidRoomId accepts safe room IDs and rejects invalid input", () => {
  assert.equal(isValidRoomId("guest_abc123"), true);
  assert.equal(isValidRoomId("674f12a9b1c2d3e4f5067890"), true);
  assert.equal(isValidRoomId("admin"), true);

  assert.equal(isValidRoomId(""), false);
  assert.equal(isValidRoomId("ab"), false);
  assert.equal(isValidRoomId("../admin"), false);
  assert.equal(isValidRoomId("room with spaces"), false);
  assert.equal(isValidRoomId(null), false);
});

test("getAllowedOrigins includes defaults and deduplicates CLIENT_URL", () => {
  const prev = process.env.CLIENT_URL;
  process.env.CLIENT_URL = "http://localhost:5173, https://staging.example.com";

  try {
    const origins = getAllowedOrigins();
    assert.ok(origins.includes("http://localhost:5173"));
    assert.ok(origins.includes("https://staging.example.com"));
    assert.equal(new Set(origins).size, origins.length);
  } finally {
    if (prev === undefined) delete process.env.CLIENT_URL;
    else process.env.CLIENT_URL = prev;
  }
});

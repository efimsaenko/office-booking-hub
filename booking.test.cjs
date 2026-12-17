const test = require("node:test");
const assert = require("node:assert/strict");
const createDemo = require("./booking.js");

test("one desk per person, including partial overlap", () => {
  const d = createDemo();
  assert.equal(d.reserve(1, "A1", 9, 12), "saved");
  assert.equal(d.reserve(1, "B2", 11, 13), "desk:A1");
  assert.equal(d.reserve(1, "B2", 12, 13), "saved");
});

test("rooms reject overlaps but allow adjacent bookings", () => {
  const d = createDemo();
  assert.equal(d.reserve(1, "Маяк", 10, 11), "saved");
  assert.equal(d.reserve(2, "Маяк", 10, 11), "busy");
  assert.equal(d.reserve(2, "Маяк", 11, 12), "saved");
});

test("only the owner can release a desk", () => {
  const d = createDemo();
  d.reserve(1, "A2", 9, 10);
  assert.equal(d.cancel(2, "A2", 9), "missing");
  assert.equal(d.reserve(2, "A2", 9, 10), "busy");
  assert.equal(d.cancel(1, "A2", 9), "cancelled");
  assert.equal(d.reserve(2, "A2", 9, 10), "saved");
});

test("one last seat, duplicate request and cancellation", () => {
  const d = createDemo();
  assert.equal(d.signup(1, 0, true), "saved");
  assert.equal(d.signup(1, 0, true), "duplicate");
  assert.equal(d.signup(2, 0, true), "full");
  assert.equal(d.snapshot(2, 9).groups[0].free, 0);
  assert.equal(d.signup(1, 0, false), "cancelled");
  assert.equal(d.signup(2, 0, true), "saved");
});

test("six hours is inside the cancellation cutoff", () => {
  const d = createDemo();
  assert.equal(d.signup(1, 1, false), "closed");
  assert.equal(d.snapshot(1, 9).groups[1].mine, true);
});

test("invalid inputs do not change state", () => {
  const d = createDemo();
  const before = d.snapshot(1, 10);
  assert.equal(d.reserve(1, "A1", 11, 10), "invalid");
  assert.equal(d.reserve(1, "unknown", 10, 12), "invalid");
  assert.equal(d.signup(0, 0, true), "invalid");
  assert.deepEqual(d.snapshot(1, 10), before);
});

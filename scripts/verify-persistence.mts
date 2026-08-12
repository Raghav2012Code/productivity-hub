import "fake-indexeddb/auto";
import assert from "node:assert/strict";
import type { Habit } from "../types";

const {
  getAllHabits,
  getHabit,
  saveHabit,
  deleteHabit,
  clearHabits,
  replaceCompletions,
} = await import("../lib/db/index");

function makeHabit(overrides: Partial<Habit> = {}): Habit {
  return {
    id: "h1",
    name: "Read",
    status: "active",
    createdAt: "2026-01-01T08:00:00.000Z",
    updatedAt: "2026-01-01T08:00:00.000Z",
    frequency: { kind: "everyDay" },
    target: { kind: "numerical", amount: 30, unit: "min" },
    graceDays: 1,
    completions: [],
    ...overrides,
  };
}

async function main() {
  await clearHabits();
  assert.deepEqual(await getAllHabits(), [], "empty database returns []");

  const habit = makeHabit();
  await saveHabit(habit);
  assert.deepEqual(await getHabit("h1"), habit, "round-trips a saved habit");

  assert.equal((await getAllHabits()).length, 1, "getAllHabits returns created habit");

  await saveHabit({ ...habit, name: "Read books" });
  assert.equal((await getHabit("h1"))?.name, "Read books", "update overwrites the record");

  await replaceCompletions("h1", [
    { id: "c1", date: "2026-01-01", value: 45, createdAt: "2026-01-01T09:00:00.000Z" },
  ]);
  assert.equal((await getHabit("h1"))?.completions.length, 1, "replaces completion history");

  await assert.rejects(
    () => replaceCompletions("missing", []),
    /does not exist/,
    "completion replacement on a missing habit throws",
  );
  assert.equal(await getHabit("missing"), undefined, "missing record reads as undefined");

  await deleteHabit("h1");
  assert.equal(await getHabit("h1"), undefined, "delete removes the habit");

  const descriptor = Object.getOwnPropertyDescriptor(globalThis, "indexedDB");
  Object.defineProperty(globalThis, "indexedDB", {
    value: undefined,
    configurable: true,
  });
  try {
    await assert.rejects(
      async () => {
        await getHabit("h1");
      },
      /browser-only/,
      "database calls fail with a useful error when IndexedDB is unavailable",
    );
  } finally {
    if (descriptor) {
      Object.defineProperty(globalThis, "indexedDB", descriptor);
    }
  }

  await clearHabits();
  assert.deepEqual(await getAllHabits(), [], "clear wipes all habits");

  console.log("✓ persistence verified: CRUD, completions, errors, SSR guard");
}

main().catch((error) => {
  console.error("persistence verification failed:", error);
  process.exit(1);
});
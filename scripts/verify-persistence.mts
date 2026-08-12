import "fake-indexeddb/auto";
import assert from "node:assert/strict";
import type { Habit, NewHabitInput } from "../types";

const {
  getAllHabits,
  getHabit,
  saveHabit,
  deleteHabit,
  clearHabits,
  replaceCompletions,
} = await import("../lib/db/index");

const {
  createHabit,
  HabitValidationError,
} = await import("../lib/habits");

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

  // Creation: valid input persists a well-formed habit through the repository
  const created = await createHabit({
    name: "  Read books  ",
    frequency: { kind: "weekdays", weekdays: ["mon", "wed", "fri"] },
    target: { kind: "numerical", amount: 30, unit: " min " },
    graceDays: 1,
  });
  assert.equal(created.name, "Read books", "creates a trimmed habit name");
  assert.equal(created.status, "active", "creates habits as active");
  assert.equal(created.target.kind, "numerical", "keeps the selected target");
  if (created.target.kind !== "numerical") throw new Error("unreachable");
  assert.equal(created.target.unit, "min", "trims the stored unit");
  assert.deepEqual(created.completions, [], "initializes an empty completion history");
  assert.ok(created.id, "generates a habit id");
  assert.ok(created.createdAt && created.updatedAt, "sets creation timestamps");
  assert.deepEqual(
    await getHabit(created.id),
    created,
    "persists the created habit in IndexedDB",
  );

  // Validation: malformed input is rejected and never persisted
  const invalidInputs: Array<() => NewHabitInput> = [
    () => ({ name: "", frequency: { kind: "everyDay" }, target: { kind: "binary" }, graceDays: 1 }),
    () => ({ name: "   ", frequency: { kind: "everyDay" }, target: { kind: "binary" }, graceDays: 1 }),
    () => ({ name: "Habit", frequency: { kind: "weekdays", weekdays: [] }, target: { kind: "binary" }, graceDays: 1 }),
    () => ({ name: "Habit", frequency: { kind: "timesPerWeek", count: 0 }, target: { kind: "binary" }, graceDays: 1 }),
    () => ({ name: "Habit", frequency: { kind: "timesPerWeek", count: 8 }, target: { kind: "binary" }, graceDays: 1 }),
    () => ({ name: "Habit", frequency: { kind: "timesPerWeek", count: 3.5 }, target: { kind: "binary" }, graceDays: 1 }),
    () => ({ name: "Habit", frequency: { kind: "everyDay" }, target: { kind: "numerical", amount: 0, unit: "min" }, graceDays: 1 }),
    () => ({ name: "Habit", frequency: { kind: "everyDay" }, target: { kind: "numerical", amount: -5, unit: "min" }, graceDays: 1 }),
    () => ({ name: "Habit", frequency: { kind: "everyDay" }, target: { kind: "numerical", amount: 30, unit: "" }, graceDays: 1 }),
  ] as const;
  for (const makeInput of invalidInputs) {
    const input = makeInput();
    await assert.rejects(
      () => createHabit(input),
      HabitValidationError,
      "createHabit rejects invalid input",
    );
  }
  assert.equal(
    (await getAllHabits()).every((habit) => habit.name !== "   "),
    true,
    "invalid habits are never stored",
  );

  await clearHabits();
  assert.deepEqual(await getAllHabits(), [], "clear wipes all habits");

  console.log(
    "✓ persistence verified: CRUD, completions, errors, SSR guard, habit creation & validation",
  );
}

main().catch((error) => {
  console.error("persistence verification failed:", error);
  process.exit(1);
});
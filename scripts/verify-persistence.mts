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
  updateHabit,
  archiveHabit,
  restoreHabit,
  deleteHabit: deleteHabitDomain,
  HabitValidationError,
  HabitNotFoundError,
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

  // Update: records some history, edits the habit, and asserts the
  // immutable fields plus completion history are preserved
  await replaceCompletions(created.id, [
    { id: "c1", date: "2026-01-01", value: 30, createdAt: "2026-01-01T09:00:00.000Z" },
  ]);
  const withHistory = await getHabit(created.id);
  assert.equal(withHistory?.completions.length, 1, "test data records history");

  const editInput: NewHabitInput = {
    name: "Read 2 hours",
    description: "Deep reading",
    frequency: { kind: "everyDay" },
    target: { kind: "numerical", amount: 120, unit: " min " },
    graceDays: 0,
    icon: "BookOpen",
    color: "emerald",
  };
  const updated = await updateHabit(created.id, editInput);
  assert.equal(updated.id, created.id, "edit keeps the same id");
  assert.equal(updated.createdAt, created.createdAt, "edit keeps the creation timestamp");
  assert.deepEqual(
    updated.completions,
    withHistory?.completions,
    "edit preserves completion history",
  );
  assert.equal(updated.name, "Read 2 hours", "edit applies the new name");
  assert.equal(updated.description, "Deep reading", "edit applies the description");
  assert.equal(updated.graceDays, 0, "edit applies grace days");
  assert.equal(updated.icon, "BookOpen", "edit applies the icon");
  assert.equal(updated.target.kind, "numerical", "edit applies the new target");
  if (updated.target.kind !== "numerical") throw new Error("unreachable");
  assert.equal(updated.target.amount, 120, "edit applies the new amount");
  assert.equal(updated.target.unit, "min", "edit trims the new unit");
  assert.ok(updated.updatedAt >= created.updatedAt, "edit bumps updatedAt");
  assert.deepEqual(await getHabit(created.id), updated, "edit persists to IndexedDB");

  await assert.rejects(
    () =>
      updateHabit(created.id, {
        name: "  ",
        frequency: { kind: "everyDay" },
        target: { kind: "binary" },
        graceDays: 1,
      }),
    HabitValidationError,
    "invalid edits are rejected",
  );
  assert.deepEqual(
    await getHabit(created.id),
    updated,
    "a rejected edit leaves the stored habit unchanged",
  );

  await assert.rejects(
    () =>
      updateHabit("missing-id", {
        name: "Something",
        frequency: { kind: "everyDay" },
        target: { kind: "binary" },
        graceDays: 1,
      }),
    HabitNotFoundError,
    "editing a nonexistent habit fails safely",
  );

  // Lifecycle: archive → restore → delete
  const lifecycle = await createHabit({
    name: "Meditate",
    frequency: { kind: "timesPerWeek", count: 5 },
    target: { kind: "binary" },
    graceDays: 1,
  });
  await replaceCompletions(lifecycle.id, [
    {
      id: "c2",
      date: "2026-02-01",
      value: 1,
      createdAt: "2026-02-01T09:00:00.000Z",
    },
  ]);
  const lifecycleBefore = await getHabit(lifecycle.id);
  assert.equal(lifecycleBefore?.completions.length, 1, "lifecycle test data has history");

  const archived = await archiveHabit(lifecycle.id);
  assert.equal(archived.status, "archived", "archiving sets status to archived");
  assert.equal(archived.id, lifecycle.id, "archiving keeps the id");
  assert.equal(archived.createdAt, lifecycle.createdAt, "archiving keeps createdAt");
  assert.deepEqual(
    archived.completions,
    lifecycleBefore?.completions,
    "archiving preserves completion history",
  );
  assert.ok(archived.updatedAt >= lifecycle.updatedAt, "archiving bumps updatedAt");

  const restored = await restoreHabit(lifecycle.id);
  assert.equal(restored.status, "active", "restoring sets status back to active");
  assert.equal(restored.id, lifecycle.id, "restoring keeps the id");
  assert.equal(restored.createdAt, lifecycle.createdAt, "restoring keeps createdAt");
  assert.deepEqual(
    restored.completions,
    lifecycleBefore?.completions,
    "restoring preserves completion history",
  );

  await deleteHabitDomain(lifecycle.id);
  assert.equal(
    await getHabit(lifecycle.id),
    undefined,
    "deleting removes the habit (an empty database is not required to return undefined)",
  );
  assert.ok(
    !(await getAllHabits()).some((habit) => habit.id === lifecycle.id),
    "deleted habit is absent from getAllHabits",
  );

  await assert.rejects(
    () => archiveHabit("missing-lifecycle"),
    HabitNotFoundError,
    "archiving a nonexistent habit fails safely",
  );
  await assert.rejects(
    () => restoreHabit("missing-lifecycle"),
    HabitNotFoundError,
    "restoring a nonexistent habit fails safely",
  );
  await assert.rejects(
    () => deleteHabitDomain("missing-lifecycle"),
    HabitNotFoundError,
    "deleting a nonexistent habit fails safely",
  );

  await clearHabits();
  assert.deepEqual(await getAllHabits(), [], "clear wipes all habits");

  console.log(
    "✓ persistence verified: CRUD, completions, errors, SSR guard, habit create/edit/lifecycle & validation",
  );
}

main().catch((error) => {
  console.error("persistence verification failed:", error);
  process.exit(1);
});
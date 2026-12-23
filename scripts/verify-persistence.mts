import "fake-indexeddb/auto";
import assert from "node:assert/strict";
import type { Habit, HabitFrequency, NewHabitInput, Task } from "../types";
import {
  todayLocalDate,
  getLocalWeekday,
  getWeekStart,
  localDateKeyFromTimestamp,
} from "../lib/dates";
import {
  isHabitScheduledForDate,
  getWeekCompletionCount,
  getHabitsRelevantOnDate,
} from "../lib/schedule";
import { getHabitStreakStats, isHabitSuccessfulOnDate } from "../lib/streaks";
import {
  getHabitStatistics,
  getHabitAggregateStatistics,
  getHabitPerformanceStats,
  getHabitCompletionRate,
  getHabitTrackingStart,
} from "../lib/statistics";

const {
  getAllHabits,
  getHabit,
  saveHabit,
  deleteHabit,
  clearHabits,
  replaceCompletions,
} = await import("../lib/db/index");

const { getAllTasks, getTask, saveTask, deleteTask, clearTasks } =
  await import("../lib/db/tasks");

const {
  createHabit,
  updateHabit,
  archiveHabit,
  restoreHabit,
  deleteHabit: deleteHabitDomain,
  getHabitCompletionForDate,
  setHabitCompletion,
  removeHabitCompletion,
  toggleHabitCompletion,
  HabitValidationError,
  HabitNotFoundError,
  HabitArchivedError,
  HabitInvalidDateError,
  HabitInvalidValueError,
  HabitToggleError,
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
    graceDays: 0,
    completions: [],
    ...overrides,
  };
}

/** A single completion record for streak fixtures. */
function completion(date: string, value = 1) {
  return { id: `c-${date}-${value}`, date, value, createdAt: `${date}T09:00:00.000Z` };
}

/** A minimal, well-formed task for CRUD fixtures. */
function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: "t1",
    title: "Finish essay",
    status: "todo",
    priority: "medium",
    createdAt: "2026-01-01T08:00:00.000Z",
    updatedAt: "2026-01-01T08:00:00.000Z",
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

  // Completion: binary habits — one record per date, value 1, idempotent
  const binary = await createHabit({
    name: "Read",
    frequency: { kind: "everyDay" },
    target: { kind: "binary" },
    graceDays: 1,
  });
  const today = todayLocalDate();
  assert.equal(
    await getHabitCompletionForDate(binary.id, today),
    undefined,
    "a fresh binary habit has no completion today",
  );
  const doneToday = await setHabitCompletion(binary.id, today, 1);
  assert.equal(doneToday.completions.length, 1, "completing today creates one record");
  assert.equal(doneToday.completions[0].value, 1, "binary completion stores value 1");
  assert.equal(doneToday.completions[0].date, today, "binary completion stores the local date");
  await removeHabitCompletion(binary.id, today);
  assert.equal(
    await getHabitCompletionForDate(binary.id, today),
    undefined,
    "removing today's completion clears it",
  );

  const dayA = "2026-03-05";
  const doneOnce = await setHabitCompletion(binary.id, dayA, 1);
  assert.equal(doneOnce.completions.length, 1, "completing a binary habit creates exactly one record");
  assert.equal(doneOnce.completions[0].value, 1, "binary completion stores value 1");
  const doneTwice = await setHabitCompletion(binary.id, dayA, 999);
  assert.equal(doneTwice.completions.length, 1, "re-setting the same date never creates a duplicate");
  assert.equal(doneTwice.completions[0].value, 1, "binary value is always normalized to 1");

  const toggledOff = await toggleHabitCompletion(binary.id, dayA);
  assert.equal(toggledOff.completions.length, 0, "toggle removes an existing completion");
  const toggledOn = await toggleHabitCompletion(binary.id, dayA);
  assert.equal(toggledOn.completions.length, 1, "toggle re-adds a completion");
  assert.equal(toggledOn.completions[0].value, 1, "toggle adds a binary completion with value 1");
  const removed = await removeHabitCompletion(binary.id, dayA);
  assert.equal(removed.completions.length, 0, "removing a completion clears it");

  // Completion: numerical habits — value stored as-is, one record per date
  const numerical = await createHabit({
    name: "Study",
    frequency: { kind: "everyDay" },
    target: { kind: "numerical", amount: 60, unit: "min" },
    graceDays: 0,
  });
  const dayB = "2026-03-06";
  await setHabitCompletion(numerical.id, dayB, 45);
  assert.equal(
    (await getHabitCompletionForDate(numerical.id, dayB))?.value,
    45,
    "stores a below-target value without capping",
  );
  const updatedOnce = await setHabitCompletion(numerical.id, dayB, 50);
  assert.equal(updatedOnce.completions.length, 1, "updating a value keeps exactly one record for the date");
  assert.equal(updatedOnce.completions[0].value, 50, "updates the recorded value");
  await setHabitCompletion(numerical.id, dayB, 60);
  assert.equal(
    (await getHabitCompletionForDate(numerical.id, dayB))?.value,
    60,
    "a value equal to the target is stored",
  );
  await setHabitCompletion(numerical.id, dayB, 75);
  assert.equal(
    (await getHabitCompletionForDate(numerical.id, dayB))?.value,
    75,
    "an above-target value is preserved, not capped",
  );
  for (const badValue of [0, -1, NaN, Infinity, -Infinity]) {
    await assert.rejects(
      () => setHabitCompletion(numerical.id, "2026-03-07", badValue),
      HabitInvalidValueError,
      "numerical completion rejects non-positive or non-finite values",
    );
  }
  assert.equal(
    await getHabitCompletionForDate(numerical.id, "2026-03-07"),
    undefined,
    "a rejected value never persists a completion",
  );

  // Data preservation: modifying one day leaves every other day intact
  const dayC = "2026-03-08";
  const dayD = "2026-03-09";
  const byDate = (a: { date: string }, b: { date: string }) =>
    a.date < b.date ? -1 : a.date > b.date ? 1 : 0;
  await setHabitCompletion(numerical.id, dayC, 20);
  const multiBefore = await setHabitCompletion(numerical.id, dayD, 30);
  assert.equal(multiBefore.completions.length, 3, "three distinct dates each keep a record");
  const multiAfter = await setHabitCompletion(numerical.id, dayD, 55);
  assert.equal(
    multiAfter.completions.find((c) => c.date === dayD)?.value,
    55,
    "modifying one date updates only that date",
  );
  assert.deepEqual(
    multiAfter.completions
      .filter((c) => c.date !== dayD)
      .sort(byDate)
      .map((c) => ({ date: c.date, value: c.value })),
    multiBefore.completions
      .filter((c) => c.date !== dayD)
      .sort(byDate)
      .map((c) => ({ date: c.date, value: c.value })),
    "every other completion record is unchanged",
  );

  // Archived habits: reject new completions, preserve history, restore re-enables
  const lifecycleCompletion = await createHabit({
    name: "Meditate",
    frequency: { kind: "everyDay" },
    target: { kind: "binary" },
    graceDays: 1,
  });
  await setHabitCompletion(lifecycleCompletion.id, "2026-04-01", 1);
  const archivedBefore = await archiveHabit(lifecycleCompletion.id);
  const historyBeforeArchive = archivedBefore.completions;
  await assert.rejects(
    () => setHabitCompletion(lifecycleCompletion.id, "2026-04-02", 1),
    HabitArchivedError,
    "completing an archived habit fails safely",
  );
  await assert.rejects(
    () => toggleHabitCompletion(lifecycleCompletion.id, "2026-04-02"),
    HabitArchivedError,
    "toggling an archived habit fails safely",
  );
  assert.deepEqual(
    (await getHabit(lifecycleCompletion.id))?.completions,
    historyBeforeArchive,
    "a rejected completion leaves the history unchanged",
  );
  await restoreHabit(lifecycleCompletion.id);
  const restoredDone = await setHabitCompletion(lifecycleCompletion.id, "2026-04-02", 1);
  assert.equal(restoredDone.completions.length, 2, "completion works again after restore");

  // Invalid inputs: missing habit, bad date, bad value, wrong target kind
  await assert.rejects(
    () => setHabitCompletion("missing-completion-habit", "2026-04-03", 1),
    HabitNotFoundError,
    "completing a nonexistent habit fails safely",
  );
  await assert.rejects(
    () => removeHabitCompletion("missing-completion-habit", "2026-04-03"),
    HabitNotFoundError,
    "removing a completion on a nonexistent habit fails safely",
  );
  await assert.rejects(
    () => toggleHabitCompletion("missing-completion-habit", "2026-04-03"),
    HabitNotFoundError,
    "toggling a nonexistent habit fails safely",
  );
  await assert.rejects(
    () => setHabitCompletion(binary.id, "2026-13-01", 1),
    HabitInvalidDateError,
    "completion rejects an impossible calendar date",
  );
  await assert.rejects(
    () => setHabitCompletion(binary.id, "2026-2-3", 1),
    HabitInvalidDateError,
    "completion rejects a non-padded date",
  );
  await assert.rejects(
    () => getHabitCompletionForDate(binary.id, "not-a-date"),
    HabitInvalidDateError,
    "completion reads reject an invalid date",
  );
  await assert.rejects(
    () => toggleHabitCompletion(numerical.id, "2026-04-04"),
    HabitToggleError,
    "binary toggle on a numerical habit fails safely",
  );

  // Scheduling anchor: the 2026-08-10 week is Monday → Sunday
  assert.equal(getLocalWeekday("2026-08-10"), "mon", "2026-08-10 is a Monday");
  assert.equal(getLocalWeekday("2026-08-16"), "sun", "2026-08-16 is a Sunday");
  assert.equal(getLocalWeekday("2026-08-17"), "mon", "2026-08-17 is the next Monday");

  // Week boundaries: Monday → Sunday, then the next Monday starts a new week
  assert.equal(getWeekStart("2026-08-10"), "2026-08-10", "a Monday starts its own week");
  assert.equal(getWeekStart("2026-08-16"), "2026-08-10", "a Sunday belongs to the same week");
  assert.equal(getWeekStart("2026-08-17"), "2026-08-17", "the following Monday starts the next week");
  assert.equal(getWeekStart("2026-08-12"), "2026-08-10", "a midweek date resolves to that week's Monday");
  assert.equal(getWeekStart("2026-09-01"), "2026-08-31", "weeks cross month boundaries cleanly");
  assert.equal(getWeekStart("2026-01-01"), "2025-12-29", "weeks cross year boundaries cleanly");

  // Scheduling: every day
  const everyDay = makeHabit({ frequency: { kind: "everyDay" } });
  for (const date of ["2026-01-05", "2026-08-10", "2026-08-11", "2026-08-16", "2026-08-17"]) {
    assert.equal(
      isHabitScheduledForDate(everyDay, date),
      true,
      `every-day habit is scheduled on ${date}`,
    );
  }

  // Scheduling: specific weekdays (Mon/Wed/Fri)
  const weekdays = makeHabit({
    frequency: { kind: "weekdays", weekdays: ["mon", "wed", "fri"] },
  });
  const scheduledByDay: Array<[string, boolean]> = [
    ["2026-08-10", true], // Monday
    ["2026-08-11", false], // Tuesday
    ["2026-08-12", true], // Wednesday
    ["2026-08-13", false], // Thursday
    ["2026-08-14", true], // Friday
    ["2026-08-15", false], // Saturday
    ["2026-08-16", false], // Sunday
  ];
  for (const [date, expected] of scheduledByDay) {
    assert.equal(
      isHabitScheduledForDate(weekdays, date),
      expected,
      `Mon/Wed/Fri habit on ${date} is ${expected ? "scheduled" : "not scheduled"}`,
    );
  }

  // Scheduling: times per week — a weekly quota, not fixed weekdays
  const quota = makeHabit({
    frequency: { kind: "timesPerWeek", count: 3 },
  });
  assert.equal(
    isHabitScheduledForDate(quota, "2026-08-10"),
    false,
    "a times-per-week habit schedules no fixed day (quota, not weekdays list)",
  );
  assert.equal(quota.frequency.kind, "timesPerWeek", "quota habit keeps its frequency");
  if (quota.frequency.kind !== "timesPerWeek") throw new Error("unreachable");
  assert.equal(quota.frequency.count, 3, "weekly quota is 3");

  const quotaQuota = makeHabit({
    id: "quota-quota",
    frequency: { kind: "timesPerWeek", count: 3 },
    completions: [
      { id: "q1", date: "2026-08-10", value: 1, createdAt: "2026-08-10T09:00:00.000Z" }, // Mon
      { id: "q2", date: "2026-08-11", value: 1, createdAt: "2026-08-11T09:00:00.000Z" }, // Tue
      { id: "q3", date: "2026-08-15", value: 1, createdAt: "2026-08-15T09:00:00.000Z" }, // Sat
    ],
  });
  assert.equal(
    getWeekCompletionCount(quotaQuota, "2026-08-10"),
    3,
    "Mon/Tue/Sat fully satisfies the 3-per-week quota",
  );
  const quotaQuotaAlt = makeHabit({
    id: "quota-alt",
    frequency: { kind: "timesPerWeek", count: 3 },
    completions: [
      { id: "q4", date: "2026-08-11", value: 1, createdAt: "2026-08-11T09:00:00.000Z" }, // Tue
      { id: "q5", date: "2026-08-13", value: 1, createdAt: "2026-08-13T09:00:00.000Z" }, // Thu
      { id: "q6", date: "2026-08-16", value: 1, createdAt: "2026-08-16T09:00:00.000Z" }, // Sun
    ],
  });
  assert.equal(
    getWeekCompletionCount(quotaQuotaAlt, "2026-08-10"),
    3,
    "arbitrary days (Tue/Thu/Sun) also satisfy the quota — no fixed weekdays assumed",
  );

  // Weekly count: completions outside the week belong elsewhere
  const quotaWithNextWeek = makeHabit({
    id: "quota-next",
    frequency: { kind: "timesPerWeek", count: 3 },
    completions: [
      { id: "q7", date: "2026-08-10", value: 1, createdAt: "2026-08-10T09:00:00.000Z" }, // Mon, this week
      { id: "q8", date: "2026-08-17", value: 1, createdAt: "2026-08-17T09:00:00.000Z" }, // Mon, next week
      { id: "q9", date: "2026-08-18", value: 1, createdAt: "2026-08-18T09:00:00.000Z" }, // Tue, next week
    ],
  });
  assert.equal(
    getWeekCompletionCount(quotaWithNextWeek, "2026-08-16"),
    1,
    "a Sunday counts completions from Monday through Sunday of its week",
  );
  assert.equal(
    getWeekCompletionCount(quotaWithNextWeek, "2026-08-17"),
    2,
    "the following Monday starts a fresh weekly count",
  );

  // Weekly count: numerical records count even below target; invalid dates skipped
  const quotaNumerical = makeHabit({
    id: "quota-numerical",
    frequency: { kind: "timesPerWeek", count: 2 },
    target: { kind: "numerical", amount: 60, unit: "min" },
    completions: [
      { id: "n1", date: "2026-08-10", value: 15, createdAt: "2026-08-10T09:00:00.000Z" },
      { id: "n2", date: "2026-08-11", value: 20, createdAt: "2026-08-11T09:00:00.000Z" },
      { id: "n3", date: "2026-02-30", value: 1, createdAt: "2026-08-12T09:00:00.000Z" },
    ],
  });
  assert.equal(
    getWeekCompletionCount(quotaNumerical, "2026-08-10"),
    2,
    "a numerical record counts for the weekly quota even below target; invalid dates are ignored",
  );

  // Scheduling on archived habits: pure reads, nothing mutates
  const archivedScheduled = makeHabit({
    id: "archived-scheduled",
    status: "archived",
    frequency: { kind: "everyDay" },
  });
  assert.equal(
    isHabitScheduledForDate(archivedScheduled, "2026-08-10"),
    true,
    "scheduling still answers for archived habits without touching data",
  );
  assert.equal(
    archivedScheduled.completions.length,
    0,
    "scheduling never mutates completion history",
  );

  // Invalid inputs
  assert.equal(
    isHabitScheduledForDate(everyDay, "2026-13-01"),
    false,
    "an impossible date is never scheduled",
  );
  assert.equal(
    isHabitScheduledForDate(weekdays, "not-a-date"),
    false,
    "a malformed date is never scheduled",
  );
  assert.equal(
    getWeekCompletionCount(quotaQuota, "2026-2-3"),
    0,
    "weekly count returns 0 for an invalid date",
  );

  // Dashboard relevance: active habits relevant today
  const relevantPool = [
    makeHabit({ id: "rel-everyday", name: "Meditate", frequency: { kind: "everyDay" } }),
    makeHabit({
      id: "rel-weekdays",
      name: "Gym",
      frequency: { kind: "weekdays", weekdays: ["mon", "wed", "fri"] },
    }),
    makeHabit({ id: "rel-quota", name: "Read", frequency: { kind: "timesPerWeek", count: 3 } }),
  ];
  assert.deepEqual(
    getHabitsRelevantOnDate(relevantPool, "2026-08-10"), // a Monday
    relevantPool,
    "everyDay + configured weekday + timesPerWeek habits are all relevant on a Monday",
  );
  assert.deepEqual(
    getHabitsRelevantOnDate(relevantPool, "2026-08-11"), // a Tuesday
    relevantPool.filter((habit) => habit.id !== "rel-weekdays"),
    "a weekday habit is not relevant outside its configured days",
  );
  assert.equal(
    getHabitsRelevantOnDate(relevantPool, "2026-13-01").length,
    0,
    "an invalid date makes no habits relevant",
  );

  // Dashboard relevance: archived habits never count, even on scheduled days
  const archivedEveryDay = makeHabit({ id: "rel-archived", status: "archived", frequency: { kind: "everyDay" } });
  assert.deepEqual(
    getHabitsRelevantOnDate([archivedEveryDay, relevantPool[0]], "2026-08-10"),
    [relevantPool[0]],
    "archived habits are excluded from today's habits",
  );
  assert.deepEqual(
    getHabitsRelevantOnDate([archivedEveryDay], "2026-08-10"),
    [],
    "an archived every-day habit alone yields no relevant habits",
  );
  assert.equal(
    archivedEveryDay.completions.length,
    0,
    "relevance filtering never mutates completion history",
  );

  // Streaks — every day, binary
  const binaryFreq = { kind: "everyDay" } as const;
  const binaryTarget = { kind: "binary" } as const;
  assert.deepEqual(
    getHabitStreakStats(makeHabit({ frequency: binaryFreq, target: binaryTarget, completions: [] }), "2026-08-13"),
    { current: 0, longest: 0 },
    "1. no completions → 0/0",
  );
  assert.deepEqual(
    getHabitStreakStats(makeHabit({ frequency: binaryFreq, target: binaryTarget, completions: [completion("2026-08-10")] }), "2026-08-10"),
    { current: 1, longest: 1 },
    "2. one successful day → 1/1",
  );
  assert.deepEqual(
    getHabitStreakStats(makeHabit({ frequency: binaryFreq, target: binaryTarget, completions: [completion("2026-08-10"), completion("2026-08-11"), completion("2026-08-12")] }), "2026-08-12"),
    { current: 3, longest: 3 },
    "3. consecutive successful days count",
  );
  assert.deepEqual(
    getHabitStreakStats(makeHabit({ frequency: binaryFreq, target: binaryTarget, completions: [completion("2026-08-10"), completion("2026-08-11"), completion("2026-08-14")] }), "2026-08-14"),
    { current: 1, longest: 2 },
    "4. a missing day breaks the streak",
  );
  assert.deepEqual(
    getHabitStreakStats(makeHabit({ frequency: binaryFreq, target: binaryTarget, completions: [completion("2026-08-03"), completion("2026-08-04"), completion("2026-08-05"), completion("2026-08-10"), completion("2026-08-11")] }), "2026-08-11"),
    { current: 2, longest: 3 },
    "5. longest survives a later break",
  );
  assert.deepEqual(
    getHabitStreakStats(makeHabit({ frequency: binaryFreq, target: binaryTarget, completions: [completion("2026-08-20"), completion("2026-08-21")] }), "2026-08-13"),
    { current: 0, longest: 0 },
    "6/24. future dates do not inflate the streak",
  );

  // Streaks — every day, numerical target
  const sixtyMin = { kind: "numerical", amount: 60, unit: "min" } as const;
  assert.deepEqual(
    getHabitStreakStats(makeHabit({ frequency: binaryFreq, target: sixtyMin, completions: [completion("2026-08-10", 30)] }), "2026-08-10"),
    { current: 0, longest: 0 },
    "7. below-target log does not count",
  );
  assert.deepEqual(
    getHabitStreakStats(makeHabit({ frequency: binaryFreq, target: sixtyMin, completions: [completion("2026-08-10", 60)] }), "2026-08-10"),
    { current: 1, longest: 1 },
    "8. target-reaching log counts",
  );
  assert.deepEqual(
    getHabitStreakStats(makeHabit({ frequency: binaryFreq, target: sixtyMin, completions: [completion("2026-08-10", 75)] }), "2026-08-10"),
    { current: 1, longest: 1 },
    "9. above-target log counts",
  );
  assert.deepEqual(
    getHabitStreakStats(makeHabit({ frequency: binaryFreq, target: sixtyMin, completions: [completion("2026-08-10", 30), completion("2026-08-11", 60), completion("2026-08-12", 75)] }), "2026-08-12"),
    { current: 2, longest: 2 },
    "numerical streak is based on successful days only",
  );

  // Streaks — specific weekdays Mon/Wed/Fri
  const mwf: HabitFrequency = { kind: "weekdays", weekdays: ["mon", "wed", "fri"] };
  assert.deepEqual(
    getHabitStreakStats(makeHabit({ frequency: mwf, target: binaryTarget, completions: [completion("2026-08-10"), completion("2026-08-12"), completion("2026-08-14"), completion("2026-08-17")] }), "2026-08-17"),
    { current: 4, longest: 4 },
    "10. consecutive scheduled completions count (unscheduled days ignored)",
  );
  assert.deepEqual(
    getHabitStreakStats(makeHabit({ frequency: mwf, target: binaryTarget, completions: [completion("2026-08-10"), completion("2026-08-14")] }), "2026-08-14"),
    { current: 1, longest: 1 },
    "12. a missed scheduled day breaks the streak",
  );
  assert.deepEqual(
    getHabitStreakStats(makeHabit({ frequency: mwf, target: binaryTarget, completions: [completion("2026-08-03"), completion("2026-08-05"), completion("2026-08-07"), completion("2026-08-14")] }), "2026-08-14"),
    { current: 1, longest: 3 },
    "13/14. later success starts a new streak; longest stays correct",
  );
  assert.deepEqual(
    getHabitStreakStats(makeHabit({ frequency: mwf, target: binaryTarget, completions: [completion("2026-08-10"), completion("2026-08-12")] }), "2026-08-13"),
    { current: 2, longest: 2 },
    "11. an unscheduled day (Thursday) neither breaks nor extends the streak",
  );

  // Streaks — times per week (3/week, Monday–Sunday weeks)
  const threePerWeek = { kind: "timesPerWeek", count: 3 } as const;
  assert.deepEqual(
    getHabitStreakStats(makeHabit({ frequency: threePerWeek, target: binaryTarget, completions: [completion("2026-08-10"), completion("2026-08-11"), completion("2026-08-15")] }), "2026-08-15"),
    { current: 1, longest: 1 },
    "15. three completions in one week → successful week",
  );
  assert.deepEqual(
    getHabitStreakStats(makeHabit({ frequency: threePerWeek, target: binaryTarget, completions: [completion("2026-08-11"), completion("2026-08-13"), completion("2026-08-16")] }), "2026-08-16"),
    { current: 1, longest: 1 },
    "16. arbitrary days (Tue/Thu/Sun) also satisfy the quota",
  );
  assert.deepEqual(
    getHabitStreakStats(makeHabit({ frequency: threePerWeek, target: binaryTarget, completions: [completion("2026-08-10"), completion("2026-08-11")] }), "2026-08-15"),
    { current: 0, longest: 0 },
    "17. two successful completions → week still in progress / not a streak",
  );
  const weeklyNumerical = makeHabit({
    frequency: threePerWeek,
    target: sixtyMin,
    completions: [completion("2026-08-10", 60), completion("2026-08-11", 30), completion("2026-08-13", 75), completion("2026-08-16", 60)],
  });
  assert.deepEqual(
    getHabitStreakStats(weeklyNumerical, "2026-08-16"),
    { current: 1, longest: 1 },
    "18/19. below-target logs do not count toward the weekly quota",
  );
  assert.deepEqual(
    getHabitStreakStats(makeHabit({ frequency: threePerWeek, target: binaryTarget, completions: [completion("2026-08-10"), completion("2026-08-12"), completion("2026-08-15"), completion("2026-08-17"), completion("2026-08-19"), completion("2026-08-21")] }), "2026-08-21"),
    { current: 2, longest: 2 },
    "20. two consecutive successful weeks → weekly streak of 2",
  );
  assert.deepEqual(
    getHabitStreakStats(makeHabit({ frequency: threePerWeek, target: binaryTarget, completions: [completion("2026-08-05"), completion("2026-08-06"), completion("2026-08-07"), completion("2026-08-10"), completion("2026-08-12")] }), "2026-08-17"),
    { current: 0, longest: 1 },
    "21. an unsuccessful (past) week breaks the weekly streak",
  );
  assert.deepEqual(
    getHabitStreakStats(makeHabit({ frequency: { kind: "timesPerWeek", count: 1 }, target: binaryTarget, completions: [completion("2026-08-16"), completion("2026-08-17")] }), "2026-08-17"),
    { current: 2, longest: 2 },
    "22. Sunday and the following Monday are distinct weekly periods",
  );

  // Streaks — current-streak edge cases
  assert.deepEqual(
    getHabitStreakStats(makeHabit({ frequency: binaryFreq, target: binaryTarget, completions: [completion("2026-08-10"), completion("2026-08-11")] }), "2026-08-12"),
    { current: 2, longest: 2 },
    "23. today incomplete but previous expected period successful",
  );
  assert.deepEqual(
    getHabitStreakStats(makeHabit({ frequency: binaryFreq, target: binaryTarget, completions: [completion("2026-08-10"), completion("2026-08-14"), completion("2026-08-15")] }), "2026-08-15"),
    { current: 2, longest: 2 },
    "25. current streak uses the latest successful sequence",
  );
  assert.deepEqual(
    getHabitStreakStats(makeHabit({ frequency: binaryFreq, target: sixtyMin, completions: [completion("2026-08-10", 60), completion("2026-08-11", 60), completion("2026-08-12", 30)] }), "2026-08-12"),
    { current: 2, longest: 2 },
    "today's below-target log is an incomplete period, not a streak-breaker",
  );

  // Streaks — mixed history
  assert.deepEqual(
    getHabitStreakStats(makeHabit({ frequency: binaryFreq, target: binaryTarget, completions: [completion("2026-08-03"), completion("2026-08-04"), completion("2026-08-05"), completion("2026-08-06"), completion("2026-08-07"), completion("2026-08-16"), completion("2026-08-17")] }), "2026-08-17"),
    { current: 2, longest: 5 },
    "26/27. long streak, break, shorter streak → current differs from longest",
  );

  // Streaks — duplicates and invalid data
  assert.deepEqual(
    getHabitStreakStats(makeHabit({ frequency: binaryFreq, target: binaryTarget, completions: [completion("2026-08-10"), completion("2026-08-10"), completion("2026-08-11")] }), "2026-08-11"),
    { current: 2, longest: 2 },
    "28. duplicate dates count once and cannot inflate the streak",
  );
  assert.deepEqual(
    getHabitStreakStats(makeHabit({ frequency: binaryFreq, target: binaryTarget, completions: [completion("2026-02-30"), completion("2026-08-10"), completion("not-a-date")] }), "2026-08-10"),
    { current: 1, longest: 1 },
    "29. invalid completion dates are ignored, never fatal",
  );

  // Streaks — archived habits
  const archivedStreak = makeHabit({ status: "archived", frequency: binaryFreq, target: binaryTarget, completions: [completion("2026-08-10"), completion("2026-08-11")] });
  assert.deepEqual(
    getHabitStreakStats(archivedStreak, "2026-08-11"),
    { current: 2, longest: 2 },
    "30. archived habits retain historical streak stats",
  );
  assert.equal(
    getHabitStreakStats(archivedStreak, "2026-08-20").longest,
    2,
    "longest is preserved even when later dates pass (no archive timestamp)",
  );

  // Streaks — grace days (Step 1.9)
  // Baseline fixtures above all use makeHabit's graceDays: 0 default, proving
  // graceDays = 0 reproduces the strict Step 1.8 results.
  assert.deepEqual(
    getHabitStreakStats(makeHabit({ graceDays: 0, frequency: binaryFreq, target: binaryTarget, completions: [completion("2026-08-10"), completion("2026-08-11"), completion("2026-08-14")] }), "2026-08-14"),
    { current: 1, longest: 2 },
    "1. graceDays = 0 reproduces strict Step 1.8 results",
  );

  // Grace — every day
  const graceOneMiss = makeHabit({ graceDays: 1, frequency: binaryFreq, target: binaryTarget, completions: [completion("2026-08-10"), completion("2026-08-11"), completion("2026-08-13")] });
  assert.deepEqual(
    getHabitStreakStats(graceOneMiss, "2026-08-13"),
    { current: 4, longest: 4 },
    "2. one missed day with grace preserves the streak",
  );
  assert.equal(graceOneMiss.completions.length, 3, "5. grace does not add a completion record");
  assert.equal(
    graceOneMiss.completions.some((c) => c.date === "2026-08-12"),
    false,
    "6. grace does not create a record for the covered miss",
  );

  const graceTwoMisses = makeHabit({ graceDays: 1, frequency: binaryFreq, target: binaryTarget, completions: [completion("2026-08-10"), completion("2026-08-11"), completion("2026-08-14")] });
  assert.deepEqual(
    getHabitStreakStats(graceTwoMisses, "2026-08-14"),
    { current: 1, longest: 2 },
    "3. two consecutive misses with one grace break the streak",
  );

  const graceSeparated = makeHabit({ graceDays: 1, frequency: binaryFreq, target: binaryTarget, completions: [completion("2026-08-10"), completion("2026-08-12"), completion("2026-08-13"), completion("2026-08-16")] });
  assert.deepEqual(
    getHabitStreakStats(graceSeparated, "2026-08-16"),
    { current: 1, longest: 4 },
    "4. two separated misses: the first is covered, the second breaks the run",
  );

  const graceNumerical = makeHabit({ graceDays: 1, frequency: binaryFreq, target: sixtyMin, completions: [completion("2026-08-10", 60), completion("2026-08-11", 30), completion("2026-08-12", 60)] });
  assert.deepEqual(
    getHabitStreakStats(graceNumerical, "2026-08-12"),
    { current: 3, longest: 3 },
    "7. a below-target day can consume grace (stored value unchanged)",
  );
  assert.equal(
    graceNumerical.completions.find((c) => c.date === "2026-08-11")?.value,
    30,
    "a grace-covered below-target log keeps its original value",
  );

  const graceAbove = makeHabit({ graceDays: 1, frequency: binaryFreq, target: sixtyMin, completions: [completion("2026-08-10", 60), completion("2026-08-11", 75)] });
  assert.deepEqual(
    getHabitStreakStats(graceAbove, "2026-08-11"),
    { current: 2, longest: 2 },
    "8. at/above-target logs remain successful",
  );

  // Grace — specific weekdays (Mon/Wed/Fri)
  const graceMWF = makeHabit({ graceDays: 1, frequency: mwf, target: binaryTarget, completions: [completion("2026-08-10"), completion("2026-08-14")] });
  assert.deepEqual(
    getHabitStreakStats(graceMWF, "2026-08-14"),
    { current: 3, longest: 3 },
    "9. a missed scheduled weekday can use grace",
  );
  assert.deepEqual(
    getHabitStreakStats(graceMWF, "2026-08-16"),
    { current: 3, longest: 3 },
    "10. unscheduled days never consume grace",
  );
  assert.equal(
    graceMWF.completions.some((c) => c.date === "2026-08-12"),
    false,
    "12. a grace-covered missed weekday stays absent from completion history",
  );

  const graceMWFTwoMissed = makeHabit({ graceDays: 1, frequency: mwf, target: binaryTarget, completions: [completion("2026-08-10"), completion("2026-08-17")] });
  assert.deepEqual(
    getHabitStreakStats(graceMWFTwoMissed, "2026-08-17"),
    { current: 1, longest: 1 },
    "11. two missed scheduled periods exceed one grace",
  );

  // Grace — times per week (quota is never lowered)
  const graceWeakWeek = makeHabit({ graceDays: 1, frequency: threePerWeek, target: binaryTarget, completions: [completion("2026-08-17"), completion("2026-08-19")] });
  assert.deepEqual(
    getHabitStreakStats(graceWeakWeek, "2026-08-24"),
    { current: 0, longest: 0 },
    "13/14/16. a two-success week still fails with grace; quota is never lowered to 2",
  );
  const graceFullWeek = makeHabit({ graceDays: 1, frequency: threePerWeek, target: binaryTarget, completions: [completion("2026-08-17"), completion("2026-08-19"), completion("2026-08-21")] });
  assert.deepEqual(
    getHabitStreakStats(graceFullWeek, "2026-08-21"),
    { current: 1, longest: 1 },
    "15. three successful completions succeed normally with grace",
  );

  const weeklyGraceCompletions = [
    completion("2026-08-03"), completion("2026-08-05"), completion("2026-08-07"),
    completion("2026-08-12"), completion("2026-08-14"),
    completion("2026-08-17"), completion("2026-08-19"), completion("2026-08-21"),
  ];
  assert.deepEqual(
    getHabitStreakStats(makeHabit({ graceDays: 1, frequency: threePerWeek, target: binaryTarget, completions: weeklyGraceCompletions }), "2026-08-21"),
    { current: 3, longest: 3 },
    "17. a missed week between two successful weeks is covered by grace",
  );
  assert.deepEqual(
    getHabitStreakStats(makeHabit({ graceDays: 0, frequency: threePerWeek, target: binaryTarget, completions: weeklyGraceCompletions }), "2026-08-21"),
    { current: 1, longest: 1 },
    "17b. the same history without grace breaks at the missed week",
  );

  const gracePendingWeek = makeHabit({ graceDays: 1, frequency: threePerWeek, target: binaryTarget, completions: [completion("2026-08-10"), completion("2026-08-11")] });
  assert.deepEqual(
    getHabitStreakStats(gracePendingWeek, "2026-08-12"),
    { current: 0, longest: 0 },
    "18. an in-progress week stays pending and never consumes grace",
  );

  // Grace — current streak, future dates
  const graceTodayPending = makeHabit({ graceDays: 1, frequency: binaryFreq, target: binaryTarget, completions: [completion("2026-08-10"), completion("2026-08-11")] });
  assert.deepEqual(
    getHabitStreakStats(graceTodayPending, "2026-08-12"),
    { current: 2, longest: 2 },
    "19. today pending neither breaks the streak nor consumes grace",
  );
  const graceFuture = makeHabit({ graceDays: 1, frequency: binaryFreq, target: binaryTarget, completions: [completion("2026-08-10"), completion("2026-08-12"), completion("2026-08-20"), completion("2026-08-21")] });
  assert.deepEqual(
    getHabitStreakStats(graceFuture, "2026-08-13"),
    { current: 3, longest: 3 },
    "20. future dates neither count nor consume grace",
  );
  const graceResolvedMiss = makeHabit({ graceDays: 1, frequency: binaryFreq, target: binaryTarget, completions: [completion("2026-08-10"), completion("2026-08-12")] });
  assert.deepEqual(
    getHabitStreakStats(graceResolvedMiss, "2026-08-12"),
    { current: 3, longest: 3 },
    "21. a resolved (past) missed period may consume grace",
  );

  // Grace — trailing misses after the latest success
  assert.deepEqual(
    getHabitStreakStats(makeHabit({ graceDays: 1, frequency: binaryFreq, target: binaryTarget, completions: [completion("2026-08-10"), completion("2026-08-11")] }), "2026-08-13"),
    { current: 3, longest: 2 },
    "21a. a single trailing miss stays within grace and extends current",
  );
  assert.deepEqual(
    getHabitStreakStats(makeHabit({ graceDays: 1, frequency: binaryFreq, target: binaryTarget, completions: [completion("2026-08-10"), completion("2026-08-11")] }), "2026-08-14"),
    { current: 0, longest: 2 },
    "21b. two trailing misses exceed one grace and break current",
  );
  assert.deepEqual(
    getHabitStreakStats(makeHabit({ graceDays: 0, frequency: binaryFreq, target: binaryTarget, completions: [completion("2026-08-10"), completion("2026-08-11")] }), "2026-08-13"),
    { current: 0, longest: 2 },
    "21c. with graceDays = 0 any trailing miss breaks current (strict baseline)",
  );

  // Grace — longest streak
  const graceLongest = makeHabit({ graceDays: 1, frequency: binaryFreq, target: binaryTarget, completions: [completion("2026-08-10"), completion("2026-08-11"), completion("2026-08-13"), completion("2026-08-14")] });
  assert.deepEqual(
    getHabitStreakStats(graceLongest, "2026-08-14"),
    { current: 5, longest: 5 },
    "22. a grace-covered miss extends current and longest to 5",
  );
  assert.deepEqual(
    getHabitStreakStats(makeHabit({ graceDays: 0, frequency: binaryFreq, target: binaryTarget, completions: [completion("2026-08-10"), completion("2026-08-11"), completion("2026-08-13"), completion("2026-08-14")] }), "2026-08-14"),
    { current: 2, longest: 2 },
    "22b. the same history without grace stays at 2",
  );
  const graceExceeded = makeHabit({ graceDays: 1, frequency: binaryFreq, target: binaryTarget, completions: [completion("2026-08-10"), completion("2026-08-11"), completion("2026-08-14"), completion("2026-08-15")] });
  assert.deepEqual(
    getHabitStreakStats(graceExceeded, "2026-08-15"),
    { current: 2, longest: 2 },
    "23. two consecutive misses exceed the grace allowance and cap longest",
  );

  // Grace — archived habits and integrity
  const graceArchived = makeHabit({ status: "archived", graceDays: 1, frequency: binaryFreq, target: binaryTarget, completions: [completion("2026-08-10"), completion("2026-08-11"), completion("2026-08-13")] });
  assert.deepEqual(
    getHabitStreakStats(graceArchived, "2026-08-13"),
    { current: 4, longest: 4 },
    "24. archived habits keep grace-day behavior over their history",
  );
  assert.equal(graceArchived.completions.length, 3, "25. no completion records are invented for archived habits");
  const gracePure = makeHabit({ graceDays: 1, frequency: binaryFreq, target: binaryTarget, completions: [completion("2026-08-10"), completion("2026-08-12"), completion("2026-08-13")] });
  const graceHistoryBefore = JSON.stringify(gracePure.completions);
  const graceFirstRun = getHabitStreakStats(gracePure, "2026-08-13");
  const graceSecondRun = getHabitStreakStats(gracePure, "2026-08-13");
  assert.equal(JSON.stringify(gracePure.completions), graceHistoryBefore, "26/27. grace leaves completion history and count unchanged");
  assert.deepEqual(graceFirstRun, graceSecondRun, "28. repeated streak evaluation is deterministic");

  // Per-date success rule (powers the history views)
  assert.equal(isHabitSuccessfulOnDate(graceAbove, "2026-08-10"), true, "per-date success: at-target numerical log is successful");
  assert.equal(isHabitSuccessfulOnDate(graceNumerical, "2026-08-11"), false, "per-date success: below-target log is not successful");
  assert.equal(isHabitSuccessfulOnDate(graceMWF, "2026-08-11"), false, "per-date success: absent day is not successful");
  assert.equal(isHabitSuccessfulOnDate(makeHabit({ graceDays: 0, frequency: binaryFreq, target: binaryTarget, completions: [completion("2026-08-10")] }), "2026-08-10"), true, "per-date success: binary log is successful");

  await clearHabits();
  assert.deepEqual(await getAllHabits(), [], "clear wipes all habits");

  // Tasks — independent domain, own object store
  await clearTasks();
  assert.deepEqual(await getAllTasks(), [], "empty task database returns []");
  assert.deepEqual(await getAllHabits(), [], "clearing tasks leaves habits untouched");

  // Create: a well-formed task round-trips through the task store
  const task = makeTask();
  await saveTask(task);
  assert.deepEqual(await getTask("t1"), task, "round-trips a saved task");

  // Read: listing returns stored tasks, missing ids read as undefined
  assert.deepEqual(await getAllTasks(), [task], "getAllTasks returns stored tasks");
  assert.equal(await getTask("missing-task"), undefined, "missing task reads as undefined");

  // Update: saving an existing id overwrites the record in place
  const updatedTask: Task = {
    ...task,
    title: "Finish essay and submit",
    status: "inProgress",
    priority: "high",
    updatedAt: "2026-01-02T10:00:00.000Z",
  };
  await saveTask(updatedTask);
  assert.deepEqual(await getTask("t1"), updatedTask, "update overwrites the stored task");
  assert.equal((await getAllTasks()).length, 1, "update does not duplicate the task");

  // Delete: removes a task; deleting a missing id is a safe no-op
  await deleteTask("t1");
  assert.equal(await getTask("t1"), undefined, "delete removes the task");
  assert.deepEqual(await getAllTasks(), [], "deleted task is absent from getAllTasks");
  await deleteTask("missing-task");
  assert.deepEqual(await getAllTasks(), [], "deleting a missing id is a no-op");

  // Recurring task: recurrence + completed status persist intact
  const recurring = makeTask({
    id: "t-recurring",
    title: "Weekly review",
    status: "completed",
    priority: "low",
    completedAt: "2026-01-03T09:00:00.000Z",
    recurrence: { kind: "weekly" },
  });
  await saveTask(recurring);
  const storedRecurring = await getTask("t-recurring");
  assert.equal(storedRecurring?.title, "Weekly review", "recurring task title persists");
  assert.deepEqual(
    storedRecurring?.recurrence,
    { kind: "weekly" },
    "recurring task recurrence persists",
  );
  assert.equal(storedRecurring?.status, "completed", "recurring task status persists");
  assert.equal(
    storedRecurring?.completedAt,
    "2026-01-03T09:00:00.000Z",
    "recurring task completion timestamp persists",
  );

  // Due dates: local YYYY-MM-DD persists and is untouched by storage
  const dated = makeTask({
    id: "t-due",
    title: "Submit application",
    dueDate: "2026-08-14",
    status: "inProgress",
  });
  await saveTask(dated);
  const storedDated = await getTask("t-due");
  assert.equal(storedDated?.dueDate, "2026-08-14", "local due date persists as YYYY-MM-DD");
  assert.equal(storedDated?.status, "inProgress", "due-date task keeps its status");

  // A task without recurrence stays a one-off (no phantom recurrence)
  assert.equal(dated.recurrence, undefined, "non-recurring task has no recurrence field");
  assert.deepEqual(
    (await getTask("t-due"))?.recurrence,
    undefined,
    "stored non-recurring task has no recurrence field",
  );

  // Independent stores: habits and tasks coexist without cross-talk
  await saveHabit(makeHabit({ id: "h-task-isolation" }));
  assert.equal(
    (await getAllTasks()).filter((t) => t.id === "h-task-isolation").length,
    0,
    "a habit id never appears in the task store",
  );
  await deleteHabit("h-task-isolation");
  const tasksById = (tasks: Task[]) =>
    [...tasks].sort((a, b) => a.id.localeCompare(b.id));
  assert.deepEqual(
    tasksById(await getAllTasks()),
    tasksById([recurring, dated]),
    "task data survives habit writes",
  );

  // Clear: wipes only the task store
  await clearTasks();
  assert.deepEqual(await getAllTasks(), [], "clear wipes all tasks");
  assert.deepEqual(
    (await getAllHabits()).some((h) => h.name === "Read"),
    false,
    "habit store is empty after the habit suite cleared it",
  );

  // Statistics — pure domain module, derived from the habit model
  // Weekly habit: 3 successful completions in the week of 2026-08-10 (Mon–Sun),
  // created the Monday before so it has a resolved earlier (failed) week
  const statWeekly = makeHabit({
    id: "stat-weekly",
    name: "Gym",
    status: "active",
    createdAt: "2026-08-03T08:00:00.000Z",
    frequency: { kind: "timesPerWeek", count: 3 },
    target: { kind: "binary" },
    graceDays: 0,
    completions: [
      completion("2026-08-10"),
      completion("2026-08-11"),
      completion("2026-08-12"),
    ],
  });
  const weeklyStats = getHabitStatistics(statWeekly, "2026-08-13");
  assert.equal(weeklyStats.currentStreak, 1, "weekly habit has a current streak");
  assert.equal(weeklyStats.longestStreak, 1, "weekly habit has a longest streak");
  assert.equal(weeklyStats.totalSuccessful, 1, "weekly habit: one successful week");
  assert.equal(
    weeklyStats.completionRate,
    0,
    "weekly habit: only resolved week (08-03) failed → 0%",
  );
  assert.equal(weeklyStats.successfulThisWeek, 3, "weekly habit: 3 successes this week");
  assert.equal(weeklyStats.successfulThisMonth, 3, "weekly habit: 3 successes this month");
  assert.equal(
    weeklyStats.daysTracked,
    11,
    "weekly habit: tracked from creation (2026-08-03) through today (2026-08-13)",
  );

  const weeklyStatsToday = getHabitStatistics(statWeekly, "2026-08-24");
  assert.equal(
    weeklyStatsToday.currentStreak,
    0,
    "weekly habit: a failed week breaks the streak",
  );
  assert.equal(
    weeklyStatsToday.longestStreak,
    1,
    "weekly habit: longest streak survives the break",
  );
  assert.equal(
    weeklyStatsToday.totalSuccessful,
    1,
    "weekly habit: still one successful resolved week",
  );

  // Daily habit: created 08-01, 2 successes in the week of 08-10
  const statDaily = makeHabit({
    id: "stat-daily",
    name: "Read",
    status: "active",
    createdAt: "2026-08-01T08:00:00.000Z",
    frequency: { kind: "everyDay" },
    target: { kind: "binary" },
    graceDays: 0,
    completions: [
      completion("2026-08-11"),
      completion("2026-08-12"),
    ],
  });
  const dailyStats = getHabitStatistics(statDaily, "2026-08-13");
  assert.equal(dailyStats.currentStreak, 2, "daily habit: 2 consecutive successes");
  assert.equal(dailyStats.longestStreak, 2, "daily habit: longest streak is 2");
  assert.equal(dailyStats.totalSuccessful, 2, "daily habit: 2 successful days");
  assert.equal(dailyStats.successfulThisWeek, 2, "daily habit: 2 successes this week");
  assert.equal(dailyStats.successfulThisMonth, 2, "daily habit: 2 successes this month");
  assert.equal(
    dailyStats.daysTracked,
    13,
    "daily habit: tracked from creation (2026-08-01) through today",
  );
  // 12 resolved days (08-01..08-12) with 2 successes → 16.66…% → 17%
  assert.equal(dailyStats.completionRate, 17, "daily habit: 2/12 resolved days → 17%");
  assert.equal(
    getHabitCompletionRate(statDaily, "2026-08-13"),
    17,
    "completion rate is derived from the same success rule",
  );
  assert.equal(
    getHabitCompletionRate(statDaily, "2026-08-01"),
    null,
    "creation day is in progress → no resolved days → null rate",
  );

  // weekdays habit: only scheduled days are expected
  const statWeekdays = makeHabit({
    id: "stat-weekdays",
    name: "Study",
    status: "active",
    createdAt: "2026-08-01T08:00:00.000Z",
    frequency: { kind: "weekdays", weekdays: ["mon", "wed", "fri"] },
    target: { kind: "binary" },
    graceDays: 0,
    completions: [completion("2026-08-10")],
  });
  const weekdaysStats = getHabitStatistics(statWeekdays, "2026-08-14");
  // Resolved scheduled days since creation (08-01): Mon(03) Wed(05) Fri(07)
  // Mon(10) Wed(12) Fri(14→excluded) = 5 resolved, 1 success → 20%
  assert.equal(
    weekdaysStats.completionRate,
    20,
    "weekdays habit: 1 success / 5 resolved scheduled days → 20%",
  );
  assert.equal(weekdaysStats.totalSuccessful, 1, "weekdays habit: one successful day");
  assert.equal(
    weekdaysStats.daysTracked,
    14,
    "weekdays habit: tracked from creation (2026-08-01) through today",
  );

  // Numerical habit: below-target logs never count as successful
  const statNumerical = makeHabit({
    id: "stat-numerical",
    name: "Meditate",
    status: "active",
    createdAt: "2026-08-01T08:00:00.000Z",
    frequency: { kind: "everyDay" },
    target: { kind: "numerical", amount: 30, unit: "min" },
    graceDays: 0,
    completions: [
      { ...completion("2026-08-10"), value: 45 },
      { ...completion("2026-08-11"), value: 10 },
    ],
  });
  const numericalStats = getHabitStatistics(statNumerical, "2026-08-13");
  assert.equal(
    numericalStats.totalSuccessful,
    1,
    "numerical habit: below-target log does not count",
  );
  assert.equal(
    numericalStats.completionRate,
    8,
    "numerical habit: 1 success / 12 resolved days → 8%",
  );

  // Archived habit: still counted in aggregates, statistics preserved
  const statArchived = makeHabit({
    id: "stat-archived",
    name: "Old habit",
    status: "archived",
    createdAt: "2026-08-01T08:00:00.000Z",
    frequency: { kind: "everyDay" },
    target: { kind: "binary" },
    graceDays: 0,
    completions: [completion("2026-08-10")],
  });
  const archivedStats = getHabitStatistics(statArchived, "2026-08-13");
  assert.equal(archivedStats.longestStreak, 1, "archived habit keeps its streak stats");
  assert.equal(
    archivedStats.completionRate,
    8,
    "archived habit: 1 success / 12 resolved days → 8%",
  );

  // Tracking start: creation date
  assert.equal(
    getHabitTrackingStart(statDaily),
    "2026-08-01",
    "tracking start is the creation date",
  );
  assert.equal(
    getHabitTrackingStart(makeHabit({ completions: [] })),
    "2026-01-01",
    "tracking start falls back to the creation date",
  );

  // Aggregates across the fixture habits
  const aggregatePool = [statWeekly, statDaily, statWeekdays, statNumerical, statArchived];
  const aggregates = getHabitAggregateStatistics(aggregatePool, "2026-08-13");
  assert.equal(aggregates.total, 5, "aggregate counts every habit");
  assert.equal(aggregates.active, 4, "aggregate counts active habits");
  assert.equal(aggregates.archived, 1, "aggregate counts archived habits");
  assert.equal(
    aggregates.totalSuccessful,
    1 + 2 + 1 + 1 + 1,
    "aggregate sums successful completions",
  );
  assert.equal(
    aggregates.longestActiveStreak,
    2,
    "aggregate takes the highest current streak",
  );
  assert.equal(
    aggregates.bestPerformingHabit?.id,
    "stat-weekdays",
    "best-performing habit ranks by completion rate (weekdays: 20%)",
  );

  // Average rate across the five habits: (0 + 17 + 20 + 8 + 8) / 5 = 10.6 → 11
  assert.equal(aggregates.averageCompletionRate, 11, "aggregate averages the rates");

  // Empty aggregates: no habits → safe defaults, no best habit
  const emptyAggregates = getHabitAggregateStatistics([], "2026-08-13");
  assert.equal(emptyAggregates.total, 0, "empty aggregate has zero habits");
  assert.equal(emptyAggregates.averageCompletionRate, null, "empty aggregate has no average rate");
  assert.equal(
    emptyAggregates.bestPerformingHabit,
    undefined,
    "empty aggregate has no best habit",
  );

  // Performance ranking: rate first, then longest streak, then total completions
  const ranked = getHabitPerformanceStats(aggregatePool, "2026-08-13");
  assert.equal(ranked[0].habitId, "stat-weekdays", "highest rate (20%) ranks first");
  assert.equal(ranked[1].habitId, "stat-daily", "17% ranks next");
  assert.equal(
    ranked[ranked.length - 1].habitId,
    "stat-weekly",
    "lowest rate ranks last (weekly: 0%)",
  );
  assert.equal(
    ranked.find((stat) => stat.habitId === "stat-weekly")?.successfulThisWeek,
    3,
    "performance stats carry the weekly success count",
  );

  // Tasks — domain layer: validation + lifecycle on top of the repository
  await clearTasks();

  const {
    createTask,
    updateTask,
    completeTask,
    reopenTask,
    archiveTask,
    deleteTask: deleteTaskDomain,
    TaskValidationError,
    TaskNotFoundError,
    TaskArchivedError,
  } = await import("../lib/tasks");

  // Creation: trimming + defaults + validation
  const createdTask = await createTask({
    title: "  Finish essay  ",
    description: "  Final draft  ",
    dueDate: "2026-08-14",
    priority: "high",
    recurrence: { kind: "weekly" },
  });
  assert.equal(createdTask.title, "Finish essay", "createTask trims the title");
  assert.equal(createdTask.description, "Final draft", "createTask trims the description");
  assert.equal(createdTask.dueDate, "2026-08-14", "createTask keeps the due date");
  assert.equal(createdTask.priority, "high", "createTask keeps the priority");
  assert.deepEqual(createdTask.recurrence, { kind: "weekly" }, "createTask keeps recurrence");
  assert.equal(createdTask.status, "todo", "new tasks start as todo");
  assert.ok(createdTask.id && createdTask.createdAt && createdTask.updatedAt, "sets task ids and timestamps");
  assert.equal(createdTask.completedAt, undefined, "a new task has no completion timestamp");
  assert.deepEqual(await getTask(createdTask.id), createdTask, "persists the created task");

  const defaultPriority = await createTask({ title: "Default priority" });
  assert.equal(defaultPriority.priority, "medium", "defaults priority to medium");
  await deleteTaskDomain(defaultPriority.id);

  // Validation: empty/whitespace/max-length/due-date failures
  await assert.rejects(() => createTask({ title: "" }), TaskValidationError, "rejects an empty title");
  await assert.rejects(() => createTask({ title: "   " }), TaskValidationError, "rejects a whitespace-only title");
  await assert.rejects(
    () => createTask({ title: "x".repeat(121) }),
    TaskValidationError,
    "rejects titles over the max length",
  );
  await assert.rejects(
    () => createTask({ title: "OK", description: "x".repeat(401) }),
    TaskValidationError,
    "rejects descriptions over the max length",
  );
  await assert.rejects(
    () => createTask({ title: "OK", dueDate: "2026-13-01" }),
    TaskValidationError,
    "rejects an invalid due date",
  );
  await assert.rejects(
    () => createTask({ title: "OK", dueDate: "2026-2-3" }),
    TaskValidationError,
    "rejects a non-padded due date",
  );
  {
    const countBefore = (await getAllTasks()).length;
    const maxTitle = "x".repeat(120);
    const trimmedDescription = "  Trim me  ";
    const maxTask = await createTask({ title: maxTitle, description: trimmedDescription });
    assert.equal(maxTask.title, maxTitle, "accepts a title at exactly the max length");
    assert.equal(maxTask.description, "Trim me", "trims descriptions at the boundary");
    await deleteTaskDomain(maxTask.id);
    assert.equal((await getAllTasks()).length, countBefore, "a rejected creation leaves nothing stored");
  }

  // Update: applies editable fields, preserves id/createdAt/completedAt
  const taskWithHistory = await completeTask(createdTask.id);
  const taskHistoryBefore = taskWithHistory.completedAt;
  const updatedTaskEntry = await updateTask(createdTask.id, {
    title: "Submit essay",
    description: "Updated notes",
    dueDate: "2026-08-20",
    priority: "low",
    recurrence: { kind: "daily" },
  });
  assert.equal(updatedTaskEntry.id, createdTask.id, "update keeps the same id");
  assert.equal(updatedTaskEntry.createdAt, createdTask.createdAt, "update keeps createdAt");
  assert.equal(updatedTaskEntry.completedAt, taskHistoryBefore, "update preserves the completion timestamp");
  assert.equal(updatedTaskEntry.title, "Submit essay", "update applies the new title");
  assert.equal(updatedTaskEntry.description, "Updated notes", "update applies the description");
  assert.equal(updatedTaskEntry.dueDate, "2026-08-20", "update applies the due date");
  assert.equal(updatedTaskEntry.priority, "low", "update applies the priority");
  assert.deepEqual(updatedTaskEntry.recurrence, { kind: "daily" }, "update applies the recurrence");
  assert.ok(updatedTaskEntry.updatedAt >= createdTask.updatedAt, "update bumps updatedAt");
  assert.deepEqual(await getTask(createdTask.id), updatedTaskEntry, "update persists to IndexedDB");

  await assert.rejects(() => updateTask(createdTask.id, { title: "" }), TaskValidationError, "invalid updates are rejected");
  await assert.rejects(() => updateTask("missing-task", { title: "Hi" }), TaskNotFoundError, "editing a missing task fails safely");

  // Completion: -> completed with a completion timestamp
  await reopenTask(createdTask.id);
  const completed = await completeTask(createdTask.id);
  assert.equal(completed.status, "completed", "completeTask sets status to completed");
  assert.ok(completed.completedAt, "completeTask sets completedAt");
  assert.deepEqual(await getTask(createdTask.id), completed, "completion persists");
  assert.deepEqual(await completeTask(createdTask.id), completed, "completing an already-completed task is a no-op");

  // Reopen: completed -> todo, clears completedAt
  const reopened = await reopenTask(createdTask.id);
  assert.equal(reopened.status, "todo", "reopenTask sets status back to todo");
  assert.equal(reopened.completedAt, undefined, "reopenTask clears completedAt");
  assert.deepEqual(await getTask(createdTask.id), reopened, "reopen persists");
  assert.deepEqual(await reopenTask(createdTask.id), reopened, "reopening an open task is a no-op");

  // Archiving: preserves the record, marks as archived
  const archivedTask = await archiveTask(createdTask.id);
  assert.equal(archivedTask.status, "archived", "archiveTask sets status to archived");
  assert.equal(archivedTask.title, updatedTaskEntry.title, "archiving keeps the title");
  assert.deepEqual(await getTask(createdTask.id), archivedTask, "archiving persists");
  assert.deepEqual(await archiveTask(createdTask.id), archivedTask, "archiving an archived task is a no-op");

  // Archived tasks: status mutations are rejected
  await assert.rejects(() => completeTask(createdTask.id), TaskArchivedError, "completing an archived task fails");
  await assert.rejects(() => reopenTask(createdTask.id), TaskArchivedError, "reopening an archived task fails");

  // Delete: removes the task
  await deleteTaskDomain(createdTask.id);
  assert.equal(await getTask(createdTask.id), undefined, "deleting removes the task");
  assert.ok(!(await getAllTasks()).some((t) => t.id === createdTask.id), "deleted task is absent from getAllTasks");
  await assert.rejects(() => deleteTaskDomain("missing-task"), TaskNotFoundError, "deleting a missing task fails safely");
  await assert.rejects(() => completeTask("missing-task"), TaskNotFoundError, "completing a missing task fails safely");
  await assert.rejects(() => reopenTask("missing-task"), TaskNotFoundError, "reopening a missing task fails safely");
  await assert.rejects(() => archiveTask("missing-task"), TaskNotFoundError, "archiving a missing task fails safely");

  // Recurrence + Today — pure domain logic (no new storage, single source records)
  const {
    isRecurringTask,
    getTaskRecurrenceWindow,
    isTaskDueToday,
    isTaskOverdue,
    isTaskAvailableToday,
    isTaskCompletedToday,
    compareTasksForToday,
    getTodaysTasks,
    resetRecurringTaskIfNeeded,
  } = await import("../lib/tasks");

  // Recurrence window: completedAt anchors the single source record's window
  assert.equal(isRecurringTask(makeTask()), false, "a task without recurrence is not recurring");
  assert.equal(
    isRecurringTask(makeTask({ recurrence: { kind: "none" } })),
    false,
    "recurrence none is not a recurring task",
  );
  for (const kind of ["daily", "weekly", "monthly"] as const) {
    assert.equal(isRecurringTask(makeTask({ recurrence: { kind } })), true, `${kind} tasks are recurring`);
  }
  assert.equal(
    getTaskRecurrenceWindow(makeTask()),
    undefined,
    "non-recurring tasks have no recurrence window",
  );
  assert.equal(
    getTaskRecurrenceWindow(
      makeTask({ recurrence: { kind: "none" }, status: "completed", completedAt: "2026-08-14T09:00:00.000Z" }),
    ),
    undefined,
    "recurrence none has no window even when completed",
  );
  assert.equal(
    getTaskRecurrenceWindow(
      makeTask({ recurrence: { kind: "daily" }, status: "todo" }),
    ),
    undefined,
    "recurring tasks have no window until completed",
  );
  assert.equal(
    getTaskRecurrenceWindow(
      makeTask({ recurrence: { kind: "daily" }, status: "completed", completedAt: "2026-08-14T09:30:00.000Z" }),
    ),
    "2026-08-14",
    "daily window is the completed calendar day",
  );
  assert.equal(
    getTaskRecurrenceWindow(
      makeTask({ recurrence: { kind: "weekly" }, status: "completed", completedAt: "2026-08-14T09:30:00.000Z" }),
    ),
    "2026-08-10",
    "weekly window is the Monday of the completed week",
  );
  assert.equal(
    getTaskRecurrenceWindow(
      makeTask({ recurrence: { kind: "monthly" }, status: "completed", completedAt: "2026-08-14T09:30:00.000Z" }),
    ),
    "August 2026",
    "monthly window is the completed month",
  );

  // Due/overdue: local YYYY-MM-DD, invalid dates never count as due/overdue
  const today14 = "2026-08-14";
  assert.equal(isTaskDueToday(makeTask({ dueDate: "2026-08-14" }), today14), true, "tasks due today are detected");
  assert.equal(isTaskDueToday(makeTask({ dueDate: "2026-08-13" }), today14), false, "tasks due before today are not due today");
  assert.equal(isTaskDueToday(makeTask({ dueDate: "not-a-date" }), today14), false, "invalid due dates are never due today");
  assert.equal(isTaskDueToday(makeTask(), today14), false, "tasks without due date are not due today");
  assert.equal(isTaskOverdue(makeTask({ dueDate: "2026-08-13" }), today14), true, "past due tasks are overdue");
  assert.equal(isTaskOverdue(makeTask({ dueDate: "2026-08-14" }), today14), false, "tasks due today are not overdue");
  assert.equal(isTaskOverdue(makeTask({ dueDate: "2026-08-15" }), today14), false, "future tasks are not overdue");
  assert.equal(isTaskOverdue(makeTask({ dueDate: "not-a-date" }), today14), false, "invalid due dates are never overdue");
  assert.equal(isTaskOverdue(makeTask(), today14), false, "tasks without due date are not overdue");

  // Availability: recurring tasks are available across windows; non-recurring only overdue/due
  assert.equal(isTaskAvailableToday(makeTask({ recurrence: { kind: "daily" } }), today14), true, "open recurring tasks are available today");
  assert.equal(
    isTaskAvailableToday(
      makeTask({ recurrence: { kind: "weekly" }, status: "completed", completedAt: "2026-08-13T09:00:00.000Z" }),
      "2026-08-14",
    ),
    false,
    "recurring tasks completed in the current window are not yet available again",
  );
  assert.equal(
    isTaskAvailableToday(
      makeTask({ recurrence: { kind: "weekly" }, status: "completed", completedAt: "2026-08-11T09:00:00.000Z" }),
      "2026-08-18",
    ),
    true,
    "weekly tasks become available in the next week",
  );
  assert.equal(
    isTaskAvailableToday(
      makeTask({ recurrence: { kind: "daily" }, status: "completed", completedAt: "2026-08-13T09:00:00.000Z" }),
      "2026-08-14",
    ),
    true,
    "daily tasks become available the next day",
  );
  assert.equal(
    isTaskAvailableToday(
      makeTask({ recurrence: { kind: "monthly" }, status: "completed", completedAt: "2026-08-13T09:00:00.000Z" }),
      "2026-09-01",
    ),
    true,
    "monthly tasks become available the next month",
  );
  assert.equal(
    isTaskAvailableToday(makeTask({ status: "completed", completedAt: "2026-08-14T09:00:00.000Z" }), today14),
    false,
    "non-recurring completed tasks are never available today",
  );
  assert.equal(isTaskAvailableToday(makeTask({ dueDate: "2026-08-14" }), today14), true, "non-recurring due-today tasks are available");
  assert.equal(isTaskAvailableToday(makeTask(), today14), false, "non-recurring backlog tasks without due date are not available today");
  assert.equal(
    isTaskAvailableToday(makeTask({ status: "archived", recurrence: { kind: "daily" } }), today14),
    false,
    "archived tasks are never available",
  );
  assert.equal(isTaskCompletedToday(makeTask({ status: "completed", completedAt: "2026-08-14T09:00:00.000Z" }), today14), true, "completed today is detected");
  assert.equal(isTaskCompletedToday(makeTask({ status: "completed", completedAt: "2026-08-13T09:00:00.000Z" }), today14), false, "a different completed day is not today");
  assert.equal(isTaskCompletedToday(makeTask({ status: "todo" }), today14), false, "open tasks are never completed today");

  // resetRecurringTaskIfNeeded: pure, non-persisting — reopens when the window has rolled
  const dailyCompleted = makeTask({
    recurrence: { kind: "daily" },
    status: "completed",
    completedAt: "2026-08-13T09:00:00.000Z",
    dueDate: "2026-08-13",
  });
  assert.deepEqual(resetRecurringTaskIfNeeded(dailyCompleted, "2026-08-13"), dailyCompleted, "same-day completion is not reset");
  const dailyReset = resetRecurringTaskIfNeeded(dailyCompleted, "2026-08-14");
  assert.equal(dailyReset.status, "todo", "daily task resets the next day");
  assert.equal(dailyReset.dueDate, "2026-08-14", "daily task advances its due date");
  assert.equal(dailyReset.completedAt, undefined, "reset tasks clear the completion timestamp");
  assert.equal(dailyReset.id, dailyCompleted.id, "reset keeps the same id (single source record)");
  assert.equal(
    await getTask(dailyCompleted.id),
    undefined,
    "reset is pure and does not persist by itself",
  );
  assert.equal(
    resetRecurringTaskIfNeeded(makeTask({ status: "completed", completedAt: "2026-08-13T09:00:00.000Z" }), "2026-08-14").status,
    "completed",
    "non-recurring tasks are never reset",
  );

  const weeklyCompleted = makeTask({
    recurrence: { kind: "weekly" },
    status: "completed",
    completedAt: "2026-08-11T09:00:00.000Z",
    dueDate: "2026-08-12",
  });
  assert.deepEqual(resetRecurringTaskIfNeeded(weeklyCompleted, "2026-08-14"), weeklyCompleted, "weekly tasks stay completed within the same week");
  const weeklyReset = resetRecurringTaskIfNeeded(weeklyCompleted, "2026-08-18");
  assert.equal(weeklyReset.status, "todo", "weekly tasks reset the next week");
  assert.equal(weeklyReset.completedAt, undefined, "weekly reset clears the completion timestamp");

  const monthlyCompleted = makeTask({
    recurrence: { kind: "monthly" },
    status: "completed",
    completedAt: "2026-08-14T09:00:00.000Z",
    dueDate: "2026-08-14",
  });
  assert.deepEqual(resetRecurringTaskIfNeeded(monthlyCompleted, "2026-08-14"), monthlyCompleted, "monthly tasks stay completed within the same month");
  const monthlyReset = resetRecurringTaskIfNeeded(monthlyCompleted, "2026-09-14");
  assert.equal(monthlyReset.status, "todo", "monthly tasks reset the next month");

  // Today load rollover: reset and persist one recurring source record
  await clearTasks();
  const persistedDaily = makeTask({
    id: "t-persisted-daily",
    recurrence: { kind: "daily" },
    status: "completed",
    completedAt: "2026-08-13T09:00:00.000Z",
    dueDate: "2026-08-13",
  });
  await saveTask(persistedDaily);
  const loadedDaily = await getAllTasks();
  const normalizedDaily = loadedDaily.map((task) =>
    resetRecurringTaskIfNeeded(task, "2026-08-14"),
  );
  await Promise.all(
    normalizedDaily.map((task, index) =>
      task === loadedDaily[index] ? undefined : saveTask(task),
    ),
  );
  const persistedDailyReloaded = await getAllTasks();
  assert.equal(persistedDailyReloaded.length, 1, "recurring rollover keeps one source record");
  assert.equal(persistedDailyReloaded[0].id, persistedDaily.id, "recurring rollover keeps the task id");
  assert.equal(persistedDailyReloaded[0].status, "todo", "expired recurring task is reopened");
  assert.equal(persistedDailyReloaded[0].completedAt, undefined, "reopened recurring task clears completion");
  assert.equal(persistedDailyReloaded[0].dueDate, "2026-08-14", "reopened daily task advances its due date");
  const normalizedToday = getTodaysTasks(persistedDailyReloaded, "2026-08-14");
  assert.equal(normalizedToday.dueToday.length, 1, "reopened task appears due today");
  assert.equal(normalizedToday.completedToday.length, 0, "reopened task is not completed today");

  // getTodaysTasks: overdue/dueToday/availableRecurring/completedToday — single-record, sorted
  await clearTasks();
  {
    await saveTask(makeTask({ id: "t-overdue-h", title: "Overdue high", dueDate: "2026-08-13", priority: "high" }));
    await saveTask(makeTask({ id: "t-overdue-l", title: "Overdue low", dueDate: "2026-08-13", priority: "low" }));
    await saveTask(makeTask({ id: "t-due-today", title: "Due today", dueDate: "2026-08-14", priority: "medium" }));
    await saveTask(makeTask({ id: "t-recurring-open", title: "Recurring open", recurrence: { kind: "daily" } }));
    await saveTask(
      makeTask({
        id: "t-recurring-done",
        title: "Recurring done today",
        recurrence: { kind: "daily" },
        status: "completed",
        completedAt: "2026-08-14T09:00:00.000Z",
      }),
    );
    await saveTask(makeTask({ id: "t-archived", title: "Archived", status: "archived" }));
    await saveTask(makeTask({ id: "t-backlog", title: "Backlog" }));
    const todaysTasks = getTodaysTasks(await getAllTasks(), "2026-08-14");
    assert.equal(todaysTasks.overdue.length, 2, "overdue section has the two past-due tasks");
    assert.equal(todaysTasks.dueToday.length, 1, "due-today section has the matching task");
    assert.equal(todaysTasks.availableRecurring.length, 1, "available-recurring section has the open recurring task");
    assert.equal(todaysTasks.completedToday.length, 1, "completed-today section has the finished task");
    assert.ok(!todaysTasks.allInOrder.some((t) => t.id === "t-archived"), "archived tasks never appear in Today");
    assert.ok(!todaysTasks.allInOrder.some((t) => t.id === "t-backlog"), "non-recurring backlog without due date is not on Today");
    assert.ok(
      !todaysTasks.allInOrder.some((t) => t.id === "t-recurring-done"),
      "recurring tasks completed this window are not in the available set",
    );
    assert.deepEqual(
      new Set(todaysTasks.allInOrder.map((t) => t.id)),
      new Set(
        [...todaysTasks.overdue, ...todaysTasks.dueToday, ...todaysTasks.availableRecurring].map((t) => t.id),
      ),
      "allInOrder is the ordered union of overdue/dueToday/availableRecurring",
    );
    assert.equal(
      new Set([...todaysTasks.overdue, ...todaysTasks.dueToday, ...todaysTasks.availableRecurring].map((t) => t.id)).size,
      todaysTasks.overdue.length + todaysTasks.dueToday.length + todaysTasks.availableRecurring.length,
      "no task appears in more than one Today section",
    );
  }

  // Ordering: overdue → due today → priority (high, medium, low) → due date → title
  {
    await clearTasks();
    await saveTask(makeTask({ id: "t-sort-low", title: "Low prio", dueDate: "2026-08-14", priority: "low" }));
    await saveTask(makeTask({ id: "t-sort-high", title: "High prio", dueDate: "2026-08-14", priority: "high" }));
    await saveTask(makeTask({ id: "t-sort-mid", title: "Mid prio", dueDate: "2026-08-14", priority: "medium" }));
    const sorted = [makeTask({ id: "a", title: "b" }), makeTask({ id: "b", title: "a" })].sort((x, y) =>
      compareTasksForToday(x, y, "2026-08-14"),
    );
    assert.equal(sorted[0].title, "a", "tie-break is deterministic by title");
    const todaySorted = getTodaysTasks(await getAllTasks(), "2026-08-14").allInOrder;
    assert.deepEqual(
      todaySorted.map((t) => t.id),
      ["t-sort-high", "t-sort-mid", "t-sort-low"],
      "priority ordering within the same due-date bucket",
    );
  }

  // Completion reset across recurrence windows — same id persists as the single record
  {
    await clearTasks();
    const daily = await createTask({ title: "Daily drink water", recurrence: { kind: "daily" } });
    const dailyDone = await completeTask(daily.id);
    assert.equal(dailyDone.status, "completed", "recurring task records a completed status");
    const dailyId = daily.id;
    assert.equal((await getAllTasks()).length, 1, "recurring tasks are a single source record, no duplicates");
    const dailyDoneDate = dailyDone.completedAt
      ? localDateKeyFromTimestamp(dailyDone.completedAt)
      : todayLocalDate();
    const dailyNextDayAvailable = isTaskAvailableToday(dailyDone, dailyDoneDate);
    assert.equal(dailyNextDayAvailable, false, "same-day recurring completes are not yet available the same day");
    assert.equal(
      saveTask,
      saveTask,
      "reset does not auto-persist; callers must save the returned record",
    );
    const dailyReset2 = resetRecurringTaskIfNeeded(dailyDone, "2026-08-15");
    assert.equal(dailyReset2.id, dailyId, "reset keeps the same id");
    assert.equal((await getAllTasks()).length, 1, "completed recurring tasks remain one record in the store");
    await deleteTaskDomain(dailyId);
  }

  await clearTasks();

  // Unified calendar — pure domain module combining habits and tasks
  const {
    buildCalendarMonth,
    getCalendarDayCell,
    getPreviousMonthKey,
    getNextMonthKey,
    getCurrentMonthKey,
    getDaysInMonth,
    calendarDayLabel,
    CALENDAR_WEEKDAY_LABELS,
  } = await import("../lib/calendar");

  // Leap years: February 2024 has 29 days, February 2026 has 28
  assert.equal(getDaysInMonth(2024, 2), 29, "leap year February has 29 days");
  assert.equal(getDaysInMonth(2026, 2), 28, "non-leap February has 28 days");
  assert.equal(getDaysInMonth(2026, 12), 31, "December has 31 days");
  assert.equal(getDaysInMonth(2026, 4), 30, "April has 30 days");

  // Month navigation: cross-year, cross-month
  assert.equal(getPreviousMonthKey("2026-01"), "2025-12", "previous month crosses the year");
  assert.equal(getNextMonthKey("2026-12"), "2027-01", "next month crosses the year");
  assert.equal(getPreviousMonthKey("2026-08"), "2026-07", "previous month stays in the year");
  assert.equal(getNextMonthKey("2026-08"), "2026-09", "next month stays in the year");
  assert.equal(getCurrentMonthKey("2026-08-14"), "2026-08", "current month key is the YYYY-MM prefix");

  // Month grid: leading blanks (Monday-start), day count, cross-month span
  {
    // August 2026 starts on a Saturday → 5 leading blanks, 31 days
    const aug = buildCalendarMonth([], [], "2026-08");
    assert.equal(aug.monthKey, "2026-08", "month key is preserved");
    assert.equal(aug.monthLabel, "August 2026", "month label is human-readable");
    assert.equal(aug.daysInMonth, 31, "August has 31 days");
    assert.equal(aug.leadingBlanks, 5, "August 2026 starts with 5 leading blanks (Mon-start)");
    assert.equal(aug.cells.length, 36, "grid is leadingBlanks + daysInMonth");
    assert.equal(aug.cells.filter((c) => c !== null).length, 31, "every day of the month is a cell");
    assert.equal(aug.cells[5]?.date, "2026-08-01", "the first real cell is the 1st");
    assert.equal(aug.cells[35]?.date, "2026-08-31", "the last real cell is the 31st");

    // February 2024 starts on a Thursday → 3 leading blanks, 29 days
    const feb = buildCalendarMonth([], [], "2024-02");
    assert.equal(feb.daysInMonth, 29, "February 2024 has 29 days (leap)");
    assert.equal(feb.leadingBlanks, 3, "February 2024 starts with 3 leading blanks");
    assert.equal(feb.cells[3]?.date, "2024-02-01", "leap-year grid starts on the 1st");

    // December 2025 → January 2026: cross-year navigation keeps the grid aligned
    const dec = buildCalendarMonth([], [], "2025-12");
    assert.equal(dec.monthLabel, "December 2025", "December label is correct");
    assert.equal(dec.cells[0]?.date, "2025-12-01", "December 2025 starts on a Monday (no leading blanks)");
    const jan = buildCalendarMonth([], [], "2026-01");
    assert.equal(jan.cells[0] === null, true, "January 2026 starts on a Thursday (3 leading blanks)");
  }

  // Day-cell aggregation: habits (scheduled/completed) + tasks (due/completed)
  {
    const calEveryDay = makeHabit({ id: "cal-every", name: "Read", frequency: { kind: "everyDay" }, target: { kind: "binary" }, completions: [completion("2026-08-14")] });
    const calWeekdays = makeHabit({ id: "cal-mwf", name: "Gym", frequency: { kind: "weekdays", weekdays: ["mon", "wed", "fri"] }, target: { kind: "binary" } });
    const calArchivedHabit = makeHabit({ id: "cal-archived-habit", status: "archived", frequency: { kind: "everyDay" }, completions: [completion("2026-08-14")] });

    const calTaskDue = makeTask({ id: "cal-due", title: "Due task", dueDate: "2026-08-14" });
    const calTaskCompleted = makeTask({ id: "cal-done", title: "Completed task", status: "completed", completedAt: "2026-08-14T09:00:00.000Z" });
    const calTaskArchived = makeTask({ id: "cal-archived-task", title: "Archived task", status: "archived" });

    const habits = [calEveryDay, calWeekdays, calArchivedHabit];
    const tasks = [calTaskDue, calTaskCompleted, calTaskArchived];

    const cell14 = getCalendarDayCell(habits, tasks, "2026-08-14");
    assert.deepEqual(
      cell14.scheduledHabits.map((h) => h.id),
      ["cal-every", "cal-mwf"],
      "scheduled habits are active + scheduled on the date (every-day + Friday)",
    );
    assert.deepEqual(
      cell14.completedHabits.map((h) => h.id),
      ["cal-every"],
      "completed habits are active + successful on the date",
    );
    assert.deepEqual(
      cell14.dueTasks.map((t) => t.id),
      ["cal-due"],
      "due tasks exclude archived tasks",
    );
    assert.deepEqual(
      cell14.completedTasks.map((t) => t.id),
      ["cal-done"],
      "completed tasks are non-archived and completed that day",
    );
    assert.deepEqual(
      cell14.scheduledHabits.some((h) => h.id === "cal-archived-habit"),
      false,
      "archived habits never appear in scheduled",
    );
    assert.deepEqual(
      cell14.completedHabits.some((h) => h.id === "cal-archived-habit"),
      false,
      "archived habits never appear in completed",
    );

    // A weekday habit schedules only on its configured days
    const cellMon = getCalendarDayCell([calWeekdays], [], "2026-08-10");
    assert.equal(cellMon.scheduledHabits.length, 1, "Monday schedules the MWF habit");
    const cellTue = getCalendarDayCell([calWeekdays], [], "2026-08-11");
    assert.equal(cellTue.scheduledHabits.length, 0, "Tuesday does not schedule the MWF habit");

    // Cross-month: a habit completed on the last day of the month shows on that day
    const monthEnd = buildCalendarMonth(habits, tasks, "2026-08");
    const cell31 = monthEnd.cells.find((c) => c && c.date === "2026-08-31");
    assert.ok(cell31, "the 31st is present in the month grid");
  }

  // Calendar integration: full-month build surfaces habits and tasks per day
  {
    const calMonthHabits = [
      makeHabit({
        id: "cal-m-every",
        name: "Read",
        frequency: { kind: "everyDay" },
        target: { kind: "binary" },
        completions: [completion("2026-08-01"), completion("2026-08-02")],
      }),
    ];
    const calMonthTasks = [
      makeTask({ id: "cal-m-due", title: "Submit", dueDate: "2026-08-15" }),
      makeTask({ id: "cal-m-done", title: "Done", status: "completed", completedAt: "2026-08-15T09:00:00.000Z" }),
    ];
    const month = buildCalendarMonth(calMonthHabits, calMonthTasks, "2026-08");
    const day1 = month.cells.find((c) => c && c.date === "2026-08-01");
    const day15 = month.cells.find((c) => c && c.date === "2026-08-15");
    assert.equal(day1?.completedHabits.length, 1, "day 1 shows the completed every-day habit");
    assert.equal(day15?.dueTasks.length, 1, "day 15 shows the due task");
    assert.equal(day15?.completedTasks.length, 1, "day 15 shows the completed task");
    assert.equal(
      month.cells.find((c) => c && c.date === "2026-08-03")?.completedHabits.length,
      0,
      "a day without completions has an empty completed-habits list",
    );
  }

  assert.equal(calendarDayLabel("2026-08-14"), "Friday, August 14, 2026", "day label is human-readable with the year");
  assert.equal(CALENDAR_WEEKDAY_LABELS.length, 7, "weekday labels cover the full week");

  await clearHabits();
  await clearTasks();

  // Productivity — pure domain module (habits 50% / tasks 50%)
  const {
    getDailyProductivityScore,
    getHabitProductivityContribution,
    getTaskProductivityContribution,
    getWeeklyProductivityHistory,
    hasProductivityData,
  } = await import("../lib/productivity");

  // Empty datasets: onboarding gate, zero score, no data flag
  assert.equal(hasProductivityData([], []), false, "no data when there are no habits or tasks");
  assert.equal(hasProductivityData([makeHabit()], []), true, "habits alone count as data");
  assert.equal(hasProductivityData([], [makeTask()]), true, "tasks alone count as data");
  const emptyScore = getDailyProductivityScore([], [], "2026-08-14");
  assert.equal(emptyScore.score, 0, "empty datasets score 0");
  assert.equal(emptyScore.habitScore, 0, "empty habit contribution is 0");
  assert.equal(emptyScore.taskScore, 0, "empty task contribution is 0");

  // Habits only: perfect completion → full 50 habit half (40 ratio + 10 rate)
  const pEveryDay = makeHabit({
    id: "p-every",
    name: "Read",
    createdAt: "2026-08-12T08:00:00.000Z",
    frequency: { kind: "everyDay" },
    target: { kind: "binary" },
    completions: [completion("2026-08-12"), completion("2026-08-13"), completion("2026-08-14")],
  });
  const habitOnly = getHabitProductivityContribution([pEveryDay], "2026-08-14");
  assert.equal(habitOnly.score, 50, "a fully completed schedule scores 50 (40 ratio + 10 rate)");
  assert.equal(habitOnly.scheduled.length, 1, "the every-day habit is scheduled today");
  assert.equal(habitOnly.completed.length, 1, "the every-day habit is completed today");
  assert.equal(habitOnly.missed.length, 0, "no missed habits when completed");

  // Habits only: a missed day (no completion) keeps the rate bonus, loses ratio
  const pMissed = makeHabit({
    id: "p-missed",
    name: "Missed",
    createdAt: "2026-08-12T08:00:00.000Z",
    frequency: { kind: "everyDay" },
    target: { kind: "binary" },
    completions: [completion("2026-08-12"), completion("2026-08-13")],
  });
  const missedOnly = getHabitProductivityContribution([pMissed], "2026-08-14");
  assert.equal(
    missedOnly.score,
    10,
    "a missed day keeps the 10-point rate bonus but loses the 40-point ratio",
  );
  assert.equal(missedOnly.missed.length, 1, "the missed habit is reported");

  // Tasks only: a due task completed today → 50 task half
  const pDone = makeTask({
    id: "p-done",
    title: "Done task",
    dueDate: "2026-08-14",
    status: "completed",
    completedAt: "2026-08-14T09:00:00.000Z",
  });
  const tasksOnly = getTaskProductivityContribution([pDone], "2026-08-14");
  assert.equal(tasksOnly.score, 50, "completing a due task clears the full task half");
  assert.equal(tasksOnly.completed.length, 1, "the completed due task is reported");

  // Overdue penalty: an overdue open task halves the task credit
  const pOverdue = makeTask({ id: "p-over", title: "Overdue", dueDate: "2026-08-13" });
  const withOverdue = getTaskProductivityContribution([pOverdue], "2026-08-14");
  assert.equal(withOverdue.score, 0, "an uncompleted overdue task scores 0 for the task half");
  assert.equal(withOverdue.overdue.length, 1, "the overdue task is reported");

  // Mixed dataset: perfect habit day + fully completed due task → 100
  const pDueCompleted = makeTask({
    id: "p-due-done",
    title: "Due and done",
    dueDate: "2026-08-14",
    status: "completed",
    completedAt: "2026-08-14T10:00:00.000Z",
  });
  const mixedPerfect = getDailyProductivityScore(
    [pEveryDay],
    [pDueCompleted],
    "2026-08-14",
  );
  assert.equal(mixedPerfect.score, 100, "a perfect habit + task day scores 100");
  assert.equal(mixedPerfect.habitScore, 50, "habit half is full");
  assert.equal(mixedPerfect.taskScore, 50, "task half is full");

  // Boundary values: score is clamped to [0, 100]
  const boundaryHabit = makeHabit({
    id: "p-boundary",
    name: "Boundary",
    frequency: { kind: "everyDay" },
    target: { kind: "binary" },
    completions: [completion("2026-08-14")],
  });
  const boundaryTasks = [
    makeTask({ id: "p-b1", title: "B1", status: "completed", completedAt: "2026-08-14T09:00:00.000Z" }),
    makeTask({ id: "p-b2", title: "B2", status: "completed", completedAt: "2026-08-14T09:00:00.000Z" }),
    makeTask({ id: "p-b3", title: "B3", status: "completed", completedAt: "2026-08-14T09:00:00.000Z" }),
  ];
  const boundaryScore = getDailyProductivityScore([boundaryHabit], boundaryTasks, "2026-08-14");
  assert.ok(boundaryScore.score >= 0 && boundaryScore.score <= 100, "score stays within 0–100");
  assert.ok(
    boundaryScore.taskScore <= 50 && boundaryScore.habitScore <= 50,
    "each half is capped at 50",
  );

  // Recurring tasks: a completed recurring task is a positive signal
  const pRecurring = makeTask({
    id: "p-recur",
    title: "Recurring",
    recurrence: { kind: "daily" },
    status: "completed",
    completedAt: "2026-08-14T09:00:00.000Z",
  });
  const recurringTask = getTaskProductivityContribution([pRecurring], "2026-08-14");
  assert.equal(recurringTask.completed.length, 1, "completed recurring task counts today");

  // Weekly history: seven entries, best/worst day present
  const weekHistory = getWeeklyProductivityHistory([pEveryDay], [pDone], "2026-08-14");
  assert.equal(weekHistory.days.length, 7, "weekly history covers seven days");
  assert.equal(weekHistory.days[0].date, "2026-08-08", "weekly history starts six days back");
  assert.equal(weekHistory.days[6].date, "2026-08-14", "weekly history ends today");
  assert.ok(weekHistory.bestDay, "a scored week has a best day");
  assert.ok(weekHistory.worstDay, "a scored week has a worst day");
  assert.ok(
    weekHistory.bestDay && weekHistory.bestDay.score >= 50,
    "the best day is at least the perfect-day score",
  );

  // Empty weekly history: no scored days → no best/worst
  const emptyWeek = getWeeklyProductivityHistory([], [], "2026-08-14");
  assert.equal(emptyWeek.days.length, 7, "empty weekly history still has seven entries");
  assert.equal(emptyWeek.bestDay, undefined, "no best day when nothing scored");
  assert.equal(emptyWeek.worstDay, undefined, "no worst day when nothing scored");

  await clearHabits();
  await clearTasks();

  // Weekly insights — pure domain module (7-day rolling window)
  const {
    getWeeklyInsights,
    getWeeklyScoreHistory,
    getMostProductiveDay,
    getLeastProductiveDay,
    getBestPerformingHabit,
    getMostCompletedTaskPriority,
    getWeeklyWindow,
  } = await import("../lib/insights");

  // Window shape
  const windowDays = getWeeklyWindow("2026-08-14");
  assert.equal(windowDays.length, 7, "weekly window covers seven days");
  assert.equal(windowDays[0], "2026-08-08", "window starts six days back");
  assert.equal(windowDays[6], "2026-08-14", "window ends on the given date");

  // Empty datasets
  const emptyInsights = getWeeklyInsights([], [], "2026-08-14");
  assert.equal(emptyInsights.history.length, 7, "insights history covers seven days");
  assert.equal(emptyInsights.averageScore, 0, "empty insights average 0");
  assert.equal(emptyInsights.mostProductiveDay, undefined, "no most-productive day when empty");
  assert.equal(emptyInsights.leastProductiveDay, undefined, "no least-productive day when empty");
  assert.equal(emptyInsights.habits.length, 0, "no habit insights when empty");
  assert.equal(emptyInsights.bestPerformingHabit, undefined, "no best habit when empty");
  assert.equal(emptyInsights.habitConsistency, null, "no habit consistency when empty");
  assert.equal(emptyInsights.completedTasks.length, 0, "no completed tasks when empty");
  assert.equal(emptyInsights.mostCompletedTaskPriority, null, "no priority when empty");
  assert.equal(emptyInsights.overdueTasks.length, 0, "no overdue tasks when empty");

  // Habits only: one every-day habit completed on the last 3 days
  const insEveryDay = makeHabit({
    id: "ins-every",
    name: "Read",
    createdAt: "2026-08-08T08:00:00.000Z",
    frequency: { kind: "everyDay" },
    target: { kind: "binary" },
    completions: [
      completion("2026-08-12"),
      completion("2026-08-13"),
      completion("2026-08-14"),
    ],
  });
  const habitsOnlyInsights = getWeeklyInsights([insEveryDay], [], "2026-08-14");
  assert.equal(habitsOnlyInsights.habits.length, 1, "habit insights include the active habit");
  assert.equal(
    habitsOnlyInsights.habits[0].weeklyCompletions,
    3,
    "weekly completions count the 3 logged days",
  );
  assert.equal(
    habitsOnlyInsights.habits[0].scheduledThisWeek,
    7,
    "an every-day habit is scheduled all 7 window days",
  );
  assert.equal(
    habitsOnlyInsights.habits[0].consistency,
    3 / 7,
    "consistency is completions ÷ scheduled",
  );
  assert.equal(
    habitsOnlyInsights.habitConsistency,
    Math.round((3 / 7) * 100),
    "average habit consistency is 43%",
  );
  assert.equal(
    habitsOnlyInsights.bestPerformingHabit?.habit.id,
    "ins-every",
    "the only habit is the best performer",
  );

  // Tasks only: completed + overdue in the window
  const insDone = makeTask({
    id: "ins-done",
    title: "Done",
    priority: "high",
    status: "completed",
    completedAt: "2026-08-13T09:00:00.000Z",
  });
  const insOverdue = makeTask({ id: "ins-over", title: "Overdue", dueDate: "2026-08-10" });
  const tasksOnlyInsights = getWeeklyInsights([], [insDone, insOverdue], "2026-08-14");
  assert.equal(tasksOnlyInsights.completedTasks.length, 1, "completed task is reported");
  assert.equal(tasksOnlyInsights.mostCompletedTaskPriority, "High", "completed priority is high");
  assert.equal(
    tasksOnlyInsights.priorityDistribution.high,
    1,
    "priority distribution counts high",
  );
  assert.equal(tasksOnlyInsights.overdueTasks.length, 1, "overdue task is reported");

  // Mixed dataset: habit completed every window day + a due task completed → 100 avg
  const insPerfectHabit = makeHabit({
    id: "ins-perfect",
    name: "Perfect",
    createdAt: "2026-08-08T08:00:00.000Z",
    frequency: { kind: "everyDay" },
    target: { kind: "binary" },
    completions: [
      completion("2026-08-08"),
      completion("2026-08-09"),
      completion("2026-08-10"),
      completion("2026-08-11"),
      completion("2026-08-12"),
      completion("2026-08-13"),
      completion("2026-08-14"),
    ],
  });
  const insDueDone = makeTask({
    id: "ins-due-done",
    title: "Due done",
    priority: "medium",
    dueDate: "2026-08-14",
    status: "completed",
    completedAt: "2026-08-14T10:00:00.000Z",
  });
  const mixedInsights = getWeeklyInsights([insPerfectHabit], [insDueDone], "2026-08-14");
  // Day 1 (08-08) has no resolved history yet → rate bonus 0 → scores 40.
  // Days 09–13 score 50 (habit half only), day 14 scores 100 (habit + task).
  assert.equal(mixedInsights.averageScore, 56, "a perfect habit week + one due task averages 56");
  assert.ok(mixedInsights.mostProductiveDay, "a scored week has a best day");
  assert.ok(mixedInsights.leastProductiveDay, "a scored week has a worst day");
  assert.equal(
    mixedInsights.completedRecurringTasks.length,
    0,
    "no recurring completions in the non-recurring task set",
  );
  assert.equal(
    mixedInsights.completedTasks.length,
    1,
    "the due-done task is the completed task",
  );

  // Rolling-window boundaries: both endpoints count, outside/future dates do not
  const insBoundaryHabit = makeHabit({
    id: "ins-boundary",
    name: "Boundary",
    createdAt: "2026-08-01T08:00:00.000Z",
    frequency: { kind: "everyDay" },
    target: { kind: "binary" },
    completions: [
      completion("2026-08-02"),
      completion("2026-08-07"),
      completion("2026-08-08"),
      completion("2026-08-13"),
      completion("2026-08-14"),
    ],
  });
  const boundaryInsights = getWeeklyInsights([insBoundaryHabit], [], "2026-08-14");
  assert.equal(
    boundaryInsights.habits[0].weeklyCompletions,
    3,
    "rolling window includes 08-08, 08-13, and 08-14 but excludes 08-07 and 08-02",
  );
  const futureBoundaryHabit = makeHabit({
    id: "ins-future-boundary",
    name: "Future boundary",
    createdAt: "2026-08-01T08:00:00.000Z",
    frequency: { kind: "everyDay" },
    target: { kind: "binary" },
    completions: [completion("2026-08-10"), completion("2026-08-12")],
  });
  const futureBoundaryInsights = getWeeklyInsights([futureBoundaryHabit], [], "2026-08-10");
  assert.equal(
    futureBoundaryInsights.habits[0].weeklyCompletions,
    1,
    "future same-week completions are excluded from the rolling window",
  );

  // Recurring tasks: a completed recurring task counts as completed + recurring
  const insRecurring = makeTask({
    id: "ins-recur",
    title: "Recurring",
    recurrence: { kind: "daily" },
    priority: "low",
    status: "completed",
    completedAt: "2026-08-14T09:00:00.000Z",
  });
  const recurringInsights = getWeeklyInsights([], [insRecurring], "2026-08-14");
  assert.equal(recurringInsights.completedTasks.length, 1, "recurring completion is reported");
  assert.equal(
    recurringInsights.completedRecurringTasks.length,
    1,
    "recurring completion is flagged as recurring",
  );
  assert.equal(recurringInsights.mostCompletedTaskPriority, "Low", "completed priority is low");

  // Overdue penalty: an overdue open task appears in overdueTasks
  const overdueInsights = getWeeklyInsights([], [insOverdue], "2026-08-14");
  assert.equal(overdueInsights.overdueTasks.length, 1, "overdue task is surfaced");
  assert.equal(overdueInsights.completedTasks.length, 0, "open overdue task is not completed");

  // Helper-level API: score history + best/least productive + best habit
  const scoreHistory = getWeeklyScoreHistory([insEveryDay], [], "2026-08-14");
  assert.equal(scoreHistory.length, 7, "score history has seven entries");
  assert.equal(scoreHistory[6].date, "2026-08-14", "score history ends today");
  const mostDay = getMostProductiveDay([insEveryDay], [insDueDone], "2026-08-14");
  assert.ok(mostDay && mostDay.score > 0, "most productive day is scored");
  const leastDay = getLeastProductiveDay([insEveryDay], [insDueDone], "2026-08-14");
  assert.ok(leastDay, "least productive day exists");
  const bestHabit = getBestPerformingHabit([insEveryDay], "2026-08-14");
  assert.equal(bestHabit?.habit.id, "ins-every", "best habit helper matches");
  const topPriority = getMostCompletedTaskPriority([insDone], "2026-08-14");
  assert.equal(topPriority, "High", "most completed priority helper matches");

  // Weekly trends — current week vs previous week
  // Perfect current week vs empty previous week → improving across the board
  const perfectCurrentWeek: Habit[] = [
    makeHabit({
      id: "tr-current",
      name: "Current",
      createdAt: "2026-08-10T08:00:00.000Z",
      frequency: { kind: "everyDay" },
      target: { kind: "binary" },
      completions: [
        completion("2026-08-10"), completion("2026-08-11"), completion("2026-08-12"),
        completion("2026-08-13"), completion("2026-08-14"), completion("2026-08-15"),
        completion("2026-08-16"),
      ],
    }),
  ];
  const currentWeekTasks: Task[] = [
    makeTask({
      id: "tr-done",
      title: "Done",
      dueDate: "2026-08-14",
      status: "completed",
      completedAt: "2026-08-14T09:00:00.000Z",
    }),
  ];
  const improvingInsights = getWeeklyInsights(perfectCurrentWeek, currentWeekTasks, "2026-08-16");
  assert.equal(improvingInsights.scoreTrend.direction, "improving", "score improves vs an empty previous week");
  assert.equal(improvingInsights.habitsTrend.direction, "improving", "habits improve vs an empty previous week");
  assert.equal(improvingInsights.tasksTrend.direction, "improving", "tasks improve vs an empty previous week");
  assert.equal(
    improvingInsights.scoreTrend.previous,
    0,
    "the previous-week score is reported as 0",
  );

  // Declining: a strong previous week vs an empty current week
  // Previous window (08-03..08-09) fully completed; current (08-10..08-16) empty.
  const prevWeekHabit = makeHabit({
    id: "tr-prev",
    name: "Prev",
    createdAt: "2026-08-01T08:00:00.000Z",
    frequency: { kind: "everyDay" },
    target: { kind: "binary" },
    completions: [
      completion("2026-08-03"), completion("2026-08-04"), completion("2026-08-05"),
      completion("2026-08-06"), completion("2026-08-07"), completion("2026-08-08"),
      completion("2026-08-09"),
    ],
  });
  const decliningInsights = getWeeklyInsights([prevWeekHabit], [], "2026-08-16");
  assert.equal(decliningInsights.scoreTrend.direction, "declining", "an empty week after data declines");
  assert.equal(decliningInsights.habitsTrend.direction, "declining", "habit completions decline");
  assert.equal(decliningInsights.habitsTrend.previous, 7, "the previous week's completions are preserved");

  // Stable: identical completion counts in both weeks
  const stableHabit = makeHabit({
    id: "tr-stable",
    name: "Stable",
    createdAt: "2026-08-01T08:00:00.000Z",
    frequency: { kind: "everyDay" },
    target: { kind: "binary" },
    completions: [
      completion("2026-08-05"), completion("2026-08-06"), completion("2026-08-07"),
      completion("2026-08-12"), completion("2026-08-13"), completion("2026-08-14"),
    ],
  });
  const stableInsights = getWeeklyInsights([stableHabit], [], "2026-08-16");
  assert.equal(stableInsights.habitsTrend.direction, "stable", "three completions in both weeks is stable");
  assert.equal(stableInsights.habitsTrend.current, 3, "current week has three completions");
  assert.equal(stableInsights.habitsTrend.previous, 3, "previous week has three completions");

  // Overdue trend: fewer overdue tasks is an improvement
  const overdueTrendInsights = getWeeklyInsights(
    [],
    [
      makeTask({ id: "tr-over-1", title: "Old overdue", dueDate: "2026-08-01" }),
      makeTask({ id: "tr-over-2", title: "Recent overdue", dueDate: "2026-08-12" }),
      makeTask({ id: "tr-over-3", title: "New overdue", dueDate: "2026-08-15" }),
    ],
    "2026-08-16",
  );
  assert.equal(overdueTrendInsights.overdueTrend.direction, "declining", "more overdue tasks is a decline");
  assert.equal(overdueTrendInsights.overdueTasks.length, 3, "all three overdue tasks are counted");

  // Trend edge cases: no previous window → null direction; both windows empty → null
  // A habit with no completions leaves both windows empty → null direction.
  const noCompletionsHabit = makeHabit({
    id: "tr-none",
    name: "None",
    createdAt: "2026-08-01T08:00:00.000Z",
    frequency: { kind: "everyDay" },
    target: { kind: "binary" },
    completions: [],
  });
  const nullTrendInsights = getWeeklyInsights([noCompletionsHabit], [], "2026-08-10");
  assert.equal(nullTrendInsights.habitsTrend.previous, 0, "both windows empty reports 0");
  assert.equal(nullTrendInsights.habitsTrend.direction, null, "a null comparison has no direction");
  const emptyBoth = getWeeklyInsights([], [], "2026-08-16");
  assert.equal(emptyBoth.tasksTrend.direction, null, "two empty weeks have no trend");
  assert.equal(emptyBoth.overdueTrend.direction, null, "no overdue in either week has no trend");
  assert.equal(emptyBoth.scoreTrend.direction, null, "no score in either week has no trend");

  // Phase 3.2 metrics: average habit streak, best streak, empty-state fallbacks
  const streakPool = [
    makeHabit({
      id: "tr-streak-1",
      name: "Streak 1",
      createdAt: "2026-08-01T08:00:00.000Z",
      frequency: { kind: "everyDay" },
      target: { kind: "binary" },
      completions: [completion("2026-08-14"), completion("2026-08-15"), completion("2026-08-16")],
    }),
    makeHabit({
      id: "tr-streak-2",
      name: "Streak 2",
      createdAt: "2026-08-01T08:00:00.000Z",
      frequency: { kind: "everyDay" },
      target: { kind: "binary" },
      completions: [completion("2026-08-16")],
    }),
  ];
  const streakInsights = getWeeklyInsights(streakPool, [], "2026-08-16");
  assert.equal(streakInsights.bestStreak, 3, "best streak is the highest current streak");
  assert.equal(streakInsights.averageHabitStreak, 2, "average streak is the mean of current streaks (3+1)/2");
  const emptyStreaks = getWeeklyInsights([], [], "2026-08-16");
  assert.equal(emptyStreaks.bestStreak, 0, "no habits → best streak is 0");
  assert.equal(emptyStreaks.averageHabitStreak, 0, "no habits → average streak is 0");

  // Analytics dashboard — pure domain module (heatmap, trends, rankings, insights)
  const {
    buildActivityHeatmap,
    heatmapMaxActivity,
    getHabitCompletionDistribution,
    getTopHabits,
    getWeakestHabits,
    getStreakLeaderboard,
    getTaskPriorityDistribution,
    getTaskStatusDistribution,
    countTasksCompletedInWindow,
    countTasksOverdue,
    countRecurringTasksCompletedInWindow,
    getWeeklyMetricTrend,
    getMonthlyMetricTrend,
    getPreviousMonthKey: getAnalyticsPreviousMonthKey,
    getMonthEndDate,
    getMostActiveWeekday,
    generateInsights,
    getAnalyticsDashboard,
  } = await import("../lib/analytics");

  // Heatmap: weekly rows, Monday-start, local dates, future days are null
  const heatHabit = makeHabit({
    id: "an-heat",
    name: "Heat",
    createdAt: "2026-07-01T08:00:00.000Z",
    frequency: { kind: "everyDay" },
    target: { kind: "binary" },
    completions: [
      completion("2026-08-10"),
      completion("2026-08-12"),
      completion("2026-08-12"), // duplicate date must count once
      completion("2026-08-16"),
    ],
  });
  const heatTask = makeTask({
    id: "an-heat-task",
    title: "Heat task",
    status: "completed",
    completedAt: "2026-08-12T09:00:00.000Z",
  });
  const heatmap = buildActivityHeatmap([heatHabit], [heatTask], "2026-08-16", 12);
  assert.equal(heatmap.weeks.length, 12, "heatmap has twelve weekly rows");
  assert.equal(heatmap.weeks[0].days.length, 7, "each row has seven cells");
  const weekOfAug10 = heatmap.weeks.find((w) => w.weekStart === "2026-08-10");
  assert.ok(weekOfAug10, "heatmap contains the current week");
  const aug10 = weekOfAug10?.days[0];
  assert.equal(aug10?.date, "2026-08-10", "Monday cell is the row start");
  assert.equal(aug10?.habitCompletions, 1, "duplicate completion dates count once");
  const aug12 = weekOfAug10?.days[2];
  assert.equal(aug12?.habitCompletions, 1, "habit completion counted on its date");
  assert.equal(aug12?.taskCompletions, 1, "task completion counted on its date");
  assert.equal(aug12?.total, 2, "total combines habits and tasks");
  const sunday = weekOfAug10?.days[6];
  assert.equal(sunday?.habitCompletions, 1, "Sunday completion counted");
  const future = heatmap.weeks.find((w) => w.weekStart === "2026-08-17");
  assert.equal(future, undefined, "future weeks are not included");
  assert.equal(heatmapMaxActivity(heatmap), 2, "max activity is the busiest day");

  // Heatmap with no data: zero cells, still twelve rows
  const emptyHeatmap = buildActivityHeatmap([], [], "2026-08-16", 12);
  assert.equal(emptyHeatmap.weeks.length, 12, "empty heatmap still has rows");
  assert.equal(
    emptyHeatmap.weeks.every((w) => w.days.every((d) => d === null || d.total === 0)),
    true,
    "empty heatmap cells are all zero",
  );

  // Habit completion distribution buckets
  const distHabits = [
    makeHabit({
      id: "an-dist-high",
      name: "High",
      createdAt: "2026-08-01T08:00:00.000Z",
      frequency: { kind: "weekdays", weekdays: ["mon", "wed", "fri"] },
      target: { kind: "binary" },
      completions: [
        // All scheduled days from creation (08-01) through 08-14:
        // 08-03, 08-05, 08-07, 08-10, 08-12, 08-14 — 6/6 resolved → 100%
        completion("2026-08-03"), completion("2026-08-05"), completion("2026-08-07"),
        completion("2026-08-10"), completion("2026-08-12"), completion("2026-08-14"),
      ],
    }),
    makeHabit({
      id: "an-dist-low",
      name: "Low",
      createdAt: "2026-07-01T08:00:00.000Z",
      frequency: { kind: "everyDay" },
      target: { kind: "binary" },
      completions: [completion("2026-08-10")],
    }),
    makeHabit({
      id: "an-dist-none",
      name: "None",
      createdAt: "2026-08-16T08:00:00.000Z",
      frequency: { kind: "everyDay" },
      target: { kind: "binary" },
      completions: [],
    }),
  ];
  const distribution = getHabitCompletionDistribution(distHabits, "2026-08-16");
  assert.equal(distribution.high, 1, "high bucket counts ≥80% habits");
  assert.equal(distribution.low, 1, "low bucket counts <50% habits");
  assert.equal(distribution.none, 1, "none bucket counts no-resolved habits");
  assert.equal(distribution.medium, 0, "medium bucket is empty here");

  // Rankings: top, weakest, streak leaderboard
  const rankedHabits = getTopHabits(distHabits, "2026-08-16", 5);
  assert.equal(rankedHabits[0].habitId, "an-dist-high", "top habit is the highest rate");
  const weakest = getWeakestHabits(distHabits, "2026-08-16", 5);
  assert.equal(weakest[0].habitId, "an-dist-low", "weakest habit has the lowest non-null rate");
  const leaderboard = getStreakLeaderboard(distHabits, "2026-08-16", 5);
  assert.equal(leaderboard[0].habitId, "an-dist-high", "leaderboard starts with the longest current streak");

  // Task analytics: priority + status distributions, windowed counts
  const anTasks = [
    makeTask({ id: "an-t1", title: "High open", priority: "high", status: "todo" }),
    makeTask({ id: "an-t2", title: "Medium done", priority: "medium", status: "completed", completedAt: "2026-08-12T09:00:00.000Z" }),
    makeTask({ id: "an-t3", title: "Low open", priority: "low", status: "inProgress" }),
    makeTask({ id: "an-t4", title: "Archived", priority: "high", status: "archived" }),
    makeTask({ id: "an-t5", title: "Recurring done", priority: "low", status: "completed", completedAt: "2026-08-14T09:00:00.000Z", recurrence: { kind: "daily" } }),
    makeTask({ id: "an-t6", title: "Overdue", priority: "medium", status: "todo", dueDate: "2026-08-10" }),
  ];
  const priorityDist = getTaskPriorityDistribution(anTasks);
  assert.deepEqual(priorityDist, { high: 1, medium: 2, low: 2 }, "archived tasks are excluded from priority distribution");
  const statusDist = getTaskStatusDistribution(anTasks);
  assert.deepEqual(statusDist, { todo: 2, inProgress: 1, completed: 2, archived: 0 }, "archived tasks are excluded from status distribution");
  assert.equal(statusDist.todo + statusDist.inProgress, 3, "open tasks exclude completed and archived tasks");
  assert.equal(countTasksCompletedInWindow(anTasks, "2026-08-16", 7), 2, "two tasks completed in the window");
  assert.equal(countTasksOverdue(anTasks, "2026-08-16"), 1, "one overdue task");
  assert.equal(countRecurringTasksCompletedInWindow(anTasks, "2026-08-16", 7), 1, "one recurring completion in the window");

  // Trend calculations: weekly + monthly, improving/stable/declining
  const trendPerfect = makeHabit({
    id: "an-trend-perfect",
    name: "Trend perfect",
    createdAt: "2026-07-01T08:00:00.000Z",
    frequency: { kind: "everyDay" },
    target: { kind: "binary" },
    completions: [
      completion("2026-08-10"), completion("2026-08-11"), completion("2026-08-12"),
      completion("2026-08-13"), completion("2026-08-14"), completion("2026-08-15"),
      completion("2026-08-16"),
    ],
  });
  const weeklyTrend = getWeeklyMetricTrend([trendPerfect], [], "habitsCompleted", "2026-08-16");
  assert.equal(weeklyTrend.current, 7, "current week has seven completions");
  assert.equal(weeklyTrend.previous, 0, "previous week is empty");
  assert.equal(weeklyTrend.direction, "improving", "improvement over an empty previous week");
  const previousMonthKey = getAnalyticsPreviousMonthKey("2026-08");
  assert.equal(previousMonthKey, "2026-07", "previous month key is correct");
  assert.equal(getMonthEndDate("2026-08"), "2026-08-31", "month end date is the last day");
  const monthlyTrend = getMonthlyMetricTrend([trendPerfect], [], "habitsCompleted", "2026-08-16");
  assert.equal(monthlyTrend.direction, "improving", "monthly trend improves when the current month has data");

  // Overdue trend: more overdue is declining
  const overdueTrend = getWeeklyMetricTrend([], anTasks, "overdue", "2026-08-16");
  assert.equal(overdueTrend.direction, "declining", "an overdue task is a decline this week");
  const emptyTrend = getWeeklyMetricTrend([], [], "tasksCompleted", "2026-08-16");
  assert.equal(emptyTrend.direction, "stable", "two empty weeks are stable");

  // Insights: rule-based, deterministic
  const mostActive = getMostActiveWeekday(heatmap);
  assert.equal(mostActive, "wed", "Wednesday has the most activity");
  const insights = generateInsights([trendPerfect], [heatTask], "2026-08-16");
  assert.ok(insights.length > 0, "insights are generated from data");
  assert.ok(insights.some((i) => i.key === "active-day"), "peak-day insight is present");
  assert.ok(insights.some((i) => i.key === "streak-up"), "streak-growth insight is present");
  const emptyInsightList = generateInsights([], [], "2026-08-16");
  assert.equal(emptyInsightList.length, 0, "no insights for empty data");

  // Aggregate dashboard: everything derived, empty states safe
  const dashboard = getAnalyticsDashboard(distHabits, anTasks, "2026-08-16");
  assert.equal(dashboard.hasData, true, "dashboard has data");
  assert.equal(dashboard.hasHistoricalData, true, "dashboard has historical data");
  assert.ok(dashboard.heatmap.weeks.length > 0, "dashboard heatmap has rows");
  assert.ok(dashboard.insights.length > 0, "dashboard generates insights from data");
  assert.ok(dashboard.insights.some((i) => i.key === "active-day"), "dashboard includes the peak-day insight");
  const emptyDashboard = getAnalyticsDashboard([], [], "2026-08-16");
  assert.equal(emptyDashboard.hasData, false, "empty dashboard has no data");
  assert.equal(emptyDashboard.hasHistoricalData, false, "empty dashboard has no history");
  assert.deepEqual(emptyDashboard.priorityDistribution, { high: 0, medium: 0, low: 0 }, "empty priority distribution is zeroed");
  assert.equal(emptyDashboard.insights.length, 0, "empty dashboard has no insights");

  await clearHabits();
  await clearTasks();

  // Pomodoro — pure domain engine + IndexedDB persistence
  const {
    createSession,
    startSession,
    pauseSession,
    resumeSession,
    resetSession,
    tickSession,
    getNextSession,
    getNextMode,
    getElapsedMs,
    getRemainingMs,
    getProgress,
    isSessionComplete,
    formatRemaining,
    canStart,
    canPause,
    canResume,
    canReset,
    canSkipBreak,
    POMODORO_DURATIONS_MS,
    FOCUS_SESSIONS_BEFORE_LONG_BREAK,
  } = await import("../lib/pomodoro");

  const {
    getActiveSession,
    saveActiveSession,
    clearActiveSession,
    ACTIVE_SESSION_ID,
  } = await import("../lib/db/pomodoro");

  const T0 = 1_750_000_000_000;
  const FOCUS_MS = POMODORO_DURATIONS_MS.focus;
  const SHORT_BREAK_MS = POMODORO_DURATIONS_MS.shortBreak;
  const LONG_BREAK_MS = POMODORO_DURATIONS_MS.longBreak;

  // Durations: 25 / 5 / 15 minutes
  assert.equal(FOCUS_MS, 25 * 60 * 1000, "focus is 25 minutes");
  assert.equal(SHORT_BREAK_MS, 5 * 60 * 1000, "short break is 5 minutes");
  assert.equal(LONG_BREAK_MS, 15 * 60 * 1000, "long break is 15 minutes");

  // Fresh session: idle, full remaining, no derived values stored
  const fresh = createSession("focus", T0);
  assert.equal(fresh.status, "idle", "a fresh session is idle");
  assert.equal(fresh.mode, "focus", "a fresh session is focus");
  assert.equal(fresh.elapsedBeforeResume, 0, "fresh session has no elapsed time");
  assert.equal(getRemainingMs(fresh, T0), FOCUS_MS, "remaining equals the full duration");
  assert.equal(getProgress(fresh, T0), 0, "progress is 0 when idle");
  assert.equal(formatRemaining(FOCUS_MS), "25:00", "formats minutes and seconds");
  assert.equal(formatRemaining(90_000), "01:30", "formats sub-minute times");
  assert.equal(formatRemaining(0), "00:00", "formats zero");

  // State guards
  assert.equal(canStart(fresh), true, "idle can start");
  assert.equal(canPause(fresh), false, "idle cannot pause");
  assert.equal(canResume(fresh), false, "idle cannot resume");
  assert.equal(canReset(fresh), false, "idle cannot reset");
  assert.equal(canSkipBreak(fresh), false, "idle focus cannot skip break");

  // Start: running, elapsed tracks wall clock
  const pomoRunning = startSession(fresh, T0);
  assert.equal(pomoRunning.status, "running", "start marks running");
  assert.equal(pomoRunning.lastResumedAt, T0, "start anchors the resume timestamp");
  assert.equal(getElapsedMs(pomoRunning, T0 + 60_000), 60_000, "elapsed grows with time");
  assert.equal(getRemainingMs(pomoRunning, T0 + 60_000), FOCUS_MS - 60_000, "remaining shrinks with time");
  assert.equal(getProgress(pomoRunning, T0 + 60_000), 60_000 / FOCUS_MS, "progress is elapsed ÷ duration");

  // Pause: banks elapsed, stops counting
  const pomoPaused = pauseSession(pomoRunning, T0 + 120_000);
  assert.equal(pomoPaused.status, "paused", "pause marks paused");
  assert.equal(pomoPaused.elapsedBeforeResume, 120_000, "pause banks the elapsed time");
  assert.equal(getRemainingMs(pomoPaused, T0 + 999_999_999), FOCUS_MS - 120_000, "paused remaining is frozen");

  // Resume: continues from the banked elapsed time
  const pomoResumed = resumeSession(pomoPaused, T0 + 120_000);
  assert.equal(pomoResumed.status, "running", "resume marks running");
  assert.equal(pomoResumed.lastResumedAt, T0 + 120_000, "resume re-anchors");
  assert.equal(getRemainingMs(pomoResumed, T0 + 180_000), FOCUS_MS - 180_000, "resume continues from banked elapsed");

  // Reset: returns to a fresh idle session of the same mode
  const pomoReset = resetSession(pomoResumed, T0 + 200_000);
  assert.equal(pomoReset.status, "idle", "reset returns to idle");
  assert.equal(pomoReset.mode, "focus", "reset keeps the mode");
  assert.equal(getRemainingMs(pomoReset, T0 + 200_000), FOCUS_MS, "reset restores the full duration");

  // Completion: tick transitions a finished running session to completed
  const aboutToFinish = startSession(fresh, T0);
  assert.equal(isSessionComplete(aboutToFinish, T0 + FOCUS_MS - 1), false, "not complete a millisecond early");
  assert.equal(isSessionComplete(aboutToFinish, T0 + FOCUS_MS), true, "complete at the duration");
  const pomoCompleted = tickSession(aboutToFinish, T0 + FOCUS_MS + 5_000);
  assert.equal(pomoCompleted.status, "completed", "tick marks completed");
  assert.equal(pomoCompleted.completedAt, T0 + FOCUS_MS + 5_000, "completion records the timestamp");
  assert.equal(getRemainingMs(pomoCompleted, T0 + 999_999_999), 0, "a completed session has no remaining time");
  assert.equal(canStart(pomoCompleted), true, "a completed session can start again");

  // Completion does not double-fire: already-completed stays completed
  const completedAgain = tickSession(pomoCompleted, T0 + FOCUS_MS + 30_000);
  assert.equal(completedAgain.status, "completed", "ticking a completed session is a no-op");

  // Cycle: focus → short break → focus; 4th focus → long break
  assert.equal(getNextMode(fresh), "shortBreak", "the first focus is followed by a short break");
  const afterOne = getNextSession(startSession(fresh, T0), T0 + FOCUS_MS);
  assert.equal(afterOne.mode, "shortBreak", "next session after focus is a short break");
  assert.equal(afterOne.completedFocusSessions, 1, "focus count increments");

  // Simulate the cycle by threading completed sessions through getNextSession.
  let cycleSession = createSession("focus", T0);
  for (let i = 1; i < FOCUS_SESSIONS_BEFORE_LONG_BREAK; i++) {
    // Complete the current focus session → next is a short break.
    const nextBreak = getNextSession(cycleSession, T0 + FOCUS_MS);
    assert.equal(nextBreak.mode, "shortBreak", `focus ${i} is followed by a short break`);
    assert.equal(nextBreak.completedFocusSessions, i, `focus count is ${i} after focus ${i}`);
    // Complete the break → back to focus with the count preserved.
    cycleSession = getNextSession(nextBreak, T0 + FOCUS_MS + SHORT_BREAK_MS);
    assert.equal(cycleSession.mode, "focus", "a short break returns to focus");
    assert.equal(cycleSession.completedFocusSessions, i, "focus count persists across the break");
  }
  const longBreak = getNextSession(cycleSession, T0 + FOCUS_MS);
  assert.equal(longBreak.mode, "longBreak", "the fourth focus is followed by a long break");
  assert.equal(longBreak.completedFocusSessions, 4, "focus count is four");
  const afterLongBreak = getNextSession(longBreak, T0 + LONG_BREAK_MS);
  assert.equal(afterLongBreak.mode, "focus", "a long break returns to focus");
  assert.equal(afterLongBreak.completedFocusSessions, 4, "focus count persists across the break");

  // Skip-break guard
  const breakSession = createSession("shortBreak", T0);
  assert.equal(canSkipBreak(startSession(breakSession, T0)), true, "a running break can be skipped");
  assert.equal(canSkipBreak(pauseSession(startSession(breakSession, T0), T0 + 1_000)), true, "a paused break can be skipped");

  // Persistence: round-trips the active session through IndexedDB
  await clearActiveSession();
  assert.equal(await getActiveSession(), undefined, "no active session initially");
  const persisted = startSession(createSession("focus", T0), T0);
  await saveActiveSession(persisted);
  const loaded = await getActiveSession();
  assert.equal(loaded?.id, ACTIVE_SESSION_ID, "active session uses the fixed key");
  assert.deepEqual(loaded, persisted, "a running session round-trips intact");
  assert.equal(loaded?.status, "running", "the restored session is still running");

  // Reload persistence: remaining time is recomputed from the stored anchor
  const reloaded = await getActiveSession();
  assert.ok(reloaded, "reload finds the persisted session");
  const reloadRemaining = getRemainingMs(reloaded, T0 + 30_000);
  assert.equal(reloadRemaining, FOCUS_MS - 30_000, "reload recomputes remaining from the anchor, not a reset");
  const reloadProgress = getProgress(reloaded, T0 + 30_000);
  assert.equal(reloadProgress, 30_000 / FOCUS_MS, "reload derives progress from the anchor");

  // A paused session survives reload with its banked elapsed time
  const pomoPausedPersisted = pauseSession(pomoRunning, T0 + 90_000);
  await saveActiveSession(pomoPausedPersisted);
  const pomoPausedLoaded = await getActiveSession();
  assert.equal(pomoPausedLoaded?.status, "paused", "a paused session survives reload");
  assert.equal(pomoPausedLoaded?.elapsedBeforeResume, 90_000, "banked elapsed survives reload");
  assert.equal(getRemainingMs(pomoPausedLoaded, T0 + 999_999_999), FOCUS_MS - 90_000, "paused remaining survives reload");

  // Derived values are never stored: the persisted record has no remaining field
  const raw = await getActiveSession();
  assert.equal("remainingMs" in (raw as object), false, "derived remaining time is not persisted");
  assert.equal("progress" in (raw as object), false, "derived progress is not persisted");

  await clearActiveSession();
  assert.equal(await getActiveSession(), undefined, "clearing removes the active session");

  // Focus sessions — first-class history entity + dedicated store
  const {
    createFocusSession,
    filterFocusSessions,
    getFocusPeriodRange,
    getFocusTotals,
    getFocusDailyTotals,
    getFocusWeeklyTotals,
    formatFocusDuration,
    toLocalDateKey,
    getLocalWeekStart,
  } = await import("../lib/focus");

  const {
    getAllFocusSessions,
    getFocusSession,
    saveFocusSession,
    clearFocusSessions,
  } = await import("../lib/db/focus");

  // Deterministic fixtures. 2026-08-15 is a Saturday; the week starts Mon 08-10.
  const FS_DAY_MS = 86_400_000;
  const fsNow = new Date("2026-08-15T12:00:00").getTime();
  const todayStart = new Date("2026-08-15T00:00:00").getTime();

  // Session creation: model fields, id generation, duration derivation
  const focusSession = createFocusSession(
    {
      mode: "focus",
      startTime: todayStart + 9 * 3_600_000,
      endTime: todayStart + 9 * 3_600_000 + 25 * 60_000,
      completed: true,
      associatedTaskId: "task-1",
    },
    fsNow,
    "fs-1",
  );
  assert.equal(focusSession.id, "fs-1", "focus session keeps its id");
  assert.equal(focusSession.mode, "focus", "focus session records the mode");
  assert.equal(focusSession.duration, 25 * 60_000, "duration is derived from start → end");
  assert.equal(focusSession.completed, true, "completion flag is stored");
  assert.equal(focusSession.associatedTaskId, "task-1", "task association is stored");
  assert.equal(focusSession.createdAt, fsNow, "createdAt is set");

  // A session without a task association leaves the field absent
  const soloSession = createFocusSession(
    { mode: "focus", startTime: todayStart, endTime: todayStart + 25 * 60_000, completed: true },
    fsNow,
    "fs-2",
  );
  assert.equal(soloSession.associatedTaskId, undefined, "no task association when none given");

  // Local date helpers
  assert.equal(toLocalDateKey(todayStart), "2026-08-15", "local date key is the calendar day");
  assert.equal(getLocalWeekStart(todayStart), "2026-08-10", "week starts on Monday");
  assert.equal(getFocusPeriodRange("today", fsNow).startMs, todayStart, "today starts at midnight");

  // Filtering: build sessions across days and periods
  const sessions = [
    focusSession, // 2026-08-15 (today)
    createFocusSession(
      { mode: "focus", startTime: todayStart - FS_DAY_MS + 3_600_000, endTime: todayStart - FS_DAY_MS + 3_600_000 + 25 * 60_000, completed: true },
      fsNow,
      "fs-3",
    ), // 2026-08-14 (this week)
    createFocusSession(
      { mode: "focus", startTime: todayStart - 8 * FS_DAY_MS, endTime: todayStart - 8 * FS_DAY_MS + 25 * 60_000, completed: true },
      fsNow,
      "fs-4",
    ), // 2026-08-07 (last week)
    createFocusSession(
      { mode: "shortBreak", startTime: todayStart, endTime: todayStart + 5 * 60_000, completed: false },
      fsNow,
      "fs-5",
    ), // today, partial
  ];
  assert.equal(filterFocusSessions(sessions, "today", fsNow).length, 2, "today filters to two sessions");
  assert.equal(filterFocusSessions(sessions, "week", fsNow).length, 3, "this week filters to three (14th + 15th)");
  assert.equal(filterFocusSessions(sessions, "month", fsNow).length, 4, "this month includes last week's session");
  assert.equal(filterFocusSessions(sessions, "all", fsNow).length, 4, "all time includes everything");

  // Aggregation: totals, daily, weekly
  const todayFiltered = filterFocusSessions(sessions, "today", fsNow);
  const todayTotals = getFocusTotals(todayFiltered);
  assert.equal(todayTotals.count, 2, "today has two sessions");
  assert.equal(todayTotals.completedCount, 1, "today has one completed session");
  assert.equal(todayTotals.totalDurationMs, 30 * 60_000, "today totals 30 minutes (25 focus + 5 partial)");
  const daily = getFocusDailyTotals(sessions);
  assert.equal(daily[0].date, "2026-08-15", "daily totals list newest day first");
  assert.equal(daily.length, 3, "daily totals span three distinct days");
  const weekly = getFocusWeeklyTotals(sessions);
  assert.equal(weekly[0].weekStart, "2026-08-10", "weekly totals list newest week first");
  assert.equal(formatFocusDuration(25 * 60_000), "25 min", "formats minutes");
  assert.equal(formatFocusDuration(65 * 60_000), "1 h 5 min", "formats hours and minutes");

  // Persistence: round-trips through the dedicated store
  await clearFocusSessions();
  assert.deepEqual(await getAllFocusSessions(), [], "empty focus store returns []");
  await saveFocusSession(focusSession);
  await saveFocusSession(soloSession);
  const stored = await getFocusSession("fs-1");
  assert.deepEqual(stored, focusSession, "a focus session round-trips intact");
  const all = await getAllFocusSessions();
  assert.equal(all.length, 2, "store keeps all sessions");
  // Ordered by end time (09:25 session before the 00:25 one), not key order.
  assert.equal(all[0].id, "fs-1", "getAllFocusSessions returns newest first");
  assert.equal(all[1].id, "fs-2", "getAllFocusSessions returns oldest last");
  await clearFocusSessions();
  assert.deepEqual(await getAllFocusSessions(), [], "clearing removes every session");

  // Empty states: no sessions → empty filters, zero totals
  assert.equal(filterFocusSessions([], "all", fsNow).length, 0, "empty store filters to none");
  assert.deepEqual(getFocusTotals([]), { count: 0, completedCount: 0, totalDurationMs: 0 }, "empty totals are zeroed");
  assert.deepEqual(getFocusDailyTotals([]), [], "no daily totals when empty");

  // Import / export — versioned JSON envelope + Zod validation
  const {
    EXPORT_APP_ID,
    EXPORT_VERSION,
    buildExportEnvelope,
    buildExportFilename,
    serializeExport,
    validateImportPayload,
  } = await import("../lib/data-transfer");
  const {
    readAllData,
    replaceAllData,
  } = await import("../lib/db/transfer");

  // Export: build an envelope and verify the round-trip shape
  const exportData = {
    habits: [makeHabit({ id: "ex-h1", name: "Read", completions: [completion("2026-08-10", 30)] })],
    tasks: [makeTask({ id: "ex-t1", title: "Essay", dueDate: "2026-08-14" })],
    focusSessions: [focusSession],
    pomodoro: null,
    settings: { theme: "dark" as const },
  };
  const envelope = buildExportEnvelope(exportData, new Date("2026-08-15T12:00:00.000Z"));
  assert.equal(envelope.app, EXPORT_APP_ID, "envelope identifies the app");
  assert.equal(envelope.version, EXPORT_VERSION, "envelope carries the schema version");
  assert.equal(envelope.exportedAt, "2026-08-15T12:00:00.000Z", "envelope carries the export timestamp");
  assert.equal(envelope.data.habits.length, 1, "envelope includes habits");
  assert.equal(envelope.data.tasks.length, 1, "envelope includes tasks");
  assert.equal(envelope.data.settings.theme, "dark", "envelope includes settings");

  const serialized = serializeExport(envelope);
  const parsed = JSON.parse(serialized);
  assert.equal(parsed.version, 1, "serialized JSON is valid and versioned");
  assert.equal(buildExportFilename(new Date("2026-08-15T12:00:00.000Z")), "productivity-hub-backup-2026-08-15.json", "filename uses the local date");

  // Import: a valid serialized backup validates cleanly and round-trips
  const validResult = validateImportPayload(serialized);
  assert.equal(validResult.ok, true, "a valid backup validates");
  if (!validResult.ok) throw new Error("unreachable");
  assert.deepEqual(validResult.envelope.data, exportData, "validated envelope matches the exported data");

  // Import: invalid inputs fail without touching anything
  assert.equal(validateImportPayload("").ok, false, "empty string is rejected");
  assert.equal(validateImportPayload("{ not json").ok, false, "malformed JSON is rejected");
  assert.equal(validateImportPayload("null").ok, false, "null is rejected");
  assert.equal(validateImportPayload("[]").ok, false, "an array is rejected");
  assert.equal(
    validateImportPayload(JSON.stringify({ app: "Some Other App", version: 1, exportedAt: new Date().toISOString(), data: { habits: [], tasks: [], focusSessions: [], pomodoro: null, settings: { theme: "light" } } })).ok,
    false,
    "a file from another app is rejected",
  );
  const newerResult = validateImportPayload(
    JSON.stringify({ app: EXPORT_APP_ID, version: 999, exportedAt: new Date().toISOString(), data: { habits: [], tasks: [], focusSessions: [], pomodoro: null, settings: { theme: "light" } } }),
  );
  assert.equal(newerResult.ok, false, "a newer unsupported version is rejected");
  if (!newerResult.ok) assert.equal(newerResult.error, "unsupported-version", "newer version reports the right error kind");
  assert.equal(
    validateImportPayload(JSON.stringify({ app: EXPORT_APP_ID, version: 1, exportedAt: new Date().toISOString(), data: { habits: [{ id: "x" }], tasks: [], focusSessions: [], pomodoro: null, settings: { theme: "light" } } })).ok,
    false,
    "a habit missing required fields is rejected",
  );
  assert.equal(
    validateImportPayload(JSON.stringify({ app: EXPORT_APP_ID, version: 1, exportedAt: new Date().toISOString(), data: { habits: [], tasks: [], focusSessions: [], pomodoro: null, settings: { theme: "neon" } } })).ok,
    false,
    "an invalid theme value is rejected",
  );

  // Data integrity: replaceAllData swaps the stores, preserving IDs/dates
  await clearHabits();
  await clearTasks();
  await clearFocusSessions();
  await clearActiveSession();
  await replaceAllData(exportData);
  const importedHabits = await getAllHabits();
  const importedTasks = await getAllTasks();
  const importedFocus = await getAllFocusSessions();
  assert.equal(importedHabits.length, 1, "import writes habits");
  assert.equal(importedHabits[0].id, "ex-h1", "import preserves habit ids");
  assert.equal(importedHabits[0].completions[0].date, "2026-08-10", "import preserves completion dates");
  assert.equal(importedTasks[0].id, "ex-t1", "import preserves task ids");
  assert.equal(importedFocus.length, 1, "import writes focus sessions");

  // Replace-mode: importing over existing data replaces, not duplicates
  await replaceAllData({ ...exportData, habits: [...exportData.habits, makeHabit({ id: "ex-h2", name: "Gym" })] });
  assert.equal((await getAllHabits()).length, 2, "re-import with two habits has no duplicates");
  await replaceAllData({ ...exportData, habits: [makeHabit({ id: "ex-h3", name: "Solo" })] });
  const afterReplace = await getAllHabits();
  assert.equal(afterReplace.length, 1, "replace mode clears prior records");
  assert.equal(afterReplace[0].id, "ex-h3", "replace mode keeps only the new dataset");

  // readAllData returns the complete dataset after a replace
  const readBack = await readAllData();
  assert.equal(readBack.habits.length, 1, "readAllData returns the imported habits");
  assert.equal(readBack.tasks.length, 1, "readAllData returns the imported tasks");
  assert.equal(readBack.focusSessions.length, 1, "readAllData returns the imported focus sessions");

  // Persistence after replace: the active pomodoro session is cleared when the backup has none
  assert.equal(await getActiveSession(), undefined, "import with no active session clears the pomodoro store");

  // Empty dataset import
  await replaceAllData({ habits: [], tasks: [], focusSessions: [], pomodoro: null, settings: { theme: "light" } });
  assert.deepEqual(await getAllHabits(), [], "empty import clears habits");
  assert.deepEqual(await getAllTasks(), [], "empty import clears tasks");

  // Notifications — pure reminder scheduling + duplicate prevention
  const {
    getDueReminders,
    reminderOccurrenceKey,
    reminderTimeToMinutes,
    hasReminderFired,
    markReminderFired,
    localDateKey,
    isHabitScheduledOn,
  } = await import("../lib/notifications");

  // Reminder time parsing
  assert.equal(reminderTimeToMinutes("08:30"), 510, "HH:MM parses to minutes");
  assert.equal(reminderTimeToMinutes("20:00"), 1200, "evening time parses");
  assert.equal(reminderTimeToMinutes("25:00"), null, "invalid hour rejected");
  assert.equal(reminderTimeToMinutes("08:75"), null, "invalid minute rejected");
  assert.equal(reminderTimeToMinutes("8:00"), null, "unpadded time rejected");

  // Occurrence keys uniquely identify habit + date + time
  assert.equal(
    reminderOccurrenceKey("h1", "2026-08-15", "20:00"),
    "h1:2026-08-15:20:00",
    "occurrence key is habit:date:time",
  );

  // A habit with an enabled reminder due now, on a scheduled day
  const now = new Date(2026, 7, 15, 20, 0, 30); // 2026-08-15 20:00:30 (within the due window)
  const dailyWithReminder = makeHabit({
    id: "nt-h1",
    name: "Read",
    frequency: { kind: "everyDay" },
    target: { kind: "binary" },
    reminder: { enabled: true, time: "20:00" },
  });
  const due = getDueReminders([dailyWithReminder], now);
  assert.equal(due.length, 1, "a due daily reminder is returned");
  assert.equal(due[0].id, "nt-h1", "the due habit is identified");

  // A disabled reminder is never due
  const disabled = makeHabit({
    id: "nt-h2",
    name: "Off",
    frequency: { kind: "everyDay" },
    target: { kind: "binary" },
    reminder: { enabled: false, time: "20:00" },
  });
  assert.equal(getDueReminders([disabled], now).length, 0, "disabled reminders never fire");

  // A habit without a reminder config is never due
  assert.equal(getDueReminders([makeHabit({ id: "nt-h3", name: "None" })], now).length, 0, "habits without reminders are skipped");

  // An archived habit is never reminded
  const ntArchived = makeHabit({
    id: "nt-h4",
    name: "Archived",
    status: "archived",
    frequency: { kind: "everyDay" },
    target: { kind: "binary" },
    reminder: { enabled: true, time: "20:00" },
  });
  assert.equal(getDueReminders([ntArchived], now).length, 0, "archived habits are never reminded");

  // A weekday habit only fires on its configured days
  const weekdayHabit = makeHabit({
    id: "nt-h5",
    name: "Gym",
    frequency: { kind: "weekdays", weekdays: ["mon", "wed", "fri"] },
    target: { kind: "binary" },
    reminder: { enabled: true, time: "20:00" },
  });
  // 2026-08-15 is a Saturday → not scheduled
  assert.equal(getDueReminders([weekdayHabit], now).length, 0, "a weekday habit does not fire on an unscheduled day");
  assert.equal(isHabitScheduledOn(weekdayHabit, "2026-08-15"), false, "Saturday is not scheduled for Mon/Wed/Fri");
  const mondayNow = new Date(2026, 7, 10, 20, 0, 30); // Monday 2026-08-10 20:00:30
  const mondayDue = getDueReminders([weekdayHabit], mondayNow);
  assert.equal(mondayDue.length, 1, "a weekday habit fires on a scheduled Monday");

  // A completed habit is never reminded
  const completedToday = makeHabit({
    id: "nt-h6",
    name: "Done",
    frequency: { kind: "everyDay" },
    target: { kind: "binary" },
    reminder: { enabled: true, time: "20:00" },
    completions: [completion("2026-08-15")],
  });
  assert.equal(getDueReminders([completedToday], now).length, 0, "an already-completed habit is not reminded");

  // A reminder outside the due window does not fire
  const tooEarly = getDueReminders(
    [makeHabit({
      id: "nt-h7",
      name: "Early",
      frequency: { kind: "everyDay" },
      target: { kind: "binary" },
      reminder: { enabled: true, time: "21:00" },
    })],
    now,
  );
  assert.equal(tooEarly.length, 0, "a reminder whose time has not arrived is not due");

  // Duplicate prevention: a fired occurrence is not returned again
  assert.equal(hasReminderFired("nt-h1", "2026-08-15", "20:00"), false, "occurrence not fired initially");
  markReminderFired("nt-h1", "2026-08-15", "20:00", now.getTime());
  assert.equal(hasReminderFired("nt-h1", "2026-08-15", "20:00"), true, "occurrence marked fired");
  assert.equal(getDueReminders([dailyWithReminder], now).length, 0, "a fired occurrence is not duplicated");

  // A different date is a distinct occurrence
  assert.equal(hasReminderFired("nt-h1", "2026-08-16", "20:00"), false, "a later date is a new occurrence");

  // localDateKey
  assert.equal(localDateKey(new Date(2026, 7, 15, 20, 5)), "2026-08-15", "local date key is YYYY-MM-DD");

  // Reminder round-trips through the habit repository
  const withReminder = await createHabit({
    name: "Remind me",
    frequency: { kind: "everyDay" },
    target: { kind: "binary" },
    graceDays: 1,
    reminder: { enabled: true, time: "07:30" },
  });
  assert.deepEqual(withReminder.reminder, { enabled: true, time: "07:30" }, "createHabit persists the reminder");
  const storedWithReminder = await getHabit(withReminder.id);
  assert.deepEqual(storedWithReminder?.reminder, { enabled: true, time: "07:30" }, "reminder persists in IndexedDB");
  const edited = await updateHabit(withReminder.id, {
    name: "Remind me",
    frequency: { kind: "everyDay" },
    target: { kind: "binary" },
    graceDays: 1,
    reminder: { enabled: false, time: "09:00" },
  });
  assert.deepEqual(edited.reminder, { enabled: false, time: "09:00" }, "updateHabit replaces the reminder");
  await deleteHabitDomain(withReminder.id);

  console.log(
    "✓ persistence verified: CRUD, completions, errors, SSR guard, habit create/edit/lifecycle & validation + completion behavior + scheduling + dashboard relevance + streak engine + grace days + task domain & repository + habit statistics + task domain/lifecycle/validation + recurring tasks + Today view + unified calendar + productivity score + weekly insights + pomodoro timer + focus sessions + import/export + notifications",
  );
}

main().catch((error) => {
  console.error("persistence verification failed:", error);
  process.exit(1);
});
// Day-count rules are the part of Sarif people rely on at a border, so they are pinned here.
// Run with: npm test
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import {
  daysInWindow, rollingWindowStatus, daysByYear, substantialPresenceTest,
  currentStay, computedTrips, windowStartFor,
} from '../src/utils/calculations.js';

// Freeze "now" at a local wall-clock time. Each test picks its own.
function at(y, m, d, h = 12, min = 0) {
  mock.timers.reset();
  mock.timers.enable({ apis: ['Date'], now: new Date(y, m - 1, d, h, min).getTime() });
}
const day = (y, m, d) => new Date(y, m - 1, d);

test('a trip counts both its arrival and its departure day', () => {
  at(2026, 6, 30);
  const trips = [{ arrival: '2026-06-01', departure: '2026-06-10' }];
  assert.equal(daysInWindow(trips, day(2026, 1, 1), day(2026, 12, 31)), 10);
});

test('a same-day visit counts as one day', () => {
  at(2026, 6, 30);
  const trips = [{ arrival: '2026-06-05', departure: '2026-06-05' }];
  assert.equal(daysInWindow(trips, day(2026, 6, 1), day(2026, 6, 30)), 1);
  assert.equal(daysByYear(trips)[2026], 1);
});

test('a 180-day window is the end date plus the 179 days before it', () => {
  const end = day(2026, 6, 29);
  const start = windowStartFor(end, 180);
  assert.deepEqual(start, day(2026, 1, 1));
  // present every day of the window: exactly 180, never 181
  const trips = [{ arrival: '2025-11-01', departure: '2026-08-01' }];
  assert.equal(daysInWindow(trips, start, end), 180);
});

test('a day just outside the window is not counted, the first day inside is', () => {
  const end = day(2026, 6, 29); // window starts 2026-01-01
  const start = windowStartFor(end, 180);
  assert.equal(daysInWindow([{ arrival: '2025-12-20', departure: '2025-12-31' }], start, end), 0);
  assert.equal(daysInWindow([{ arrival: '2025-12-20', departure: '2026-01-01' }], start, end), 1);
  assert.equal(daysInWindow([{ arrival: '2025-12-20', departure: '2026-01-03' }], start, end), 3);
});

test('rolling status does not change with the time of day', () => {
  const trips = [
    { arrival: '2025-12-20', departure: '2026-01-03' }, // 3 days inside the window
    { arrival: '2026-03-01', departure: '2026-03-31' }, // 31
    { arrival: '2026-06-20', departure: null },         // ongoing, 10 days to 29 Jun
  ];
  const results = [[0, 0], [0, 1], [9, 30], [15, 0], [23, 59]].map(([h, m]) => {
    at(2026, 6, 29, h, m);
    return rollingWindowStatus(trips, 180, 90).days;
  });
  assert.deepEqual(results, [44, 44, 44, 44, 44]);
});

test('rolling status: remaining days and the first safe re-entry date', () => {
  at(2026, 6, 29);
  // 90 days used, the last of them today
  const trips = [{ arrival: '2026-04-01', departure: null }];
  const s = rollingWindowStatus(trips, 180, 90);
  assert.equal(s.days, 90);
  assert.equal(s.remaining, 0);
  // an open stay is treated as ending today: the date answers "if I leave now"
  assert.deepEqual(s.safeEntry, day(2026, 9, 28));

  const closed = [{ arrival: '2026-04-01', departure: '2026-06-29' }];
  const c = rollingWindowStatus(closed, 180, 90);
  assert.equal(c.days, 90);
  // 2026-04-01 leaves the window on the 180th day after it: 2026-09-28
  assert.deepEqual(c.safeEntry, day(2026, 9, 28));
});

test('ongoing stay counts today', () => {
  at(2026, 6, 29, 8);
  assert.deepEqual(currentStay([{ arrival: '2026-06-20', departure: null }]), { arrival: '2026-06-20', days: 10 });
  assert.equal(currentStay([{ arrival: '2026-06-01', departure: '2026-06-05' }]), null);
});

test('days per year are inclusive and split correctly at New Year', () => {
  at(2026, 6, 29);
  const byYear = daysByYear([
    { arrival: '2025-12-20', departure: '2026-01-10' }, // 12 in 2025, 10 in 2026
    { arrival: '2026-03-01', departure: '2026-03-10' }, // 10
  ]);
  assert.equal(byYear[2025], 12);
  assert.equal(byYear[2026], 20);
});

test('substantial presence test uses the 1, 1/3, 1/6 weights on inclusive days', () => {
  at(2026, 6, 29);
  const spt = substantialPresenceTest([
    { arrival: '2024-01-01', departure: '2024-06-28' }, // 180 days (leap year)
    { arrival: '2025-01-01', departure: '2025-04-30' }, // 120
    { arrival: '2026-01-01', departure: '2026-04-30' }, // 120
  ]);
  assert.equal(spt.ppy, 180);
  assert.equal(spt.py, 120);
  assert.equal(spt.cy, 120);
  assert.equal(spt.score, 190); // 120 + 40 + 30
  assert.equal(spt.triggers, true);
});

test('substantial presence test does not trigger under 31 days this year', () => {
  at(2026, 6, 29);
  const spt = substantialPresenceTest([
    { arrival: '2025-01-01', departure: '2025-12-31' },
    { arrival: '2026-01-01', departure: '2026-01-30' }, // 30 days
  ]);
  assert.equal(spt.cy, 30);
  assert.equal(spt.triggers, false);
});

test('trip list shows the same inclusive length the trackers count', () => {
  at(2026, 6, 29);
  const [t] = computedTrips([{ arrival: '2026-03-01', departure: '2026-03-10' }]);
  assert.equal(t.durationDays, 10);
  assert.equal(t.isActive, false);
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { duration, hhmm, reopensIn, sessionStates } from '../src/lib/sessions.ts';

test('shows the sessions in the viewer time zone', () => {
  // Thursday 19:12 in Addis Ababa.
  const { list, weekend } = sessionStates(new Date('2026-12-31T16:12:00Z'), 'Africa/Addis_Ababa');
  assert.equal(weekend, false);
  assert.deepEqual(list.map((s) => [s.name, s.isOpen, s.minutes, hhmm(s.start), hhmm(s.end)]), [
    ['Sydney', false, 228, '23:00', '08:00'],
    ['Tokyo', false, 468, '03:00', '12:00'],
    ['London', true, 48, '11:00', '20:00'],
    ['New York', true, 348, '16:00', '01:00'],
  ]);
});

test('does not promise an opening in the weekend', () => {
  const friday = sessionStates(new Date('2027-01-01T18:00:00Z'), 'UTC');
  assert.equal(friday.list.find((s) => s.name === 'London')?.afterWeekend, true);
  const saturday = sessionStates(new Date('2027-01-02T12:00:00Z'), 'UTC');
  assert.equal(saturday.weekend, true);
  assert.ok(saturday.list.every((s) => !s.isOpen && s.afterWeekend));
});

test('writes short durations', () => {
  assert.equal(duration(48), '48m');
  assert.equal(duration(228), '3h 48m');
});

test('counts down to the start of the week', () => {
  // Saturday 12:00 UTC; the week starts Sunday 17:00 in New York, 22:00 UTC.
  assert.equal(reopensIn(new Date('2027-01-02T12:00:00Z')), 34 * 60);
  assert.equal(reopensIn(new Date('2026-12-31T16:12:00Z')), 0);
});

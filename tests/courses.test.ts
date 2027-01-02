import assert from 'node:assert/strict';
import { test } from 'node:test';
import { groupCourses, youtubeId } from '../src/lib/courses.ts';

test('YouTube links give their video id', () => {
  for (const link of [
    'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10s', 'https://youtu.be/dQw4w9WgXcQ?si=abc',
    'https://m.youtube.com/shorts/dQw4w9WgXcQ', 'https://youtube.com/live/dQw4w9WgXcQ',
  ]) assert.equal(youtubeId(link), 'dQw4w9WgXcQ', link);
  for (const link of ['https://example.com/watch?v=dQw4w9WgXcQ', 'https://youtube.com/@channel', 'https://youtu.be/short', 'not a link', null])
    assert.equal(youtubeId(link), null, String(link));
});

test('lessons are grouped by course and kept in order', () => {
  const lesson = (id: string, course: string | null, position: number) => ({ id, title: id, body: null, url: null, course, position, created_at: id });
  const groups = groupCourses([lesson('a', null, 0), lesson('b', 'Risk', 2), lesson('c', 'Basics', 1), lesson('d', 'Risk', 1)]);
  assert.deepEqual(groups.map((g) => [g.course, g.lessons.map((l) => l.id)]), [['Basics', ['c']], ['Risk', ['d', 'b']], ['', ['a']]]);
});

// Courses are shared links grouped by name. These helpers hold no state.
export type Lesson = { id: string; title: string; body: string | null; url: string | null; course?: string | null; position?: number; created_at: string };

/** The video id of a YouTube link, or null for any other link. */
export function youtubeId(link: string | null): string | null {
  let url: URL;
  try { url = new URL(link ?? ''); } catch { return null; }
  const host = url.hostname.replace(/^(www|m|music)\./, '');
  const path = url.pathname.split('/').filter(Boolean);
  const id = host === 'youtu.be' ? path[0]
    : host === 'youtube.com' || host === 'youtube-nocookie.com'
      ? (path[0] === 'watch' ? url.searchParams.get('v') : ['shorts', 'embed', 'live'].includes(path[0] ?? '') ? path[1] : null)
      : null;
  return id && /^[\w-]{11}$/.test(id) ? id : null;
}

/** Courses by name, lessons in their set order then oldest first. Links without a course come last, under ''. */
export function groupCourses(lessons: Lesson[]): { course: string; lessons: Lesson[] }[] {
  const groups = new Map<string, Lesson[]>();
  for (const lesson of lessons) {
    const name = lesson.course?.trim() ?? '';
    groups.set(name, [...(groups.get(name) ?? []), lesson]);
  }
  return [...groups]
    .sort(([a], [b]) => Number(!a) - Number(!b) || a.localeCompare(b))
    .map(([course, list]) => ({ course, lessons: list.sort((a, b) => (a.position ?? 0) - (b.position ?? 0) || a.created_at.localeCompare(b.created_at)) }));
}

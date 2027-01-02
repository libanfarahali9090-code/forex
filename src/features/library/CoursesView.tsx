import { ChevronDown, ExternalLink, FileText, GraduationCap, Play, Plus } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { primaryLink } from '../../components/research';
import { Card, Empty, ErrorNote, Spinner } from '../../components/ui';
import { groupCourses, youtubeId, type Lesson } from '../../lib/courses';
import { useAuth } from '../auth';
import { useLessons } from './lessons';

export const thumbnail = (id: string) => `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;

const cover = (lessons: Lesson[]) => lessons.map((l) => youtubeId(l.url)).find(Boolean);

export default function CoursesView() {
  const admin = useAuth().profile!.role === 'admin';
  const { data, error } = useLessons();
  const [playing, setPlaying] = useState('');
  if (!data) return error ? <ErrorNote>{error}</ErrorNote> : <Spinner />;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
      {admin && <Link to="/admin/content" className={`${primaryLink} gap-2 justify-self-start`}><Plus className="size-4" aria-hidden />Add lesson</Link>}
      {data.lessons.length === 0 ? <Card><Empty>No courses yet.</Empty></Card> : groupCourses(data.lessons).map((group, index) => (
        <details key={group.course} open={index === 0} className="group rounded-2xl border border-line bg-card shadow-card">
          <summary className="flex cursor-pointer list-none items-center gap-3 p-3 [&::-webkit-details-marker]:hidden">
            <span aria-hidden className="grid aspect-video w-24 shrink-0 place-items-center overflow-hidden rounded-lg bg-accent/15 text-accent">
              {cover(group.lessons) ? <img src={thumbnail(cover(group.lessons)!)} alt="" loading="lazy" className="size-full object-cover" /> : <GraduationCap className="size-6" />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold break-words">{group.course || 'Other links'}</span>
              <span className="text-xs text-muted">{group.lessons.length} {group.lessons.length === 1 ? 'lesson' : 'lessons'}</span>
            </span>
            <ChevronDown className="size-4 shrink-0 text-muted group-open:rotate-180" aria-hidden />
          </summary>
          <ul className="grid gap-3 border-t border-line p-3 sm:grid-cols-2 lg:grid-cols-3">
            {group.lessons.map((l, i) => {
              const video = youtubeId(l.url);
              const label = <><span className="text-muted tabular-nums">{group.course && `${i + 1}. `}</span>{l.title}</>;
              return (
                <li key={l.id} className="min-w-0 overflow-hidden rounded-xl border border-line">
                  {video && (playing === l.id ? (
                    <iframe title={l.title} src={`https://www.youtube-nocookie.com/embed/${video}?autoplay=1`} className="aspect-video w-full"
                      allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen />
                  ) : (
                    <button type="button" aria-label={`Play ${l.title}`} onClick={() => setPlaying(l.id)} className="relative block aspect-video w-full bg-bg-2">
                      <img src={thumbnail(video)} alt="" loading="lazy" className="size-full object-cover" />
                      <span aria-hidden className="absolute inset-0 m-auto grid size-12 place-items-center rounded-full bg-black/60 text-white"><Play className="size-5 fill-current" /></span>
                    </button>
                  ))}
                  <div className="p-3 text-sm break-words">
                    {l.url && !video ? (
                      <a href={l.url} target="_blank" rel="noopener noreferrer" className="flex items-start gap-2 font-medium text-accent">
                        <FileText className="mt-0.5 size-4 shrink-0" aria-hidden /><span className="min-w-0">{label}</span>
                        <ExternalLink className="mt-0.5 size-3 shrink-0" aria-hidden />
                      </a>
                    ) : <p className="font-medium">{label}</p>}
                    {l.body && <p className="mt-1 text-xs text-muted">{l.body}</p>}
                  </div>
                </li>
              );
            })}
          </ul>
        </details>
      ))}
    </div>
  );
}

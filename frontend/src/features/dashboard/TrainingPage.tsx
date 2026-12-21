import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../shared/api/apiClient';
import { useAuth } from '../auth';

export type Tier = 'TRAINEE' | 'PRO' | 'ELITE';

export interface Lesson {
  title: string;
  /** The group of modules this lesson belongs to, for example "Digital Marketing". Empty = General. */
  topic?: string;
  description: string;
  /** Only present when the lesson is unlocked for you. */
  url?: string;
  tier: Tier;
  unlocked?: boolean;
}

const GENERAL = 'General';

/** Lessons grouped by topic, in the order each topic first appears in the admin list. Each lesson keeps its module number inside its topic. */
function groupByTopic(lessons: Lesson[]) {
  const groups = new Map<string, Lesson[]>();
  for (const l of lessons) {
    const topic = (l.topic ?? '').trim() || GENERAL;
    groups.set(topic, [...(groups.get(topic) ?? []), l]);
  }
  return [...groups.entries()].map(([topic, rows]) => ({ topic, rows }));
}

/** YouTube links get their own cover image; anything else gets a plain play tile. */
function thumbnail(url?: string): string | null {
  if (!url) return null;
  const m = url.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/))([\w-]{11})/);
  return m ? `https://i.ytimg.com/vi/${m[1]}/hqdefault.jpg` : null;
}

function Card({ lesson, module }: { lesson: Lesson; module: number }) {
  const cover = thumbnail(lesson.url);
  const open = lesson.unlocked !== false;
  const body = (
    <>
      <div className={`lesson-cover${cover ? '' : ' plain'}`} style={cover ? { backgroundImage: `url(${cover})` } : undefined}>
        <span className="lesson-module">Module {module}</span>
        {open ? <span className="lesson-play">▶</span> : <span className="lesson-lock">🔒 Locked</span>}
      </div>
      <div className="lesson-body">
        <h3>{lesson.title}</h3>
        {lesson.description && <p className="muted lesson-desc">{lesson.description}</p>}
        <span className="lesson-cta">{open ? 'Open lesson' : `Upgrade to ${lesson.tier} to unlock`}</span>
      </div>
    </>
  );
  return open && lesson.url ? (
    <a className="card lesson" href={lesson.url} target="_blank" rel="noopener noreferrer">
      {body}
    </a>
  ) : (
    <Link className="card lesson locked" to="/activation">
      {body}
    </Link>
  );
}

export default function TrainingPage() {
  const [lessons, setLessons] = useState<Lesson[] | null>(null);
  const [failed, setFailed] = useState(false);
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN';
  const groups = useMemo(() => groupByTopic(lessons ?? []), [lessons]);

  const goTo = (i: number) => document.getElementById(`topic-${i}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  useEffect(() => {
    api<{ items: Lesson[] }>('/site/training')
      .then((r) => setLessons(r.data?.items ?? []))
      .catch(() => setFailed(true));
  }, []);

  return (
    <>
      <div>
        <h1>Training Library</h1>
        <p className="muted">Lessons from the RWC team, topic by topic. Upgrade your package to unlock the locked modules.</p>
      </div>

      {failed && <div className="alert error">Could not load the lessons. Please try again.</div>}
      {!failed && !lessons && <p className="muted">Loading...</p>}

      {lessons && lessons.length === 0 && (
        <div className="card empty-state">
          <strong>Lessons are coming soon</strong>
          The team has not added any training yet. Check back shortly.
          {isAdmin && (
            <>
              {' '}
              <Link to="/admin/training">Add lessons in Admin &gt; Training library</Link>
            </>
          )}
        </div>
      )}

      {lessons && lessons.length > 0 && groups.length > 1 && (
        <section className="topic-overview" aria-label="All topics">
          <h2>All topics</h2>
          <div className="topic-grid">
            {groups.map((g, i) => (
              <button type="button" className="topic-card" key={g.topic} style={{ ['--i' as string]: i }} onClick={() => goTo(i)}>
                <span className="topic-no">{String(i + 1).padStart(2, '0')}</span>
                <b>{g.topic}</b>
                <small>
                  {g.rows.length} module{g.rows.length === 1 ? '' : 's'}
                </small>
              </button>
            ))}
          </div>
        </section>
      )}

      {lessons &&
        groups.map((g, i) => {
          const open = g.rows.every((l) => l.unlocked !== false);
          return (
            <section className="lesson-section topic-section" id={`topic-${i}`} key={g.topic}>
              <div className="lesson-head">
                <div>
                  <h2>
                    {groups.length > 1 && <span className="topic-index">{String(i + 1).padStart(2, '0')}</span>}
                    {g.topic}
                  </h2>
                  <span className="muted">
                    {g.rows.length} module{g.rows.length === 1 ? '' : 's'}
                  </span>
                </div>
                <span className={`lesson-state${open ? ' open' : ''}`}>{open ? 'Unlocked' : 'Some locked'}</span>
              </div>
              <div className="lessons">
                {g.rows.map((l, n) => (
                  <Card lesson={l} module={n + 1} key={`${g.topic}-${n}`} />
                ))}
              </div>
            </section>
          );
        })}
    </>
  );
}

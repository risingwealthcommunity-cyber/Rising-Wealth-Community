import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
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

const TIER_ORDER: Tier[] = ['TRAINEE', 'PRO', 'ELITE'];
const SECTION: Record<Tier, { title: string; tag: string; icon: string }> = {
  TRAINEE: { title: 'Trainee Upgrade', tag: 'Build Your Foundation', icon: '🏅' },
  PRO: { title: 'Pro Upgrade', tag: 'Go Beyond Basics', icon: '👑' },
  ELITE: { title: 'Elite Upgrade', tag: 'Master, Lead & Excel', icon: '💎' }
};

/** A course is a topic. It sits in the lowest package section that any of its modules needs. */
function courseTier(rows: Lesson[]): Tier {
  return TIER_ORDER[Math.min(...rows.map((l) => TIER_ORDER.indexOf(l.tier)))] ?? 'TRAINEE';
}

function CourseCard({ topic, rows, onOpen }: { topic: string; rows: Lesson[]; onOpen: () => void }) {
  const cover = rows.map((l) => thumbnail(l.url)).find(Boolean) ?? null;
  const locked = rows.every((l) => l.unlocked === false);
  return (
    <button type="button" className="course-card" onClick={onOpen}>
      <span className={`course-thumb${cover ? '' : ' plain'}`} style={cover ? { backgroundImage: `url(${cover})` } : undefined}>
        {!cover && topic.slice(0, 1).toUpperCase()}
      </span>
      <span className="course-text">
        <b>{topic}</b>
        <small>
          ◷ {rows.length} Module{rows.length === 1 ? '' : 's'}
          {locked ? ' · 🔒' : ''}
        </small>
      </span>
      <span className="course-go" aria-hidden="true">›</span>
    </button>
  );
}

function ModuleRow({ lesson, module }: { lesson: Lesson; module: number }) {
  const cover = thumbnail(lesson.url);
  const open = lesson.unlocked !== false;
  const body = (
    <>
      <span className={`module-thumb${cover ? '' : ' plain'}`} style={cover ? { backgroundImage: `url(${cover})` } : undefined}>
        <span className="module-play">{open ? '▶' : '🔒'}</span>
      </span>
      <span className="module-text">
        <b>
          Module {String(module).padStart(2, '0')} – {lesson.title}
        </b>
        {lesson.description && <small className="lesson-desc">{lesson.description}</small>}
      </span>
      <span className="module-state">{open ? 'Watch' : 'Locked'}</span>
    </>
  );
  return open && lesson.url ? (
    <a className={`module-row`} href={lesson.url} target="_blank" rel="noopener noreferrer">
      {body}
    </a>
  ) : (
    <Link className="module-row locked" to="/activation">
      {body}
    </Link>
  );
}

export default function TrainingPage() {
  const [lessons, setLessons] = useState<Lesson[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [params, setParams] = useSearchParams();
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN';
  const groups = useMemo(() => groupByTopic(lessons ?? []), [lessons]);
  const selected = groups.find((g) => g.topic === params.get('course')) ?? null;

  useEffect(() => {
    api<{ items: Lesson[] }>('/site/training')
      .then((r) => setLessons(r.data?.items ?? []))
      .catch(() => setFailed(true));
  }, []);

  const openCourse = (topic: string) => {
    setParams({ course: topic });
    window.scrollTo({ top: 0 });
  };

  if (selected) {
    return (
      <>
        <button type="button" className="btn ghost course-back" onClick={() => setParams({})}>
          ‹ All courses
        </button>
        <div className="course-hero">
          <h1>{selected.topic}</h1>
          <p className="muted">
            {selected.rows.length} module{selected.rows.length === 1 ? '' : 's'} · watch them in order
          </p>
        </div>
        <div className="course-modules">
          <h2>Modules ({selected.rows.length})</h2>
          {selected.rows.map((l, n) => (
            <ModuleRow lesson={l} module={n + 1} key={`${selected.topic}-${n}`} />
          ))}
        </div>
      </>
    );
  }

  const goTier = (t: Tier) => document.getElementById(`tier-${t}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  return (
    <>
      <div className="train-hero">
        <div>
          <h1>Training Library</h1>
          <strong>Learn. Upskill. Grow.</strong>
          <p className="muted">Access premium courses and build skills for a brighter future with Rising Wealth Community.</p>
        </div>
        <span className="train-hero-art" aria-hidden="true">🎓</span>
      </div>

      <div className="tier-chips">
        {TIER_ORDER.map((t) => (
          <button type="button" key={t} className={`tier-chip ${t.toLowerCase()}`} onClick={() => goTier(t)}>
            <span>{SECTION[t].icon}</span>
            {SECTION[t].title.replace(' ', '\n')}
          </button>
        ))}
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

      {lessons &&
        TIER_ORDER.map((tier) => {
          const courses = groups.filter((g) => courseTier(g.rows) === tier);
          if (courses.length === 0) return null;
          return (
            <section className={`course-section ${tier.toLowerCase()}`} id={`tier-${tier}`} key={tier}>
              <div className="course-section-head">
                <span className="tier-icon" aria-hidden="true">{SECTION[tier].icon}</span>
                <div>
                  <h2>{SECTION[tier].title}</h2>
                  <small>{SECTION[tier].tag}</small>
                </div>
                <span className="course-count">
                  {courses.length} Course{courses.length === 1 ? '' : 's'}
                </span>
              </div>
              <div className="course-list">
                {courses.map((g) => (
                  <CourseCard key={g.topic} topic={g.topic} rows={g.rows} onOpen={() => openCourse(g.topic)} />
                ))}
              </div>
            </section>
          );
        })}

      {lessons && lessons.length > 0 && (
        <div className="train-banner">
          <span aria-hidden="true">🏆</span>
          <div>
            <b>Learn New Skills. Unlock Greater Opportunities.</b>
            <small>Your Growth Journey with RWC Never Stops.</small>
          </div>
          <button type="button" className="btn solid" onClick={() => goTier('TRAINEE')}>
            Start Learning →
          </button>
        </div>
      )}
    </>
  );
}

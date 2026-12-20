import { useState } from 'react';
import { Link } from 'react-router-dom';
import { goalIdsOfIdea, useActions, useData } from '../data/store';
import { IDEA_STATUSES, type IdeaStatus } from '../lib/types';

const OPEN: IdeaStatus[] = ['spark', 'exploring', 'active', 'parked'];
const CLOSED: IdeaStatus[] = ['realized', 'dropped'];

export function Ideas({ embedded }: { embedded?: boolean }) {
  const d = useData();
  const { addIdea } = useActions();
  const [title, setTitle] = useState('');
  const [showClosed, setShowClosed] = useState(false);

  const add = () => {
    if (!title.trim()) return;
    addIdea(title.trim());
    setTitle('');
  };

  const section = (status: IdeaStatus) => {
    const ideas = d.ideas.filter((i) => i.status === status).sort((a, b) => b.created_at.localeCompare(a.created_at));
    if (!ideas.length) return null;
    const label = IDEA_STATUSES.find((s) => s.value === status)!.label;
    return (
      <section key={status}>
        <h2 className="section-title">{label} · {ideas.length}</h2>
        <div className="cards">
          {ideas.map((i) => {
            const goals = goalIdsOfIdea(d, i.id).length;
            return (
              <Link key={i.id} to={`/idea/${i.id}`} className="card card-main">
                <div className="card-title">{i.title}</div>
                <div className="card-meta">
                  {goals ? <span>{goals} goal{goals > 1 ? 's' : ''}</span> : status !== 'dropped' && <span className="flag">not started · no goals</span>}
                </div>
              </Link>
            );
          })}
        </div>
      </section>
    );
  };

  const closedCount = d.ideas.filter((i) => CLOSED.includes(i.status)).length;

  return (
    <div>
      {!embedded && <h1 className="page-title">Ideas</h1>}
      <div className="inline-add">
        <input placeholder="Capture an idea…" value={title} onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} />
        <button className="btn primary" onClick={add} disabled={!title.trim()}>Add</button>
      </div>
      {!d.ideas.length && <p className="empty">No ideas yet. Every big thing starts as a spark.</p>}
      {OPEN.map(section)}
      {closedCount > 0 && (
        <>
          <button className="link-btn section-toggle" onClick={() => setShowClosed(!showClosed)}>
            {showClosed ? 'Hide' : 'Show'} realized and dropped ({closedCount})
          </button>
          {showClosed && CLOSED.map(section)}
        </>
      )}
    </div>
  );
}

import { Link, useNavigate, useParams } from 'react-router-dom';
import { goalIdsOfIdea, useActions, useData } from '../data/store';
import { BlurInput } from '../components/Fields';
import { GoalPicker } from '../components/GoalPicker';
import { IDEA_STATUSES, type IdeaStatus } from '../lib/types';
import { goalStats } from './Goals';

export function IdeaDetail() {
  const { id } = useParams();
  const d = useData();
  const a = useActions();
  const navigate = useNavigate();
  const idea = d.ideas.find((i) => i.id === id);
  if (!idea) return <p className="empty">Idea not found.</p>;

  const goalIds = goalIdsOfIdea(d, idea.id);
  const goals = goalIds.map((gid) => d.goals.find((g) => g.id === gid)).filter((g) => !!g);

  return (
    <div className="detail">
      <button className="back" onClick={() => navigate(-1)}>‹ Back</button>
      <span className="label">Name · tap to edit</span>
      <BlurInput className="title-input" value={idea.title} required onSave={(title) => a.updateIdea(idea.id, { title })} />

      <div className="field">
        <span className="label">Status</span>
        <select value={idea.status} onChange={(e) => a.updateIdea(idea.id, { status: e.target.value as IdeaStatus })}>
          {IDEA_STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
        </select>
      </div>

      <div className="field">
        <span className="label">Notes</span>
        <BlurInput multiline value={idea.notes ?? ''} placeholder="What's the idea? Why does it excite you?" onSave={(notes) => a.updateIdea(idea.id, { notes: notes || null })} />
      </div>

      <button className="btn primary block" onClick={() => navigate(`/goal/${a.promoteIdea(idea)}`)}>
        ⇪ Promote to goal
      </button>
      <p className="hint">Creates a goal linked to this idea{idea.status === 'spark' || idea.status === 'exploring' ? ' and marks the idea Active' : ''}.</p>

      <section>
        <h2 className="section-title">Goals · {goals.length}</h2>
        {!goals.length && <p className="empty">No goals yet. Promote it, or link existing goals below.</p>}
        <div className="list">
          {goals.map((g) => {
            const s = goalStats(d, g);
            return (
              <Link key={g.id} to={`/goal/${g.id}`} className="sub-row boxed">
                <span>{g.parent_id ? '↳ ' : ''}{g.title}</span>
                <span className="muted">{g.status !== 'active' ? g.status : `${s.done}/${s.total}`}</span>
              </Link>
            );
          })}
        </div>
        <GoalPicker label="Link existing goals" selected={goalIds} onChange={(next) => a.setIdeaGoals(idea.id, goalIds, next)} />
      </section>

      <div className="row-actions">
        <button
          className="btn danger"
          onClick={() => {
            if (confirm('Delete this idea? Its goals are kept.')) { a.deleteIdea(idea.id); navigate('/ideas'); }
          }}
        >Delete idea</button>
      </div>
    </div>
  );
}

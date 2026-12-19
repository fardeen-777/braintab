import { useCallback, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { appToday } from '../lib/dates';
import { useToast } from '../components/Toast';
import type { AppData, Goal, Idea, Task } from '../lib/types';

export const DATA_KEY = ['appData'] as const;

type Res = { error: { message: string } | null };
function check<T extends Res>(res: T): T {
  if (res.error) throw new Error(res.error.message);
  return res;
}

/** Loads everything in parallel. Small personal data set, so one load serves every screen. */
async function fetchAll(): Promise<AppData> {
  const [profile, ideas, goals, tasks, ideaGoals, taskGoals] = await Promise.all([
    supabase.from('profiles').select('id, xp, day_start_hour, auto_carry').maybeSingle(),
    supabase.from('ideas').select('*'),
    supabase.from('goals').select('*'),
    supabase.from('tasks').select('*'),
    supabase.from('idea_goals').select('idea_id, goal_id'),
    supabase.from('task_goals').select('task_id, goal_id'),
  ]);
  [profile, ideas, goals, tasks, ideaGoals, taskGoals].forEach(check);
  return {
    profile: profile.data,
    ideas: (ideas.data ?? []) as Idea[],
    goals: (goals.data ?? []) as Goal[],
    tasks: (tasks.data ?? []) as Task[],
    ideaGoals: ideaGoals.data ?? [],
    taskGoals: taskGoals.data ?? [],
  };
}

export function useAppData() {
  return useQuery({ queryKey: DATA_KEY, queryFn: fetchAll });
}

export function useToday(): string {
  const { data } = useAppData();
  return appToday(data?.profile?.day_start_hour ?? 4);
}

const EMPTY: AppData = { profile: null, ideas: [], goals: [], tasks: [], ideaGoals: [], taskGoals: [] };

/** Everything except tasks in the bin. Every screen uses this, so binned tasks vanish from views, goals and counts. */
export function useData(): AppData {
  const raw = useAppData().data ?? EMPTY;
  return useMemo(() => ({ ...raw, tasks: raw.tasks.filter((t) => !t.deleted_at) }), [raw]);
}

/** Tasks in the bin, most recently deleted first. */
export function useBin(): Task[] {
  const raw = useAppData().data ?? EMPTY;
  return useMemo(
    () => raw.tasks.filter((t) => t.deleted_at).sort((a, b) => (b.deleted_at! > a.deleted_at! ? 1 : -1)),
    [raw],
  );
}

/** A task by id, including binned ones (so a binned task can still be opened and restored). */
export function useTaskAny(id: string | undefined): Task | undefined {
  const raw = useAppData().data ?? EMPTY;
  return raw.tasks.find((t) => t.id === id);
}

const now = () => new Date().toISOString();
const uuid = () => crypto.randomUUID();

/**
 * Optimistic write: the screen updates at once, Supabase saves in the background.
 * If the save fails, the app reloads the real data and shows a warning.
 */
function useMutate() {
  const qc = useQueryClient();
  const toast = useToast();
  return useCallback(
    async (local: (d: AppData) => AppData, remote: () => Promise<unknown>) => {
      // Cancel any refresh in flight (so it can't overwrite this change), then update the
      // screen in the same tick: awaiting first would make checkboxes flicker back.
      void qc.cancelQueries({ queryKey: DATA_KEY });
      qc.setQueryData<AppData>(DATA_KEY, (d) => local(d ?? EMPTY));
      try {
        await remote();
      } catch (e) {
        toast(`Couldn't save: ${(e as Error).message}`, 'error');
        qc.invalidateQueries({ queryKey: DATA_KEY });
      }
    },
    [qc, toast],
  );
}

export function useActions() {
  const mutate = useMutate();

  return useMemo(() => {
    // ---------- Ideas ----------
    const addIdea = (title: string): string => {
      const idea: Idea = { id: uuid(), title, notes: null, status: 'spark', created_at: now(), realized_at: null };
      mutate(
        (d) => ({ ...d, ideas: [...d.ideas, idea] }),
        async () => check(await supabase.from('ideas').insert({ id: idea.id, title })),
      );
      return idea.id;
    };

    const updateIdea = (id: string, patch: Partial<Idea>) => {
      if (patch.status === 'realized') patch = { ...patch, realized_at: now() };
      else if (patch.status) patch = { ...patch, realized_at: null };
      mutate(
        (d) => ({ ...d, ideas: d.ideas.map((i) => (i.id === id ? { ...i, ...patch } : i)) }),
        async () => check(await supabase.from('ideas').update(patch).eq('id', id)),
      );
    };

    const deleteIdea = (id: string) =>
      mutate(
        (d) => ({ ...d, ideas: d.ideas.filter((i) => i.id !== id), ideaGoals: d.ideaGoals.filter((l) => l.idea_id !== id) }),
        async () => check(await supabase.from('ideas').delete().eq('id', id)),
      );

    // ---------- Goals ----------
    const addGoal = (title: string, opts: { parentId?: string | null; ideaId?: string } = {}): string => {
      const goal: Goal = {
        id: uuid(), parent_id: opts.parentId ?? null, title, why: null, deadline: null,
        status: 'active', created_at: now(), done_at: null,
      };
      mutate(
        (d) => ({
          ...d,
          goals: [...d.goals, goal],
          ideaGoals: opts.ideaId ? [...d.ideaGoals, { idea_id: opts.ideaId, goal_id: goal.id }] : d.ideaGoals,
        }),
        async () => {
          check(await supabase.from('goals').insert({ id: goal.id, title, parent_id: goal.parent_id }));
          if (opts.ideaId) check(await supabase.from('idea_goals').insert({ idea_id: opts.ideaId, goal_id: goal.id }));
        },
      );
      return goal.id;
    };

    const updateGoal = (id: string, patch: Partial<Goal>) => {
      if (patch.status === 'done') patch = { ...patch, done_at: now() };
      else if (patch.status) patch = { ...patch, done_at: null };
      mutate(
        (d) => ({ ...d, goals: d.goals.map((g) => (g.id === id ? { ...g, ...patch } : g)) }),
        async () => check(await supabase.from('goals').update(patch).eq('id', id)),
      );
    };

    /** Deleting a goal also deletes its sub-goals (the database cascades the same way). */
    const deleteGoal = (id: string) =>
      mutate(
        (d) => {
          const gone = new Set([id, ...d.goals.filter((g) => g.parent_id === id).map((g) => g.id)]);
          return {
            ...d,
            goals: d.goals.filter((g) => !gone.has(g.id)),
            ideaGoals: d.ideaGoals.filter((l) => !gone.has(l.goal_id)),
            taskGoals: d.taskGoals.filter((l) => !gone.has(l.goal_id)),
          };
        },
        async () => check(await supabase.from('goals').delete().eq('id', id)),
      );

    // ---------- Tasks ----------
    const addTask = (
      title: string,
      opts: { goalIds?: string[]; do_date?: string | null; deadline?: string | null; start_time?: string | null; duration_min?: number | null } = {},
    ): string => {
      const task: Task = {
        id: uuid(), title, notes: null, kind: 'one_off', effort: 'S',
        do_date: opts.do_date ?? null, deadline: opts.deadline ?? null,
        is_continuing: false, carry_count: 0, status: 'open', created_at: now(), completed_at: null, deleted_at: null,
        start_time: opts.start_time ?? null, duration_min: opts.start_time ? opts.duration_min ?? 60 : null,
      };
      const links = (opts.goalIds ?? []).map((goal_id) => ({ task_id: task.id, goal_id }));
      mutate(
        (d) => ({ ...d, tasks: [...d.tasks, task], taskGoals: [...d.taskGoals, ...links] }),
        async () => {
          check(await supabase.from('tasks').insert({
            id: task.id, title, do_date: task.do_date, deadline: task.deadline,
            ...(task.start_time ? { start_time: task.start_time, duration_min: task.duration_min } : {}),
          }));
          if (links.length) check(await supabase.from('task_goals').insert(links));
        },
      );
      return task.id;
    };

    const updateTask = (id: string, patch: Partial<Task>) =>
      mutate(
        (d) => ({ ...d, tasks: d.tasks.map((t) => (t.id === id ? { ...t, ...patch } : t)) }),
        async () => check(await supabase.from('tasks').update(patch).eq('id', id)),
      );

    const toggleTaskDone = (task: Task) =>
      updateTask(task.id, task.status === 'done'
        ? { status: 'open', completed_at: null }
        : { status: 'done', completed_at: now() });

    /** Moves a task to the bin. It keeps its goal links, so a restore puts it back exactly as it was. */
    const deleteTask = (id: string) => updateTask(id, { deleted_at: now() });

    const restoreTask = (id: string) => updateTask(id, { deleted_at: null });

    /** Deletes a task for good (only from the bin). */
    const purgeTasks = (ids: string[]) => {
      if (!ids.length) return;
      mutate(
        (d) => ({ ...d, tasks: d.tasks.filter((t) => !ids.includes(t.id)), taskGoals: d.taskGoals.filter((l) => !ids.includes(l.task_id)) }),
        async () => check(await supabase.from('tasks').delete().in('id', ids)),
      );
    };

    // ---------- Links ----------
    const setTaskGoals = (taskId: string, current: string[], next: string[]) => {
      const add = next.filter((g) => !current.includes(g));
      const remove = current.filter((g) => !next.includes(g));
      if (!add.length && !remove.length) return;
      mutate(
        (d) => ({
          ...d,
          taskGoals: [
            ...d.taskGoals.filter((l) => !(l.task_id === taskId && remove.includes(l.goal_id))),
            ...add.map((goal_id) => ({ task_id: taskId, goal_id })),
          ],
        }),
        async () => {
          if (add.length) check(await supabase.from('task_goals').insert(add.map((goal_id) => ({ task_id: taskId, goal_id }))));
          if (remove.length) check(await supabase.from('task_goals').delete().eq('task_id', taskId).in('goal_id', remove));
        },
      );
    };

    const setIdeaGoals = (ideaId: string, current: string[], next: string[]) => {
      const add = next.filter((g) => !current.includes(g));
      const remove = current.filter((g) => !next.includes(g));
      if (!add.length && !remove.length) return;
      mutate(
        (d) => ({
          ...d,
          ideaGoals: [
            ...d.ideaGoals.filter((l) => !(l.idea_id === ideaId && remove.includes(l.goal_id))),
            ...add.map((goal_id) => ({ idea_id: ideaId, goal_id })),
          ],
        }),
        async () => {
          if (add.length) check(await supabase.from('idea_goals').insert(add.map((goal_id) => ({ idea_id: ideaId, goal_id }))));
          if (remove.length) check(await supabase.from('idea_goals').delete().eq('idea_id', ideaId).in('goal_id', remove));
        },
      );
    };

    /** Creates a goal linked to the idea and moves the idea to Active. */
    const promoteIdea = (idea: Idea): string => {
      const goalId = addGoal(idea.title, { ideaId: idea.id });
      if (idea.status === 'spark' || idea.status === 'exploring') updateIdea(idea.id, { status: 'active' });
      return goalId;
    };

    return {
      addIdea, updateIdea, deleteIdea, promoteIdea,
      addGoal, updateGoal, deleteGoal,
      addTask, updateTask, toggleTaskDone, deleteTask, restoreTask, purgeTasks,
      setTaskGoals, setIdeaGoals,
    };
  }, [mutate]);
}

/** Bin a task and show a toast with Undo. */
export function useDeleteTaskWithUndo() {
  const { deleteTask, restoreTask } = useActions();
  const toast = useToast();
  return useCallback((task: Task) => {
    deleteTask(task.id);
    toast('Moved to bin', 'info', { label: 'Undo', onClick: () => restoreTask(task.id) });
  }, [deleteTask, restoreTask, toast]);
}

// ---------- Selectors ----------
export const goalIdsOfTask = (d: AppData, taskId: string) =>
  d.taskGoals.filter((l) => l.task_id === taskId).map((l) => l.goal_id);
export const goalIdsOfIdea = (d: AppData, ideaId: string) =>
  d.ideaGoals.filter((l) => l.idea_id === ideaId).map((l) => l.goal_id);
export const tasksOfGoal = (d: AppData, goalId: string) => {
  const ids = new Set(d.taskGoals.filter((l) => l.goal_id === goalId).map((l) => l.task_id));
  return d.tasks.filter((t) => ids.has(t.id));
};
export const ideasOfGoal = (d: AppData, goalId: string) => {
  const ids = new Set(d.ideaGoals.filter((l) => l.goal_id === goalId).map((l) => l.idea_id));
  return d.ideas.filter((i) => ids.has(i.id));
};
export const subGoals = (d: AppData, goalId: string) => d.goals.filter((g) => g.parent_id === goalId);

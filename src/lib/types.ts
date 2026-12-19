export type IdeaStatus = 'spark' | 'exploring' | 'active' | 'realized' | 'parked' | 'dropped';
export type GoalStatus = 'active' | 'paused' | 'done' | 'dropped';
export type TaskStatus = 'open' | 'done' | 'dropped';
export type Effort = 'S' | 'M' | 'L';

export interface Profile {
  id: string;
  xp: number;
  day_start_hour: number;
  auto_carry: boolean;
}

export interface Idea {
  id: string;
  title: string;
  notes: string | null;
  status: IdeaStatus;
  created_at: string;
  realized_at: string | null;
}

export interface Goal {
  id: string;
  parent_id: string | null;
  title: string;
  why: string | null;
  deadline: string | null;
  status: GoalStatus;
  created_at: string;
  done_at: string | null;
}

export interface Task {
  id: string;
  title: string;
  notes: string | null;
  kind: 'one_off' | 'routine';
  effort: Effort;
  do_date: string | null;
  deadline: string | null;
  is_continuing: boolean;
  carry_count: number;
  status: TaskStatus;
  created_at: string;
  completed_at: string | null;
  deleted_at: string | null;
  start_time?: string | null;   // 'HH:MM' (Postgres returns 'HH:MM:SS')
  duration_min?: number | null;
}

export interface IdeaGoal { idea_id: string; goal_id: string }
export interface TaskGoal { task_id: string; goal_id: string }

export interface AppData {
  profile: Profile | null;
  ideas: Idea[];
  goals: Goal[];
  tasks: Task[];
  ideaGoals: IdeaGoal[];
  taskGoals: TaskGoal[];
}

export const IDEA_STATUSES: { value: IdeaStatus; label: string }[] = [
  { value: 'spark', label: 'Spark' },
  { value: 'exploring', label: 'Exploring' },
  { value: 'active', label: 'Active' },
  { value: 'realized', label: 'Realized' },
  { value: 'parked', label: 'Parked' },
  { value: 'dropped', label: 'Dropped' },
];

export const GOAL_STATUSES: { value: GoalStatus; label: string }[] = [
  { value: 'active', label: 'Active' },
  { value: 'paused', label: 'Paused' },
  { value: 'done', label: 'Done' },
  { value: 'dropped', label: 'Dropped' },
];

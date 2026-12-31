import { todayIn } from '../../lib/stats';
import { supabase } from '../../lib/supabase';

export const GOAL_KINDS = {
  study: 'Study goal', reading: 'Reading goal', backtesting: 'Backtesting goal', research: 'Research goal',
  checklist: 'Daily checklist item', weekly_review: 'Weekly review',
};
export type GoalKind = keyof typeof GOAL_KINDS;

export type Goal = {
  id: string;
  kind: GoalKind;
  title: string;
  target: number | null;
  progress: number;
  due_date: string | null;
  completed_at: string | null;
};

/** A daily checklist item counts as done only for the day it was ticked. */
export const isDone = (g: Goal, timezone: string) =>
  g.completed_at !== null && (g.kind !== 'checklist' || todayIn(timezone, new Date(g.completed_at)) === todayIn(timezone));

export const percent = (g: Goal) =>
  g.completed_at && g.kind !== 'checklist' ? 100 : g.target ? Math.min(100, Math.round((g.progress / g.target) * 100)) : 0;

export async function fetchGoals(owner: string): Promise<Goal[]> {
  const { data, error } = await supabase.from('goals').select('*').eq('owner_id', owner)
    .order('due_date', { nullsFirst: false }).order('created_at').limit(1000);
  if (error) throw error;
  return data as Goal[];
}

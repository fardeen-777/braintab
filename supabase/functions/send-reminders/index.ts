// Runs every minute (pg_cron). Sends a push notification for each open task whose start time is near.
import webpush from 'npm:web-push@3.6.7';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { dueMs, fmtTime, shouldSend } from './due.ts';

const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
webpush.setVapidDetails(Deno.env.get('VAPID_SUBJECT')!, Deno.env.get('VAPID_PUBLIC_KEY')!, Deno.env.get('VAPID_PRIVATE_KEY')!);

type Sub = { id: string; user_id: string; endpoint: string; p256dh: string; auth: string; lead_min: number; tz: string };

Deno.serve(async (req) => {
  if (req.headers.get('x-cron-secret') !== Deno.env.get('CRON_SECRET')) return new Response('forbidden', { status: 403 });

  const { data: subs, error } = await sb.from('push_subscriptions').select('*');
  if (error) return new Response(error.message, { status: 500 });
  if (!subs?.length) return Response.json({ sent: 0 });

  const now = Date.now();
  const day = (offset: number) => new Date(now + offset * 86_400_000).toISOString().slice(0, 10);
  const users = [...new Set((subs as Sub[]).map((s) => s.user_id))];

  const { data: tasks, error: tErr } = await sb.from('tasks')
    .select('id, user_id, title, do_date, start_time')
    .in('user_id', users).eq('status', 'open').is('deleted_at', null)
    .not('start_time', 'is', null).not('do_date', 'is', null)
    .gte('do_date', day(-1)).lte('do_date', day(1));
  if (tErr) return new Response(tErr.message, { status: 500 });

  let sent = 0;
  for (const sub of subs as Sub[]) {
    for (const t of (tasks ?? []).filter((x) => x.user_id === sub.user_id)) {
      const due = dueMs(t.do_date, t.start_time, sub.tz);
      if (!shouldSend(now, due, sub.lead_min)) continue;

      // claim it first: only the run that inserts the log row sends
      const { data: claimed } = await sb.from('reminder_log')
        .upsert({ task_id: t.id, sub_id: sub.id, do_date: t.do_date, start_time: t.start_time }, { onConflict: 'task_id,sub_id,do_date,start_time', ignoreDuplicates: true })
        .select();
      if (!claimed?.length) continue;

      const mins = Math.round((due - now) / 60_000);
      const when = mins > 0 ? `in ${mins} min · ${fmtTime(t.start_time)}` : `now · ${fmtTime(t.start_time)}`;
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          JSON.stringify({ title: `⏰ ${t.title}`, body: when, tag: `task-${t.id}`, url: '#/plan' }),
        );
        sent++;
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) await sb.from('push_subscriptions').delete().eq('id', sub.id); // phone unsubscribed
        else console.error('push failed', code, (e as Error).message);
      }
    }
  }
  return Response.json({ sent });
});

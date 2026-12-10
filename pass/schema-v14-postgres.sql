-- Additive indexes only. No backfill, data rewrite, or public access.
CREATE INDEX IF NOT EXISTS pass_events_private_key_lookup ON public.pass_events USING gin (jsonb_path_query_array(state::jsonb, '$.tickets[*].privateKeyHash') jsonb_path_ops);
CREATE INDEX IF NOT EXISTS pass_events_assist_key_lookup ON public.pass_events USING gin (jsonb_path_query_array(state::jsonb, '$.tickets[*].assistHash') jsonb_path_ops);

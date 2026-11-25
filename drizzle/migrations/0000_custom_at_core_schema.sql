CREATE TABLE public.live_boards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  edit_key_hash text NOT NULL,
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  replay_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.live_boards TO service_role;
ALTER TABLE public.live_boards ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.live_standings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  edit_key_hash text NOT NULL,
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  replay_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  replay_scene text,
  countdown_ends_at timestamp with time zone,
  intro_at timestamp with time zone,
  intro_match integer,
  wait_video text NOT NULL DEFAULT '',
  show_scene text,
  show_at timestamptz,
  auto_intro boolean NOT NULL DEFAULT true,
  show_chain boolean NOT NULL DEFAULT false,
  live_match_id text
);
GRANT ALL ON public.live_standings TO service_role;
ALTER TABLE public.live_standings ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.team_collections (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 owner_key_hash text NOT NULL,
 registration_open boolean NOT NULL DEFAULT false,
 generation integer NOT NULL DEFAULT 0,
 created_at timestamptz NOT NULL DEFAULT now(),
 is_main boolean NOT NULL DEFAULT false
);
GRANT ALL ON public.team_collections TO service_role;
ALTER TABLE public.team_collections ENABLE ROW LEVEL SECURITY;
CREATE UNIQUE INDEX team_collections_one_main ON public.team_collections (is_main) WHERE is_main;

CREATE TABLE public.team_submissions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 collection_id uuid NOT NULL REFERENCES public.team_collections(id) ON DELETE CASCADE,
 team_key text NOT NULL,
 game_name text NOT NULL,
 display_name text NOT NULL DEFAULT '',
 logo_url text,
 token_hash text NOT NULL,
 revoked boolean NOT NULL DEFAULT false,
 updated_at timestamptz NOT NULL DEFAULT now(),
 members jsonb NOT NULL DEFAULT '[]'::jsonb,
 logo_hd_path text,
 login_name text,
 password_hash text,
 login_failures integer NOT NULL DEFAULT 0,
 login_locked_until timestamptz,
 name_color text NOT NULL DEFAULT '#FFFFFF',
 code_nation text NOT NULL DEFAULT ''
);
GRANT ALL ON public.team_submissions TO service_role;
ALTER TABLE public.team_submissions ENABLE ROW LEVEL SECURITY;
CREATE INDEX team_submissions_collection_team_key_idx ON public.team_submissions (collection_id, team_key);
CREATE UNIQUE INDEX team_submissions_collection_login_name_key ON public.team_submissions (collection_id, login_name) WHERE login_name IS NOT NULL;

CREATE TABLE public.team_participations (
 team_id uuid NOT NULL REFERENCES public.team_submissions(id) ON DELETE CASCADE,
 collection_id uuid NOT NULL REFERENCES public.team_collections(id) ON DELETE CASCADE,
 generation integer NOT NULL,
 time_slot text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 seat_order integer,
 PRIMARY KEY(team_id, generation, time_slot)
);
GRANT ALL ON public.team_participations TO service_role;
ALTER TABLE public.team_participations ENABLE ROW LEVEL SECURITY;

CREATE FUNCTION public.reset_team_board(p_id uuid, p_hash text) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE next_generation integer;
BEGIN
 UPDATE public.team_collections SET generation = generation + 1, registration_open = true WHERE id = p_id AND owner_key_hash = p_hash RETURNING generation INTO next_generation;
 IF next_generation IS NULL THEN RAISE EXCEPTION 'Forbidden'; END IF;
 RETURN next_generation;
END;
$$;
REVOKE ALL ON FUNCTION public.reset_team_board(uuid,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reset_team_board(uuid,text) TO service_role;

CREATE FUNCTION public.join_team_slot(p_team uuid, p_hash text, p_generation integer, p_slot text, p_join boolean) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c public.team_collections; t public.team_submissions;
BEGIN
 SELECT * INTO t FROM public.team_submissions WHERE id = p_team AND token_hash = p_hash AND NOT revoked;
 IF t.id IS NULL THEN RAISE EXCEPTION 'Forbidden'; END IF;
 SELECT * INTO c FROM public.team_collections WHERE id = t.collection_id FOR UPDATE;
 IF NOT c.registration_open OR c.generation <> p_generation THEN RAISE EXCEPTION 'Registration changed'; END IF;
 IF p_join THEN
 INSERT INTO public.team_participations(team_id,collection_id,generation,time_slot) VALUES(t.id,c.id,c.generation,p_slot) ON CONFLICT DO NOTHING;
 ELSE
 DELETE FROM public.team_participations WHERE team_id = t.id AND generation = c.generation AND time_slot = p_slot;
 END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.join_team_slot(uuid,text,integer,text,boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.join_team_slot(uuid,text,integer,text,boolean) TO service_role;

CREATE FUNCTION public.order_team_slot(p_collection uuid, p_generation integer, p_slot text, p_teams uuid[]) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE public.team_participations p SET seat_order = o.ord
  FROM unnest(p_teams) WITH ORDINALITY AS o(team_id, ord)
  WHERE p.team_id = o.team_id AND p.collection_id = p_collection AND p.generation = p_generation AND p.time_slot = p_slot;
$$;
REVOKE ALL ON FUNCTION public.order_team_slot(uuid,integer,text,uuid[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.order_team_slot(uuid,integer,text,uuid[]) TO service_role;

CREATE TABLE public.promotions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 kind text NOT NULL DEFAULT 'event' CHECK (kind IN ('tournament','event','offer')),
 title text NOT NULL,
 info text NOT NULL DEFAULT '',
 poster_path text,
 form_url text NOT NULL DEFAULT '',
 active boolean NOT NULL DEFAULT true,
 sort_order integer NOT NULL DEFAULT 0,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.promotions TO service_role;
ALTER TABLE public.promotions ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.room_results (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  played_on date NOT NULL,
  time_slot text NOT NULL,
  matches integer NOT NULL DEFAULT 0,
  teams jsonb NOT NULL DEFAULT '[]'::jsonb,
  players jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (played_on, time_slot)
);
GRANT ALL ON public.room_results TO service_role;
ALTER TABLE public.room_results ENABLE ROW LEVEL SECURITY;
CREATE INDEX room_results_played_on_idx ON public.room_results (played_on);

CREATE TABLE public.slot_boxes (
  time_slot text PRIMARY KEY,
  box_id text NOT NULL DEFAULT '',
  box_password text NOT NULL DEFAULT '',
  group_link text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.slot_boxes TO service_role;
ALTER TABLE public.slot_boxes ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.bot_settings (
  id int PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  schedule jsonb NOT NULL DEFAULT '{}'::jsonb,
  bank jsonb NOT NULL DEFAULT '{}'::jsonb,
  main_group_link text NOT NULL DEFAULT '',
  bot_key text NOT NULL,
  sepay_key text NOT NULL,
  auto_schedule boolean NOT NULL DEFAULT true,
  auto_boards boolean NOT NULL DEFAULT true,
  last_seen_at timestamptz,
  bot_account text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now(),
  automation jsonb NOT NULL DEFAULT '{}'::jsonb,
  board_templates jsonb NOT NULL DEFAULT '{}'::jsonb,
  admin_zalo_ids text[] NOT NULL DEFAULT '{}',
  guard jsonb NOT NULL DEFAULT '{}'::jsonb,
  pay_info jsonb NOT NULL DEFAULT '{}'::jsonb,
  relogin_requested_at timestamptz,
  login_state jsonb NOT NULL DEFAULT '{}'::jsonb,
  garena_cookie text NOT NULL DEFAULT ''
);
GRANT ALL ON public.bot_settings TO service_role;
ALTER TABLE public.bot_settings ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.bot_registrations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  zalo_uid text NOT NULL,
  zalo_name text NOT NULL DEFAULT '',
  play_date date NOT NULL,
  time_slot text NOT NULL,
  team_name text NOT NULL,
  pay_code text NOT NULL UNIQUE,
  amount int NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','paid','done','cancelled')),
  reuse_team_id uuid,
  team_id uuid REFERENCES public.team_submissions(id) ON DELETE SET NULL,
  team_link_key text,
  paid_at timestamptz,
  paid_via text,
  link_sent_at timestamptz,
  boxed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  reminded_at timestamptz,
  cancel_reason text,
  cancel_sent_at timestamptz,
  admin_notified_at timestamptz
);
CREATE INDEX bot_registrations_uid_idx ON public.bot_registrations (zalo_uid, created_at DESC);
CREATE INDEX bot_registrations_status_idx ON public.bot_registrations (status, play_date);
GRANT ALL ON public.bot_registrations TO service_role;
ALTER TABLE public.bot_registrations ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.bank_transactions (
  id text PRIMARY KEY,
  amount bigint NOT NULL,
  content text NOT NULL DEFAULT '',
  gateway text NOT NULL DEFAULT '',
  reference text NOT NULL DEFAULT '',
  received_at timestamptz NOT NULL DEFAULT now(),
  registration_id uuid REFERENCES public.bot_registrations(id) ON DELETE SET NULL,
  raw jsonb NOT NULL DEFAULT '{}'::jsonb,
  admin_notified_at timestamptz
);
GRANT ALL ON public.bank_transactions TO service_role;
ALTER TABLE public.bank_transactions ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.bot_outbox (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  time_slot text NOT NULL,
  played_on date NOT NULL,
  text text NOT NULL DEFAULT '',
  images jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz,
  error text,
  hold boolean NOT NULL DEFAULT false
);
CREATE UNIQUE INDEX bot_outbox_room_idx ON public.bot_outbox (played_on, time_slot) WHERE sent_at IS NULL;
GRANT ALL ON public.bot_outbox TO service_role;
ALTER TABLE public.bot_outbox ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.bot_broadcasts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  target text NOT NULL CHECK (target IN ('main','slot_group','slot_teams','schedule')),
  time_slot text,
  text text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz,
  sent_count integer NOT NULL DEFAULT 0,
  error text
);
GRANT ALL ON public.bot_broadcasts TO service_role;
ALTER TABLE public.bot_broadcasts ENABLE ROW LEVEL SECURITY;
CREATE INDEX bot_broadcasts_pending_idx ON public.bot_broadcasts (created_at) WHERE sent_at IS NULL;

CREATE TABLE public.admin_workspace (
  key text PRIMARY KEY,
  data jsonb,
  rev integer NOT NULL DEFAULT 1,
  updated_by text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.admin_workspace TO service_role;
ALTER TABLE public.admin_workspace ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.zalo_members (
  uid text PRIMARY KEY,
  member_no integer GENERATED ALWAYS AS IDENTITY UNIQUE,
  display_name text NOT NULL DEFAULT '',
  group_ids text[] NOT NULL DEFAULT '{}',
  first_seen_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.zalo_members TO service_role;
ALTER TABLE public.zalo_members ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.zalo_groups (
  group_id text PRIMARY KEY,
  name text NOT NULL DEFAULT '',
  enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.zalo_groups TO service_role;
ALTER TABLE public.zalo_groups ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.match_boards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  play_date date NOT NULL,
  kind text NOT NULL CHECK (kind IN ('giai','thuong')),
  time_slot text NOT NULL,
  board_no integer NOT NULL CHECK (board_no BETWEEN 1 AND 30),
  title text NOT NULL DEFAULT '',
  fee text NOT NULL DEFAULT '',
  prizes jsonb NOT NULL DEFAULT '[]'::jsonb,
  caster text NOT NULL DEFAULT '',
  extra text NOT NULL DEFAULT '',
  seats integer NOT NULL DEFAULT 15 CHECK (seats BETWEEN 1 AND 30),
  group_link text NOT NULL DEFAULT '',
  box_id text NOT NULL DEFAULT '',
  box_password text NOT NULL DEFAULT '',
  post_group_id text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  reminded_at timestamptz,
  UNIQUE (play_date, kind, time_slot, board_no)
);
GRANT ALL ON public.match_boards TO service_role;
ALTER TABLE public.match_boards ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.match_board_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  board_id uuid NOT NULL REFERENCES public.match_boards(id) ON DELETE CASCADE,
  seat integer NOT NULL CHECK (seat BETWEEN 1 AND 30),
  team_name text NOT NULL,
  zalo_uid text,
  zalo_name text NOT NULL DEFAULT '',
  source_group_id text NOT NULL DEFAULT '',
  team_id uuid REFERENCES public.team_submissions(id) ON DELETE SET NULL,
  team_link_key text,
  approved_at timestamptz,
  link_sent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (board_id, seat)
);
CREATE INDEX match_board_entries_uid_idx ON public.match_board_entries (zalo_uid);
GRANT ALL ON public.match_board_entries TO service_role;
ALTER TABLE public.match_board_entries ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.bot_board_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  board_id uuid NOT NULL REFERENCES public.match_boards(id) ON DELETE CASCADE,
  group_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz,
  error text
);
CREATE INDEX bot_board_posts_pending_idx ON public.bot_board_posts (created_at) WHERE sent_at IS NULL;
GRANT ALL ON public.bot_board_posts TO service_role;
ALTER TABLE public.bot_board_posts ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.zalo_boxes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  role text NOT NULL,
  name text NOT NULL DEFAULT '',
  link text NOT NULL DEFAULT '',
  group_id text,
  kind text CHECK (kind IS NULL OR kind IN ('giai','thuong')),
  time_slot text,
  board_no integer CHECK (board_no IS NULL OR board_no BETWEEN 1 AND 30),
  enabled boolean NOT NULL DEFAULT true,
  resolve_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT zalo_boxes_role_check CHECK (role IN ('main','room','score')),
  CONSTRAINT zalo_boxes_check CHECK (role <> 'room' OR (kind IS NOT NULL AND time_slot IS NOT NULL AND board_no IS NOT NULL))
);
GRANT ALL ON public.zalo_boxes TO service_role;
ALTER TABLE public.zalo_boxes ENABLE ROW LEVEL SECURITY;
CREATE UNIQUE INDEX zalo_boxes_room_uniq ON public.zalo_boxes (kind, time_slot, board_no) WHERE role = 'room';
CREATE UNIQUE INDEX zalo_boxes_group_uniq ON public.zalo_boxes (group_id) WHERE group_id IS NOT NULL;

CREATE TABLE public.time_slots (
  code text PRIMARY KEY CHECK (code ~ '^[0-9]{1,2}H([0-9]{2})?$'),
  starts_at text NOT NULL CHECK (starts_at ~ '^[0-9]{2}:[0-9]{2}$'),
  ends_at text NOT NULL CHECK (ends_at ~ '^[0-9]{2}:[0-9]{2}$'),
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.time_slots TO service_role;
ALTER TABLE public.time_slots ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.logo_boards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  time_slot text,
  seats integer NOT NULL DEFAULT 15 CHECK (seats BETWEEN 1 AND 60),
  is_open boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.logo_boards TO service_role;
ALTER TABLE public.logo_boards ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.logo_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  board_id uuid NOT NULL REFERENCES public.logo_boards(id) ON DELETE CASCADE,
  team_name text NOT NULL,
  game_ids text[] NOT NULL DEFAULT '{}',
  logo_path text,
  zalo_name text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX logo_entries_board_idx ON public.logo_entries (board_id, created_at);
GRANT ALL ON public.logo_entries TO service_role;
ALTER TABLE public.logo_entries ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.score_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id text,
  ids text[] NOT NULL DEFAULT '{}',
  window_start text NOT NULL CHECK (window_start ~ '^[0-9]{2}:[0-9]{2}$'),
  window_end text NOT NULL CHECK (window_end ~ '^[0-9]{2}:[0-9]{2}$'),
  label text NOT NULL DEFAULT '',
  day text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'pending',
  image_path text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  game_id text,
  requester_uid text,
  requester_name text NOT NULL DEFAULT '',
  result jsonb,
  error text,
  CONSTRAINT score_requests_status_check CHECK (status IN ('pending', 'computing', 'ready', 'sent', 'error'))
);
CREATE INDEX score_requests_status_idx ON public.score_requests (status, created_at);
GRANT ALL ON public.score_requests TO service_role;
ALTER TABLE public.score_requests ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.td_credits (
  uid text PRIMARY KEY,
  name text NOT NULL DEFAULT '',
  balance integer NOT NULL DEFAULT 0 CHECK (balance >= 0),
  last_checkin_on date,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.td_credits TO service_role;
ALTER TABLE public.td_credits ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.td_credit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  uid text NOT NULL,
  delta integer NOT NULL,
  reason text NOT NULL,
  ref text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX td_credit_log_ref_uniq ON public.td_credit_log (ref) WHERE ref IS NOT NULL;
CREATE INDEX td_credit_log_uid_idx ON public.td_credit_log (uid, created_at DESC);
GRANT ALL ON public.td_credit_log TO service_role;
ALTER TABLE public.td_credit_log ENABLE ROW LEVEL SECURITY;

CREATE FUNCTION public.td_grant(p_uid text, p_name text, p_delta integer, p_reason text, p_ref text) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE b integer;
BEGIN
  IF p_ref IS NOT NULL AND EXISTS (SELECT 1 FROM public.td_credit_log WHERE ref = p_ref) THEN RETURN -1; END IF;
  INSERT INTO public.td_credit_log(uid, delta, reason, ref) VALUES (p_uid, p_delta, p_reason, p_ref);
  INSERT INTO public.td_credits(uid, name, balance) VALUES (p_uid, COALESCE(p_name, ''), GREATEST(p_delta, 0))
  ON CONFLICT (uid) DO UPDATE SET balance = GREATEST(public.td_credits.balance + p_delta, 0),
    name = CASE WHEN COALESCE(p_name, '') <> '' THEN p_name ELSE public.td_credits.name END, updated_at = now()
  RETURNING balance INTO b;
  RETURN b;
END;
$$;
REVOKE ALL ON FUNCTION public.td_grant(text,text,integer,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.td_grant(text,text,integer,text,text) TO service_role;

CREATE FUNCTION public.td_checkin(p_uid text, p_name text, p_day date, p_amount integer) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE b integer;
BEGIN
  INSERT INTO public.td_credits(uid, name) VALUES (p_uid, COALESCE(p_name, '')) ON CONFLICT (uid) DO NOTHING;
  UPDATE public.td_credits SET balance = balance + p_amount, last_checkin_on = p_day, updated_at = now(),
    name = CASE WHEN COALESCE(p_name, '') <> '' THEN p_name ELSE name END
  WHERE uid = p_uid AND (last_checkin_on IS NULL OR last_checkin_on <> p_day)
  RETURNING balance INTO b;
  IF b IS NULL THEN RETURN -1; END IF;
  INSERT INTO public.td_credit_log(uid, delta, reason, ref) VALUES (p_uid, p_amount, 'checkin', 'checkin:' || p_uid || ':' || p_day::text);
  RETURN b;
END;
$$;
REVOKE ALL ON FUNCTION public.td_checkin(text,text,date,integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.td_checkin(text,text,date,integer) TO service_role;

CREATE FUNCTION public.td_spend(p_uid text, p_ref text) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE b integer;
BEGIN
  UPDATE public.td_credits SET balance = balance - 1, updated_at = now() WHERE uid = p_uid AND balance > 0 RETURNING balance INTO b;
  IF b IS NULL THEN RETURN -1; END IF;
  INSERT INTO public.td_credit_log(uid, delta, reason, ref) VALUES (p_uid, -1, 'td', p_ref);
  RETURN b;
END;
$$;
REVOKE ALL ON FUNCTION public.td_spend(text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.td_spend(text,text) TO service_role;

CREATE TABLE public.td_purchases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  uid text NOT NULL,
  name text NOT NULL DEFAULT '',
  group_id text,
  code text NOT NULL UNIQUE,
  packs integer NOT NULL DEFAULT 1,
  turns integer NOT NULL,
  amount_k integer NOT NULL,
  bill_url text,
  status text NOT NULL DEFAULT 'pending',
  decided_at timestamptz,
  notified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.td_purchases TO service_role;
ALTER TABLE public.td_purchases ENABLE ROW LEVEL SECURITY;
CREATE INDEX td_purchases_status_idx ON public.td_purchases (status, created_at DESC);
CREATE INDEX td_purchases_uid_idx ON public.td_purchases (uid, created_at DESC);
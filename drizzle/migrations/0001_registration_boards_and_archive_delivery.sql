ALTER TABLE public.logo_boards ADD COLUMN kind text NOT NULL DEFAULT 'thuong', ADD COLUMN board_no integer NOT NULL DEFAULT 1, ADD COLUMN play_date date NOT NULL DEFAULT ((now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date);
CREATE TABLE public.registration_teams (board_id uuid NOT NULL REFERENCES public.logo_boards(id) ON DELETE CASCADE, team_id uuid NOT NULL REFERENCES public.team_submissions(id) ON DELETE CASCADE, created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(board_id,team_id));
GRANT ALL ON public.registration_teams TO service_role;
ALTER TABLE public.registration_teams ENABLE ROW LEVEL SECURITY;
CREATE INDEX registration_teams_team_idx ON public.registration_teams(team_id);
CREATE TABLE public.registration_archives (board_id uuid PRIMARY KEY REFERENCES public.logo_boards(id) ON DELETE CASCADE, group_id text NOT NULL, payload jsonb NOT NULL, logo_sent_at timestamptz, code_sent_at timestamptz, created_at timestamptz NOT NULL DEFAULT now());
GRANT ALL ON public.registration_archives TO service_role;
ALTER TABLE public.registration_archives ENABLE ROW LEVEL SECURITY;
CREATE INDEX logo_boards_room_idx ON public.logo_boards(kind,time_slot,board_no,play_date);
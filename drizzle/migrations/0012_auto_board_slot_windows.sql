CREATE TABLE public.auto_board_slots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  play_date date NOT NULL,
  time_slot text NOT NULL,
  enabled boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (play_date, time_slot)
);

GRANT ALL ON public.auto_board_slots TO service_role;
ALTER TABLE public.auto_board_slots ENABLE ROW LEVEL SECURITY;

COMMENT ON COLUMN public.match_boards.auto_board_enabled IS 'DEPRECATED: replaced by per-slot settings in auto_board_slots';

CREATE OR REPLACE FUNCTION public.queue_automatic_board(p_board uuid) RETURNS integer
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  b public.match_boards;
  n integer;
BEGIN
  SELECT * INTO b FROM public.match_boards WHERE id = p_board FOR UPDATE;
  IF b.id IS NULL OR b.auto_posted_at IS NOT NULL OR NOT EXISTS (
    SELECT 1 FROM public.auto_board_slots s
    WHERE s.play_date = b.play_date AND s.time_slot = b.time_slot AND s.enabled
  ) THEN
    RETURN 0;
  END IF;

  INSERT INTO public.bot_board_posts(board_id, group_id, is_automatic)
  SELECT p_board, group_id, true
  FROM public.zalo_boxes
  WHERE role = 'main' AND enabled AND group_id IS NOT NULL
  GROUP BY group_id;

  GET DIAGNOSTICS n = ROW_COUNT;
  IF n > 0 THEN
    UPDATE public.match_boards SET auto_posted_at = now() WHERE id = p_board;
  END IF;
  RETURN n;
END
$$;

REVOKE ALL ON FUNCTION public.queue_automatic_board(uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.queue_automatic_board(uuid) TO service_role;
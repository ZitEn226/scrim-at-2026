ALTER TABLE public.match_boards
  ADD COLUMN auto_board_enabled boolean NOT NULL DEFAULT false;

ALTER TABLE public.bot_board_posts
  ADD COLUMN is_automatic boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.queue_automatic_board(p_board uuid) RETURNS integer
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  b public.match_boards;
  n integer;
BEGIN
  SELECT * INTO b FROM public.match_boards WHERE id = p_board FOR UPDATE;
  IF b.id IS NULL OR b.auto_posted_at IS NOT NULL OR NOT b.auto_board_enabled THEN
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
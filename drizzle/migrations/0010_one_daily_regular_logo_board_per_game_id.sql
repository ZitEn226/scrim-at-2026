CREATE OR REPLACE FUNCTION public.validate_single_logo_board() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
DECLARE day date; game text;
BEGIN
 SELECT play_date INTO day FROM public.logo_boards WHERE id=NEW.board_id;
 FOR game IN SELECT DISTINCT unnest(NEW.game_ids) ORDER BY 1 LOOP
  PERFORM pg_advisory_xact_lock(hashtextextended('logo:'||day::text||':'||game,0));
 END LOOP;
 IF EXISTS(SELECT 1 FROM public.logo_entries e JOIN public.logo_boards b ON b.id=e.board_id WHERE e.id<>NEW.id AND e.game_ids && NEW.game_ids AND b.play_date=day AND NOT b.bot_deleted) THEN
  RAISE EXCEPTION 'ID game đã đăng ký một bảng hôm nay. Hãy mở đăng ký cũ để chuyển bảng hoặc xoá trước.';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER logo_entries_single_daily_board BEFORE INSERT OR UPDATE OF board_id,game_ids ON public.logo_entries FOR EACH ROW EXECUTE FUNCTION public.validate_single_logo_board();
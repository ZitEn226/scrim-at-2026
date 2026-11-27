ALTER TABLE public.logo_entries ADD COLUMN code_names jsonb NOT NULL DEFAULT '[]'::jsonb;
CREATE OR REPLACE FUNCTION public.validate_registration_entry() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
DECLARE b public.logo_boards; start_clock text; n integer;
BEGIN
 SELECT * INTO b FROM public.logo_boards WHERE id=NEW.board_id FOR UPDATE;
 SELECT starts_at INTO start_clock FROM public.time_slots WHERE code=b.time_slot;
 IF NOT b.is_open OR (start_clock IS NOT NULL AND now() >= ((b.play_date::text || ' ' || start_clock)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh') - interval '20 minutes') THEN RAISE EXCEPTION 'Đăng ký đã đóng trước giờ bắn 20 phút.'; END IF;
 IF TG_TABLE_NAME='registration_teams' THEN
  SELECT count(*) INTO n FROM public.registration_teams WHERE board_id=NEW.board_id;
  IF EXISTS(SELECT 1 FROM public.registration_teams WHERE board_id=NEW.board_id AND team_id=NEW.team_id) THEN RETURN NEW; END IF;
 ELSE SELECT count(*) INTO n FROM public.logo_entries WHERE board_id=NEW.board_id;
 END IF;
 IF n >= b.seats THEN RAISE EXCEPTION 'Bảng đã đủ đội.'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER registration_teams_validate BEFORE INSERT ON public.registration_teams FOR EACH ROW EXECUTE FUNCTION public.validate_registration_entry();
CREATE TRIGGER logo_entries_validate BEFORE INSERT ON public.logo_entries FOR EACH ROW EXECUTE FUNCTION public.validate_registration_entry();
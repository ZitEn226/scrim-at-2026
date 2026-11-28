ALTER TABLE public.match_board_entries ADD COLUMN IF NOT EXISTS is_virtual boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.freeze_registered_team_details()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$ BEGIN
 IF (NEW.game_name,NEW.display_name,NEW.logo_url,NEW.logo_hd_path,NEW.members,NEW.name_color,NEW.code_nation) IS DISTINCT FROM (OLD.game_name,OLD.display_name,OLD.logo_url,OLD.logo_hd_path,OLD.members,OLD.name_color,OLD.code_nation) AND EXISTS (
 SELECT 1 FROM public.registration_teams r JOIN public.logo_boards b ON b.id=r.board_id JOIN public.time_slots s ON s.code=b.time_slot
 WHERE r.team_id=OLD.id AND b.play_date >= (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date
 AND now() >= ((b.play_date::text || ' ' || s.starts_at)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh') - interval '5 minutes'
 ) THEN RAISE EXCEPTION 'Bảng đã khóa logo, tên team và code tên trước giờ bắn 5 phút.'; END IF;
 RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.freeze_registration_roster()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
 IF EXISTS(SELECT 1 FROM public.logo_boards b JOIN public.time_slots s ON s.code=b.time_slot WHERE b.id=OLD.board_id AND now() >= ((b.play_date::text || ' ' || s.starts_at)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh') - interval '5 minutes') THEN RAISE EXCEPTION 'Bảng đã chốt trước giờ bắn 5 phút.'; END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF; RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.validate_registration_entry()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE b public.logo_boards; start_clock text; n integer;
BEGIN
 SELECT * INTO b FROM public.logo_boards WHERE id=NEW.board_id FOR UPDATE;
 SELECT starts_at INTO start_clock FROM public.time_slots WHERE code=b.time_slot;
 IF NOT b.is_open OR (start_clock IS NOT NULL AND now() >= ((b.play_date::text || ' ' || start_clock)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh') - interval '5 minutes') THEN RAISE EXCEPTION 'Đăng ký đã đóng trước giờ bắn 5 phút.'; END IF;
 IF TG_TABLE_NAME='registration_teams' THEN
  SELECT count(*) INTO n FROM public.registration_teams WHERE board_id=NEW.board_id;
  IF EXISTS(SELECT 1 FROM public.registration_teams WHERE board_id=NEW.board_id AND team_id=NEW.team_id) THEN RETURN NEW; END IF;
 ELSE SELECT count(*) INTO n FROM public.logo_entries WHERE board_id=NEW.board_id;
 END IF;
 IF n >= b.seats THEN RAISE EXCEPTION 'Bảng đã đủ đội.'; END IF;
 RETURN NEW;
END $function$;
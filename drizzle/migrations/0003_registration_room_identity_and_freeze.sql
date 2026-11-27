CREATE UNIQUE INDEX logo_boards_identity_idx ON public.logo_boards(kind,time_slot,board_no,play_date) WHERE time_slot IS NOT NULL;
CREATE OR REPLACE FUNCTION public.freeze_registered_team_details() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$ BEGIN
 IF (NEW.game_name,NEW.display_name,NEW.logo_url,NEW.logo_hd_path,NEW.members,NEW.name_color,NEW.code_nation) IS DISTINCT FROM (OLD.game_name,OLD.display_name,OLD.logo_url,OLD.logo_hd_path,OLD.members,OLD.name_color,OLD.code_nation) AND EXISTS (
 SELECT 1 FROM public.registration_teams r JOIN public.logo_boards b ON b.id=r.board_id JOIN public.time_slots s ON s.code=b.time_slot
 WHERE r.team_id=OLD.id AND b.play_date >= (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date
 AND now() >= ((b.play_date::text || ' ' || s.starts_at)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh') - interval '20 minutes'
 ) THEN RAISE EXCEPTION 'Bảng đã khóa logo, tên team và code tên trước giờ bắn 20 phút.'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER registered_team_freeze BEFORE UPDATE ON public.team_submissions FOR EACH ROW EXECUTE FUNCTION public.freeze_registered_team_details();
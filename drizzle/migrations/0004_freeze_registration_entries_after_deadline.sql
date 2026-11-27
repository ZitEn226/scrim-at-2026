CREATE OR REPLACE FUNCTION public.freeze_registration_roster() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM public.logo_boards b JOIN public.time_slots s ON s.code=b.time_slot WHERE b.id=OLD.board_id AND now() >= ((b.play_date::text || ' ' || s.starts_at)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh') - interval '20 minutes') THEN RAISE EXCEPTION 'Bảng đã chốt trước giờ bắn 20 phút.'; END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF; RETURN NEW;
END $$;
CREATE TRIGGER logo_entry_freeze BEFORE UPDATE OR DELETE ON public.logo_entries FOR EACH ROW EXECUTE FUNCTION public.freeze_registration_roster();
CREATE TRIGGER tournament_roster_freeze BEFORE UPDATE OR DELETE ON public.registration_teams FOR EACH ROW EXECUTE FUNCTION public.freeze_registration_roster();
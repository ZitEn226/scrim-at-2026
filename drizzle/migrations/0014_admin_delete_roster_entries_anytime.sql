CREATE OR REPLACE FUNCTION public.freeze_registration_roster()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
 IF current_setting('custom.at_admin', true) IS DISTINCT FROM 'on' AND EXISTS(SELECT 1 FROM public.logo_boards b JOIN public.time_slots s ON s.code=b.time_slot WHERE b.id=OLD.board_id AND NOT b.registration_override AND now() >= ((b.play_date::text || ' ' || s.starts_at)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh') - interval '5 minutes') THEN RAISE EXCEPTION 'Bảng đã chốt trước giờ bắn 5 phút.'; END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF; RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.admin_delete_logo_entry(p_id uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE deleted_id uuid; path text;
BEGIN
 PERFORM set_config('custom.at_admin', 'on', true);
 DELETE FROM public.logo_entries WHERE id=p_id RETURNING id,logo_path INTO deleted_id,path;
 IF deleted_id IS NULL THEN RAISE EXCEPTION 'Không tìm thấy đăng ký logo.'; END IF;
 RETURN path;
END $function$;

CREATE OR REPLACE FUNCTION public.admin_remove_tournament_entry(p_board uuid, p_team uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE deleted_board uuid;
BEGIN
 PERFORM set_config('custom.at_admin', 'on', true);
 DELETE FROM public.registration_teams WHERE board_id=p_board AND team_id=p_team RETURNING board_id INTO deleted_board;
 IF deleted_board IS NULL THEN RAISE EXCEPTION 'Không tìm thấy đội trong bảng.'; END IF;
END $function$;

REVOKE ALL ON FUNCTION public.admin_delete_logo_entry(uuid) FROM public, anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_remove_tournament_entry(uuid,uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_delete_logo_entry(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.admin_remove_tournament_entry(uuid,uuid) TO service_role;
ALTER TABLE public.logo_boards ADD COLUMN bot_deleted boolean NOT NULL DEFAULT false;
ALTER TABLE public.logo_entries ADD COLUMN edit_token_hash text;
ALTER TABLE public.registration_archives ADD COLUMN sheet_sent_at timestamptz;
CREATE OR REPLACE FUNCTION public.select_tournament_board(p_team uuid, p_board uuid, p_join boolean) RETURNS void LANGUAGE plpgsql SET search_path = public AS $$
DECLARE b public.logo_boards; old_row record;
BEGIN
 SELECT * INTO b FROM public.logo_boards WHERE id=p_board FOR UPDATE;
 IF b.id IS NULL OR b.kind <> 'giai' OR b.bot_deleted THEN RAISE EXCEPTION 'Không tìm thấy bảng giải.'; END IF;
 PERFORM 1 FROM public.team_submissions WHERE id=p_team FOR UPDATE;
 IF p_join THEN
  INSERT INTO public.registration_teams(board_id,team_id) VALUES(p_board,p_team) ON CONFLICT DO NOTHING;
  FOR old_row IN SELECT r.board_id FROM public.registration_teams r JOIN public.logo_boards x ON x.id=r.board_id WHERE r.team_id=p_team AND x.play_date=b.play_date AND r.board_id<>p_board LOOP
   DELETE FROM public.registration_teams WHERE board_id=old_row.board_id AND team_id=p_team;
  END LOOP;
 ELSE DELETE FROM public.registration_teams WHERE board_id=p_board AND team_id=p_team;
 END IF;
END $$;
REVOKE ALL ON FUNCTION public.select_tournament_board(uuid,uuid,boolean) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.select_tournament_board(uuid,uuid,boolean) TO service_role;
CREATE OR REPLACE FUNCTION public.move_logo_entry(p_id uuid,p_hash text,p_board uuid) RETURNS void LANGUAGE plpgsql SET search_path=public AS $$
DECLARE e public.logo_entries; b public.logo_boards; n integer;
BEGIN
 SELECT * INTO e FROM public.logo_entries WHERE id=p_id AND edit_token_hash=p_hash FOR UPDATE;
 IF e.id IS NULL THEN RAISE EXCEPTION 'Không có quyền sửa đăng ký.'; END IF;
 SELECT * INTO b FROM public.logo_boards WHERE id=p_board FOR UPDATE;
 IF b.id IS NULL OR b.kind<>'thuong' OR b.bot_deleted OR NOT b.is_open THEN RAISE EXCEPTION 'Bảng này đã đóng.'; END IF;
 IF EXISTS(SELECT 1 FROM public.time_slots s WHERE s.code=b.time_slot AND now() >= ((b.play_date::text||' '||s.starts_at)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')-interval '5 minutes') THEN RAISE EXCEPTION 'Bảng đã chốt trước 5 phút.'; END IF;
 IF e.board_id=p_board THEN RETURN; END IF;
 SELECT count(*) INTO n FROM public.logo_entries WHERE board_id=p_board;
 IF n>=b.seats THEN RAISE EXCEPTION 'Bảng đã đủ team.'; END IF;
 IF EXISTS(SELECT 1 FROM public.logo_entries WHERE board_id=p_board AND lower(trim(team_name))=lower(trim(e.team_name))) THEN RAISE EXCEPTION 'Tên team đã có trong bảng.'; END IF;
 UPDATE public.logo_entries SET board_id=p_board,updated_at=now() WHERE id=e.id;
END $$;
REVOKE ALL ON FUNCTION public.move_logo_entry(uuid,text,uuid) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.move_logo_entry(uuid,text,uuid) TO service_role;
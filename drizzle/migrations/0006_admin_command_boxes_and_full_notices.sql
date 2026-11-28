ALTER TABLE public.zalo_boxes DROP CONSTRAINT IF EXISTS zalo_boxes_role_check;
ALTER TABLE public.zalo_boxes ADD CONSTRAINT zalo_boxes_role_check CHECK (role IN ('main','command','room','score'));

ALTER TABLE public.match_boards ADD COLUMN IF NOT EXISTS filled_notice_at timestamp with time zone;

ALTER TABLE public.match_board_entries DROP CONSTRAINT IF EXISTS match_board_entries_virtual_identity_check;
ALTER TABLE public.match_board_entries ADD CONSTRAINT match_board_entries_virtual_identity_check CHECK (
  NOT is_virtual OR (
    zalo_uid IS NULL AND zalo_name = '' AND source_group_id = ''
    AND team_id IS NULL AND team_link_key IS NULL
    AND approved_at IS NULL AND link_sent_at IS NULL
  )
);
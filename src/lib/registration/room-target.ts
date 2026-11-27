export function matchingRoom<T extends { kind: string | null; time_slot: string | null; board_no: number | null; group_id: string | null }>(board: { kind: string; time_slot: string | null; board_no: number }, rooms: T[]): T | undefined {
  return rooms.find((r) => r.kind === board.kind && r.time_slot === board.time_slot && r.board_no === board.board_no && !!r.group_id);
}
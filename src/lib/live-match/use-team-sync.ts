import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";

import type { LiveEditorState } from "./board";
import { teamKey } from "./standings";
import { mergeSharedTeams, teamsForSlot } from "./team-sharing";
import { getMainTeamCollectionFn, listSharedTeamsFn } from "./team-sharing.functions";

/** The admin's main sign-up list (same on every device) and its joined teams, refreshed every few seconds. */
export function useMainTeams() {
  const [access, setAccess] = useState<{ id: string; key: string } | null>(null);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const load = async () => {
    const main = await getMainTeamCollectionFn();
    setAccess({ id: main.id, key: main.key });
    setOpen(main.open);
    return main;
  };
  useEffect(() => {
    load().catch((e) => setError(e instanceof Error ? e.message : "Không tải được link đăng ký chung."));
  }, []);
  const teams = useQuery({
    queryKey: ["shared-teams", access?.id],
    queryFn: () => listSharedTeamsFn({ data: access! }),
    enabled: !!access,
    refetchInterval: 8000,
    retry: 1,
  });
  return { access, open, setOpen, load, teams, error };
}

/**
 * Keeps the live editor in step with registrations: the teams that joined the picked time slot
 * (or every joined team when none is picked) bring their logo, short name and members.
 */
export function useRegisteredTeamSync(state: LiveEditorState, update: (fn: (s: LiveEditorState) => LiveEditorState) => void) {
  const main = useMainTeams();
  const managedKeys = useRef<string[]>([]);
  const data = main.teams.data;
  useEffect(() => {
    if (!data) return;
    const selected = teamsForSlot(data.teams, state.timeSlot);
    const previous = [...new Set([...managedKeys.current, ...data.teams.map((team) => teamKey(team.game_name))])];
    managedKeys.current = selected.map((team) => teamKey(team.game_name));
    update((s) => {
      const logos = { ...s.logos }, names = { ...s.names }, members = { ...s.members };
      for (const key of previous) { delete logos[key]; delete names[key]; delete members[key]; }
      return mergeSharedTeams({ ...s, logos, names, members, roster: s.roster.filter((name) => !previous.includes(teamKey(name))) }, selected);
    });
  }, [data, state.timeSlot, update]);
  return { joined: data ? teamsForSlot(data.teams, state.timeSlot).length : null, error: main.error || (main.teams.isError ? "Không nhận được cập nhật đăng ký." : "") };
}

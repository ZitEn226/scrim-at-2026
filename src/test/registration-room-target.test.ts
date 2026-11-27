import { expect, it } from "vitest";
import { matchingRoom } from "@/lib/registration/room-target";
const rooms = [
  {kind:"thuong",time_slot:"13H",board_no:2,group_id:"thuong-13-B2"},
  {kind:"giai",time_slot:"15H",board_no:2,group_id:"giai-15-B2"},
  {kind:"giai",time_slot:"13H",board_no:1,group_id:"giai-13-B1"},
  {kind:"giai",time_slot:"13H",board_no:2,group_id:"giai-13-B2"},
];
it("never sends tournament files to regular rooms",()=>{
  expect(matchingRoom({kind:"giai",time_slot:"13H",board_no:2},rooms)?.group_id).toBe("giai-13-B2");
});
it("never sends one slot's files to another slot",()=>{
  expect(matchingRoom({kind:"giai",time_slot:"15H",board_no:2},rooms)?.group_id).toBe("giai-15-B2");
});
it("keeps B1 and B2 independent",()=>{
  expect(matchingRoom({kind:"giai",time_slot:"13H",board_no:1},rooms)?.group_id).toBe("giai-13-B1");
});
it("missing destination holds files instead of falling back",()=>{
  expect(matchingRoom({kind:"giai",time_slot:"13H",board_no:3},rooms)).toBeUndefined();
});
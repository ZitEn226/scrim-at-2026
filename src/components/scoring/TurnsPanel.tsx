import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Check, Loader2, Minus, Plus, Search, X } from "lucide-react";
import { toast } from "sonner";

import { Panel } from "@/components/AppNav";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { TD_BUY } from "@/lib/scoring/td";
import { decidePurchaseFn, grantTurnsFn, listPurchasesFn, listTurnsFn } from "@/lib/scoring/td.functions";

const errMsg = (e: unknown) => (e instanceof Error ? e.message : "Có lỗi, thử lại.");

const STATUS: Record<string, string> = { pending: "Chờ xác nhận", confirmed: "Đã cộng lượt", rejected: "Đã từ chối" };
const timeOf = (iso: string) => new Date(iso).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" });

/** Members' "/mualuot" purchases: admin checks the bill and the bank, then confirms → turns are added automatically. */
function Purchases({ onDone }: { onDone: () => void }) {
  const list = useQuery({ queryKey: ["td-purchases"], queryFn: () => listPurchasesFn(), refetchInterval: 10_000 });
  const [busy, setBusy] = useState("");
  const decide = async (id: string, ok: boolean) => {
    if (!ok && !confirm("Từ chối giao dịch này? Người chơi sẽ được báo là chưa thấy tiền về.")) return;
    setBusy(id);
    try {
      const r = await decidePurchaseFn({ data: { id, ok } });
      toast.success(ok ? `Đã cộng lượt — người chơi đang có ${r.balance ?? "?"} lượt. Bot sẽ báo trong box.` : "Đã từ chối giao dịch.");
      await list.refetch();
      onDone();
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(""); }
  };
  const rows = list.data ?? [];
  const waiting = rows.filter((r) => r.status === "pending").length;
  return (
    <div className="mb-5">
      <h3 className="mb-2 font-display text-lg font-black uppercase">Giao dịch mua lượt {waiting ? <span className="text-primary">({waiting} chờ)</span> : null}</h3>
      {list.isLoading ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Đang tải…</p>
      ) : !rows.length ? (
        <p className="text-sm text-muted-foreground">Chưa có giao dịch. Người chơi gõ <code>/mualuot</code> trong box để mua.</p>
      ) : (
        <ul className="space-y-1.5">
          {rows.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-3 rounded-md border border-border px-2.5 py-2 text-sm">
              {p.bill_url ? (
                <a href={p.bill_url} target="_blank" rel="noreferrer" className="shrink-0" aria-label="Xem ảnh bill"><img src={p.bill_url} alt="Ảnh bill" className="size-14 rounded object-cover" loading="lazy" /></a>
              ) : (
                <span className="grid size-14 shrink-0 place-items-center rounded border border-dashed border-border text-[10px] text-muted-foreground">Chưa có bill</span>
              )}
              <span className="min-w-0 flex-1">
                <b>{p.name || "(chưa rõ tên)"}</b> <span className="text-[11px] text-muted-foreground">Zalo {p.uid}</span>
                <span className="block text-xs text-muted-foreground">Nội dung CK: <b className="text-foreground">LUOT {p.code}</b> · {p.amount_k}K → {p.turns} lượt · {timeOf(p.created_at)}</span>
              </span>
              {p.status === "pending" ? (
                <>
                  <Button size="sm" variant="neon" disabled={busy === p.id} onClick={() => void decide(p.id, true)}><Check /> Xác nhận +{p.turns}</Button>
                  <Button size="icon" variant="ghost" className="size-8" aria-label="Từ chối giao dịch" disabled={busy === p.id} onClick={() => void decide(p.id, false)}><X /></Button>
                </>
              ) : (
                <span className={p.status === "confirmed" ? "text-xs text-primary" : "text-xs text-muted-foreground"}>{STATUS[p.status] ?? p.status}</span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Scoring turns of each member: search, then add a bought pack or correct by hand. */
export function TurnsPanel() {
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const [amount, setAmount] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState("");
  const list = useQuery({ queryKey: ["td-turns", search], queryFn: () => listTurnsFn({ data: { q: search } }) });

  const grant = async (uid: string, delta: number) => {
    if (!Number.isInteger(delta) || !delta) { toast.error("Nhập số lượt."); return; }
    setBusy(uid);
    try {
      const r = await grantTurnsFn({ data: { uid, delta } });
      toast.success(`${delta > 0 ? "Đã cộng" : "Đã trừ"} ${Math.abs(delta)} lượt — còn ${r.balance} lượt.`);
      setAmount((a) => ({ ...a, [uid]: "" }));
      await list.refetch();
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(""); }
  };

  return (
    <Panel title="Lượt tính điểm">
      <p className="mb-3 text-xs text-muted-foreground">
        Gói mua: <b>{TD_BUY.price} = {TD_BUY.turns} lượt</b>. Người chơi gõ <code>/mualuot</code> → chuyển khoản → gửi ảnh bill; tiền về thì bấm <b>Xác nhận</b> bên dưới, lượt được cộng và bot báo trong box. Trên Zalo admin cũng có thể reply tin người chơi bằng <code>/congluot</code> (+{TD_BUY.turns}), <code>/congluot 10</code> hoặc <code>/truluot 3</code>.
      </p>
      <Purchases onDone={() => void list.refetch()} />
      <h3 className="mb-2 font-display text-lg font-black uppercase">Cộng / trừ tay</h3>
      <form className="mb-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); setSearch(q.trim()); }}>
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tên Zalo hoặc Zalo ID" aria-label="Tìm người chơi" />
        <Button type="submit" variant="outline"><Search /> Tìm</Button>
        {/^\d{3,30}$/.test(q.trim()) && <Button type="button" variant="neon" disabled={busy === q.trim()} onClick={() => void grant(q.trim(), TD_BUY.turns)}><Plus /> {TD_BUY.turns} cho ID này</Button>}
      </form>
      {list.isLoading ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Đang tải…</p>
      ) : !list.data?.length ? (
        <p className="text-sm text-muted-foreground">{search ? "Không thấy ai. Nhập đúng Zalo ID (gõ /id trong box) để cộng lượt cho người mới." : "Chưa có ai có lượt."}</p>
      ) : (
        <ul className="space-y-1.5">
          {list.data.map((r) => (
            <li key={r.uid} className="flex flex-wrap items-center gap-2 rounded-md border border-border px-2.5 py-2 text-sm">
              <span className="min-w-0 flex-1 truncate"><b>{r.name || "(chưa rõ tên)"}</b> <span className="text-[11px] text-muted-foreground">Zalo {r.uid}</span></span>
              <span className="font-display text-lg font-black tabular-nums text-primary">{r.balance}</span>
              <Input className="h-8 w-20" inputMode="numeric" placeholder="Số" aria-label={`Số lượt cho ${r.name || r.uid}`} value={amount[r.uid] ?? ""} onChange={(e) => setAmount((a) => ({ ...a, [r.uid]: e.target.value.replace(/\D/g, "") }))} />
              <Button size="icon" variant="outline" className="size-8" aria-label="Trừ lượt" disabled={busy === r.uid} onClick={() => void grant(r.uid, -Number(amount[r.uid] || 0))}><Minus /></Button>
              <Button size="icon" variant="outline" className="size-8" aria-label="Cộng lượt" disabled={busy === r.uid} onClick={() => void grant(r.uid, Number(amount[r.uid] || 0))}><Plus /></Button>
              <Button size="sm" variant="neon" disabled={busy === r.uid} onClick={() => void grant(r.uid, TD_BUY.turns)}>+{TD_BUY.turns}</Button>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

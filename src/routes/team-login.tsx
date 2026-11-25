import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Loader2, LogIn } from "lucide-react";

import { RegShell } from "@/components/reg/RegShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { teamLoginFn } from "@/lib/live-match/team-sharing.functions";

export const Route = createFileRoute("/team-login")({
  head: () => ({ meta: [
    { title: "Đăng nhập team — Custom AT" },
    { name: "description", content: "Thành viên đăng nhập bằng tên đăng nhập và mật khẩu của team để sửa logo, tên và thành viên." },
    { property: "og:title", content: "Đăng nhập team — Custom AT" },
    { property: "og:description", content: "Đăng nhập để sửa thông tin team Custom AT." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex, nofollow" },
    { name: "referrer", content: "no-referrer" },
  ] }),
  component: TeamLoginPage,
});

function TeamLoginPage() {
  const [loginName, setLoginName] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submit = async () => {
    setBusy(true); setError("");
    try {
      const res = await teamLoginFn({ data: { loginName, password } });
      // the edit key travels in the hash, like the private edit link, so it never reaches server logs
      window.location.assign(`/team/${res.id}#${res.key}`);
    } catch (e) { setError(e instanceof Error ? e.message : "Không đăng nhập được."); setBusy(false); }
  };
  return (
    <RegShell kicker="Custom AT · Thành viên team" title="Đăng nhập" accent="Team">
      <form className="rg-panel mx-auto max-w-md space-y-5 p-6 sm:p-8" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <span className="rg-tag">Sửa thông tin team</span>
        <p className="rg-note text-sm">Dùng tên đăng nhập và mật khẩu đội trưởng đã đặt (VD: <b>AT</b>, đội trùng tên là <b>AT1</b>, <b>AT2</b>…).</p>
        <div className="space-y-2">
          <label htmlFor="team-login-name" className="rg-label">Tên đăng nhập team</label>
          <Input id="team-login-name" value={loginName} onChange={(e) => setLoginName(e.target.value)} autoComplete="username" autoCapitalize="characters" maxLength={30} required disabled={busy} className="rg-input" />
        </div>
        <div className="space-y-2">
          <label htmlFor="team-login-pass" className="rg-label">Mật khẩu</label>
          <Input id="team-login-pass" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" maxLength={64} required disabled={busy} className="rg-input normal-case" />
        </div>
        {error && <p role="alert" className="rg-note text-sm">{error}</p>}
        <Button type="submit" variant="neon" className="rg-sweep h-14 w-full text-lg" disabled={busy}>{busy ? <Loader2 className="animate-spin" /> : <LogIn />} Đăng nhập</Button>
        <p className="rg-hint">Quên mật khẩu? Dùng link chỉnh sửa riêng của team hoặc nhờ admin xoá mật khẩu. <Link to="/" className="underline">Về trang chủ</Link></p>
      </form>
    </RegShell>
  );
}

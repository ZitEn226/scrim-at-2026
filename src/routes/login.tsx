import { useState } from "react";
import { createFileRoute, useNavigate, useRouter } from "@tanstack/react-router";
import { Loader2, LogIn } from "lucide-react";

import { RegShell } from "@/components/reg/RegShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { adminLoginFn } from "@/lib/admin/admin.functions";

export const Route = createFileRoute("/login")({
  validateSearch: (s: Record<string, unknown>) => ({
    next: typeof s["next"] === "string" && s["next"].startsWith("/") && !s["next"].startsWith("//") ? s["next"] : undefined,
  }),
  head: () => ({ meta: [
    { title: "Đăng nhập admin — Custom AT" },
    { name: "description", content: "Khu vực quản trị Custom AT: bảng điểm, link đăng ký team và sự kiện." },
    { property: "og:title", content: "Đăng nhập admin — Custom AT" },
    { property: "og:description", content: "Khu vực quản trị Custom AT." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex, nofollow" },
  ] }),
  component: LoginPage,
});

function LoginPage() {
  const { next } = Route.useSearch();
  const navigate = useNavigate();
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submit = async () => {
    setBusy(true); setError("");
    try {
      const res = await adminLoginFn({ data: { username, password } });
      if (!res.ok) { setError("Sai tên đăng nhập hoặc mật khẩu."); return; }
      await router.invalidate();
      if (next) await router.history.push(next);
      else await navigate({ to: "/" });
    } catch (e) { setError(e instanceof Error ? e.message : "Không đăng nhập được."); }
    finally { setBusy(false); }
  };
  return (
    <RegShell kicker="Custom AT · Khu vực quản trị" title="Admin" accent="Login">
      <form className="rg-panel mx-auto max-w-md space-y-5 p-6 sm:p-8" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <span className="rg-tag">Đăng nhập</span>
        <div className="space-y-2">
          <label htmlFor="admin-user" className="rg-label">Tên đăng nhập</label>
          <Input id="admin-user" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" required disabled={busy} className="rg-input normal-case" />
        </div>
        <div className="space-y-2">
          <label htmlFor="admin-pass" className="rg-label">Mật khẩu</label>
          <Input id="admin-pass" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required disabled={busy} className="rg-input normal-case" />
        </div>
        {error && <p role="alert" className="rg-note text-sm">{error}</p>}
        <Button type="submit" variant="neon" className="rg-sweep h-14 w-full text-lg" disabled={busy}>{busy ? <Loader2 className="animate-spin" /> : <LogIn />} Đăng nhập</Button>
      </form>
    </RegShell>
  );
}

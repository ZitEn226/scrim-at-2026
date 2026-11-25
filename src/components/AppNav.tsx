import { Link, useNavigate, useRouter, useRouterState } from "@tanstack/react-router";
import { BookOpen, Bot, CalendarClock, Calculator, Clapperboard, Gift, Images, LogOut, Menu, Palette, Radio, Trophy, UserCog, Users, X } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";

import { adminLogoutFn } from "@/lib/admin/admin.functions";

import logoAsset from "@/assets/live/custom-at-logo.png.asset.json";
import { cn } from "@/lib/utils";

/** Admin tabs, grouped by job so the bar stays short; every tab is its own page. */
export const NAV_GROUPS = [
  {
    label: "Thi đấu",
    links: [
      { to: "/live", label: "Điều khiển LIVE", icon: Radio },
      { to: "/bang-vang", label: "Bảng vàng", icon: Trophy },
      { to: "/shorts", label: "Shorts", icon: Clapperboard },
    ],
  },
  {
    label: "Team",
    links: [
      { to: "/dang-ky", label: "Đăng ký", icon: Users },
      { to: "/sua-team", label: "Sửa team", icon: UserCog },
      { to: "/code-ten", label: "Code tên", icon: Palette },
      { to: "/logo-bang", label: "Logo phòng thường", icon: Images },
    ],
  },
  {
    label: "Zalo",
    links: [
      { to: "/bang-zalo", label: "Bot Zalo", icon: Bot },
      { to: "/tinh-diem", label: "Tính điểm /td", icon: Calculator },
      { to: "/su-kien", label: "Sự kiện", icon: Gift },
    ],
  },
  {
    label: "Trợ giúp",
    links: [
      { to: "/huong-dan", label: "Hướng dẫn", icon: BookOpen },
    ],
  },
] as const;

/** Admin top bar: logo, current tab and a menu button that drops a vertical, grouped tab list. */
export function AppNav() {
  const navigate = useNavigate();
  const router = useRouter();
  const path = useRouterState({ select: (s) => s.location.pathname });
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
  const allLinks: readonly { to: string; label: string; icon: typeof Radio }[] = NAV_GROUPS.flatMap((g) => [...g.links]);
  const current = allLinks.find((l) => l.to === path);
  const logout = async () => {
    await adminLogoutFn();
    await router.invalidate();
    await navigate({ to: "/login", search: { next: undefined }, replace: true });
  };
  return (
    <header className="sticky top-0 z-40 border-b border-border/50 bg-background/95">
      <div className="mx-auto flex max-w-[1720px] items-center gap-3 px-4 py-2">
        <button type="button" onClick={() => setOpen((v) => !v)} className="ad-menu-btn" aria-expanded={open} aria-controls="admin-menu" aria-label={open ? "Đóng menu" : "Mở menu"}>
          {open ? <X className="size-5" /> : <Menu className="size-5" />}
          <span className="hidden sm:inline">Menu</span>
        </button>
        <Link to="/live" className="flex shrink-0 items-center gap-2.5">
          <img src={logoAsset.url} alt="Custom AT" className="size-9 object-contain" />
          <span className="font-ffws text-lg font-black italic uppercase tracking-wide">
            <span className="text-chrome">Custom AT</span> <span className="text-primary">Control</span>
          </span>
        </Link>
        {current ? (
          <span className="hidden min-w-0 items-center gap-1.5 truncate text-sm font-bold uppercase text-muted-foreground md:flex">
            <current.icon className="size-4 text-primary" /> {current.label}
          </span>
        ) : null}
        <button type="button" onClick={logout} className="ml-auto flex items-center gap-1.5 rounded-full px-3 py-1.5 font-display text-sm font-bold uppercase tracking-wide text-muted-foreground transition-colors hover:text-primary" aria-label="Đăng xuất admin">
          <LogOut className="size-4" /> <span className="hidden sm:inline">Thoát</span>
        </button>
      </div>
      {open ? (
        <>
          <button type="button" className="ad-menu-scrim" aria-label="Đóng menu" onClick={() => setOpen(false)} />
          <nav id="admin-menu" className="ad-menu" aria-label="Chọn tab">
            {NAV_GROUPS.map((g) => (
              <div key={g.label} role="group" aria-label={g.label} className="ad-menu-group">
                <div className="ad-menu-label">{g.label}</div>
                {g.links.map((l) => (
                  <Link key={l.to} to={l.to} activeOptions={{ exact: true }} className="ad-menu-item" activeProps={{ className: "ad-menu-item-on" }}>
                    <l.icon className="size-4" /> {l.label}
                  </Link>
                ))}
              </div>
            ))}
          </nav>
        </>
      ) : null}
    </header>
  );
}

/** Page frame for every admin tab: nav, a title block and the content. */
export function AdminPage({ kicker, title, accent, intro, children, wide = false }: { kicker: string; title: string; accent?: string; intro?: ReactNode; children: ReactNode; wide?: boolean }) {
  return (
    <div className="min-h-screen">
      <AppNav />
      <main className={cn("mx-auto space-y-6 px-4 py-8", wide ? "max-w-[1720px]" : "max-w-6xl")}>
        <section className="ad-head">
          <div className="ad-kicker"><CalendarClock className="size-3.5" /> {kicker}<span className="ad-kicker-rule" /></div>
          <h1 className="ad-title">
            <span className="ad-title-main">{title}</span> {accent && <span className="ad-title-accent">{accent}</span>}
          </h1>
          {intro && <p className="ad-intro mt-3 max-w-3xl text-sm text-muted-foreground">{intro}</p>}
        </section>
        {children}
      </main>
    </div>
  );
}

/** Live-board plate (charcoal, hairline, red edge) with a brush-underlined heading, used inside admin tabs. */
export function Panel({ title, action, children, className }: { title: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn("ad-panel p-5", className)}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="ad-panel-title">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

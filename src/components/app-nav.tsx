"use client";

import Link from "next/link";
import { signOut } from "next-auth/react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  navLinksAvailableWidth,
  nextNavCompactState,
} from "@/components/nav-collapse";
import { useOptimisticPathname } from "@/components/navigation-progress";
import { useCrmPermissions } from "@/lib/access/client";
import {
  BookMarked,
  BookOpen,
  ChevronDown,
  ClipboardList,
  FileText,
  Landmark,
  LayoutDashboard,
  LogOut,
  Menu,
  Megaphone,
  NotebookTabs,
  Package,
  PhoneCall,
  Receipt,
  Settings2,
  Target,
  Truck,
  Users,
  Warehouse,
  X,
} from "lucide-react";

type NavItem = {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
};

const overview: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/leads", label: "Leads", icon: Target },
  { href: "/telemarketing", label: "Telemarketing", icon: PhoneCall },
  { href: "/campaigns", label: "Campaigns", icon: Megaphone },
];

const sales: NavItem[] = [
  { href: "/quotes", label: "Quotes", icon: FileText },
  { href: "/proformas", label: "Proformas", icon: ClipboardList },
  { href: "/invoices", label: "Invoices", icon: Receipt },
];

const ledger: NavItem[] = [
  { href: "/clients", label: "Clients", icon: Users },
  { href: "/vendors", label: "Vendors", icon: Truck },
];

const operations: NavItem[] = [
  { href: "/products", label: "Products", icon: Package },
  { href: "/inventory", label: "Inventory", icon: Warehouse },
  { href: "/knowledge", label: "Knowledge", icon: BookMarked },
];

const finance: NavItem[] = [
  { href: "/accounting", label: "Books", icon: BookOpen },
  { href: "/gst", label: "GST", icon: Landmark },
];

const desktopNavLinks: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/leads", label: "Leads", icon: Target },
  { href: "/telemarketing", label: "Telemarketing", icon: PhoneCall },
  { href: "/campaigns", label: "Campaigns", icon: Megaphone },
  ...sales,
  ...operations,
  ...finance,
];

function adminItemsFor(opts: {
  canManageUsers: boolean;
  canManageAssignmentRules: boolean;
  canManageVendors: boolean;
}): NavItem[] {
  return [
    ...(opts.canManageVendors
      ? [{ href: "/admin/vendors", label: "Vendor mapping", icon: Settings2 }]
      : []),
    ...(opts.canManageUsers
      ? [{ href: "/admin/users", label: "Users", icon: Users }]
      : []),
    ...(opts.canManageAssignmentRules
      ? [{ href: "/leads/assignment-rules", label: "Assignment rules", icon: Settings2 }]
      : []),
  ];
}

function isAdminActive(pathname: string, items: NavItem[]) {
  return items.some((item) => isActive(pathname, item.href));
}

function isActive(pathname: string, href: string) {
  return (
    pathname === href ||
    pathname.startsWith(`${href}/`) ||
    (href === "/leads" &&
      (pathname.startsWith("/leads") ||
        pathname.startsWith("/rfq/") ||
        pathname === "/inbox"))
  );
}

function isLedgerActive(pathname: string) {
  return ledger.some((item) => isActive(pathname, item.href));
}

function initialsFromIdentity(name?: string | null, email?: string | null) {
  const source = name?.trim() || email?.split("@")[0] || "";
  if (!source) return "Q";
  const parts = source.split(/[._\s-]+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return source.slice(0, 2).toUpperCase();
}

function displayNameFrom(name?: string | null, email?: string | null) {
  if (name?.trim()) return name.trim();
  if (!email) return "Account";
  const local = email.split("@")[0] || email;
  return local
    .split(/[._-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function ProfileAvatar({
  initials,
  size = "md",
  tone = "onDark",
}: {
  initials: string;
  size?: "sm" | "md";
  tone?: "onDark" | "onLight";
}) {
  return (
    <span
      className={`flex shrink-0 items-center justify-center rounded-full font-semibold tracking-wide ${
        size === "sm" ? "h-8 w-8 text-[11px]" : "h-9 w-9 text-xs"
      } ${
        tone === "onLight"
          ? "bg-mid-green text-background"
          : "bg-background text-dark-primary"
      }`}
    >
      {initials}
    </span>
  );
}

function NavLink({
  item,
  pathname,
  onClick,
  compact = false,
}: {
  item: NavItem;
  pathname: string;
  onClick?: () => void;
  compact?: boolean;
}) {
  const active = isActive(pathname, item.href);
  const Icon = item.icon;

  return (
    <Link
      href={item.href}
      prefetch={false}
      onClick={onClick}
      className={`inline-flex shrink-0 items-center gap-2 rounded-lg transition ${
        compact ? "w-full px-3 py-2.5 text-sm" : "px-2.5 py-1.5 text-[13px]"
      } ${
        active
          ? "bg-background/18 text-background shadow-[inset_0_0_0_1px_rgba(245,241,232,0.16)]"
          : compact
            ? "text-background/90 hover:bg-background/10 hover:text-background"
            : "text-[#d7eadc] hover:bg-background/10 hover:text-background"
      }`}
    >
      <Icon className={compact ? "h-4 w-4" : "h-3.5 w-3.5"} strokeWidth={1.6} />
      {item.label}
    </Link>
  );
}

function NavDropdown({
  pathname,
  onNavigate,
  label,
  icon: GroupIcon,
  items,
  active,
}: {
  pathname: string;
  onNavigate?: () => void;
  label: string;
  icon: typeof LayoutDashboard;
  items: NavItem[];
  active: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [menuPos, setMenuPos] = useState({ top: 0, left: 0 });
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const closeTimer = useRef<number | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  function clearCloseTimer() {
    if (closeTimer.current != null) {
      window.clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  }

  function updatePosition() {
    const button = buttonRef.current;
    if (!button) return;
    const rect = button.getBoundingClientRect();
    setMenuPos({
      top: rect.bottom + 6,
      left: Math.max(8, rect.left),
    });
  }

  function openMenu() {
    clearCloseTimer();
    updatePosition();
    setOpen(true);
  }

  function scheduleClose() {
    clearCloseTimer();
    // Menus render in a body portal, so the pointer often leaves this wrapper before
    // it reaches the menu — don't auto-close on hover leave (KAN-142).
  }

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
    function onReposition() {
      updatePosition();
    }
    window.addEventListener("resize", onReposition);
    window.addEventListener("scroll", onReposition, true);
    return () => {
      window.removeEventListener("resize", onReposition);
      window.removeEventListener("scroll", onReposition, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onPointer(e: MouseEvent) {
      const target = e.target as Node;
      if (buttonRef.current?.contains(target)) return;
      if (menuRef.current?.contains(target)) return;
      setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      setOpen(false);
    }
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
      clearCloseTimer();
    };
  }, [open]);

  const menu =
    mounted && open
      ? createPortal(
          <div
            ref={menuRef}
            role="menu"
            style={{ top: menuPos.top, left: menuPos.left }}
            className="fixed z-[100] max-h-[70vh] min-w-[13rem] overflow-y-auto overflow-x-hidden rounded-xl border border-dark-primary/10 bg-white py-1 text-dark-primary shadow-[0_12px_40px_rgba(11,43,38,0.22)]"
          >
            {items.map((item) => {
              const Icon = item.icon;
              const itemActive = isActive(pathname, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch={false}
                  role="menuitem"
                  onClick={() => {
                    setOpen(false);
                    onNavigate?.();
                  }}
                  className={`flex items-center gap-2 px-3 py-2.5 text-sm transition ${
                    itemActive
                      ? "bg-dark-primary/8 font-medium text-dark-primary"
                      : "text-dark-primary/90 hover:bg-dark-primary/5"
                  }`}
                >
                  <Icon className="h-4 w-4 text-mid-green" strokeWidth={1.6} />
                  {item.label}
                </Link>
              );
            })}
          </div>,
          document.body
        )
      : null;

  return (
    <div className="relative shrink-0">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => {
          if (open) {
            setOpen(false);
            return;
          }
          openMenu();
        }}
        aria-expanded={open}
        aria-haspopup="menu"
        className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[13px] transition ${
          active || open
            ? "bg-background/15 text-background shadow-[inset_0_0_0_1px_rgba(245,241,232,0.08)]"
            : "text-[#d7eadc] hover:bg-background/10 hover:text-background"
        }`}
      >
        <GroupIcon className="h-3.5 w-3.5" strokeWidth={1.6} />
        {label}
        <ChevronDown
          className={`h-3 w-3 transition ${open ? "rotate-180" : ""}`}
          strokeWidth={1.8}
        />
      </button>
      {menu}
    </div>
  );
}

function LedgerDropdown({
  pathname,
  onNavigate,
}: {
  pathname: string;
  onNavigate?: () => void;
}) {
  return (
    <NavDropdown
      pathname={pathname}
      onNavigate={onNavigate}
      label="Ledger"
      icon={NotebookTabs}
      items={ledger}
      active={isLedgerActive(pathname)}
    />
  );
}

export function AppNav({
  email: userEmail,
  name: userName,
}: {
  email: string;
  name?: string | null;
}) {
  const perms = useCrmPermissions();
  const admin = adminItemsFor({
    canManageUsers: perms.canManageUsers,
    canManageAssignmentRules: perms.canManageAssignmentRules,
    canManageVendors: perms.canManageVendors,
  });
  const groups = [
    { title: "Overview", items: overview },
    { title: "Sales", items: sales },
    { title: "Ledger", items: ledger },
    { title: "Operations", items: operations },
    { title: "Finance", items: finance },
    ...(admin.length > 0 ? [{ title: "Admin", items: admin }] : []),
  ];
  const displayName = displayNameFrom(userName, userEmail);
  const initials = initialsFromIdentity(userName, userEmail);
  const pathname = useOptimisticPathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [userOpen, setUserOpen] = useState(false);
  const [userMenuPos, setUserMenuPos] = useState({ top: 0, left: 0 });
  const [menuPath, setMenuPath] = useState(pathname);
  // Start compact so SSR/first paint match the sidebar chrome instead of the
  // full top-link row, which cannot fit on typical laptop widths.
  const [compactNav, setCompactNav] = useState(true);
  const [navLayoutReady, setNavLayoutReady] = useState(false);
  const [mounted, setMounted] = useState(false);
  const compactRef = useRef(true);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const userButtonRef = useRef<HTMLButtonElement>(null);
  const userMenuPanelRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const navMeasureRef = useRef<HTMLDivElement>(null);
  const userSlotMeasureRef = useRef<HTMLDivElement>(null);
  const userSlotRef = useRef<HTMLDivElement>(null);
  const brandRef = useRef<HTMLAnchorElement>(null);

  useLayoutEffect(() => {
    setMounted(true);
  }, []);

  if (pathname !== menuPath) {
    setMenuPath(pathname);
    setMobileOpen(false);
    setUserOpen(false);
  }

  function updateUserMenuPosition() {
    const button = userButtonRef.current;
    if (!button) return;
    const rect = button.getBoundingClientRect();
    const menuWidth = 260;
    setUserMenuPos({
      top: rect.bottom + 16,
      left: Math.max(8, Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - 8)),
    });
  }

  useLayoutEffect(() => {
    if (!userOpen) return;
    updateUserMenuPosition();
    function onReposition() {
      updateUserMenuPosition();
    }
    window.addEventListener("resize", onReposition);
    window.addEventListener("scroll", onReposition, true);
    return () => {
      window.removeEventListener("resize", onReposition);
      window.removeEventListener("scroll", onReposition, true);
    };
  }, [userOpen]);

  useEffect(() => {
    function onPointer(e: MouseEvent) {
      const target = e.target as Node;
      if (userMenuRef.current?.contains(target)) return;
      if (userMenuPanelRef.current?.contains(target)) return;
      setUserOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      if (!userOpen && !mobileOpen) return;
      setUserOpen(false);
      setMobileOpen(false);
    }
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [userOpen, mobileOpen]);

  useEffect(() => {
    document.body.style.overflow = mobileOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [mobileOpen]);

  useLayoutEffect(() => {
    const bar = barRef.current;
    const measure = navMeasureRef.current;
    const brand = brandRef.current;
    const userSlotMeasure = userSlotMeasureRef.current;
    if (!bar || !measure || !brand || !userSlotMeasure) return;

    const sync = () => {
      const needed = measure.scrollWidth;
      if (bar.clientWidth <= 0 || needed <= 0) return;
      const available = navLinksAvailableWidth(
        bar.clientWidth,
        brand.offsetWidth,
        userSlotMeasure.offsetWidth
      );
      const next = nextNavCompactState(compactRef.current, needed, available);
      if (next !== compactRef.current) {
        compactRef.current = next;
        setCompactNav(next);
      }
      setNavLayoutReady(true);
    };

    let raf = 0;
    const schedule = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(sync);
    };

    sync();
    const ro = new ResizeObserver(schedule);
    ro.observe(bar);
    ro.observe(measure);
    ro.observe(brand);
    ro.observe(userSlotMeasure);
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener("resize", schedule);
    };
  }, []);

  // Insert Ledger after Invoices on desktop.
  const ledgerInsertAfter = "/invoices";
  const showInlineNav = navLayoutReady && !compactNav;
  const showCompactNav = !showInlineNav;

  return (
    <header className="sticky top-0 z-40 shrink-0 border-b border-white/10 bg-dark-secondary/95 text-background backdrop-blur-md">
      <div
        ref={barRef}
        className="flex h-14 min-w-0 items-center gap-1.5 overflow-x-hidden px-2 sm:gap-2 sm:px-4 lg:px-5"
      >
        {showCompactNav ? (
          <button
            type="button"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-background/90 outline-none ring-mid-green/60 hover:bg-background/10 hover:text-background focus-visible:ring-2"
            onClick={() => setMobileOpen((open) => !open)}
            aria-expanded={mobileOpen}
            aria-controls="app-mobile-nav"
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
          >
            {mobileOpen ? (
              <X className="h-5 w-5" strokeWidth={1.6} />
            ) : (
              <Menu className="h-5 w-5" strokeWidth={1.6} />
            )}
          </button>
        ) : null}

        <Link
          ref={brandRef}
          href="/dashboard"
          className="mr-0.5 flex min-w-0 shrink items-center gap-2 sm:mr-1 sm:shrink-0 sm:gap-2.5"
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-mid-green text-sm font-semibold tracking-tight">
            Q
          </span>
          <span className="truncate text-[15px] font-semibold tracking-tight max-[400px]:sr-only">
            QuoteFlow
          </span>
        </Link>

        <nav
          className={`min-w-0 flex-1 items-center gap-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${
            showInlineNav ? "flex" : "pointer-events-none invisible absolute h-0 w-0 overflow-hidden"
          }`}
        >
          {desktopNavLinks.map((item) => (
            <span key={item.href} className="contents">
              <NavLink item={item} pathname={pathname} />
              {item.href === ledgerInsertAfter ? (
                <LedgerDropdown pathname={pathname} />
              ) : null}
            </span>
          ))}
          {admin.length > 0 ? (
            <NavDropdown
              pathname={pathname}
              label="Admin"
              icon={Settings2}
              items={admin}
              active={isAdminActive(pathname, admin)}
            />
          ) : null}
        </nav>

        <div
          aria-hidden
          className="pointer-events-none invisible absolute -left-[9999px] top-0 flex w-max items-center gap-0.5"
          ref={navMeasureRef}
        >
          {desktopNavLinks.map((item) => (
            <span key={item.href} className="contents">
              <NavLink item={item} pathname={pathname} />
              {item.href === ledgerInsertAfter ? (
                <LedgerDropdown pathname={pathname} />
              ) : null}
            </span>
          ))}
          {admin.length > 0 ? (
            <NavDropdown
              pathname={pathname}
              label="Admin"
              icon={Settings2}
              items={admin}
              active={isAdminActive(pathname, admin)}
            />
          ) : null}
        </div>

        <div
          aria-hidden
          ref={userSlotMeasureRef}
          className="pointer-events-none invisible absolute -left-[9999px] top-0 flex w-max shrink-0 items-center gap-1.5 pl-1"
        >
          <span className="inline-flex h-9 max-w-full shrink-0 items-center gap-2 rounded-full border border-white/12 bg-white/8 py-0.5 pl-0.5 pr-2.5">
            <ProfileAvatar initials={initials} size="sm" />
            <span className="hidden min-w-0 max-w-[10rem] sm:block">
              <span className="block truncate text-[13px] font-medium leading-tight text-background">
                {displayName}
              </span>
              <span className="block truncate text-[11px] leading-tight text-background/65">
                {userEmail}
              </span>
            </span>
            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-background/80" />
          </span>
        </div>

        <div
          ref={userSlotRef}
          className="relative z-10 ml-auto flex shrink-0 items-center gap-1.5 bg-dark-secondary pl-1"
        >
          <div className="relative" ref={userMenuRef}>
            <button
              ref={userButtonRef}
              type="button"
              onClick={() => {
                setUserOpen((open) => {
                  if (!open) updateUserMenuPosition();
                  return !open;
                });
              }}
              className={`inline-flex h-9 max-w-full shrink-0 items-center gap-2 rounded-full border py-0.5 pl-0.5 pr-2 outline-none transition focus-visible:ring-2 focus-visible:ring-mid-green/60 ${
                userOpen
                  ? "border-background/25 bg-background/15"
                  : "border-white/12 bg-white/8 hover:border-white/20 hover:bg-white/12"
              }`}
              aria-expanded={userOpen}
              aria-haspopup="menu"
              aria-label={`Account menu for ${displayName}`}
            >
              <ProfileAvatar initials={initials} size="sm" />
              <span className="hidden min-w-0 max-w-[10rem] text-left sm:block">
                <span className="block truncate text-[13px] font-medium leading-tight text-background">
                  {displayName}
                </span>
                {showInlineNav ? (
                  <span className="block truncate text-[11px] leading-tight text-background/65">
                    {userEmail}
                  </span>
                ) : null}
              </span>
              <ChevronDown
                className={`h-3.5 w-3.5 shrink-0 text-background/80 transition ${userOpen ? "rotate-180" : ""}`}
              />
            </button>
            {mounted && userOpen
              ? createPortal(
                  <div
                    ref={userMenuPanelRef}
                    role="menu"
                    style={{ top: userMenuPos.top, left: userMenuPos.left }}
                    className="fixed z-[100] w-[16.25rem] overflow-hidden rounded-2xl border border-dark-primary/10 bg-background p-1.5 text-dark-primary shadow-[0_16px_40px_rgba(11,43,38,0.2)]"
                  >
                    <div className="flex items-center gap-2.5 rounded-xl bg-dark-primary/[0.04] px-2.5 py-2.5">
                      <ProfileAvatar initials={initials} tone="onLight" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">{displayName}</p>
                        <p className="truncate text-xs text-mid-green">{userEmail || "Account"}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => signOut({ callbackUrl: "/login" })}
                      className="mt-1 flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium hover:bg-dark-primary/5"
                    >
                      <LogOut className="h-4 w-4 text-mid-green" strokeWidth={1.6} />
                      Sign out
                    </button>
                  </div>,
                  document.body
                )
              : null}
          </div>
        </div>
      </div>

      {mounted && mobileOpen && showCompactNav
        ? createPortal(
            <div className="fixed inset-0 z-[200]">
              <button
                type="button"
                aria-label="Close menu"
                className="absolute inset-0 bg-dark-primary/60"
                onClick={() => setMobileOpen(false)}
              />
              <aside
                id="app-mobile-nav"
                role="dialog"
                aria-modal="true"
                aria-label="Main menu"
                className="relative flex h-dvh w-80 max-w-[min(85vw,20rem)] flex-col bg-dark-secondary text-background shadow-2xl"
              >
                <div className="flex h-14 shrink-0 items-center justify-between border-b border-white/10 px-4">
                  <span className="flex items-center gap-2.5 text-[15px] font-semibold">
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-mid-green text-sm">
                      Q
                    </span>
                    QuoteFlow
                  </span>
                  <button
                    type="button"
                    className="rounded-lg p-2 text-background/85 hover:bg-background/10 hover:text-background"
                    onClick={() => setMobileOpen(false)}
                    aria-label="Close menu"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
                <nav className="app-nav-drawer-scroll min-h-0 flex-1 overflow-y-auto px-3 py-4 [scrollbar-color:rgba(245,241,232,0.38)_transparent] [scrollbar-width:thin] [&::-webkit-scrollbar]:w-2 [&::-webkit-scrollbar-button]:hidden [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-background/35 [&::-webkit-scrollbar-track]:bg-transparent">
                  {groups.map((group) => (
                    <div key={group.title} className="mb-5">
                      <p className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wide text-background/85">
                        {group.title}
                      </p>
                      <div className="flex flex-col gap-0.5">
                        {group.items.map((item) => (
                          <NavLink
                            key={item.href}
                            item={item}
                            pathname={pathname}
                            compact
                            onClick={() => setMobileOpen(false)}
                          />
                        ))}
                      </div>
                    </div>
                  ))}
                </nav>
                <div className="shrink-0 border-t border-white/10 p-3">
                  <div className="mb-2 flex items-center gap-2.5 rounded-xl bg-white/8 px-2.5 py-2">
                    <ProfileAvatar initials={initials} size="sm" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-background">{displayName}</p>
                      <p className="truncate text-xs text-background/70">{userEmail}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => signOut({ callbackUrl: "/login" })}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-sm text-background/90 hover:bg-background/10 hover:text-background"
                  >
                    <LogOut className="h-4 w-4" strokeWidth={1.6} />
                    Sign out
                  </button>
                </div>
              </aside>
            </div>,
            document.body
          )
        : null}
    </header>
  );
}

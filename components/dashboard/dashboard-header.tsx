"use client";

import Link from "next/link";
import { ChevronDown, LogOut, Menu, Moon, Search, ShieldCheck, Sun, UserPen } from "lucide-react";
import { motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { NameDialog } from "@/components/account/name-dialog";
import type { AppShellUser } from "@/components/dashboard/app-shell";
import { isAppRole, ROLE_LABEL } from "@/lib/admin/roles";
import type { Theme } from "@/lib/hooks/use-theme";
import { recordAccessEvent } from "@/lib/actions/access";
import { createClient } from "@/lib/supabase/client";
import { NotificationBell } from "@/components/notifications/notification-bell";
import type { AppNotification } from "@/lib/data/notifications";

export function DashboardHeader({
  theme,
  mounted,
  onToggleTheme,
  onOpenMenu,
  user,
  notifications,
}: {
  theme: Theme;
  mounted: boolean;
  onToggleTheme: () => void;
  onOpenMenu: () => void;
  user: AppShellUser;
  notifications: { items: AppNotification[]; unread: number; total?: number };
}) {
  const isLight = theme === "light";
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [nameOpen, setNameOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");

  // Sempre o usuário de verdade — nunca um placeholder. Sem nome
  // cadastrado, cai pro que tem: a parte antes do @ do e-mail.
  const displayName = user.fullName?.trim() || user.email?.split("@")[0] || "Usuário";
  const roleLabel = isAppRole(user.role) ? ROLE_LABEL[user.role] : user.role;
  const initial = displayName.charAt(0).toUpperCase();

  async function handleLogout() {
    const supabase = createClient();
    await recordAccessEvent({ event: "logout", method: "none" });
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  return (
    <header
      data-app-header
      className="sticky top-0 z-40 border-b border-secondary-foreground/10 bg-secondary/95 backdrop-blur-md"
    >
      <div className="flex min-h-[76px] items-center gap-3 px-4 md:px-6 xl:px-8">
        <button
          type="button"
          onClick={onOpenMenu}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border bg-card text-foreground lg:hidden"
          aria-label="Abrir menu"
        >
          <Menu className="h-5 w-5" />
        </button>

        <div className="hidden min-w-0 shrink-0 lg:block">
          <p className="text-label font-bold text-primary">
            Primo Invest
          </p>

          <h2 className="mt-1 text-[15px] font-semibold text-white/80">
            Dashboard&nbsp;&nbsp;Executivo
          </h2>
        </div>

        <div className="min-w-0 flex-1 lg:ml-auto lg:max-w-[520px]">
          {/* Busca geral: Enter abre /busca com os resultados de cada módulo. */}
          <form
            role="search"
            onSubmit={(e) => {
              e.preventDefault();
              const q = searchTerm.trim();
              router.push(q ? `/busca?q=${encodeURIComponent(q)}` : "/busca");
            }}
          >
            <label className="relative flex items-center">
              <Search className="pointer-events-none absolute left-4 h-[17px] w-[17px] text-muted-foreground" />
              <input
                id="busca-topo"
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Buscar clientes, cartas, leads e documentos… (Enter)"
                aria-label="Buscar no sistema"
                className="h-11 w-full rounded-xl border border-border bg-muted pl-11 pr-4 text-sm font-medium text-foreground outline-none transition-shadow focus:ring-4 focus:ring-ring/20"
              />
            </label>
          </form>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {mounted ? (
            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              onClick={onToggleTheme}
              aria-label={isLight ? "Ativar tema escuro" : "Ativar tema claro"}
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-border bg-card text-accent"
            >
              {isLight ? (
                <Moon className="h-[17px] w-[17px]" />
              ) : (
                <Sun className="h-[17px] w-[17px]" />
              )}
            </motion.button>
          ) : (
            <span className="hidden h-11 w-11 sm:block" aria-hidden="true" />
          )}

          {/* Indicador (não é menu): só existe o ambiente de produção, com dados reais. */}
          <div
            title="Ambiente de produção: os dados são reais"
            className="hidden h-11 cursor-default items-center gap-2 rounded-xl border border-border bg-card px-3 text-xs font-semibold text-foreground sm:flex"
          >
            <span className="h-2 w-2 rounded-full bg-success" />
            Produção
          </div>

          <NotificationBell userId={user.userId} initial={notifications} />

          <div className="relative">
            <button
              type="button"
              onClick={() => setMenuOpen((open) => !open)}
              aria-expanded={menuOpen}
              aria-label="Menu do usuário"
              className="flex h-11 items-center gap-2 rounded-xl border border-border bg-card px-2.5 sm:px-3"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-[13px] font-bold text-primary-foreground">
                {initial}
              </span>

              <span className="hidden text-left sm:block">
                <span className="block max-w-[140px] truncate text-[13px] font-semibold text-foreground">
                  {displayName}
                </span>

                <span className="mt-0.5 block text-label font-bold uppercase text-muted-foreground">
                  {roleLabel}
                </span>
              </span>

              <ChevronDown className="hidden h-4 w-4 text-muted-foreground sm:block" />
            </button>

            {menuOpen ? (
              <>
                <button
                  type="button"
                  aria-label="Fechar menu"
                  className="fixed inset-0 z-40 cursor-default"
                  onClick={() => setMenuOpen(false)}
                />

                <div className="absolute right-0 top-[calc(100%+8px)] z-50 w-60 overflow-hidden rounded-xl border border-border bg-card shadow-card-lg">
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setNameOpen(true);
                    }}
                    className="flex w-full items-center gap-2 px-4 py-3 text-left text-sm font-semibold text-foreground transition-colors hover:bg-muted"
                  >
                    <UserPen className="h-4 w-4" />
                    Meu nome
                  </button>
                  <Link
                    href="/verificacao?ativar=1"
                    onClick={() => setMenuOpen(false)}
                    className="flex w-full items-center gap-2 px-4 py-3 text-left text-sm font-semibold text-foreground transition-colors hover:bg-muted"
                  >
                    <ShieldCheck className="h-4 w-4" />
                    Verificação em duas etapas
                  </Link>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="flex w-full items-center gap-2 px-4 py-3 text-left text-sm font-semibold text-foreground transition-colors hover:bg-muted"
                  >
                    <LogOut className="h-4 w-4" />
                    Sair
                  </button>
                </div>
              </>
            ) : null}
            <NameDialog open={nameOpen} onOpenChange={setNameOpen} currentName={user.fullName ?? null} />
          </div>
        </div>
      </div>
    </header>
  );
}

import { NavLink, useNavigate } from "react-router-dom";
import {
  LogOut,
  Menu,
  X,
  GraduationCap,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useState, type ReactNode } from "react";
import { useAuth } from "../../context/AuthContext";

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  section?: string;
}

interface AppLayoutProps {
  navItems: NavItem[];
  brandLabel?: string;
  brandSub?: string;
  children: ReactNode;
}

export function AppLayout({
  navItems,
  brandLabel = "EduGrade",
  brandSub = "Sistema",
  children,
}: AppLayoutProps) {
  const { usuario, signOut } = useAuth();
  const navigate = useNavigate();

  const [open, setOpen] = useState(false);

  async function handleSignOut() {
    await signOut();
    navigate("/login");
  }

  const isCoordenacao =
    usuario?.tipo_usuario === "coordenacao" ||
    brandSub === "Coordenação";
  const isProfessor =
    usuario?.tipo_usuario === "professor" ||
    brandSub === "Professor";
  const isAluno =
    usuario?.tipo_usuario === "aluno" ||
    brandSub === "Aluno";

  const navGroups = navItems.reduce(
    (groups, item) => {
      const section = item.section ?? "";
      const existing = groups.find(
        (group) => group.section === section
      );

      if (existing) {
        existing.items.push(item);
      } else {
        groups.push({ section, items: [item] });
      }

      return groups;
    },
    [] as Array<{
      section: string;
      items: NavItem[];
    }>
  );

  const navContent = (
    <div className="space-y-6 px-3">
      {navGroups.map((group) => (
        <div key={group.section || "main"}>
          {group.section && (
            <p
              className={[
                "mb-2 text-xs uppercase tracking-[0.18em]",
                isCoordenacao ? "text-sky-200/90" : "text-slate-500",
                isProfessor ? "font-semibold text-sky-100/95" : "",
                isAluno ? "font-semibold text-sky-100/95" : "",
              ].join(" ")}
            >
              {group.section}
            </p>
          )}

          <nav className="space-y-1">
            {group.items.map((item) => {
              const Icon = item.icon;

              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={
                    item.to === "/secretaria" ||
                    item.to === "/professor" ||
                    item.to === "/aluno" ||
                    item.to === "/coordenacao"
                  }
                  onClick={() => setOpen(false)}
                  className={({ isActive }) =>
                    [
                      "flex items-center gap-3 rounded-lg px-3 py-2.5",
                      "text-sm font-medium transition-all",
                      isActive
                        ? isCoordenacao
                          ? "bg-white/20 text-white ring-1 ring-white/35"
                          : isProfessor
                            ? "bg-sky-400/20 text-white ring-1 ring-sky-300/40"
                          : isAluno
                            ? "bg-sky-400/20 text-white ring-1 ring-sky-300/40"
                          : "bg-white/15 text-white ring-1 ring-white/25"
                        : isCoordenacao
                          ? "text-[#DCEAFE] hover:bg-[#1A63B4] hover:text-white"
                          : isProfessor
                            ? "text-sky-100 hover:bg-sky-400/15 hover:text-white"
                          : isAluno
                            ? "text-sky-100 hover:bg-sky-400/15 hover:text-white"
                          : "text-slate-400 hover:bg-slate-800/60 hover:text-white",
                    ].join(" ")
                  }
                >
                  <Icon size={18} className="shrink-0" />

                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </nav>
        </div>
      ))}
    </div>
  );

  return (
    <div className="cetep-shell min-h-screen bg-slate-950 text-white">

      {/* SIDEBAR DESKTOP */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 border-r border-slate-800 bg-[#0B4F9C] lg:flex lg:flex-col">

        {/* BRAND */}
        <div className="flex items-center gap-3 border-b border-slate-800 px-5 py-5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-500/15 text-sky-300 ring-1 ring-sky-500/20">
            <GraduationCap size={21} />
          </div>

          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-white">
              {brandLabel}
            </p>

            <p className="truncate text-xs text-slate-500">
              {brandSub}
            </p>
          </div>
        </div>

        {/* NAVEGAÇÃO */}
        <div className="flex-1 overflow-y-auto py-4">
          {navContent}
        </div>

        {/* USUÁRIO */}
        <div className="border-t border-slate-800 p-3">
          <div className="mb-2 flex items-center gap-3 rounded-lg px-3 py-2">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-sky-500/15 text-sm font-bold text-sky-300 ring-1 ring-sky-500/20">
              {usuario?.nome?.charAt(0).toUpperCase() ?? "?"}
            </div>

            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-white">
                {usuario?.nome ?? "Usuário"}
              </p>

              <p className="truncate text-xs text-slate-500">
                {usuario?.email ?? ""}
              </p>
            </div>
          </div>

          <button
            onClick={handleSignOut}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-400 transition-colors hover:bg-rose-500/10 hover:text-rose-300"
          >
            <LogOut size={18} className="shrink-0" />
            <span>Sair</span>
          </button>
        </div>
      </aside>

      {/* MOBILE TOP BAR */}
      <div className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-800 bg-[#0B4F9C]/90 px-4 py-3 backdrop-blur-md lg:hidden">

        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-sky-500/15 text-sky-300 ring-1 ring-sky-500/20">
            <GraduationCap size={18} />
          </div>

          <div>
            <p className="text-sm font-semibold text-white">
              {brandLabel}
            </p>

            <p className="text-[11px] text-slate-500">
              {brandSub}
            </p>
          </div>
        </div>

        <button
          onClick={() => setOpen(true)}
          className="rounded-lg p-2 text-slate-300 transition-colors hover:bg-slate-800 hover:text-white"
          aria-label="Abrir menu"
        >
          <Menu size={20} />
        </button>
      </div>

      {/* MOBILE DRAWER */}
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">

          <div
            className="absolute inset-0 bg-slate-950/70 backdrop-blur-sm"
            onClick={() => setOpen(false)}
          />

          <div className="absolute inset-y-0 left-0 flex w-72 max-w-[80%] flex-col border-r border-slate-800 bg-[#0B4F9C] shadow-2xl">

            {/* HEADER */}
            <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">

              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-sky-500/15 text-sky-300 ring-1 ring-sky-500/20">
                  <GraduationCap size={18} />
                </div>

                <div>
                  <p className="text-sm font-semibold leading-tight text-white">
                    {brandLabel}
                  </p>

                  <p className="text-xs text-slate-500">
                    {brandSub}
                  </p>
                </div>
              </div>

              <button
                onClick={() => setOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-800 hover:text-white"
                aria-label="Fechar menu"
              >
                <X size={18} />
              </button>
            </div>

            {/* NAVEGAÇÃO */}
            <div className="flex-1 overflow-y-auto py-4">
              {navContent}
            </div>

            {/* SAIR */}
            <div className="border-t border-slate-800 p-3">
              <button
                onClick={handleSignOut}
                className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-400 transition-colors hover:bg-rose-500/10 hover:text-rose-300"
              >
                <LogOut size={18} className="shrink-0" />
                <span>Sair</span>
              </button>
            </div>

          </div>
        </div>
      )}

      {/* CONTEÚDO */}
      <main className="lg:pl-64">
        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {children}
        </div>
      </main>

    </div>
  );
}
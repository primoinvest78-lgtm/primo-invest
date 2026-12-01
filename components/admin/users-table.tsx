"use client";

import { CalendarPlus, Infinity as InfinityIcon, Loader2, Pencil, Power, PowerOff, TimerOff } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { MemberNameEditButton } from "@/components/account/name-dialog";
import { AddUserDialog } from "@/components/admin/add-user-dialog";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { setMemberAccessExpiry, setMemberStatus, updateMemberRole } from "@/lib/actions/admin";
import type { OrgMember } from "@/lib/admin/types";
import { APP_ROLES, MEMBER_STATUS_BADGE_CLASS, MEMBER_STATUS_LABEL, ROLE_LABEL, type AppRole } from "@/lib/admin/roles";
import { formatDate, formatDateTime } from "@/lib/utils/format";

function RoleSelect({ member, disabled }: { member: OrgMember; disabled: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function handleChange(value: string | null) {
    if (!value || value === member.role) return;
    setError(null);
    startTransition(async () => {
      const result = await updateMemberRole(member.memberId, value as AppRole);
      if (result.message) setError(result.message);
      router.refresh();
    });
  }

  return (
    <div className="min-w-[160px]">
      <Select value={member.role} onValueChange={handleChange} disabled={disabled || pending}>
        <SelectTrigger className="w-full">
          <SelectValue>{() => ROLE_LABEL[member.role]}</SelectValue>
        </SelectTrigger>
        <SelectContent>
          {APP_ROLES.map((role) => (
            <SelectItem key={role} value={role}>
              {ROLE_LABEL[role]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {error ? <p className="mt-1 text-caption text-destructive">{error}</p> : null}
    </div>
  );
}

function StatusToggle({ member, disabled }: { member: OrgMember; disabled: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const nextStatus = member.status === "active" ? "inactive" : "active";

  function handleToggle() {
    setError(null);
    startTransition(async () => {
      const result = await setMemberStatus(member.memberId, nextStatus);
      if (result.message) setError(result.message);
      router.refresh();
    });
  }

  return (
    <div className="flex items-center gap-2">
      <span className={["inline-flex rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase", MEMBER_STATUS_BADGE_CLASS[member.status]].join(" ")}>
        {MEMBER_STATUS_LABEL[member.status]}
      </span>
      {member.status === "invited" ? (
        // Convite pendente: o admin libera o acesso com um clique.
        <Button size="sm" disabled={disabled || pending} onClick={handleToggle}>
          {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Power className="h-3.5 w-3.5" />}
          Ativar acesso
        </Button>
      ) : (
        <Button size="icon-sm" variant="ghost" disabled={disabled || pending} onClick={handleToggle} aria-label={nextStatus === "active" ? "Ativar" : "Desativar"}>
          {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : nextStatus === "active" ? <Power className="h-3.5 w-3.5" /> : <PowerOff className="h-3.5 w-3.5" />}
        </Button>
      )}
      {error ? <p className="text-caption text-destructive">{error}</p> : null}
    </div>
  );
}

/**
 * Prazo do acesso provisório. O vencimento vale no banco
 * (is_org_member/has_org_role); aqui o admin só enxerga e ajusta.
 */
function AccessExpiry({ member, disabled }: { member: OrgMember; disabled: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  if (!member.accessExpiresAt) {
    return <span className="text-caption font-semibold text-card-beige-muted-foreground">Permanente</span>;
  }

  const expiresAt = new Date(member.accessExpiresAt);
  const expired = expiresAt <= new Date();

  function apply(next: string | null) {
    setError(null);
    startTransition(async () => {
      const result = await setMemberAccessExpiry(member.memberId, next);
      if (result.message) setError(result.message);
      router.refresh();
    });
  }

  // Estender soma 7 dias a partir de agora se já venceu, ou do prazo atual se ainda vale.
  function extend() {
    const from = Math.max(Date.now(), expiresAt.getTime());
    apply(new Date(from + 7 * 86_400_000).toISOString());
  }

  return (
    <div className="flex min-w-[210px] flex-col gap-1.5">
      <span
        className={[
          "inline-flex w-fit rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase",
          expired ? "border-destructive/40 bg-destructive/10 text-destructive" : "border-warning/40 bg-warning/15 text-warning",
        ].join(" ")}
      >
        {expired ? "Vencido em " : "Provisório — vence em "}
        {formatDateTime(member.accessExpiresAt)}
      </span>
      <div className="flex items-center gap-1">
        <Button size="xs" variant="outline" disabled={disabled || pending} onClick={extend}>
          {pending ? <Loader2 className="animate-spin" /> : <CalendarPlus />}
          +7 dias
        </Button>
        {!expired ? (
          <Button size="xs" variant="destructive" disabled={disabled || pending} onClick={() => apply(new Date().toISOString())}>
            <TimerOff />
            Encerrar agora
          </Button>
        ) : null}
        <Button size="xs" variant="ghost" disabled={disabled || pending} onClick={() => apply(null)} aria-label="Tornar permanente" title="Tornar permanente">
          <InfinityIcon />
        </Button>
      </div>
      {error ? <p className="text-caption text-destructive">{error}</p> : null}
    </div>
  );
}

export function UsersTable({
  members,
  addedByNames,
  canManage,
  onViewActivities,
}: {
  members: OrgMember[];
  addedByNames: Map<string, string>;
  canManage: boolean;
  onViewActivities: (userId: string) => void;
}) {
  return (
    <section className="card-premium rounded-2xl p-5 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-label font-bold uppercase text-card-beige-muted-foreground">Usuários</p>
          <h3 className="mt-0.5 text-h2 font-bold text-foreground">Equipe da Primo Invest</h3>
        </div>
        {canManage ? <AddUserDialog /> : null}
      </div>

      <div className="mt-4 overflow-x-auto rounded-2xl border border-black/10">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-black/10 bg-black/5 text-left">
              <th className="px-4 py-3 text-label font-bold uppercase text-card-beige-muted-foreground">Nome</th>
              <th className="px-4 py-3 text-label font-bold uppercase text-card-beige-muted-foreground">E-mail</th>
              <th className="px-4 py-3 text-label font-bold uppercase text-card-beige-muted-foreground">Perfil</th>
              <th className="px-4 py-3 text-label font-bold uppercase text-card-beige-muted-foreground">Status</th>
              <th className="px-4 py-3 text-label font-bold uppercase text-card-beige-muted-foreground">Acesso</th>
              <th className="px-4 py-3 text-label font-bold uppercase text-card-beige-muted-foreground">Último acesso</th>
              <th className="px-4 py-3 text-label font-bold uppercase text-card-beige-muted-foreground">Criado em</th>
              <th className="px-4 py-3 text-label font-bold uppercase text-card-beige-muted-foreground">Responsável</th>
              <th className="px-4 py-3 text-label font-bold uppercase text-card-beige-muted-foreground">Atividades</th>
            </tr>
          </thead>
          <tbody>
            {members.length === 0 ? (
              <tr>
                <td colSpan={9} className="px-4 py-10 text-center text-body-sm text-card-beige-muted-foreground">
                  Nenhum usuário encontrado.
                </td>
              </tr>
            ) : (
              members.map((member) => (
                <tr key={member.memberId} className="border-b border-black/10 last:border-b-0">
                  <td className="px-4 py-3 font-semibold text-foreground">
                    <div className="flex items-center gap-1.5">
                      <span>{member.fullName ?? "Sem nome"}</span>
                      {canManage ? (
                        <MemberNameEditButton
                          memberId={member.memberId}
                          currentName={member.fullName}
                          personLabel={member.email ?? "pessoa da equipe"}
                          trigger={(open) => (
                            <Button size="icon-sm" variant="ghost" onClick={open} aria-label="Editar nome" title="Editar nome">
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        />
                      ) : null}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-card-beige-muted-foreground">{member.email}</td>
                  <td className="px-4 py-3">
                    <RoleSelect member={member} disabled={!canManage} />
                  </td>
                  <td className="px-4 py-3">
                    <StatusToggle member={member} disabled={!canManage} />
                  </td>
                  <td className="px-4 py-3">
                    <AccessExpiry member={member} disabled={!canManage} />
                  </td>
                  <td className="px-4 py-3 text-card-beige-muted-foreground">
                    {member.lastSignInAt ? formatDateTime(member.lastSignInAt) : "Não disponível"}
                  </td>
                  <td className="px-4 py-3 text-card-beige-muted-foreground">{formatDate(member.memberCreatedAt)}</td>
                  <td className="px-4 py-3 text-card-beige-muted-foreground">
                    {addedByNames.get(member.memberId) ?? "Não disponível"}
                  </td>
                  <td className="px-4 py-3">
                    <Button size="sm" variant="ghost" onClick={() => onViewActivities(member.userId)}>
                      Ver atividades
                    </Button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

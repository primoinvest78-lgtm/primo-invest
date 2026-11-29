"use client";

import { Check, KeyRound, Loader2, Lock, X } from "lucide-react";
import { motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { setRolePermission } from "@/lib/actions/admin";
import { APP_ROLES, ROLE_LABEL, type AppRole } from "@/lib/admin/roles";
import type { PermissionCatalogItem, RolePermissionGrant } from "@/lib/admin/types";

/** O Administrador nunca perde estas (o banco recusa): sem elas ninguém gere a equipe. */
const LOCKED_FOR_ADMIN = new Set(["users.write", "organization.write"]);

function GrantCell({
  role,
  code,
  granted,
  editable,
  locked,
  onError,
}: {
  role: AppRole;
  code: string;
  granted: boolean;
  editable: boolean;
  locked: boolean;
  onError: (message: string | null) => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const disabled = !editable || locked || pending;

  function toggle() {
    if (disabled) return;
    onError(null);
    startTransition(async () => {
      const result = await setRolePermission(role, code, !granted);
      if (result.status !== "ok") onError(result.message ?? "Não foi possível alterar a permissão.");
      router.refresh();
    });
  }

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={toggle}
      title={locked ? "O Administrador não pode perder esta permissão." : undefined}
      className={[
        "flex h-8 w-8 items-center justify-center rounded-lg border transition-all duration-150",
        granted ? "border-primary/40 bg-primary/15 text-primary" : "border-border bg-muted/40 text-muted-foreground",
        !disabled ? "cursor-pointer hover:-translate-y-0.5 hover:shadow-md hover:shadow-primary/20" : "cursor-default",
        locked ? "opacity-90" : !editable ? "opacity-70" : "",
      ].join(" ")}
      aria-label={`${ROLE_LABEL[role]}: ${granted ? "concedida" : "não concedida"}${locked ? " (fixa)" : ""}`}
    >
      {pending ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
      ) : locked ? (
        <Lock className="h-3.5 w-3.5" />
      ) : granted ? (
        <Check className="h-3.5 w-3.5" />
      ) : (
        <X className="h-3.5 w-3.5" />
      )}
    </button>
  );
}

/**
 * Matriz de permissões (Etapa 2d) — FONTE ÚNICA de quem pode o quê. O
 * banco aplica exatamente estas permissões (has_permission) e o app lê a
 * mesma matriz. Só o Administrador muda; as mudanças vão para a auditoria.
 */
export function PermissionGrid({
  grants,
  catalog,
  canEdit,
}: {
  grants: RolePermissionGrant[];
  catalog: PermissionCatalogItem[];
  canEdit: boolean;
}) {
  const [error, setError] = useState<string | null>(null);
  const granted = new Set(grants.map((g) => `${g.role}|${g.permissionCode}`));

  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
      className="card-premium rounded-2xl p-5 md:p-6"
    >
      <div className="flex items-center gap-2">
        <KeyRound className="h-4 w-4 text-primary" />
        <div>
          <p className="text-label font-bold uppercase text-card-beige-muted-foreground">Quem pode o quê</p>
          <h3 className="mt-0.5 text-h2 font-bold text-foreground">Matriz de permissões</h3>
        </div>
      </div>

      <p className="mt-2 max-w-3xl text-body-sm text-card-beige-muted-foreground">
        Esta matriz <strong>vale de verdade</strong>: o banco de dados e as telas seguem exatamente o que está marcado.
        {canEdit ? " Clique num quadrado para conceder ou retirar." : " Só o Administrador altera."} Cada mudança vale na próxima
        página que a pessoa abrir e fica registrada na Auditoria. O cadeado marca o que o Administrador nunca perde. O
        Visualizador continua somente leitura em todo o sistema, mesmo com uma permissão marcada.
      </p>

      {error ? (
        <p className="mt-3 rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-body-sm font-semibold text-destructive">{error}</p>
      ) : null}

      <div className="mt-4 overflow-x-auto rounded-2xl border border-black/10">
        <table className="w-full min-w-[880px] text-sm">
          <thead>
            <tr className="border-b border-black/10 bg-black/5 text-left">
              <th className="px-4 py-3 text-label font-bold uppercase text-card-beige-muted-foreground">Permissão</th>
              {APP_ROLES.map((r) => (
                <th key={r} className="px-2 py-3 text-center text-label font-bold uppercase text-card-beige-muted-foreground">
                  {ROLE_LABEL[r]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {catalog.map((p) => (
              <tr key={p.code} className="border-b border-black/10 transition-colors last:border-b-0 hover:bg-primary/5">
                <td className="px-4 py-3">
                  <p className="font-semibold text-foreground">{p.name}</p>
                  {p.description ? <p className="mt-0.5 max-w-md text-caption text-card-beige-muted-foreground">{p.description}</p> : null}
                </td>
                {APP_ROLES.map((r) => (
                  <td key={r} className="px-2 py-3">
                    <div className="flex justify-center">
                      <GrantCell
                        role={r}
                        code={p.code}
                        granted={granted.has(`${r}|${p.code}`)}
                        editable={canEdit}
                        locked={r === "admin" && LOCKED_FOR_ADMIN.has(p.code)}
                        onError={setError}
                      />
                    </div>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </motion.section>
  );
}

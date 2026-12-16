"use server";

import { revalidatePath } from "next/cache";

import { createClient } from "@/lib/supabase/server";
import { bestEffort, expectRows } from "@/lib/supabase/expect-rows";
import { requireActiveMembership } from "@/lib/supabase/session";

export type DeleteClientResult = { ok: true } | { ok: false; error: string };

/**
 * O que impede a exclusão: registros de negócio que sumiriam junto (o banco
 * apaga contratos em cascata) ou ficariam apontando para ninguém.
 */
const BLOCKERS = [
  { table: "consortium_contracts", column: "client_id", one: "operação de carta/consórcio", many: "operações de carta/consórcio" },
  { table: "credit_letter_transfers", column: "from_client_id", one: "transferência de carta", many: "transferências de carta" },
  { table: "credit_letter_transfers", column: "to_client_id", one: "transferência de carta", many: "transferências de carta" },
  { table: "credit_proposals", column: "client_id", one: "proposta", many: "propostas" },
  { table: "payment_transactions", column: "client_id", one: "pagamento", many: "pagamentos" },
  { table: "finance_entries", column: "client_id", one: "lançamento financeiro", many: "lançamentos financeiros" },
  { table: "client_portal_access", column: "client_id", one: "acesso à Área do Cliente", many: "acessos à Área do Cliente" },
] as const;

/**
 * Exclui um cliente e os dados do cadastro dele. Cliente com operação,
 * pagamento, proposta ou lançamento não é excluído: a mensagem diz o que
 * existe e orienta a usar a situação "Inativo".
 */
export async function deleteClient(clientId: string): Promise<DeleteClientResult> {
  const { organizationId, role } = await requireActiveMembership();
  if (role === "viewer") return { ok: false, error: "Seu perfil é somente leitura." };
  const supabase = await createClient();
  const failure: DeleteClientResult = { ok: false, error: "Não foi possível excluir o cliente. Nada foi apagado — tente de novo." };

  const { data: client, error: clientError } = await supabase
    .from("clients")
    .select("id, household_id")
    .eq("id", clientId)
    .eq("organization_id", organizationId)
    .maybeSingle();
  if (clientError) {
    console.error("[clientes] falha ao ler cliente para excluir:", clientError.code, clientError.message);
    return failure;
  }
  if (!client) return { ok: false, error: "Cliente não encontrado. Ele pode já ter sido excluído." };

  const counts = await Promise.all(
    BLOCKERS.map((b) => supabase.from(b.table).select("id", { count: "exact", head: true }).eq(b.column, clientId)),
  );
  const failedCheck = counts.find((r) => r.error);
  if (failedCheck?.error) {
    console.error("[clientes] falha ao conferir vínculos antes de excluir:", failedCheck.error.code, failedCheck.error.message);
    return failure;
  }
  const links = BLOCKERS.flatMap((b, i) => {
    const n = counts[i].count ?? 0;
    return n > 0 ? [`${n} ${n === 1 ? b.one : b.many}`] : [];
  });
  if (links.length > 0) {
    return {
      ok: false,
      error: `Este cliente tem ${links.join(", ")} e não pode ser excluído. Para tirá-lo da carteira sem perder o histórico, use o lápis e mude a situação para Inativo.`,
    };
  }

  // Lidos antes: os registros saem em cascata e os arquivos são removidos por último.
  const [docsRes, risksRes] = await Promise.all([
    supabase.from("documents").select("storage_path, document_versions(storage_path)").eq("client_id", clientId),
    supabase.from("client_risk_profiles").select("*").eq("client_id", clientId),
  ]);
  if (docsRes.error || risksRes.error) {
    console.error("[clientes] falha ao ler dados para excluir:", docsRes.error?.message, risksRes.error?.message);
    return failure;
  }
  const docs = docsRes.data as { storage_path: string | null; document_versions: { storage_path: string | null }[] | null }[];
  const paths = Array.from(
    new Set(
      docs
        .flatMap((d) => [d.storage_path, ...(d.document_versions ?? []).map((v) => v.storage_path)])
        .filter((p): p is string => Boolean(p)),
    ),
  );

  // Único vínculo do cadastro que o banco não apaga em cascata.
  const risks = risksRes.data ?? [];
  if (risks.length > 0) {
    const { error } = await supabase.from("client_risk_profiles").delete().eq("client_id", clientId);
    if (error) {
      console.error("[clientes] falha ao excluir perfil de investidor:", error.code, error.message);
      return failure;
    }
  }

  const { error } = await expectRows(
    supabase.from("clients").delete().eq("id", clientId).eq("organization_id", organizationId),
  );
  if (error) {
    console.error("[clientes] falha ao excluir cliente:", error.message);
    if (risks.length > 0) {
      const restored = await bestEffort(supabase.from("client_risk_profiles").insert(risks), "devolver perfil de investidor após falha na exclusão");
      if (!restored) {
        return { ok: false, error: "Não foi possível excluir o cliente, e o perfil de investidor dele precisa ser refeito. O cadastro continua salvo." };
      }
    }
    return failure;
  }

  if (paths.length > 0) {
    const { data: removed, error: storageError } = await supabase.storage.from("documents").remove(paths);
    if (storageError || (removed?.length ?? 0) < paths.length) {
      console.error("[clientes] cliente excluído, mas arquivo(s) continuam no armazenamento", { clientId, error: storageError?.message });
    }
  }

  // Núcleo familiar que ficou sem ninguém sai junto.
  if (client.household_id) {
    const { count, error: countError } = await supabase
      .from("clients")
      .select("id", { count: "exact", head: true })
      .eq("household_id", client.household_id);
    if (!countError && count === 0) {
      await bestEffort(supabase.from("households").delete().eq("id", client.household_id), "excluir núcleo familiar vazio");
    }
  }

  revalidatePath("/clientes");
  revalidatePath("/dashboard");
  revalidatePath("/cartas-de-credito", "layout");
  return { ok: true };
}

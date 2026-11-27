import { createClient } from "@/lib/supabase/server";
import { expectRows } from "@/lib/supabase/expect-rows";

/**
 * Exclusão de documento com os arquivos do Storage — única implementação,
 * usada pelo Cofre, pelo perfil do cliente e pelo contrato de consórcio.
 *
 * Antes, cada tela mandava a lista de arquivos vinda do navegador e apagava
 * os arquivos ANTES do registro:
 *  - uma versão enviada depois que a tela abriu ficava órfã no Storage;
 *  - se o registro não pudesse ser apagado, sobrava um documento sem arquivo;
 *  - o Storage, quando barra a remoção, devolve "sucesso" com lista vazia.
 * Agora: o servidor lê os caminhos de todas as versões, apaga o registro
 * (conferindo que foi apagado) e só então remove os arquivos, conferindo
 * quantos saíram. Sobra de arquivo fica registrada no log do servidor.
 */
export async function deleteDocumentWithFiles(organizationId: string, documentId: string): Promise<void> {
  const supabase = await createClient();

  const { data: doc, error: docError } = await supabase
    .from("documents")
    .select("storage_path, document_versions(storage_path)")
    .eq("id", documentId)
    .eq("organization_id", organizationId)
    .maybeSingle();
  if (docError) throw docError;
  if (!doc) throw new Error("Documento não encontrado. Ele pode já ter sido excluído.");

  const versions = (doc.document_versions ?? []) as { storage_path: string | null }[];
  const paths = Array.from(
    new Set([doc.storage_path as string | null, ...versions.map((v) => v.storage_path)].filter((p): p is string => Boolean(p))),
  );

  const { error } = await expectRows(
    supabase.from("documents").delete().eq("id", documentId).eq("organization_id", organizationId),
  );
  if (error) throw error;

  if (paths.length === 0) return;
  const { data: removed, error: storageError } = await supabase.storage.from("documents").remove(paths);
  if (storageError || (removed?.length ?? 0) < paths.length) {
    const removedNames = new Set((removed ?? []).map((r) => r.name));
    console.error("[documentos] registro excluído, mas arquivo(s) continuam no armazenamento", {
      documentId,
      leftover: paths.filter((p) => !removedNames.has(p)),
      error: storageError?.message,
    });
  }
}

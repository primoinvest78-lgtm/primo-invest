"use client";

import { Loader2, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { deleteClient } from "@/lib/actions/client-delete";

/** Lixeira do cliente: ícone na lista (`compact`) ou botão no perfil. */
export function ClientDeleteDialog({
  client,
  compact = false,
  redirectTo,
}: {
  client: { id: string; fullName: string };
  compact?: boolean;
  redirectTo?: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleConfirm() {
    setDeleting(true);
    setError(null);
    try {
      const result = await deleteClient(client.id);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setOpen(false);
      if (redirectTo) router.push(redirectTo);
      else router.refresh();
    } catch {
      setError("Não foi possível confirmar a exclusão. Atualize a página e confira a lista antes de tentar de novo.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (deleting) return;
        setOpen(next);
        if (next) setError(null);
      }}
    >
      {compact ? (
        <DialogTrigger
          render={<button type="button" aria-label={`Excluir ${client.fullName}`} title="Excluir cliente" />}
          className="inline-flex size-9 items-center justify-center rounded-lg text-destructive transition-colors hover:bg-destructive/10"
        >
          <Trash2 className="h-4 w-4" />
        </DialogTrigger>
      ) : (
        <DialogTrigger render={<Button size="sm" variant="destructive" className="font-semibold" />}>
          <Trash2 className="h-3.5 w-3.5" />
          Excluir cliente
        </DialogTrigger>
      )}
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Excluir cliente</DialogTitle>
        </DialogHeader>
        <p className="text-sm text-card-beige-muted-foreground">
          Isso apaga definitivamente o cadastro de <strong className="text-foreground">{client.fullName}</strong>, com contatos, endereço,
          documentos, notas, perfil de investidor, patrimônio e metas. Tarefas, oportunidades e relatórios continuam no sistema, sem o
          vínculo com o cliente. Não dá para desfazer.
        </p>
        {error ? (
          <p role="alert" className="rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-body-sm font-semibold text-destructive">
            {error}
          </p>
        ) : null}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={deleting}>
            Cancelar
          </Button>
          <Button type="button" variant="destructive" onClick={handleConfirm} disabled={deleting}>
            {deleting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {deleting ? "Excluindo..." : "Excluir definitivamente"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

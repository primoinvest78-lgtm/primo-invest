"use client";

import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent, type ReactElement } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { setMemberName, setMyName } from "@/lib/actions/admin";

/**
 * Troca de nome de exibição. Sem `memberId` troca o PRÓPRIO nome (menu da
 * conta); com `memberId` o Administrador troca o nome de alguém da equipe.
 * O nome aparece na saudação do Dashboard, no menu da conta e em todo
 * lugar que mostra quem fez o quê.
 */
export function NameDialog({
  open,
  onOpenChange,
  currentName,
  memberId,
  personLabel,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentName: string | null;
  memberId?: string;
  /** Para o Administrador: e-mail da pessoa, mostrado no título. */
  personLabel?: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState(currentName ?? "");

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = memberId ? await setMemberName(memberId, name) : await setMyName(name);
      if (!result.ok) {
        setError(result.message);
        return;
      }
      onOpenChange(false);
      router.refresh();
    });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (next) {
          setName(currentName ?? "");
          setError(null);
        }
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{memberId ? `Nome de ${personLabel ?? "pessoa da equipe"}` : "Meu nome"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label htmlFor="display-name" className="mb-1 block text-label font-bold uppercase text-card-beige-muted-foreground">
              {memberId ? "Como a pessoa é chamada no sistema" : "Como você quer ser chamado"}
            </label>
            <Input
              id="display-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex.: Maria Souza"
              maxLength={80}
              autoFocus
              required
            />
            <p className="mt-1 text-caption text-card-beige-muted-foreground">
              Aparece na saudação do Dashboard (só o primeiro nome), no menu da conta e nos registros do sistema.
            </p>
          </div>
          {error ? <p className="text-caption font-semibold text-destructive">{error}</p> : null}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
              Cancelar
            </Button>
            <Button type="submit" disabled={pending || name.trim().length < 2}>
              {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              Salvar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Botão de lápis + diálogo, para a lista de membros da Administração. */
export function MemberNameEditButton({
  memberId,
  currentName,
  personLabel,
  trigger,
}: {
  memberId: string;
  currentName: string | null;
  personLabel: string;
  trigger: (open: () => void) => ReactElement;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {trigger(() => setOpen(true))}
      <NameDialog open={open} onOpenChange={setOpen} currentName={currentName} memberId={memberId} personLabel={personLabel} />
    </>
  );
}

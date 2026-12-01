import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";

import { PortalSignOut } from "@/components/client-portal/portal-sign-out";
import { LOGO_SRC } from "@/lib/constants/brand";
import { getPortalIdentity } from "@/lib/data/client-portal";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/** Área do Cliente: layout próprio, sem nenhuma tela ou menu da equipe. */
export default async function ClientPortalLayout({ children }: { children: ReactNode }) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const identity = await getPortalIdentity();
  if (!identity) {
    // Membro da equipe vai para o painel; qualquer outra conta, para a tela de sem acesso.
    const { data: member } = await supabase.from("organization_members").select("id").eq("user_id", user.id).limit(1).maybeSingle();
    redirect(member ? "/dashboard" : "/sem-acesso");
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="block-navy-3d">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-4">
          <Link href="/cliente" className="flex items-center gap-3">
            <Image src={LOGO_SRC} alt="Primo Invest" width={40} height={40} className="rounded-lg object-cover" priority />
            <span className="min-w-0">
              <span className="block text-[10px] font-bold uppercase tracking-wider text-primary">Área do Cliente</span>
              <span className="block line-clamp-2 break-words text-sm font-semibold text-secondary-foreground">{identity.clientName}</span>
            </span>
          </Link>
          <PortalSignOut />
        </div>
      </header>
      <main className="mx-auto max-w-5xl space-y-6 px-4 py-6">{children}</main>
      <footer className="mx-auto max-w-5xl px-4 pb-8 text-[11px] text-muted-foreground">
        A administradora do consórcio é a responsável pelo grupo, pelas assembleias e pela liberação do crédito. Os valores mostrados
        vêm dos extratos e documentos registrados e podem mudar. Nenhuma data de contemplação é garantida. Dúvidas: fale com {identity.organizationName}.
        {" "}
        <Link href="/privacidade" className="underline">Privacidade</Link>
      </footer>
    </div>
  );
}

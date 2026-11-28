"use client";

import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { recordAccessEvent } from "@/lib/actions/access";
import { createClient } from "@/lib/supabase/client";

export function PortalSignOut() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  async function signOut() {
    setPending(true);
    try {
      await recordAccessEvent({ event: "logout", method: "none" });
      await createClient().auth.signOut();
    } finally {
      router.push("/login");
      router.refresh();
    }
  }
  return (
    <button
      type="button"
      onClick={signOut}
      disabled={pending}
      className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 px-3 py-1.5 text-xs font-semibold text-secondary-foreground transition-colors hover:border-primary disabled:opacity-50"
    >
      <LogOut className="h-3.5 w-3.5" /> {pending ? "Saindo…" : "Sair"}
    </button>
  );
}

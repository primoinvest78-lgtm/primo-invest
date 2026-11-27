"use client";

import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { NewOperationForm } from "@/lib/utils/new-operation";

export type FormSetter = <K extends keyof NewOperationForm>(key: K, value: NewOperationForm[K]) => void;

export function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0 space-y-1">
      <label className="text-[10px] font-bold uppercase text-card-beige-muted-foreground">{label}</label>
      {children}
      {hint ? <p className="text-[11px] text-card-beige-muted-foreground">{hint}</p> : null}
    </div>
  );
}

export function TextField({
  form, set, name, label, placeholder, hint, type = "text", inputMode, max,
}: {
  form: NewOperationForm;
  set: FormSetter;
  name: keyof NewOperationForm;
  label: string;
  placeholder?: string;
  hint?: string;
  type?: "text" | "date" | "number";
  inputMode?: "decimal" | "numeric";
  max?: string;
}) {
  return (
    <Field label={label} hint={hint}>
      <Input
        id={`nova-operacao-${name}`}
        type={type}
        inputMode={inputMode}
        max={max}
        value={String(form[name] ?? "")}
        placeholder={placeholder}
        onChange={(e) => set(name, e.target.value as NewOperationForm[typeof name])}
      />
    </Field>
  );
}

export function MoneyField(props: { form: NewOperationForm; set: FormSetter; name: keyof NewOperationForm; label: string; hint?: string }) {
  return <TextField {...props} inputMode="decimal" placeholder="0,00" />;
}

export function AreaField({ form, set, name, label, placeholder }: { form: NewOperationForm; set: FormSetter; name: keyof NewOperationForm; label: string; placeholder?: string }) {
  return (
    <Field label={label}>
      <Textarea
        id={`nova-operacao-${name}`}
        rows={2}
        value={String(form[name] ?? "")}
        placeholder={placeholder}
        onChange={(e) => set(name, e.target.value as NewOperationForm[typeof name])}
      />
    </Field>
  );
}

export function ChoiceField({
  form, set, name, label, options, emptyLabel,
}: {
  form: NewOperationForm;
  set: FormSetter;
  name: keyof NewOperationForm;
  label: string;
  options: [string, string][];
  emptyLabel?: string;
}) {
  const NONE = "__nenhum__";
  const value = String(form[name] ?? "") || NONE;
  return (
    <Field label={label}>
      <Select value={value} onValueChange={(v) => set(name, (!v || v === NONE ? "" : v) as NewOperationForm[typeof name])}>
        <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
        <SelectContent>
          {emptyLabel ? <SelectItem value={NONE}>{emptyLabel}</SelectItem> : null}
          {options.map(([v, text]) => (
            <SelectItem key={v} value={v}>{text}</SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}

export function SectionTitle({ children }: { children: React.ReactNode }) {
  return <p className="border-t border-black/10 pt-4 text-label font-bold uppercase text-card-beige-muted-foreground first:border-t-0 first:pt-0">{children}</p>;
}

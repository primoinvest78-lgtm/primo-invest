-- Registro de envios do botão "Compartilhar" (28/11/2026).
--
-- O botão monta um texto (resumido ou detalhado) e abre WhatsApp,
-- Telegram, Gmail, Outlook ou o PDF. Nada é publicado: não existe link
-- público com dados. O que esta tabela guarda é a TRILHA — quem enviou,
-- de qual tela, qual registro, por qual canal, em qual formato, para quem
-- e quando. O texto da mensagem NÃO é gravado (pode conter dados do
-- cliente); grava-se só o tamanho dele.
--
-- Regras:
--   * só membro ativo da organização registra, e sempre em nome próprio;
--   * leitura: membros da organização;
--   * sem UPDATE e sem DELETE (registro imutável);
--   * auditoria (write_audit_log) como as demais tabelas;
--   * o Visualizador também registra (ele pode ler e enviar o que lê;
--     é ação pessoal, como document_access_log).
--   * sem FK para clients/profiles (só para organizations) → evita a
--     ambiguidade de embed do PostgREST (incidente da 2ª FK). O nome de
--     quem enviou vem de profiles por id, sem embed.

create table if not exists public.share_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  created_by uuid not null default auth.uid(),
  module text not null check (module in (
    'relatorios', 'clientes', 'cartas_de_credito', 'consorcios', 'pagamentos',
    'patrimonio', 'painel', 'leads', 'oportunidades', 'tarefas', 'documentos'
  )),
  record_type text not null check (char_length(record_type) between 1 and 60),
  record_id uuid,
  record_label text not null check (char_length(record_label) between 1 and 200),
  channel text not null check (channel in ('whatsapp', 'telegram', 'gmail', 'outlook', 'pdf')),
  mode text not null check (mode in ('resumido', 'detalhado')),
  recipient_kind text not null check (recipient_kind in ('cliente', 'outro', 'nao_informado')),
  recipient_client_id uuid,
  recipient_name text check (recipient_name is null or char_length(recipient_name) <= 200),
  message_length integer not null default 0 check (message_length >= 0),
  created_at timestamptz not null default now()
);

create index if not exists share_events_org_created_idx
  on public.share_events (organization_id, created_at desc);
create index if not exists share_events_record_idx
  on public.share_events (organization_id, module, record_id);

alter table public.share_events enable row level security;

drop policy if exists share_events_select on public.share_events;
create policy share_events_select on public.share_events
  for select to authenticated
  using (public.is_org_member(organization_id));

drop policy if exists share_events_insert on public.share_events;
create policy share_events_insert on public.share_events
  for insert to authenticated
  with check (public.is_org_member(organization_id) and created_by = auth.uid());

revoke all on public.share_events from anon;
revoke update, delete, truncate on public.share_events from authenticated;
grant select, insert on public.share_events to authenticated;

drop trigger if exists trg_audit_share_events on public.share_events;
create trigger trg_audit_share_events
  after insert on public.share_events
  for each row execute function write_audit_log();

notify pgrst, 'reload schema';

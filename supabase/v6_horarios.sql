-- =====================================================================
-- Versão 6 · horário especial de um dia (troca de turno para cobrir folga)
-- Rodar uma vez no SQL Editor do Supabase.
-- =====================================================================
create table if not exists public.horarios (
  colab_id text not null,
  data date not null,
  entrada text not null,
  saida text not null,
  obs text,
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid(),
  primary key (colab_id, data)
);
create index if not exists horarios_data on public.horarios(data);
alter table public.horarios enable row level security;
drop policy if exists ler on public.horarios;
create policy ler on public.horarios for select to authenticated using (public.is_vtal());
drop policy if exists grava on public.horarios;
create policy grava on public.horarios for all to authenticated
  using (public.can_edit_colab(colab_id)) with check (public.can_edit_colab(colab_id));
grant select, insert, update, delete on public.horarios to authenticated;

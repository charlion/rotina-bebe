-- Rotina do Bebê: banco no Supabase.
-- Rode tudo de uma vez em: Supabase → seu projeto → SQL Editor → New query → Run.
-- ANTES de rodar, troque os dois e-mails abaixo pelos e-mails que você e a Brenda vão usar no app.

-- 1) Quem pode ver e gravar os dados (só estes e-mails)
create table if not exists public.familia (
  email text primary key
);
insert into public.familia (email) values
  (lower('EMAIL_DO_CHARLION@exemplo.com')),
  (lower('EMAIL_DA_BRENDA@exemplo.com'))
on conflict do nothing;
alter table public.familia enable row level security;  -- sem políticas: ninguém lê pelo app

-- 2) Registros (mamadas, sono, fraldas, peso e o perfil do bebê)
create table if not exists public.registros (
  id          text primary key,
  data        jsonb not null default '{}'::jsonb,
  deleted     boolean not null default false,
  updated_at  timestamptz not null default clock_timestamp(),
  updated_by  uuid default auth.uid()
);
create index if not exists registros_updated_at on public.registros (updated_at);

-- a hora de atualização é sempre a do servidor (evita problema com relógio do celular)
create or replace function public.registros_touch() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := clock_timestamp();
  new.updated_by := auth.uid();
  return new;
end $$;
drop trigger if exists registros_touch on public.registros;
create trigger registros_touch before insert or update on public.registros
  for each row execute function public.registros_touch();

-- 3) Regras de acesso (RLS): só e-mails da tabela familia, e só com e-mail confirmado
create or replace function public.e_da_familia() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.familia f
    where f.email = lower(auth.jwt() ->> 'email')
  ) and coalesce((auth.jwt() -> 'user_metadata' ->> 'email_verified')::boolean, true)
$$;
revoke all on function public.e_da_familia() from public, anon;
grant execute on function public.e_da_familia() to authenticated;

alter table public.registros enable row level security;
drop policy if exists "familia le"     on public.registros;
drop policy if exists "familia grava"  on public.registros;
drop policy if exists "familia altera" on public.registros;
create policy "familia le"     on public.registros for select to authenticated using (public.e_da_familia());
create policy "familia grava"  on public.registros for insert to authenticated with check (public.e_da_familia());
create policy "familia altera" on public.registros for update to authenticated using (public.e_da_familia()) with check (public.e_da_familia());
-- não há política de DELETE: apagar no app só marca deleted = true (assim o outro celular fica sabendo)

grant select, insert, update on public.registros to authenticated;

-- 4) Atualização em tempo real entre os dois celulares
do $$ begin
  alter publication supabase_realtime add table public.registros;
exception when duplicate_object then null; end $$;

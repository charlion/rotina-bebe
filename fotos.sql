-- Rotina do Bebê: galeria de fotos.
-- Rode uma vez em: Supabase → seu projeto → SQL Editor → New query → Run. Pode rodar de novo sem problema.
-- Precisa do supabase.sql já rodado: usa a tabela familia, e_da_familia() e registros_touch().

-- 1) Dados de cada foto (data, legenda, tamanho). A imagem em si fica no Storage, item 2.
create table if not exists public.fotos (
  id          text primary key,
  data        jsonb not null default '{}'::jsonb,
  deleted     boolean not null default false,
  updated_at  timestamptz not null default clock_timestamp(),
  updated_by  uuid default auth.uid()
);
create index if not exists fotos_updated_at on public.fotos (updated_at);
drop trigger if exists fotos_touch on public.fotos;
create trigger fotos_touch before insert or update on public.fotos
  for each row execute function public.registros_touch();

alter table public.fotos enable row level security;
drop policy if exists "familia le fotos"     on public.fotos;
drop policy if exists "familia grava fotos"  on public.fotos;
drop policy if exists "familia altera fotos" on public.fotos;
create policy "familia le fotos"     on public.fotos for select to authenticated using (public.e_da_familia());
create policy "familia grava fotos"  on public.fotos for insert to authenticated with check (public.e_da_familia());
create policy "familia altera fotos" on public.fotos for update to authenticated using (public.e_da_familia()) with check (public.e_da_familia());
revoke all on public.fotos from anon;
grant select, insert, update on public.fotos to authenticated;

-- 2) Espaço PRIVADO para as imagens: sem link público, só JPEG de até 2 MB
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos', 'fotos', false, 2097152, array['image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "familia ve imagens"    on storage.objects;
drop policy if exists "familia envia imagens" on storage.objects;
drop policy if exists "familia apaga imagens" on storage.objects;
create policy "familia ve imagens"    on storage.objects for select to authenticated using (bucket_id = 'fotos' and public.e_da_familia());
create policy "familia envia imagens" on storage.objects for insert to authenticated with check (bucket_id = 'fotos' and public.e_da_familia());
create policy "familia apaga imagens" on storage.objects for delete to authenticated using (bucket_id = 'fotos' and public.e_da_familia());

-- 3) Atualização em tempo real entre os dois celulares
do $$ begin
  alter publication supabase_realtime add table public.fotos;
exception when duplicate_object then null; end $$;

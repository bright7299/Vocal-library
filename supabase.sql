-- ═══════════════════════════════════════════════════════════════
--  미디어 서재 · Supabase 설정
--  Supabase 대시보드 → SQL Editor → New query 에 전체를 붙여 넣고 Run.
--  여러 번 실행해도 괜찮아요(기존 자료는 지워지지 않아요).
-- ═══════════════════════════════════════════════════════════════

-- ▼▼▼ 1) 여기를 내 이메일로 바꾸세요 (관리자 = 편집할 수 있는 사람) ▼▼▼
create table if not exists public.owners (email text primary key);
insert into public.owners (email) values ('bright729@naver.com') on conflict do nothing;
-- ▲▲▲ 관리자를 바꾸려면: delete from public.owners; 후 다시 insert ▲▲▲

alter table public.owners enable row level security;
revoke all on public.owners from anon, authenticated;

-- 지금 로그인한 사람이 관리자인지
create or replace function public.is_owner() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.owners
    where lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

-- ── 자료 ──
create table if not exists public.items (
  id          uuid primary key default gen_random_uuid(),
  no          bigint generated always as identity,
  kind        text not null check (kind in ('youtube','vimeo','drive','video','image','file','link','note')),
  title       text not null check (char_length(title) between 1 and 200),
  url         text check (url is null or char_length(url) <= 2000),
  file_path   text,
  file_name   text,
  file_type   text,
  file_size   bigint,
  cover_path  text,
  body        text not null default '' check (char_length(body) <= 20000),
  collection  text not null default '' check (char_length(collection) <= 60),
  tags        text[] not null default '{}',
  item_date   date,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create unique index if not exists items_no_key on public.items (no);

alter table public.items enable row level security;
drop policy if exists items_read   on public.items;
drop policy if exists items_insert on public.items;
drop policy if exists items_update on public.items;
drop policy if exists items_delete on public.items;
create policy items_read   on public.items for select to anon, authenticated using (true);
create policy items_insert on public.items for insert to authenticated with check (public.is_owner());
create policy items_update on public.items for update to authenticated using (public.is_owner()) with check (public.is_owner());
create policy items_delete on public.items for delete to authenticated using (public.is_owner());

grant select on public.items to anon, authenticated;
grant insert, update, delete on public.items to authenticated;

-- ── 댓글 ── (누구나 쓰기 가능, 지우기는 관리자 또는 쓴 사람)
create table if not exists public.comments (
  id          uuid primary key,
  item_id     uuid not null references public.items(id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 40),
  body        text not null check (char_length(body) between 1 and 2000),
  is_owner    boolean not null default false,
  token       text,                    -- 쓴 사람이 나중에 지울 때 쓰는 비밀값(공개 안 됨)
  created_at  timestamptz not null default now()
);
create index if not exists comments_item_idx on public.comments (item_id, created_at);

alter table public.comments enable row level security;
drop policy if exists comments_read   on public.comments;
drop policy if exists comments_insert on public.comments;
drop policy if exists comments_delete on public.comments;
create policy comments_read   on public.comments for select to anon, authenticated using (true);
create policy comments_insert on public.comments for insert to anon, authenticated with check (true);
create policy comments_delete on public.comments for delete to authenticated using (public.is_owner());

-- token 칸은 아무도 읽을 수 없게 칸별로 권한을 줘요.
revoke all on public.comments from anon, authenticated;
grant select (id, item_id, name, body, is_owner, created_at) on public.comments to anon, authenticated;
grant insert (id, item_id, name, body, token) on public.comments to anon, authenticated;
grant delete on public.comments to authenticated;

-- 댓글 저장 직전: '게시자' 표시는 서버가 정하고, 간단한 도배를 막아요.
create or replace function public.comments_before_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.is_owner   := public.is_owner();
  new.created_at := now();
  new.name := btrim(new.name);
  new.body := btrim(new.body);
  if exists (select 1 from public.comments
             where item_id = new.item_id and body = new.body
               and created_at > now() - interval '2 minutes') then
    raise exception '같은 댓글이 방금 등록됐어요.';
  end if;
  if (select count(*) from public.comments where created_at > now() - interval '1 minute') >= 30 then
    raise exception '댓글이 너무 많이 들어오고 있어요. 잠시 후 다시 시도해 주세요.';
  end if;
  return new;
end $$;
drop trigger if exists comments_before_insert on public.comments;
create trigger comments_before_insert before insert on public.comments
  for each row execute function public.comments_before_insert();

-- 자료별 댓글 수
create or replace function public.comment_counts() returns table (item_id uuid, n bigint)
language sql stable security definer set search_path = public as $$
  select c.item_id, count(*) from public.comments c group by c.item_id;
$$;

-- 쓴 사람이 자기 댓글 지우기(브라우저에 저장된 비밀값으로 확인)
create or replace function public.delete_my_comment(cid uuid, tok text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if tok is null or char_length(tok) < 20 then return false; end if;
  delete from public.comments where id = cid and token = tok;
  return found;
end $$;

revoke execute on function public.is_owner() from public;
revoke execute on function public.comment_counts() from public;
revoke execute on function public.delete_my_comment(uuid, text) from public;
grant execute on function public.is_owner() to anon, authenticated;
grant execute on function public.comment_counts() to anon, authenticated;
grant execute on function public.delete_my_comment(uuid, text) to anon, authenticated;

-- ── 파일 저장소 ── (누구나 보기, 관리자만 올리기·지우기 / 파일 하나 50MB)
insert into storage.buckets (id, name, public, file_size_limit)
values ('media', 'media', true, 52428800)
on conflict (id) do update set public = true, file_size_limit = 52428800;

drop policy if exists media_owner_select on storage.objects;
drop policy if exists media_owner_insert on storage.objects;
drop policy if exists media_owner_update on storage.objects;
drop policy if exists media_owner_delete on storage.objects;
create policy media_owner_select on storage.objects for select to authenticated using (bucket_id = 'media' and public.is_owner());
create policy media_owner_insert on storage.objects for insert to authenticated with check (bucket_id = 'media' and public.is_owner());
create policy media_owner_update on storage.objects for update to authenticated using (bucket_id = 'media' and public.is_owner());
create policy media_owner_delete on storage.objects for delete to authenticated using (bucket_id = 'media' and public.is_owner());

-- 끝! 아래처럼 나오면 성공: Success. No rows returned

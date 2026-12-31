-- RiasFlow — ulasan pelanggan langsung tampil di beranda tanpa moderasi awal.
-- Aman dijalankan ulang (idempotent) di Supabase SQL Editor.

alter table public.reviews alter column is_published set default true;

update public.reviews
set is_published = true,
    updated_at = now()
where is_published = false;

create or replace function public.submit_review(
  p_name text,
  p_rating int,
  p_comment text,
  p_service_name text default ''
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text := btrim(coalesce(p_name, ''));
  v_comment text := btrim(coalesce(p_comment, ''));
  v_service text := btrim(coalesce(p_service_name, ''));
begin
  if char_length(v_name) < 2 or char_length(v_name) > 80 then
    raise exception 'Nama minimal 2 karakter dan maksimal 80 karakter.';
  end if;
  if p_rating is null or p_rating < 1 or p_rating > 5 then
    raise exception 'Rating harus 1 sampai 5.';
  end if;
  if char_length(v_comment) < 5 or char_length(v_comment) > 1000 then
    raise exception 'Ulasan minimal 5 karakter dan maksimal 1000 karakter.';
  end if;
  if char_length(v_service) > 80 then
    raise exception 'Nama layanan maksimal 80 karakter.';
  end if;

  insert into public.reviews (name, rating, comment, service_name, is_published)
  values (v_name, p_rating, v_comment, v_service, true);
end;
$$;

revoke all on function public.submit_review(text, int, text, text) from public;
grant execute on function public.submit_review(text, int, text, text) to anon, authenticated;

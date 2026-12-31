-- RiasFlow — ukuran data aplikasi untuk grafik kuota di halaman Pengaturan.
-- Jalankan di Supabase SQL Editor agar angka penggunaan data dapat ditampilkan.

create or replace function public.admin_database_size()
returns bigint
language plpgsql
stable
security definer
set search_path = public, pg_catalog
as $$
begin
  perform public._require_admin();
  return pg_database_size(current_database());
end;
$$;

revoke all on function public.admin_database_size() from public;
grant execute on function public.admin_database_size() to authenticated;

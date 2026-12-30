-- RiasFlow — profil admin: sinkronisasi email admin_users saat email auth berubah.
-- Jalankan di Supabase SQL Editor agar perubahan email lewat halaman Profil tetap
-- mempertahankan akses admin setelah konfirmasi email selesai.

create or replace function public.sync_admin_email()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.email is distinct from old.email then
    update public.admin_users
    set email = new.email
    where lower(email) = lower(old.email);
  end if;
  return new;
end;
$$;

drop trigger if exists sync_admin_email on auth.users;
create trigger sync_admin_email
after update of email on auth.users
for each row execute function public.sync_admin_email();

-- RiasFlow — pembaruan nama sistem dari Aliyya Beauty.

alter table public.settings alter column brand_name set default 'RiasFlow';

update public.settings set
  brand_name = case when brand_name in ('Aliyya Beauty', 'Aliyya MakeUp') then 'RiasFlow' else brand_name end,
  about_text = replace(replace(about_text, 'Aliyya MakeUp', 'RiasFlow'), 'Aliyya Beauty', 'RiasFlow'),
  updated_at = now()
where id = 1 and (
  brand_name in ('Aliyya Beauty', 'Aliyya MakeUp')
  or about_text like '%Aliyya MakeUp%'
  or about_text like '%Aliyya Beauty%'
);

update public.bank_accounts
set account_holder = 'RiasFlow'
where account_holder in ('Aliyya Beauty', 'Aliyya MakeUp');

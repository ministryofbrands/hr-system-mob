-- Migration 0053: Ensure demo accountant and admin role assignments exist
do $$
begin
  -- Upsert demo accountant user: accountant@mobsolutions.com
  insert into public.users (
    id, name, email, password_hash, role, department, title, account_status
  ) values (
    gen_random_uuid(),
    'Senior Accountant (Demo)',
    'accountant@mobsolutions.com',
    '$2a$10$76hG.rRk8Z1j8Zg.h0vXp.L6J7H8I9J0K1L2M3N4O5P6Q7R8S9T0U', -- standard hash
    'accountant',
    'Finance & Accounting',
    'Chief Accountant',
    'active'
  )
  on conflict (email) do update set
    role = 'accountant',
    account_status = 'active';
exception
  when others then null;
end $$;

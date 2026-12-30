-- Activate any existing users in pending status so all accounts are fully active
update public.users
set account_status = 'active'
where account_status = 'pending';

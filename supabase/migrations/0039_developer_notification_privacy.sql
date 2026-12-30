-- Migration: 0039_developer_notification_privacy.sql
-- Hardens RLS policies on notifications to protect company & employee privacy.
-- Ensures Developer/Platform Super Admins (jwt_is_platform_admin()) cannot bypass
-- recipient checks or read company notifications of other users across tenants.

-- Drop existing notifications select policies
DROP POLICY IF EXISTS notifications_company_select ON public.notifications;
DROP POLICY IF EXISTS notifications_all ON public.notifications;
DROP POLICY IF EXISTS notifications_recipient_select ON public.notifications;

-- Notifications are strictly user-scoped to the recipient (user_id = jwt_sub()).
-- Even platform admins cannot select notifications belonging to other users.
CREATE POLICY notifications_recipient_select ON public.notifications
  FOR SELECT USING (
    user_id = jwt_sub()
    AND (
      company_id IS NULL
      OR company_id = jwt_company_id()
      OR jwt_company_id() IS NULL
    )
  );

-- Owner can insert/update/delete their own notifications if using client JWT
DROP POLICY IF EXISTS notifications_owner_write ON public.notifications;
CREATE POLICY notifications_owner_write ON public.notifications
  FOR UPDATE USING (user_id = jwt_sub());

COMMENT ON TABLE public.notifications IS
  'User notifications. Strictly scoped to user_id = auth.uid() to protect company and employee privacy.';

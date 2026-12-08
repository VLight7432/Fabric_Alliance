-- Collaboration tables: grant only the operations used by authenticated users
-- and enforce ownership/participation with explicit RLS policies.

REVOKE ALL ON TABLE public.conversations FROM anon, authenticated;
GRANT SELECT, INSERT ON TABLE public.conversations TO authenticated;
GRANT UPDATE (last_message, last_message_at) ON TABLE public.conversations TO authenticated;

DROP POLICY IF EXISTS "conversations_select_participants" ON public.conversations;
DROP POLICY IF EXISTS "conversations_insert_participants" ON public.conversations;
DROP POLICY IF EXISTS "conversations_update_participants" ON public.conversations;

CREATE POLICY "conversations_select_participants" ON public.conversations
  FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) IN (participant1, participant2));

CREATE POLICY "conversations_insert_participants" ON public.conversations
  FOR INSERT TO authenticated
  WITH CHECK (
    participant1 <> participant2
    AND (SELECT auth.uid()) IN (participant1, participant2)
  );

CREATE POLICY "conversations_update_participants" ON public.conversations
  FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) IN (participant1, participant2))
  WITH CHECK ((SELECT auth.uid()) IN (participant1, participant2));

REVOKE ALL ON TABLE public.messages FROM anon, authenticated;
GRANT SELECT, INSERT ON TABLE public.messages TO authenticated;

DROP POLICY IF EXISTS "messages_insert_own" ON public.messages;
CREATE POLICY "messages_insert_participant" ON public.messages
  FOR INSERT TO authenticated
  WITH CHECK (
    sender_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1
      FROM public.conversations
      WHERE conversations.id = messages.conversation_id
        AND (SELECT auth.uid()) IN (conversations.participant1, conversations.participant2)
    )
  );

REVOKE ALL ON TABLE public.reviews FROM anon, authenticated;
GRANT SELECT ON TABLE public.reviews TO authenticated;
GRANT INSERT ON TABLE public.reviews TO authenticated;

CREATE POLICY "reviews_select_authenticated" ON public.reviews
  FOR SELECT TO authenticated
  USING (TRUE);

CREATE POLICY "reviews_insert_delivered_order" ON public.reviews
  FOR INSERT TO authenticated
  WITH CHECK (
    reviewer_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1
      FROM public.orders
      WHERE orders.id = reviews.order_id
        AND orders.buyer_id = (SELECT auth.uid())
        AND orders.supplier_id = reviews.reviewed_id
        AND orders.status = 'delivered'
    )
  );

REVOKE ALL ON TABLE public.experts FROM anon, authenticated;
GRANT SELECT ON TABLE public.experts TO authenticated;
GRANT INSERT ON TABLE public.experts TO authenticated;
GRANT UPDATE (
  title,
  domain,
  skills,
  certifications,
  experience_years,
  daily_rate_cents,
  availability,
  available_from,
  bio,
  domains
) ON TABLE public.experts TO authenticated;

DROP POLICY IF EXISTS "experts_insert_own" ON public.experts;
CREATE POLICY "experts_insert_own" ON public.experts
  FOR INSERT TO authenticated
  WITH CHECK (id = (SELECT auth.uid()));
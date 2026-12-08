REVOKE UPDATE ON public.orders FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.resolve_order_dispute(UUID, TEXT, BIGINT, BIGINT, TEXT)
  FROM authenticated;
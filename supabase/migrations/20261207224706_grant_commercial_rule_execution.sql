GRANT USAGE ON SCHEMA private TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.calculate_order_commercials(BIGINT, TEXT)
  TO authenticated, service_role;
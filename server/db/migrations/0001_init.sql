-- Yunis Nails MVP — initial schema.
--
-- Identity (users, sessions, OTP verification) is owned by Neon Managed Better Auth in the
-- `neon_auth` schema. The app never writes to that schema and does not add foreign keys into it
-- (Neon manages and upgrades it). User references below are `neon_auth."user".id` UUIDs; rows keep
-- display snapshots (name/email) so history stays readable.

-- ---------------------------------------------------------------------------
-- Identity: application roles and auth abuse controls
-- ---------------------------------------------------------------------------

-- Users without a row are clients. Only administrators and accountants are stored.
CREATE TABLE user_roles (
  user_id    uuid PRIMARY KEY,
  role       text NOT NULL CONSTRAINT user_roles_role_check CHECK (role IN ('admin', 'accountant')),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid
);
CREATE INDEX user_roles_role_idx ON user_roles (role);

-- Per-email OTP send throttle, enforced by the app's auth proxy before forwarding to Neon Auth
-- (complements Neon Auth's own per-IP limits).
CREATE TABLE auth_email_throttle (
  email        text PRIMARY KEY,
  window_start timestamptz NOT NULL,
  sends        integer NOT NULL
);

-- Idempotency for Neon Auth webhook deliveries (retries reuse the event id).
CREATE TABLE auth_webhook_events (
  event_id    text PRIMARY KEY,
  event_type  text NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- Salon configuration (single salon)
-- ---------------------------------------------------------------------------

CREATE TABLE salon_settings (
  id                   smallint PRIMARY KEY DEFAULT 1 CONSTRAINT salon_settings_singleton CHECK (id = 1),
  name                 text NOT NULL,
  timezone             text NOT NULL,
  currency             char(3) NOT NULL CONSTRAINT salon_currency_check CHECK (currency ~ '^[A-Z]{3}$'),
  appointment_minutes  integer NOT NULL CONSTRAINT salon_duration_check CHECK (appointment_minutes BETWEEN 15 AND 480),
  -- How far ahead clients may request, in days.
  booking_horizon_days integer NOT NULL DEFAULT 60 CONSTRAINT salon_horizon_check CHECK (booking_horizon_days BETWEEN 1 AND 365),
  updated_at           timestamptz NOT NULL DEFAULT now(),
  updated_by           uuid
);

-- Seed values are editable defaults, not business facts.
INSERT INTO salon_settings (id, name, timezone, currency, appointment_minutes)
VALUES (1, 'Yunis Nails', 'America/Monterrey', 'MXN', 60);

-- Local wall-clock opening intervals per weekday (0 = Sunday … 6 = Saturday), salon timezone.
CREATE TABLE business_hours (
  id        serial PRIMARY KEY,
  weekday   smallint NOT NULL CONSTRAINT business_hours_weekday_check CHECK (weekday BETWEEN 0 AND 6),
  opens_at  time NOT NULL,
  closes_at time NOT NULL,
  CONSTRAINT business_hours_order_check CHECK (closes_at > opens_at),
  CONSTRAINT business_hours_unique UNIQUE (weekday, opens_at)
);

CREATE TABLE closures (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  starts_at  timestamptz NOT NULL,
  ends_at    timestamptz NOT NULL,
  reason     text NOT NULL DEFAULT '' CONSTRAINT closures_reason_check CHECK (length(reason) <= 200),
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid,
  CONSTRAINT closures_order_check CHECK (ends_at > starts_at)
);
CREATE INDEX closures_range_idx ON closures USING gist (tstzrange(starts_at, ends_at, '[)'));

-- ---------------------------------------------------------------------------
-- Design catalog
-- ---------------------------------------------------------------------------

CREATE TABLE designs (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title              text NOT NULL CONSTRAINT designs_title_check CHECK (length(btrim(title)) BETWEEN 1 AND 120),
  description        text NOT NULL DEFAULT '' CONSTRAINT designs_description_check CHECK (length(description) <= 2000),
  image_alt          text NOT NULL CONSTRAINT designs_alt_check CHECK (length(btrim(image_alt)) BETWEEN 1 AND 300),
  image_key          text NOT NULL UNIQUE,
  image_content_type text NOT NULL,
  image_bytes        integer NOT NULL CONSTRAINT designs_bytes_check CHECK (image_bytes > 0),
  published          boolean NOT NULL DEFAULT false,
  published_at       timestamptz,
  created_by         uuid,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX designs_published_idx ON designs (published, published_at DESC, id);

-- ---------------------------------------------------------------------------
-- Appointments
-- ---------------------------------------------------------------------------

CREATE TABLE appointments (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id    uuid,
  client_name  text NOT NULL CONSTRAINT appointments_client_name_check CHECK (length(btrim(client_name)) BETWEEN 1 AND 120),
  client_email text CONSTRAINT appointments_client_email_check CHECK (client_email IS NULL OR length(client_email) <= 254),
  notes        text NOT NULL DEFAULT '' CONSTRAINT appointments_notes_check CHECK (length(notes) <= 1000),
  design_id    uuid REFERENCES designs (id) ON DELETE SET NULL,
  starts_at    timestamptz NOT NULL,
  ends_at      timestamptz NOT NULL,
  status       text NOT NULL CONSTRAINT appointments_status_check CHECK (status IN ('pending', 'confirmed', 'cancelled')),
  created_by   uuid,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  confirmed_at timestamptz,
  confirmed_by uuid,
  cancelled_at timestamptz,
  cancelled_by uuid,
  CONSTRAINT appointments_order_check CHECK (ends_at > starts_at),
  -- Confirmed appointments may never overlap, regardless of concurrency.
  CONSTRAINT appointments_no_confirmed_overlap
    EXCLUDE USING gist (tstzrange(starts_at, ends_at, '[)') WITH &&) WHERE (status = 'confirmed')
);
CREATE INDEX appointments_client_idx ON appointments (client_id, starts_at DESC);
CREATE INDEX appointments_range_idx ON appointments USING gist (tstzrange(starts_at, ends_at, '[)'));

-- ---------------------------------------------------------------------------
-- Sales (manual records; no payment data)
-- ---------------------------------------------------------------------------

CREATE TABLE sales (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sale_date    date NOT NULL,
  description  text NOT NULL CONSTRAINT sales_description_check CHECK (length(btrim(description)) BETWEEN 1 AND 500),
  amount_minor bigint NOT NULL CONSTRAINT sales_amount_check CHECK (amount_minor > 0 AND amount_minor <= 100000000000),
  currency     char(3) NOT NULL CONSTRAINT sales_currency_check CHECK (currency ~ '^[A-Z]{3}$'),
  client_id    uuid,
  client_name  text CONSTRAINT sales_client_name_check CHECK (client_name IS NULL OR length(client_name) <= 120),
  status       text NOT NULL DEFAULT 'active' CONSTRAINT sales_status_check CHECK (status IN ('active', 'void')),
  void_reason  text CONSTRAINT sales_void_reason_check CHECK (void_reason IS NULL OR length(void_reason) <= 500),
  created_by   uuid NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_by   uuid,
  updated_at   timestamptz NOT NULL DEFAULT now(),
  voided_by    uuid,
  voided_at    timestamptz,
  CONSTRAINT sales_void_fields_check CHECK (
    (status = 'void' AND voided_at IS NOT NULL AND voided_by IS NOT NULL)
    OR (status = 'active' AND voided_at IS NULL AND voided_by IS NULL)
  )
);
CREATE INDEX sales_date_idx ON sales (sale_date DESC, created_at DESC);

-- Append-only audit trail for sale creation, corrections and voids.
CREATE TABLE sale_audit (
  id          bigserial PRIMARY KEY,
  sale_id     uuid NOT NULL REFERENCES sales (id),
  action      text NOT NULL CONSTRAINT sale_audit_action_check CHECK (action IN ('create', 'update', 'void')),
  actor_id    uuid NOT NULL,
  actor_email text NOT NULL,
  before      jsonb,
  after       jsonb NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sale_audit_sale_idx ON sale_audit (sale_id, id);

CREATE FUNCTION sale_audit_append_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'sale_audit is append-only';
END;
$$;
CREATE TRIGGER sale_audit_no_update BEFORE UPDATE OR DELETE ON sale_audit
  FOR EACH ROW EXECUTE FUNCTION sale_audit_append_only();

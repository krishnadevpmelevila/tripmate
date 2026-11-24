-- Anonymised (DELETED) accounts release their phone number by storing a placeholder.
-- Every other account must still hold a valid E.164 number.
ALTER TABLE "users" DROP CONSTRAINT "users_phone_e164";
ALTER TABLE "users" ADD CONSTRAINT "users_phone_e164" CHECK (
  ("status" = 'DELETED' AND "phone" = 'deleted:' || "id"::text)
  OR "phone" ~ '^\+[1-9][0-9]{7,14}$'
);

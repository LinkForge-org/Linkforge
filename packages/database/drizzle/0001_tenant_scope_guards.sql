CREATE OR REPLACE FUNCTION "linkforge_enforce_link_domain_scope"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  domain_workspace_id uuid;
BEGIN
  SELECT "workspace_id"
  INTO domain_workspace_id
  FROM "domains"
  WHERE "id" = NEW."domain_id";

  IF domain_workspace_id IS NOT NULL AND domain_workspace_id <> NEW."workspace_id" THEN
    RAISE EXCEPTION 'link domain must belong to the same workspace or be a platform domain'
      USING ERRCODE = '23514', CONSTRAINT = 'links_domain_workspace_ck';
  END IF;

  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "links_domain_workspace_ck"
BEFORE INSERT OR UPDATE OF "domain_id", "workspace_id" ON "links"
FOR EACH ROW
EXECUTE FUNCTION "linkforge_enforce_link_domain_scope"();
--> statement-breakpoint
CREATE OR REPLACE FUNCTION "linkforge_prevent_domain_workspace_change"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW."workspace_id" IS DISTINCT FROM OLD."workspace_id" THEN
    RAISE EXCEPTION 'domain workspace cannot be changed'
      USING ERRCODE = '23514', CONSTRAINT = 'domains_workspace_immutable_ck';
  END IF;

  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "domains_workspace_immutable_ck"
BEFORE UPDATE OF "workspace_id" ON "domains"
FOR EACH ROW
EXECUTE FUNCTION "linkforge_prevent_domain_workspace_change"();

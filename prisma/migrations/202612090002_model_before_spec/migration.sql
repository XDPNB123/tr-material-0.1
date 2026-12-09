BEGIN;
SELECT pg_advisory_xact_lock(41410351);
LOCK TABLE "Category","Material" IN ACCESS EXCLUSIVE MODE;

-- Keep even empty specification branches under a placeholder model.
CREATE TEMP TABLE old_pairs ON COMMIT DROP AS
SELECT s."parentId" AS family, s.name AS spec, s.code AS spec_code,
       s.position AS spec_pos, m.id AS old_leaf, coalesce(m.name,'未指定型号') AS model,
       coalesce(m.position,0) AS model_pos
FROM "Category" s LEFT JOIN "Category" m ON m."parentId"=s.id
WHERE s.depth=4;

-- Start the new fifth segment beyond the old range to avoid inadvertently
-- reassigning an issued material code to another model/specification pair.
CREATE TEMP TABLE new_models ON COMMIT DROP AS
WITH ranked AS (
  SELECT family, model, row_number() OVER (
    PARTITION BY family ORDER BY min(spec_pos),min(model_pos),model
  ) AS seq FROM old_pairs GROUP BY family,model
), maxima AS (
  SELECT family,max(spec_code::bigint) AS hi FROM old_pairs GROUP BY family
)
SELECT family,model,(seq-1)::int AS pos,
       lpad((hi+seq)::text,greatest(3,length((hi+seq)::text)),'0') AS code
FROM ranked JOIN maxima USING(family);

CREATE TEMP TABLE new_leaves ON COMMIT DROP AS
SELECT p.*, family || '/' || n.code AS parent,
       family || '/' || n.code || '/' || spec_code AS id
FROM old_pairs p JOIN new_models n USING(family,model);

CREATE TEMP TABLE relocated ON COMMIT DROP AS
SELECT r.code AS old_code, l.id, replace(l.id,'/','-') || '-' ||
       split_part(r.code,'-',7) || '-' || split_part(r.code,'-',8) AS code,
       r."brandName",r.unit,r."createdAt"
FROM "Material" r JOIN new_leaves l ON l.old_leaf=r."modelId";

DO $$ BEGIN
  IF (SELECT count(*) FROM relocated) <> (SELECT count(*) FROM "Material") THEN
    RAISE EXCEPTION 'Some material records could not be mapped';
  END IF;
END $$;

DELETE FROM "Material";
DELETE FROM "Category" WHERE depth=5;
DELETE FROM "Category" WHERE depth=4;
INSERT INTO "Category"(id,name,code,depth,position,"parentId")
SELECT family || '/' || code,model,code,4,pos,family FROM new_models;
INSERT INTO "Category"(id,name,code,depth,position,"parentId")
SELECT id,spec,spec_code,5,spec_pos,parent FROM new_leaves;
ALTER TABLE "Material" RENAME COLUMN "modelId" TO "specId";
ALTER TABLE "Material" RENAME CONSTRAINT "Material_modelId_fkey" TO "Material_specId_fkey";
ALTER INDEX "Material_modelId_idx" RENAME TO "Material_specId_idx";
INSERT INTO "Material"(code,"specId","brandName",unit,"createdAt")
SELECT code,id,"brandName",unit,"createdAt" FROM relocated;
COMMIT;

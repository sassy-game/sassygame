-- The pack's own accent colour: no longer in the design (one red) and read by no code since c5ddd3c.
ALTER TABLE "packs" DROP COLUMN IF EXISTS "accent";

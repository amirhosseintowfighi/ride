-- The SQL twin of normalizeFa() in packages/shared/src/text.ts, for search only. web.itest.ts
-- compares the two on every name in the database; change both together.
CREATE FUNCTION normalize_fa(input text) RETURNS text
LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE AS $$
  SELECT lower(btrim(regexp_replace(
    regexp_replace(
      translate(input, '۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩يىكةآأإٱؤئ', '01234567890123456789ییکهااااوی'),
      '[\u064B-\u065F\u0670\u0640\u200e\u200f\u202a-\u202e\u2066-\u2069]', '', 'g'),
    '[\u200c \t\n\v\f\r\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]+', ' ', 'g')))
$$;

-- «' ' + words»: a word starts after a space, so «starts with» is LIKE '% word%'.
-- The schema is named because pg_restore runs without a search path.
CREATE FUNCTION search_words(input text) RETURNS text
LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE AS $$
  SELECT ' ' || regexp_replace(public.normalize_fa(input), '[]["*^():{}\\+.,،؛;!?؟/«»-]', ' ', 'g')
$$;

ALTER TABLE "Place" ADD COLUMN "searchName" text
  GENERATED ALWAYS AS (search_words("name" || ' ' || COALESCE("nameEn", ''))) STORED;
ALTER TABLE "Settlement" ADD COLUMN "searchName" text
  GENERATED ALWAYS AS (search_words("name" || ' ' || COALESCE("nameFa", '') || ' ' || COALESCE("nameEn", ''))) STORED;

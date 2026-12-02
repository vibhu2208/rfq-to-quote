CREATE TABLE "QuoteNumberCounter" (
    "year" INTEGER NOT NULL,
    "lastValue" INTEGER NOT NULL,

    CONSTRAINT "QuoteNumberCounter_pkey" PRIMARY KEY ("year")
);

INSERT INTO "QuoteNumberCounter" ("year", "lastValue")
SELECT
    (regexp_match("quoteNumber", '^Q-(\d{4})-'))[1]::INTEGER AS year,
    MAX((regexp_match("quoteNumber", '(\d{4})$'))[1]::INTEGER) AS "lastValue"
FROM "Quote"
WHERE "quoteNumber" ~ '^Q-\d{4}-\d{4}$'
GROUP BY (regexp_match("quoteNumber", '^Q-(\d{4})-'))[1]::INTEGER
ON CONFLICT ("year") DO NOTHING;
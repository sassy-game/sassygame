-- Maria, 21.12: no more "guess" cards and no secret "this or that" reveal. Data only; the enum values stay (unused).
-- A guess card with both answers becomes a choice (A or B, talked over), any other a question.
UPDATE "cards" SET "type" = 'choice' WHERE "type" = 'guess' AND coalesce("option_a"->>'et', '') <> '' AND coalesce("option_b"->>'et', '') <> '';--> statement-breakpoint
UPDATE "cards" SET "type" = 'question' WHERE "type" = 'guess';--> statement-breakpoint
-- Their packs become plain CHALLENGES decks (the same world).
UPDATE "packs" SET "kind" = 'challenge' WHERE "kind" IN ('guess', 'this_or_that');--> statement-breakpoint
-- The demo packs' own lines still told of turns, secret picks and guessing: new ones, only where the text is still
-- the old demo text (anything changed in the admin stays as it is).
UPDATE "packs" SET "tagline" = '{"et": "Valikud, mille üle rääkida, vahel punane teokaart", "en": "Choices to talk over, now and then a red deed card", "ru": "Выбор, который стоит обсудить, иногда красная карта"}'::jsonb WHERE "slug" = 'date-night-choices' AND "tagline"->>'et' = 'Mõlemad valivad, siis avate korraga';
--> statement-breakpoint
UPDATE "packs" SET "description" = '{"et": "Loe valik ette ja räägi partneriga, kumb sulle rohkem meeldib. Vahel tuleb punane teokaart väikese ülesandega.", "en": "Read a choice out and talk it over with your partner: which do you like more? Now and then a red deed card brings a small task.", "ru": "Прочитай выбор вслух и обсуди с партнёром, что тебе больше нравится. Иногда выпадает красная карта с небольшим заданием."}'::jsonb WHERE "slug" = 'date-night-choices' AND "description"->>'et' = 'Kumbki valib oma variandi salaja ja siis näitate korraga. Vahepeal ootavad üllatuskaardid väikese ülesandega.';
--> statement-breakpoint
UPDATE "packs" SET "tagline" = '{"et": "Küsimused teineteise kohta", "en": "Questions about each other", "ru": "Вопросы друг о друге"}'::jsonb WHERE "slug" = 'how-well-do-you-know-me' AND "tagline"->>'et' = 'Üks vastab salaja, teine arvab';
--> statement-breakpoint
UPDATE "packs" SET "description" = '{"et": "Küsimused ja valikud teineteise kohta: kui hästi sa oma partnerit tunned?", "en": "Questions and choices about each other: how well do you know your partner?", "ru": "Вопросы и выбор друг о друге: насколько хорошо ты знаешь партнёра?"}'::jsonb WHERE "slug" = 'how-well-do-you-know-me' AND "description"->>'et' = 'Üks teist vastab salaja, teine püüab ära arvata. Iga õige arvamine on punkt. Kaotaja valib järgmise kohtingu.';
--> statement-breakpoint
UPDATE "packs" SET "tagline" = '{"et": "Väljakutsed, üks kaart korraga", "en": "Challenges, one card at a time", "ru": "Вызовы, по одной карте"}'::jsonb WHERE "slug" = 'dare-a-little' AND "tagline"->>'et' = 'Väljakutsed kordamööda';
--> statement-breakpoint
UPDATE "packs" SET "description" = '{"et": "Loe kaart ette ja libista edasi. Iga väljakutse on vabatahtlik: kui see ei sobi, jäta vahele ja võta järgmine.", "en": "Read a card out and swipe on. Every challenge is optional: if it doesn''t feel right, skip it and take the next one.", "ru": "Прочитай карту вслух и листай дальше. Каждый вызов добровольный: если не подходит, пропусти и бери следующую."}'::jsonb WHERE "slug" = 'dare-a-little' AND "description"->>'et' = 'Võtke kaart kordamööda. Iga väljakutse on vabatahtlik: kui see ei sobi, jätke vahele ja võtke järgmine.';

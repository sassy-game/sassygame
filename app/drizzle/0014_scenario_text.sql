-- Maria, 26.12: scenarios have no timer any more. The demo packs' own sentences that spoke of it (db/seed.ts) say something
-- else now. Only those exact sentences: a text she has changed is left as it is.
UPDATE "scenarios" SET "steps" = replace("steps"::text, 'Kui taimer heliseb, paljastage oma saladus.', 'Õhtu lõpus paljastage oma saladus.')::jsonb WHERE strpos("steps"::text, 'Kui taimer heliseb, paljastage oma saladus.') > 0;
--> statement-breakpoint
UPDATE "scenarios" SET "steps" = replace("steps"::text, 'When the timer rings, reveal your secret.', 'At the end of the evening, reveal your secret.')::jsonb WHERE strpos("steps"::text, 'When the timer rings, reveal your secret.') > 0;
--> statement-breakpoint
UPDATE "scenarios" SET "steps" = replace("steps"::text, 'Когда прозвенит таймер, раскройте свой секрет.', 'В конце вечера раскройте свой секрет.')::jsonb WHERE strpos("steps"::text, 'Когда прозвенит таймер, раскройте свой секрет.') > 0;
--> statement-breakpoint
UPDATE "scenarios" SET "steps" = replace("steps"::text, 'Kui taimer heliseb, vahetage kohad.', 'Umbes poole peal vahetage kohad.')::jsonb WHERE strpos("steps"::text, 'Kui taimer heliseb, vahetage kohad.') > 0;
--> statement-breakpoint
UPDATE "scenarios" SET "steps" = replace("steps"::text, 'When the timer rings, swap places.', 'About halfway through, swap places.')::jsonb WHERE strpos("steps"::text, 'When the timer rings, swap places.') > 0;
--> statement-breakpoint
UPDATE "scenarios" SET "steps" = replace("steps"::text, 'Когда прозвенит таймер, поменяйтесь местами.', 'Примерно на середине поменяйтесь местами.')::jsonb WHERE strpos("steps"::text, 'Когда прозвенит таймер, поменяйтесь местами.') > 0;
--> statement-breakpoint
UPDATE "packs" SET "description" = replace("description"::text, 'Kaks lühikest stsenaariumi samm-sammult juhistega. Pange taimer, järgige samme ja lubage endale mängida.', 'Kaks lühikest stsenaariumi, mis juhatavad teid algusest lõpuni. Lugege läbi ja lubage endale mängida.')::jsonb WHERE "slug" = 'starter-room' AND strpos("description"::text, 'Kaks lühikest stsenaariumi samm-sammult juhistega. Pange taimer, järgige samme ja lubage endale mängida.') > 0;
--> statement-breakpoint
UPDATE "packs" SET "description" = replace("description"::text, 'Two short scenarios with step-by-step guidance. Set the timer, follow the steps and let yourselves play.', 'Two short scenarios that guide you from start to finish. Read them through and let yourselves play.')::jsonb WHERE "slug" = 'starter-room' AND strpos("description"::text, 'Two short scenarios with step-by-step guidance. Set the timer, follow the steps and let yourselves play.') > 0;
--> statement-breakpoint
UPDATE "packs" SET "description" = replace("description"::text, 'Два коротких сценария с пошаговыми подсказками. Поставьте таймер, следуйте шагам и позвольте себе играть.', 'Два коротких сценария, которые ведут вас от начала до конца. Прочитайте и позвольте себе играть.')::jsonb WHERE "slug" = 'starter-room' AND strpos("description"::text, 'Два коротких сценария с пошаговыми подсказками. Поставьте таймер, следуйте шагам и позвольте себе играть.') > 0;

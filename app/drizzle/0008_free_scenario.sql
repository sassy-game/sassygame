-- Maria, 25.12: one free scenario, so she (and anyone) can open the Game Room's own screens. Demo text like the rest of the
-- demo packs (db/seed.ts has the same one). Only where the demo packs are (never in an empty database), only once, and
-- nothing that is there already changes: she can edit, hide or delete it in the admin.
INSERT INTO "packs" ("slug", "world", "kind", "title", "tagline", "description", "usage", "intensity", "price_cents", "preview_count", "position", "status", "published_at")
SELECT 'first-evening', 'room', 'scenarios', '{"et": "Esimene õhtu", "en": "First Evening", "ru": "Первый вечер"}'::jsonb, '{"et": "Üks tasuta stsenaarium proovimiseks", "en": "One free scenario to try", "ru": "Один бесплатный сценарий на пробу"}'::jsonb,
  '{"et": "Üks juhendatud stsenaarium, et näha, kuidas Game Room käib. Vaja läheb salli, vaikset tuba ja umbes veerand tundi.", "en": "One guided scenario to see how the Game Room works. You need a scarf, a quiet room and about a quarter of an hour.", "ru": "Один сценарий с подсказками, чтобы увидеть, как устроена Game Room. Нужны шарф, тихая комната и около четверти часа."}'::jsonb,
  '{"et": "Kodune õhtu · 10–20 min", "en": "Night in · 10–20 min", "ru": "Вечер дома · 10–20 мин"}'::jsonb,
  2, 0, 0, (SELECT coalesce(max("position"), 0) + 1 FROM "packs"), 'published', now()
WHERE EXISTS (SELECT 1 FROM "packs" WHERE "slug" = 'starter-room')
ON CONFLICT ("slug") DO NOTHING;
--> statement-breakpoint
INSERT INTO "scenarios" ("pack_id", "slug", "title", "tagline", "intro", "setup", "rules", "steps", "timer_min_minutes", "timer_max_minutes")
SELECT p."id", 'eyes-closed', '{"et": "Suletud silmad", "en": "Eyes Closed", "ru": "С закрытыми глазами"}'::jsonb, '{"et": "Üks juhib, teine usaldab", "en": "One leads, the other trusts", "ru": "Один ведёт, другой доверяет"}'::jsonb,
  '{"et": "Ühel teist on silmad kinni seotud, teine juhib. Kui ei näe, muutub iga hääl ja iga puudutus selgemaks. Poole peal vahetate kohad.", "en": "One of you wears a blindfold, the other leads. When you cannot see, every sound and every touch becomes clearer. Halfway through you swap.", "ru": "У одного завязаны глаза, другой ведёт. Когда не видишь, каждый звук и каждое прикосновение становятся отчётливее. На середине вы меняетесь."}'::jsonb,
  '{"et": "Pehme sall, vaikne muusika, soe tuba.", "en": "A soft scarf, quiet music, a warm room.", "ru": "Мягкий шарф, тихая музыка, тёплая комната."}'::jsonb,
  '{"et": "Enne algust leppige kokku stopp-sõna.\nJuhtija ütleb ette, kui teeb midagi uut.\nKumbki võib igal hetkel lõpetada.", "en": "Agree on a stop word before you start.\nThe one who leads says so before doing anything new.\nEither of you can stop at any moment.", "ru": "До начала договоритесь о стоп-слове.\nВедущий предупреждает, прежде чем сделать что-то новое.\nЛюбой может остановиться в любой момент."}'::jsonb,
  '[{"et": "Otsustage, kes juhib esimesena.", "en": "Decide who leads first.", "ru": "Решите, кто ведёт первым."}, {"et": "Seo partneri silmad salliga kinni ja küsi, kas nii on hea.", "en": "Cover your partner''s eyes with the scarf and ask if it feels right.", "ru": "Завяжи партнёру глаза шарфом и спроси, удобно ли."}, {"et": "Puuduta tema kätt, kaela ja selga nii aeglaselt kui suudad. Tema ütleb, mida tundis.", "en": "Touch their hand, neck and back as slowly as you can. They say what they felt.", "ru": "Прикоснись к руке, шее и спине партнёра как можно медленнее. Партнёр говорит, что почувствовал."}, {"et": "Sosista talle üks asi, mis sulle tema juures kõige rohkem meeldib.", "en": "Whisper one thing you like most about them.", "ru": "Прошепчи партнёру, что тебе нравится в нём больше всего."}, {"et": "Kui taimer heliseb, vahetage kohad.", "en": "When the timer rings, swap places.", "ru": "Когда прозвенит таймер, поменяйтесь местами."}]'::jsonb,
  10, 20
FROM "packs" p
WHERE p."slug" = 'first-evening' AND NOT EXISTS (SELECT 1 FROM "scenarios" s WHERE s."pack_id" = p."id");

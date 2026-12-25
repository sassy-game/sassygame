// Demo content for local development and the staging site: `npm run db:seed` (DATABASE_URL, or the local docker database).
// Every text here is placeholder written for the demo, NOT Maria's real cards: she enters those in the admin.
// Idempotent: packs, posts and pages are matched by slug/key and replaced; cards and scenarios of a seeded pack are rewritten.

import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import type { I18n } from "../i18n/field";
import { LOCAL_DATABASE_URL } from "../server/env";
import * as schema from "./schema";

const { packs, cards, scenarios, posts, pages, creators, discountCodes } = schema;

const t = (et: string, en: string, ru: string): I18n => ({ et, en, ru });

type CardSeed = { type: (typeof schema.cardTypeEnum.enumValues)[number]; level?: number; body: I18n; a?: I18n; b?: I18n };
type ScenarioSeed = {
  slug: string;
  title: I18n;
  tagline: I18n;
  intro: I18n;
  setup: I18n;
  rules: I18n;
  steps: I18n[];
  timer?: [number, number];
};
type PackSeed = {
  slug: string;
  world: (typeof schema.worldEnum.enumValues)[number];
  kind: (typeof schema.packKindEnum.enumValues)[number];
  title: I18n;
  tagline: I18n;
  description: I18n;
  usage: I18n;
  intensity: number;
  priceCents: number;
  previewCount: number;
  featured?: boolean;
  cards?: CardSeed[];
  scenarios?: ScenarioSeed[];
};

const q = (level: number, et: string, en: string, ru: string): CardSeed => ({ type: "question", level, body: t(et, en, ru) });

const PACKS: PackSeed[] = [
  {
    slug: "first-spark",
    world: "questions",
    kind: "questions",
    title: t("Esimene säde", "First Spark", "Первая искра"),
    tagline: t("Kerged küsimused, mis teevad jutu lahti", "Easy questions that get you talking", "Лёгкие вопросы, чтобы разговориться"),
    description: t(
      "Kaheksa küsimust, mis algavad kergelt ja liiguvad tasapisi lähemale. Hea esimeseks õhtuks või siis, kui tahate teineteist uuesti avastada.",
      "Eight questions that start light and move a little closer each time. Good for a first evening, or when you want to discover each other again.",
      "Восемь вопросов: начинаются легко и с каждым разом становятся чуть ближе. Для первого вечера или чтобы заново открыть друг друга.",
    ),
    usage: t("Esimene kohtumine · 20–40 min", "First date · 20–40 min", "Первое свидание · 20–40 мин"),
    intensity: 1,
    priceCents: 0,
    previewCount: 0,
    featured: true,
    cards: [
      q(1, "Mis pani sind täna esimest korda naeratama?", "What made you smile for the first time today?", "Что сегодня впервые заставило тебя улыбнуться?"),
      q(1, "Milline on sinu ideaalne pühapäevahommik?", "What does your perfect Sunday morning look like?", "Как выглядит твоё идеальное воскресное утро?"),
      q(1, "Mis on üks väike asi, mis teeb sind alati õnnelikuks?", "What is one small thing that always makes you happy?", "Какая мелочь всегда делает тебя счастливым?"),
      q(2, "Mida sa minu juures esimesena märkasid?", "What was the first thing you noticed about me?", "Что ты первым делом заметил(а) во мне?"),
      q(2, "Millal tundsid end viimati täiesti vabalt?", "When did you last feel completely free?", "Когда ты в последний раз чувствовал(а) себя совершенно свободно?"),
      q(2, "Mis on komplimendi, mida sa kunagi ei unusta?", "What is a compliment you will never forget?", "Какой комплимент ты никогда не забудешь?"),
      q(3, "Mida tahaksid, et ma sinust rohkem teaks?", "What would you like me to know about you that I don't yet?", "Что ты хотел(а) бы, чтобы я о тебе знал(а)?"),
      q(3, "Milline hetk meie koosolemisest on sulle kõige rohkem meelde jäänud?", "Which moment of ours has stayed with you the most?", "Какой наш момент запомнился тебе больше всего?"),
    ],
  },
  {
    slug: "after-dark",
    world: "questions",
    kind: "questions",
    title: t("Pärast pimedat", "After Dark", "После заката"),
    tagline: t("Ausamad küsimused hilisteks tundideks", "Bolder questions for the late hours", "Более смелые вопросы для поздних часов"),
    description: t(
      "Küsimused soovidest, piiridest ja sellest, mis teid tegelikult köidab. Vastake ainult sellele, mis tundub õige.",
      "Questions about desire, limits and what really draws you in. Answer only what feels right.",
      "Вопросы о желаниях, границах и о том, что вас по-настоящему притягивает. Отвечайте только на то, что кажется правильным.",
    ),
    usage: t("Kodune õhtu · 30–60 min", "Night in · 30–60 min", "Вечер дома · 30–60 мин"),
    intensity: 3,
    priceCents: 690,
    previewCount: 2,
    cards: [
      q(2, "Mis tekitab sinus tunde, et oled ihaldatud?", "What makes you feel desired?", "Что даёт тебе почувствовать себя желанным(ой)?"),
      q(2, "Milline puudutus ütleb sulle rohkem kui sõnad?", "Which touch says more to you than words?", "Какое прикосновение говорит тебе больше, чем слова?"),
      q(3, "Mis on üks asi, mida oled tahtnud proovida, aga pole julgenud küsida?", "What is something you have wanted to try but never dared to ask?", "Что ты давно хотел(а) попробовать, но не решался(ась) попросить?"),
      q(3, "Millal mõtlesid minule viimati nii, et pidid naeratust varjama?", "When did you last think of me and have to hide a smile?", "Когда ты в последний раз думал(а) обо мне и прятал(а) улыбку?"),
      q(4, "Mis on sinu jaoks kõige ahvatlevam osa ootamisest?", "What is the most tempting part of waiting, for you?", "Что для тебя самое соблазнительное в ожидании?"),
      q(4, "Kus on koht, kus tahaksid, et ma sind ootamatult suudleksin?", "Where would you like me to kiss you when you least expect it?", "Где ты хотел(а) бы, чтобы я неожиданно тебя поцеловал(а)?"),
      q(5, "Milline on fantaasia, mille üle sa tavaliselt naljaga mööda räägid?", "Which fantasy do you usually laugh off instead of saying?", "О какой фантазии ты обычно отшучиваешься, вместо того чтобы сказать?"),
      q(5, "Mis paneb sind tundma end täiesti turvaliselt ja samas elevil?", "What makes you feel completely safe and thrilled at the same time?", "Что даёт тебе чувство полной безопасности и волнения одновременно?"),
    ],
  },
  {
    slug: "date-night-choices",
    world: "games",
    kind: "challenge",
    title: t("See või too: kohtingu õhtu", "This or That: Date Night", "То или это: вечер свидания"),
    tagline: t("Valikud, mille üle rääkida, vahel punane teokaart", "Choices to talk over, now and then a red deed card", "Выбор, который стоит обсудить, иногда красная карта"),
    description: t(
      "Loe valik ette ja räägi partneriga, kumb sulle rohkem meeldib. Vahel tuleb punane teokaart väikese ülesandega.",
      "Read a choice out and talk it over with your partner: which do you like more? Now and then a red deed card brings a small task.",
      "Прочитай выбор вслух и обсуди с партнёром, что тебе больше нравится. Иногда выпадает красная карта с небольшим заданием.",
    ),
    usage: t("Kohting · 15–30 min", "Date · 15–30 min", "Свидание · 15–30 мин"),
    intensity: 2,
    priceCents: 490,
    previewCount: 3,
    featured: true,
    cards: [
      { type: "choice", body: t("Esimene kohting", "First date", "Первое свидание"), a: t("Küünlavalgusõhtusöök", "Candlelit dinner", "Ужин при свечах"), b: t("Öine jalutuskäik", "Midnight walk", "Ночная прогулка") },
      { type: "choice", body: t("Suudlus", "A kiss", "Поцелуй"), a: t("Aeglane", "Slow", "Медленный"), b: t("Ootamatu", "Sudden", "Внезапный") },
      { type: "choice", body: t("Õhtu kodus", "A night in", "Вечер дома"), a: t("Film ja tekk", "Film and a blanket", "Фильм и плед"), b: t("Muusika ja tants", "Music and dancing", "Музыка и танцы") },
      { type: "task", body: t("Ütle oma partnerile kolm asja, mis sulle tema juures täna meeldivad.", "Tell your partner three things you like about them today.", "Скажи партнёру три вещи, которые тебе сегодня в нём нравятся.") },
      { type: "choice", body: t("Puudutus", "Touch", "Прикосновение"), a: t("Kael", "Neck", "Шея"), b: t("Selg", "Back", "Спина") },
      { type: "choice", body: t("Reis kahekesi", "A trip for two", "Поездка вдвоём"), a: t("Mägede hütt", "Mountain cabin", "Домик в горах"), b: t("Linnahotell", "City hotel", "Отель в городе") },
      { type: "choice", body: t("Hommik", "Morning", "Утро"), a: t("Hommikusöök voodis", "Breakfast in bed", "Завтрак в постели"), b: t("Veel tund aega teki all", "One more hour under the covers", "Ещё час под одеялом") },
      { type: "task", body: t("Vaadake teineteisele 30 sekundit silma ilma rääkimata.", "Look into each other's eyes for 30 seconds without speaking.", "30 секунд смотрите друг другу в глаза молча.") },
      { type: "choice", body: t("Flirt", "Flirting", "Флирт"), a: t("Sõnadega", "With words", "Словами"), b: t("Pilguga", "With a look", "Взглядом") },
      { type: "choice", body: t("Õhtu lõpp", "End of the night", "Конец вечера"), a: t("Vann kahekesi", "A bath for two", "Ванна вдвоём"), b: t("Massaaž", "A massage", "Массаж") },
    ],
  },
  {
    slug: "how-well-do-you-know-me",
    world: "games",
    kind: "challenge",
    title: t("Kui hästi sa mind tunned?", "How Well Do You Know Me?", "Насколько хорошо ты меня знаешь?"),
    tagline: t("Küsimused teineteise kohta", "Questions about each other", "Вопросы друг о друге"),
    description: t(
      "Küsimused ja valikud teineteise kohta: kui hästi sa oma partnerit tunned?",
      "Questions and choices about each other: how well do you know your partner?",
      "Вопросы и выбор друг о друге: насколько хорошо ты знаешь партнёра?",
    ),
    usage: t("Igal ajal · 15 min", "Any time · 15 min", "В любое время · 15 мин"),
    intensity: 1,
    priceCents: 0,
    previewCount: 0,
    cards: [
      { type: "choice", body: t("Mida ma valiksin: mäed või meri?", "What would I choose: mountains or sea?", "Что я бы выбрал(а): горы или море?"), a: t("Mäed", "Mountains", "Горы"), b: t("Meri", "Sea", "Море") },
      { type: "choice", body: t("Kas ma olen pigem hommiku- või õhtuinimene?", "Am I more of a morning or a night person?", "Я скорее жаворонок или сова?"), a: t("Hommik", "Morning", "Жаворонок"), b: t("Õhtu", "Night", "Сова") },
      { type: "question", body: t("Mis on minu lemmik magustoit?", "What is my favourite dessert?", "Какой мой любимый десерт?") },
      { type: "question", body: t("Mis paneb mind kõige kiiremini punastama?", "What makes me blush the fastest?", "Что быстрее всего заставляет меня покраснеть?") },
      { type: "choice", body: t("Kas ma eelistan üllatusi või plaane?", "Do I prefer surprises or plans?", "Я предпочитаю сюрпризы или планы?"), a: t("Üllatused", "Surprises", "Сюрпризы"), b: t("Plaanid", "Plans", "Планы") },
      { type: "question", body: t("Milline laul meenutab mulle meid?", "Which song reminds me of us?", "Какая песня напоминает мне о нас?") },
    ],
  },
  {
    slug: "dare-a-little",
    world: "games",
    kind: "challenge",
    title: t("Julge veidi", "Dare a Little", "Чуть смелее"),
    tagline: t("Väljakutsed, üks kaart korraga", "Challenges, one card at a time", "Вызовы, по одной карте"),
    description: t(
      "Loe kaart ette ja libista edasi. Iga väljakutse on vabatahtlik: kui see ei sobi, jäta vahele ja võta järgmine.",
      "Read a card out and swipe on. Every challenge is optional: if it doesn't feel right, skip it and take the next one.",
      "Прочитай карту вслух и листай дальше. Каждый вызов добровольный: если не подходит, пропусти и бери следующую.",
    ),
    usage: t("Kodune õhtu · 20–40 min", "Night in · 20–40 min", "Вечер дома · 20–40 мин"),
    intensity: 3,
    priceCents: 590,
    previewCount: 2,
    cards: [
      { type: "task", body: t("Sosista oma partnerile kõrva midagi, mida sa pole talle kunagi öelnud.", "Whisper something you have never told your partner into their ear.", "Прошепчи партнёру на ухо то, чего никогда ему не говорил(а).") },
      { type: "task", body: t("Tantsi ühe laulu jooksul nii, nagu keegi ei vaataks.", "Dance for one song as if nobody were watching.", "Станцуй одну песню так, будто никто не смотрит.") },
      { type: "task", body: t("Anna oma partnerile kahe minuti õlamassaaž.", "Give your partner a two-minute shoulder massage.", "Сделай партнёру двухминутный массаж плеч.") },
      { type: "task", body: t("Kirjelda kolme sõnaga, mida sa praegu tunned.", "Describe in three words what you are feeling right now.", "Опиши тремя словами, что ты сейчас чувствуешь.") },
      { type: "task", body: t("Suudle oma partnerit kohta, mille tema valib.", "Kiss your partner wherever they choose.", "Поцелуй партнёра туда, куда он(а) выберет.") },
      { type: "task", body: t("Seo oma partneri silmad kinni ja lase tal arvata, mis on sinu käes.", "Blindfold your partner and let them guess what is in your hand.", "Завяжи партнёру глаза и дай угадать, что у тебя в руке.") },
    ],
  },
  {
    slug: "surprise-draw",
    world: "games",
    kind: "surprise",
    title: t("Üllatuskaart", "Surprise Draw", "Карта-сюрприз"),
    tagline: t("Tõmba juhuslik kaart", "Draw a random card", "Вытяни случайную карту"),
    description: t(
      "Iga tõmme on juhuslik. Hea siis, kui tahate õhtusse väikest ootamatust.",
      "Every draw is random. Good when you want a little unexpected in your evening.",
      "Каждая карта случайна. Хорошо, когда хочется добавить в вечер немного неожиданности.",
    ),
    usage: t("Igal ajal · 5–15 min", "Any time · 5–15 min", "В любое время · 5–15 мин"),
    intensity: 2,
    priceCents: 390,
    previewCount: 2,
    cards: [
      { type: "task", body: t("Kirjuta oma partnerile lühike armastuskiri ja loe see ette.", "Write your partner a short love note and read it aloud.", "Напиши партнёру короткую любовную записку и прочитай вслух.") },
      { type: "task", body: t("Valmistage koos üks jook, mida te pole kunagi proovinud.", "Make a drink together that neither of you has tried.", "Приготовьте вместе напиток, который никто из вас не пробовал.") },
      { type: "task", body: t("Pange käima laul, mis meenutab teie esimest kohtumist.", "Play a song that reminds you of your first meeting.", "Включите песню, которая напоминает вам первую встречу.") },
      { type: "task", body: t("Kumbki ütleb ühe soovi järgmiseks nädalaks.", "Each of you names one wish for next week.", "Каждый называет одно желание на следующую неделю.") },
      { type: "task", body: t("Kustutage tuled ja rääkige viis minutit ainult sosinal.", "Turn off the lights and talk only in whispers for five minutes.", "Выключите свет и пять минут говорите только шёпотом.") },
      { type: "task", body: t("Vahetage kohad: täna õhtul plaanib õhtut see, kes tavaliselt ei plaani.", "Swap roles: tonight the one who never plans the evening, plans it.", "Поменяйтесь ролями: сегодня вечер планирует тот, кто обычно этого не делает.") },
    ],
  },
  {
    slug: "starter-room",
    world: "room",
    kind: "scenarios",
    title: t("STARTER", "STARTER", "STARTER"),
    tagline: t("Esimesed juhendatud stsenaariumid", "Your first guided scenarios", "Первые сценарии с подсказками"),
    description: t(
      "Kaks lühikest stsenaariumi samm-sammult juhistega. Pange taimer, järgige samme ja lubage endale mängida.",
      "Two short scenarios with step-by-step guidance. Set the timer, follow the steps and let yourselves play.",
      "Два коротких сценария с пошаговыми подсказками. Поставьте таймер, следуйте шагам и позвольте себе играть.",
    ),
    usage: t("Kodune õhtu · 10–30 min", "Night in · 10–30 min", "Вечер дома · 10–30 мин"),
    intensity: 2,
    priceCents: 990,
    previewCount: 1,
    featured: true,
    scenarios: [
      {
        slug: "strangers-at-the-bar",
        title: t("Võõrad baaris", "Strangers at the Bar", "Незнакомцы в баре"),
        tagline: t("Kohtuge uuesti, esimest korda", "Meet again, for the first time", "Познакомьтесь снова, впервые"),
        intro: t(
          "Täna õhtul te ei tunne teineteist. Üks teist istub baaris, teine astub sisse. Kõik, mida te teineteisest teate, tuleb uuesti avastada.",
          "Tonight you don't know each other. One of you sits at the bar, the other walks in. Everything you know about each other has to be discovered again.",
          "Сегодня вы не знакомы. Один сидит в баре, другой входит. Всё, что вы знаете друг о друге, нужно открыть заново.",
        ),
        setup: t("Kaks klaasi, hämar valgus, taustamuusika.", "Two glasses, dim light, music in the background.", "Два бокала, приглушённый свет, музыка фоном."),
        rules: t(
          "Ärge kasutage oma päris nimesid.\nKumbki mõtleb välja ühe saladuse.\nIgaüks võib mängu igal hetkel peatada.",
          "Don't use your real names.\nEach of you invents one secret.\nEither of you can stop the game at any moment.",
          "Не используйте настоящие имена.\nКаждый придумывает один секрет.\nЛюбой может остановить игру в любой момент.",
        ),
        steps: [
          t("Valige endale uued nimed ja üks lause, mis teid kirjeldab.", "Pick new names and one sentence that describes you.", "Выберите новые имена и одну фразу, которая вас описывает."),
          t("See, kes astub sisse, peab esimesena juttu alustama.", "The one who walks in has to start the conversation.", "Тот, кто входит, должен первым начать разговор."),
          t("Esitage teineteisele kolm küsimust, nagu kohtuksite esimest korda.", "Ask each other three questions as if meeting for the first time.", "Задайте друг другу три вопроса, как при первой встрече."),
          t("Kui taimer heliseb, paljastage oma saladus.", "When the timer rings, reveal your secret.", "Когда прозвенит таймер, раскройте свой секрет."),
        ],
        timer: [10, 30],
      },
      {
        slug: "slow-evening",
        title: t("Aeglane õhtu", "The Slow Evening", "Медленный вечер"),
        tagline: t("Kõik toimub poole aeglasemalt", "Everything happens at half speed", "Всё происходит вдвое медленнее"),
        intro: t(
          "Selle stsenaariumi ainus reegel on kiirustamatus. Iga puudutus, iga sõna ja iga paus on lubatud olema pikem kui tavaliselt.",
          "The only rule of this scenario is no rushing. Every touch, every word and every pause may last longer than usual.",
          "Единственное правило этого сценария — без спешки. Каждое прикосновение, слово и пауза могут длиться дольше обычного.",
        ),
        setup: t("Küünlad, pehme tekk, telefonid hääletuks.", "Candles, a soft blanket, phones on silent.", "Свечи, мягкий плед, телефоны на беззвучном."),
        rules: t(
          "Telefonid jäävad kõrvale.\nRääkige vaikselt.\nStopp-sõna lõpetab kõik kohe.",
          "Phones stay away.\nSpeak softly.\nA stop word ends everything at once.",
          "Телефоны откладываются.\nГоворите тихо.\nСтоп-слово сразу всё прекращает.",
        ),
        steps: [
          t("Lepi kokku stopp-sõna.", "Agree on a stop word.", "Договоритесь о стоп-слове."),
          t("Istuge vastamisi ja hingake koos ühe minuti.", "Sit facing each other and breathe together for one minute.", "Сядьте лицом друг к другу и подышите вместе одну минуту."),
          t("Kordamööda: puuduta partneri kätt nii aeglaselt kui suudad.", "Take turns: touch your partner's hand as slowly as you can.", "По очереди: прикоснитесь к руке партнёра как можно медленнее."),
          t("Ütle üks asi, mida sa just praegu tunned.", "Say one thing you are feeling right now.", "Скажите одну вещь, которую чувствуете прямо сейчас."),
        ],
        timer: [15, 30],
      },
    ],
  },
  {
    // free, with one whole scenario, so anyone can see the Game Room's own screens (Maria, 25.12); also in drizzle/0008
    slug: "first-evening",
    world: "room",
    kind: "scenarios",
    title: t("Esimene õhtu", "First Evening", "Первый вечер"),
    tagline: t("Üks tasuta stsenaarium proovimiseks", "One free scenario to try", "Один бесплатный сценарий на пробу"),
    description: t(
      "Üks juhendatud stsenaarium, et näha, kuidas Game Room käib. Vaja läheb salli, vaikset tuba ja umbes veerand tundi.",
      "One guided scenario to see how the Game Room works. You need a scarf, a quiet room and about a quarter of an hour.",
      "Один сценарий с подсказками, чтобы увидеть, как устроена Game Room. Нужны шарф, тихая комната и около четверти часа.",
    ),
    usage: t("Kodune õhtu · 10–20 min", "Night in · 10–20 min", "Вечер дома · 10–20 мин"),
    intensity: 2,
    priceCents: 0,
    previewCount: 0,
    scenarios: [
      {
        slug: "eyes-closed",
        title: t("Suletud silmad", "Eyes Closed", "С закрытыми глазами"),
        tagline: t("Üks juhib, teine usaldab", "One leads, the other trusts", "Один ведёт, другой доверяет"),
        intro: t(
          "Ühel teist on silmad kinni seotud, teine juhib. Kui ei näe, muutub iga hääl ja iga puudutus selgemaks. Poole peal vahetate kohad.",
          "One of you wears a blindfold, the other leads. When you cannot see, every sound and every touch becomes clearer. Halfway through you swap.",
          "У одного завязаны глаза, другой ведёт. Когда не видишь, каждый звук и каждое прикосновение становятся отчётливее. На середине вы меняетесь.",
        ),
        setup: t("Pehme sall, vaikne muusika, soe tuba.", "A soft scarf, quiet music, a warm room.", "Мягкий шарф, тихая музыка, тёплая комната."),
        rules: t(
          "Enne algust leppige kokku stopp-sõna.\nJuhtija ütleb ette, kui teeb midagi uut.\nKumbki võib igal hetkel lõpetada.",
          "Agree on a stop word before you start.\nThe one who leads says so before doing anything new.\nEither of you can stop at any moment.",
          "До начала договоритесь о стоп-слове.\nВедущий предупреждает, прежде чем сделать что-то новое.\nЛюбой может остановиться в любой момент.",
        ),
        steps: [
          t("Otsustage, kes juhib esimesena.", "Decide who leads first.", "Решите, кто ведёт первым."),
          t(
            "Seo partneri silmad salliga kinni ja küsi, kas nii on hea.",
            "Cover your partner's eyes with the scarf and ask if it feels right.",
            "Завяжи партнёру глаза шарфом и спроси, удобно ли.",
          ),
          t(
            "Puuduta tema kätt, kaela ja selga nii aeglaselt kui suudad. Tema ütleb, mida tundis.",
            "Touch their hand, neck and back as slowly as you can. They say what they felt.",
            "Прикоснись к руке, шее и спине партнёра как можно медленнее. Партнёр говорит, что почувствовал.",
          ),
          t(
            "Sosista talle üks asi, mis sulle tema juures kõige rohkem meeldib.",
            "Whisper one thing you like most about them.",
            "Прошепчи партнёру, что тебе нравится в нём больше всего.",
          ),
          t("Kui taimer heliseb, vahetage kohad.", "When the timer rings, swap places.", "Когда прозвенит таймер, поменяйтесь местами."),
        ],
        timer: [10, 20],
      },
    ],
  },
];

const POSTS = [
  {
    slug: "why-questions-bring-you-closer",
    title: t("Miks küsimused toovad lähemale", "Why questions bring you closer", "Почему вопросы сближают"),
    excerpt: t(
      "Hea küsimus avab ukse, mida igapäevane jutt ei ava.",
      "A good question opens a door that everyday talk does not.",
      "Хороший вопрос открывает дверь, которую не открывает обычный разговор.",
    ),
    body: t(
      "Pikas suhtes kipuvad jutud jääma praktiliseks: kes ostab piima, kes viib lapse trenni.\n\n## Uudishimu on lähedus\n\nKui küsite teineteiselt midagi, mille vastust te ei tea, tekib sama elevus, mis alguses. See on demotekst: päris artiklid kirjutab SASSYGAME meeskond.",
      "In a long relationship, talk tends to become practical: who buys the milk, who takes the kids to practice.\n\n## Curiosity is closeness\n\nWhen you ask each other something you don't know the answer to, the same thrill from the beginning comes back. This is demo text: the real articles are written by the SASSYGAME team.",
      "В долгих отношениях разговоры становятся практичными: кто купит молоко, кто отвезёт ребёнка на тренировку.\n\n## Любопытство — это близость\n\nКогда вы спрашиваете друг друга о том, чего не знаете, возвращается то же волнение, что и в начале. Это демо-текст: настоящие статьи пишет команда SASSYGAME.",
    ),
    authorName: "SASSYGAME",
    related: ["first-spark", "after-dark"],
  },
  {
    slug: "planning-a-night-in",
    title: t("Kuidas planeerida kodune kohting", "How to plan a night in", "Как устроить свидание дома"),
    excerpt: t("Kolm sammu, et tavalisest õhtust saaks midagi erilist.", "Three steps to turn an ordinary evening into something special.", "Три шага, чтобы обычный вечер стал особенным."),
    body: t(
      "Valguse, muusika ja ühe mänguga muutub tavaline õhtu kohtinguks.\n\n## Alusta väikselt\n\nAlustage kergest mängust ja liikuge sinna, kuhu õhtu teid viib. See on demotekst.",
      "Light, music and one game turn an ordinary evening into a date.\n\n## Start small\n\nBegin with a light game and go wherever the evening takes you. This is demo text.",
      "Свет, музыка и одна игра превращают обычный вечер в свидание.\n\n## Начните с малого\n\nНачните с лёгкой игры и двигайтесь туда, куда поведёт вечер. Это демо-текст.",
    ),
    authorName: "SASSYGAME",
    related: ["date-night-choices", "starter-room"],
  },
];

const DRAFT_NOTE = t(
  "MUSTAND: see tekst on ajutine ja vajab enne avamist juriidilist ülevaatust.",
  "DRAFT: this text is a placeholder and needs a legal review before launch.",
  "ЧЕРНОВИК: это временный текст, перед запуском нужна юридическая проверка.",
);

const PAGES = [
  {
    key: "terms",
    title: t("Kasutustingimused", "Terms of use", "Условия использования"),
    body: {
      et: `${DRAFT_NOTE.et}\n\n## Kellele\n\nSASSYGAME on mõeldud ainult vähemalt 18-aastastele.\n\n## Vabatahtlikkus\n\nKõik mängud on vabatahtlikud. Mängige ainult seda, millega te mõlemad nõus olete.`,
      en: `${DRAFT_NOTE.en}\n\n## Who it is for\n\nSASSYGAME is only for people aged 18 or over.\n\n## Consent\n\nEvery game is voluntary. Play only what you both agree to.`,
      ru: `${DRAFT_NOTE.ru}\n\n## Для кого\n\nSASSYGAME предназначен только для лиц старше 18 лет.\n\n## Добровольность\n\nВсе игры добровольны. Играйте только в то, на что вы оба согласны.`,
    },
  },
  {
    key: "privacy",
    title: t("Privaatsus", "Privacy", "Конфиденциальность"),
    body: {
      et: `${DRAFT_NOTE.et}\n\n## Mida me hoiame\n\nE-posti aadress, ostud ja see, kus mängus pooleli jäite. Kaartidele antud vastuseid me ei salvesta.`,
      en: `${DRAFT_NOTE.en}\n\n## What we keep\n\nYour e-mail address, your purchases and where you left off in a game. We never store your answers to the cards.`,
      ru: `${DRAFT_NOTE.ru}\n\n## Что мы храним\n\nАдрес электронной почты, покупки и место, где вы остановились в игре. Ваши ответы на карты мы не сохраняем.`,
    },
  },
  {
    key: "refunds",
    title: t("Ostu- ja tagastustingimused", "Purchase and refund terms", "Условия покупки и возврата"),
    body: {
      et: `${DRAFT_NOTE.et}\n\n## Digitaalne sisu\n\nOstetud pakk avaneb kohe pärast makset ja jääb sinu kontole.`,
      en: `${DRAFT_NOTE.en}\n\n## Digital content\n\nA pack opens right after payment and stays on your account.`,
      ru: `${DRAFT_NOTE.ru}\n\n## Цифровой контент\n\nКупленный набор открывается сразу после оплаты и остаётся в вашем аккаунте.`,
    },
  },
];

async function main() {
  const url = process.env.DATABASE_URL?.trim() || LOCAL_DATABASE_URL;
  const client = postgres(url, { max: 1, onnotice: () => {} });
  const db = drizzle(client, { schema });
  const now = new Date();
  try {
    const ids = new Map<string, string>();
    for (const [i, p] of PACKS.entries()) {
      const values = {
        slug: p.slug,
        world: p.world,
        kind: p.kind,
        title: p.title,
        tagline: p.tagline,
        description: p.description,
        usage: p.usage,
        intensity: p.intensity,
        priceCents: p.priceCents,
        previewCount: p.previewCount,
        featured: p.featured ?? false,
        position: i,
        status: "published" as const,
        publishedAt: now,
        updatedAt: now,
      };
      const [row] = await db.insert(packs).values(values).onConflictDoUpdate({ target: packs.slug, set: values }).returning({ id: packs.id });
      ids.set(p.slug, row.id);
      await db.delete(cards).where(eq(cards.packId, row.id));
      await db.delete(scenarios).where(eq(scenarios.packId, row.id));
      if (p.cards?.length) {
        await db.insert(cards).values(
          p.cards.map((c, n) => ({ packId: row.id, type: c.type, position: n, level: c.level ?? 1, body: c.body, optionA: c.a ?? {}, optionB: c.b ?? {} })),
        );
      }
      if (p.scenarios?.length) {
        await db.insert(scenarios).values(
          p.scenarios.map((s, n) => ({
            packId: row.id,
            slug: s.slug,
            position: n,
            title: s.title,
            tagline: s.tagline,
            intro: s.intro,
            setup: s.setup,
            rules: s.rules,
            steps: s.steps,
            timerMinMinutes: s.timer?.[0] ?? null,
            timerMaxMinutes: s.timer?.[1] ?? null,
          })),
        );
      }
    }

    for (const p of POSTS) {
      const values = {
        slug: p.slug,
        title: p.title,
        excerpt: p.excerpt,
        body: p.body,
        authorName: p.authorName,
        relatedPackIds: p.related.map((s) => ids.get(s)!).filter(Boolean),
        status: "published" as const,
        publishedAt: now,
        updatedAt: now,
      };
      await db.insert(posts).values(values).onConflictDoUpdate({ target: posts.slug, set: values });
    }

    for (const p of PAGES) {
      await db.insert(pages).values(p).onConflictDoUpdate({ target: pages.key, set: { title: p.title, body: p.body, updatedAt: now } });
    }

    const [creator] = await db
      .insert(creators)
      .values({ name: "Demo creator", slug: "demo", commissionPercent: 15, note: "Demo data" })
      .onConflictDoUpdate({ target: creators.slug, set: { name: "Demo creator" } })
      .returning({ id: creators.id });
    await db
      .insert(discountCodes)
      .values({ code: "DEMO10", percentOff: 10, creatorId: creator.id, note: "Demo data" })
      .onConflictDoNothing();

    console.log(`db:seed: ${PACKS.length} packs, ${POSTS.length} posts, ${PAGES.length} pages, 1 creator with code DEMO10`);
  } finally {
    await client.end();
  }
}

main().catch((e: unknown) => {
  const err = e as { name?: string; code?: string; message?: string };
  console.error(`db:seed failed: ${err?.name ?? "Error"}${err?.code ? ` (code ${err.code})` : ""}`);
  if (!process.env.DATABASE_URL) console.error(err?.message);
  process.exit(1);
});

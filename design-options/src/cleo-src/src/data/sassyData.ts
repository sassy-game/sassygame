export type PackKind =
  | "questions"
  | "this-or-that"
  | "guess"
  | "challenge"
  | "surprise"
  | "game-room";

export type Language = "ET" | "EN" | "RU";

export interface PackMeta {
  id: string;
  title: string;
  world: "QUESTIONS" | "GAMES" | "GAME ROOM";
  kind: PackKind;
  priceLabel: string;
  priceEur: number;
  owned: boolean;
  favourite: boolean;
  recent: boolean;
  tagline: string;
  intensity: number;
  intensityLabel: string;
  duration: string;
  cardCount: number;
  route: string;
  playRoute: string;
}

export interface QuestionCardItem {
  id: string;
  number: number;
  total: number;
  level: 1 | 2 | 3 | 4 | 5;
  text: string;
  ruText?: string;
}

export interface ThisOrThatRound {
  id: string;
  number: number;
  prompt: string;
  optionA: string;
  optionB: string;
  surpriseAfter?: {
    id: string;
    text: string;
  };
}

export interface GuessCardItem {
  id: string;
  number: number;
  question: string;
  hint: string;
  options: [string, string];
  secretAnswer: string;
  revealNote: string;
}

export interface ChallengeCardItem {
  id: string;
  number: number;
  text: string;
  durationNote: string;
}

export interface SurpriseCardItem {
  id: string;
  number: number;
  text: string;
}

export interface JournalArticle {
  slug: string;
  title: string;
  readTime: string;
  excerpt: string;
  body: string[];
}

export const KIND_META: Record<
  PackKind,
  {
    label: string;
    shortLabel: string;
    accentHex: string;
    rimVar: string;
    worldTag: string;
  }
> = {
  questions: {
    label: "Questions",
    shortLabel: "QUESTIONS",
    accentHex: "#c8102e",
    rimVar: "oklch(0.56 0.22 19.5)",
    worldTag: "QUESTIONS",
  },
  "this-or-that": {
    label: "This or That",
    shortLabel: "THIS OR THAT",
    accentHex: "#e8a0b4",
    rimVar: "oklch(0.776 0.088 358)",
    worldTag: "GAMES",
  },
  guess: {
    label: "Guess",
    shortLabel: "GUESS",
    accentHex: "#e49b8f",
    rimVar: "oklch(0.76 0.095 26)",
    worldTag: "GAMES",
  },
  challenge: {
    label: "Challenge",
    shortLabel: "CHALLENGE",
    accentHex: "#e03e56",
    rimVar: "oklch(0.6 0.21 16)",
    worldTag: "GAMES",
  },
  surprise: {
    label: "Surprise",
    shortLabel: "SURPRISE",
    accentHex: "#dfa2cf",
    rimVar: "oklch(0.78 0.11 330)",
    worldTag: "GAMES",
  },
  "game-room": {
    label: "Game Room",
    shortLabel: "GAME ROOM",
    accentHex: "#b9a6e8",
    rimVar: "oklch(0.755 0.098 295)",
    worldTag: "GAME ROOM",
  },
};

export const PACKS: PackMeta[] = [
  {
    id: "after-dark",
    title: "After Dark",
    world: "QUESTIONS",
    kind: "questions",
    priceLabel: "€6.90",
    priceEur: 6.9,
    owned: false,
    favourite: true,
    recent: false,
    tagline: "Bolder questions for the late hours",
    intensity: 3,
    intensityLabel: "Bold",
    duration: "Night in · 30–60 min",
    cardCount: 8,
    route: "#/pack/after-dark",
    playRoute: "#/play/questions",
  },
  {
    id: "first-spark",
    title: "First Spark",
    world: "QUESTIONS",
    kind: "questions",
    priceLabel: "Yours",
    priceEur: 0,
    owned: true,
    favourite: true,
    recent: true,
    tagline: "Warm openings that turn into late-night confessions",
    intensity: 2,
    intensityLabel: "Warm",
    duration: "Any evening · 20–40 min",
    cardCount: 8,
    route: "#/play/questions?card=4",
    playRoute: "#/play/questions?card=4",
  },
  {
    id: "this-or-that-date-night",
    title: "This or That: Date Night",
    world: "GAMES",
    kind: "this-or-that",
    priceLabel: "€4.90",
    priceEur: 4.9,
    owned: false,
    favourite: false,
    recent: true,
    tagline: "Pick in secret, pass the phone, reveal together",
    intensity: 2,
    intensityLabel: "Playful",
    duration: "Table for two · 15–25 min",
    cardCount: 12,
    route: "#/play/this-or-that",
    playRoute: "#/play/this-or-that",
  },
  {
    id: "how-well-do-you-know-me",
    title: "How Well Do You Know Me?",
    world: "GAMES",
    kind: "guess",
    priceLabel: "Free",
    priceEur: 0,
    owned: true,
    favourite: false,
    recent: false,
    tagline: "Read the room, lock your guess, turn the truth over",
    intensity: 1,
    intensityLabel: "Light",
    duration: "Quick round · 15 min",
    cardCount: 10,
    route: "#/play/guess",
    playRoute: "#/play/guess",
  },
  {
    id: "dare-a-little",
    title: "Dare a Little",
    world: "GAMES",
    kind: "challenge",
    priceLabel: "Yours",
    priceEur: 0,
    owned: true,
    favourite: true,
    recent: true,
    tagline: "Small physical turns with zero pressure — Skip is always open",
    intensity: 3,
    intensityLabel: "Bold",
    duration: "Slow night · 20–35 min",
    cardCount: 12,
    route: "#/play/challenge",
    playRoute: "#/play/challenge",
  },
  {
    id: "surprise-draw",
    title: "Surprise Draw",
    world: "GAMES",
    kind: "surprise",
    priceLabel: "€3.90",
    priceEur: 3.9,
    owned: false,
    favourite: false,
    recent: false,
    tagline: "Shuffle the deck and let one wild card set the next five minutes",
    intensity: 3,
    intensityLabel: "Electric",
    duration: "Spontaneous · 10–20 min",
    cardCount: 16,
    route: "#/play/surprise",
    playRoute: "#/play/surprise",
  },
  {
    id: "strangers-at-the-bar",
    title: "Strangers at the Bar",
    world: "GAME ROOM",
    kind: "game-room",
    priceLabel: "Yours",
    priceEur: 0,
    owned: true,
    favourite: true,
    recent: true,
    tagline: "Meet for the first time across a dim table — four guided acts",
    intensity: 4,
    intensityLabel: "Intense",
    duration: "Guided scene · 10–30 min",
    cardCount: 4,
    route: "#/gameroom/strangers-at-the-bar",
    playRoute: "#/gameroom/strangers-at-the-bar?step=2",
  },
];

export const QUESTION_CARDS: QuestionCardItem[] = [
  {
    id: "q1",
    number: 1,
    total: 8,
    level: 1,
    text: "What made you smile for the first time today?",
    ruText: "Что впервые заставило тебя улыбнуться сегодня?",
  },
  {
    id: "q2",
    number: 2,
    total: 8,
    level: 1,
    text: "What was the first thing you noticed about me?",
    ruText: "Что было самым первым, что ты заметил(а) во мне при встрече?",
  },
  {
    id: "q3",
    number: 3,
    total: 8,
    level: 2,
    text: "Which small habit of mine secretly makes you feel at home?",
    ruText: "Какая моя маленькая привычка незаметно дарит тебе ощущение уюта и близости?",
  },
  {
    id: "q4",
    number: 4,
    total: 8,
    level: 3,
    text: "Which moment of ours has stayed with you the most?",
    ruText: "Какой наш общий момент остался в твоей памяти ярче всего и до сих пор согревает тебя?",
  },
  {
    id: "q5",
    number: 5,
    total: 8,
    level: 3,
    text: "When did you last look at me and wish we could pause the room?",
    ruText: "Когда в последний раз ты смотрел(а) на меня и хотел(а) остановить время в комнате?",
  },
  {
    id: "q6",
    number: 6,
    total: 8,
    level: 4,
    text: "What is something you have wanted to ask me late at night, when the lights are low?",
    ruText:
      "О чём тебе давно хотелось спросить меня поздно ночью, когда в комнате приглушён свет и мы наконец одни?",
  },
  {
    id: "q7",
    number: 7,
    total: 8,
    level: 4,
    text: "How do I make you feel most wanted without saying a single word?",
    ruText: "Как мне удаётся дать тебе почувствовать, насколько ты желанный человек, без единого слова?",
  },
  {
    id: "q8",
    number: 8,
    total: 8,
    level: 5,
    text: "Tell me one desire for the two of us that you have never said out loud before.",
    ruText:
      "Расскажи мне об одном желании для нас двоих, которое ты ещё никогда раньше не произносил(а) вслух.",
  },
];

export const THIS_OR_THAT_ROUNDS: ThisOrThatRound[] = [
  {
    id: "tot1",
    number: 1,
    prompt: "A kiss",
    optionA: "Slow",
    optionB: "Sudden",
    surpriseAfter: {
      id: "sur-tot-1",
      text: "Tell your partner three things you like about them today.",
    },
  },
  {
    id: "tot2",
    number: 2,
    prompt: "Tonight's pace",
    optionA: "Lingering eye contact",
    optionB: "Whispered in the ear",
  },
  {
    id: "tot3",
    number: 3,
    prompt: "Midnight setting",
    optionA: "Rain on the window",
    optionB: "Warm candlelight",
  },
];

export const GUESS_CARDS: GuessCardItem[] = [
  {
    id: "g1",
    number: 1,
    question: "Do I prefer surprises or plans?",
    hint: "Player 1 holds the truth — Player 2 guesses first.",
    options: ["Surprises", "Plans"],
    secretAnswer: "Surprises",
    revealNote: "Especially the unplanned ones after 10 PM.",
  },
  {
    id: "g2",
    number: 2,
    question: "Would I rather stay up talking until 3 AM or wake up early together?",
    hint: "Lock your guess before turning the card over.",
    options: ["Talk until 3 AM", "Early morning"],
    secretAnswer: "Talk until 3 AM",
    revealNote: "The best conversations only start after midnight.",
  },
  {
    id: "g3",
    number: 3,
    question: "Which pulls me in faster: a handwritten note or a lingering touch?",
    hint: "Turn over when both of you are ready.",
    options: ["Handwritten note", "Lingering touch"],
    secretAnswer: "Lingering touch",
    revealNote: "Words are lovely, but touch settles it in a second.",
  },
];

export const CHALLENGE_CARDS: ChallengeCardItem[] = [
  {
    id: "c1",
    number: 1,
    text: "Give your partner a two-minute shoulder massage.",
    durationNote: "2 minutes · Slow pace",
  },
  {
    id: "c2",
    number: 2,
    text: "Hold each other's gaze for thirty quiet seconds without smiling first.",
    durationNote: "30 seconds · No words",
  },
  {
    id: "c3",
    number: 3,
    text: "Trace a short word on your partner's palm with one finger until they guess it.",
    durationNote: "1 round · Eyes closed",
  },
  {
    id: "c4",
    number: 4,
    text: "Whisper the favourite part of tonight so far, close enough that only they can hear.",
    durationNote: "1 whisper · Close",
  },
];

export const SURPRISE_CARDS: SurpriseCardItem[] = [
  {
    id: "s1",
    number: 1,
    text: "Turn off the lights and talk only in whispers for five minutes.",
  },
  {
    id: "s2",
    number: 2,
    text: "Trade seats right now and answer the next question as if you were each other.",
  },
  {
    id: "s3",
    number: 3,
    text: "Put on one slow song and spend the entire track without touching your phones.",
  },
  {
    id: "s4",
    number: 4,
    text: "Ask one question you have been too shy to bring up all week — no follow-up allowed.",
  },
];

export const GAME_ROOM_SCENARIO = {
  id: "strangers-at-the-bar",
  title: "Strangers at the Bar",
  world: "GAME ROOM" as const,
  intro:
    "For the next twenty minutes, you have never met. You chose the same quiet corner of a late-night lounge, and something about the person across from you makes it impossible to look away.",
  sceneItems: [
    { id: "glasses", label: "Two glasses", detail: "Wine, tonic, or sparkling water — something to hold." },
    { id: "light", label: "Dim light", detail: "One warm lamp or a candle. Put overhead lights out." },
    { id: "music", label: "Music in the background", detail: "Low, slow instrumental or late-night jazz." },
  ],
  rules: [
    "Stay in character until the timer ends — no mentioning real chores or tomorrow's plans.",
    "Either person can pause or soften a step at any moment without explaining why.",
    "Keep the phone face down between steps; let the conversation breathe.",
  ],
  steps: [
    {
      number: 1,
      title: "First Glance",
      prompt:
        "Choose a new first name and a city you just arrived from. Offer your glass and open with a line you would never usually dare to use.",
    },
    {
      number: 2,
      title: "Two Truths, One Rumour",
      prompt:
        "Share three intriguing details about your fictional self — one of them secretly true about the real you. Let the stranger guess which one.",
    },
    {
      number: 3,
      title: "Closer Across the Table",
      prompt:
        "Lower your voice so the other person has to lean in. Ask what they are really looking for tonight — and listen without interrupting.",
    },
    {
      number: 4,
      title: "The Invitation",
      prompt:
        "Before last call, decide whether you leave separately or leave together. End the scene with one unhurried gesture.",
    },
  ],
};

export const JOURNAL_ARTICLES: JournalArticle[] = [
  {
    slug: "why-questions-bring-you-closer",
    title: "Why questions bring you closer",
    readTime: "4 min read",
    excerpt:
      "Most couples do not run out of affection — they run out of curiosity. A single well-timed card reopens the room.",
    body: [
      "When two people know each other's daily schedules by heart, conversation quietly shifts into logistics: groceries, calendars, who locks the door. Warmth is still there, yet the spark of discovery slips into the background.",
      "A good question interrupts that autopilot. Instead of asking how the day went, it asks what made you smile for the first time today — a tiny doorway into an inner moment your partner would never have thought to mention.",
      "Passing one phone between you adds a second, quieter magic: pace. You are no longer scrolling side by side in separate worlds. One card sits between you like an object on a candlelit table, asking both of you to look up.",
      "Start light, let the evening unhurry itself, and only go deeper when both of you lean in. Closeness rarely arrives all at once — it arrives one honest answer at a time.",
    ],
  },
  {
    slug: "setting-the-room-in-two-minutes",
    title: "Setting the room in two minutes",
    readTime: "3 min read",
    excerpt:
      "Dim light, one low playlist, and phones turned face down change the mood faster than any grand plan.",
    body: [
      "Atmosphere does not require a weekend away. Turn off the ceiling lamp, pour two glasses of whatever you enjoy, and let one warm light source do the work.",
      "When the room softens, voices drop naturally — and the conversation follows.",
    ],
  },
];

export const UI_COPY: Record<
  Language,
  {
    ageSubtitle: string;
    ageConfirm: string;
    ageLeave: string;
    heroHeadline: string;
    continuePlaying: string;
    worldsTitle: string;
    tabHome: string;
    tabStore: string;
    tabMyGames: string;
    tabAccount: string;
  }
> = {
  EN: {
    ageSubtitle: "An intimate 18+ card game for two people sharing one phone.",
    ageConfirm: "I am 18+",
    ageLeave: "Leave",
    heroHeadline: "Get closer, one card at a time.",
    continuePlaying: "Continue playing",
    worldsTitle: "Three worlds",
    tabHome: "Home",
    tabStore: "Store",
    tabMyGames: "My games",
    tabAccount: "Account",
  },
  ET: {
    ageSubtitle: "Intiimne 18+ kaardimäng kahele inimesele ühe telefoni taga.",
    ageConfirm: "Olen 18+",
    ageLeave: "Lahku",
    heroHeadline: "Tule lähemale, üks kaart korraga.",
    continuePlaying: "Jätka mängimist",
    worldsTitle: "Kolm maailma",
    tabHome: "Avaleht",
    tabStore: "Pood",
    tabMyGames: "Minu mängud",
    tabAccount: "Konto",
  },
  RU: {
    ageSubtitle: "Интимная карточная игра 18+ для двоих за одним телефоном.",
    ageConfirm: "Мне есть 18",
    ageLeave: "Выйти",
    heroHeadline: "Станьте ближе, карта за картой.",
    continuePlaying: "Продолжить игру",
    worldsTitle: "Три мира",
    tabHome: "Главная",
    tabStore: "Магазин",
    tabMyGames: "Мои игры",
    tabAccount: "Аккаунт",
  },
};
import { area } from "../area";

// THE SASSY JOURNAL and the legal pages (both are texts from the database, shown with the same renderer).

export const journal = area(
  {
    title: "The Sassy Journal",
    lead: "Mõtted, lood ja väikesed rituaalid lähedasemateks õhtuteks.",
    empty: "Esimesed lood on juba teel.",
    back: "Kõik lood",
    by: "Autor: {name}",
    related: {
      title: "Mängige seda, millest just lugesite",
      lead: "Selle looga sobivad pakid.",
    },
    legal: {
      version: "Versioon {n}",
      updated: "Viimati muudetud {date}",
      other: "Muud tingimused",
    },
  },
  {
    title: "The Sassy Journal",
    lead: "Ideas, stories and small rituals for closer evenings.",
    empty: "The first stories are on their way.",
    back: "All stories",
    by: "By {name}",
    related: {
      title: "Play what you just read about",
      lead: "Packs that go with this story.",
    },
    legal: {
      version: "Version {n}",
      updated: "Last updated {date}",
      other: "Other terms",
    },
  },
  {
    title: "The Sassy Journal",
    lead: "Идеи, истории и маленькие ритуалы для более близких вечеров.",
    empty: "Первые истории уже в пути.",
    back: "Все статьи",
    by: "Автор: {name}",
    related: {
      title: "Сыграйте в то, о чём только что прочитали",
      lead: "Наборы к этой статье.",
    },
    legal: {
      version: "Версия {n}",
      updated: "Обновлено {date}",
      other: "Другие документы",
    },
  },
);

/**
 * Konfiguracja silnika Szybkiego quizu dnia. To nie jest plik treści medycznych.
 * Główny bank: ./content/quiz-przypomnienia.json (dowolna liczba pytań).
 */
export const QUIZ_ENGINE_CONFIG = {
  // Dodatkowe, awaryjne wykluczenia z banku quizu dnia.
  // Główny mechanizm to active: false w treści (obecnie m.in. qp-105).
  excludeDailyIds: [],

  // Tymczasowe dolosowanie pytań z pliku NAUKA_FILE z js/config.js.
  // Włączone z filtrem Doktora House'a; wyłącz po rozbudowie osobnego banku quizu dnia.
  includeNauka: true,

  // Kopia 1:1 pliku Doktora House'a. Bez poprawnego pliku Nauka nie zostanie dołączona.
  naukaExclusionsFile: "./config/nauka-wykluczenia-daily-v1.json",

  // Dodatkowe identyfikatory wskazane przez Doktora House'a: nauka-<pathId>-<lessonId>-<quizIndex od 0>.
  // Działają tylko w quizie dnia; pytania pozostają w lekcjach Nauki.
  // urazy/l10/2 sprawdza ten sam fakt co qp-135.
  excludeNaukaIds: [
    "nauka-urazy-l10-2",
    // Tymczasowo do decyzji Doktora House'a: als/l13 tylko w Nauce.
    "nauka-als-l13-0", "nauka-als-l13-1", "nauka-als-l13-2",
    "nauka-als-l13-3", "nauka-als-l13-4", "nauka-als-l13-5",
  ],

  // Opcjonalne dodatkowe banki w formacie opisanym w docs/format-banku-quizu.md.
  additionalBanks: [],
};

/**
 * Teksty prawne — dosłownie z prawnik/ui-wymogi-prawne-v1.md (T1–T18)
 * oraz docs/teksty-prawne-prototyp-v1.md (zgoda na statystyki, formularz zgłoszeń).
 * Nie osłabiać sensu. Placeholdery pochodzą z config.js (LEGAL_PLACEHOLDERS).
 */
import { APP_NAME, APP_NAME_TM, LEGAL_PLACEHOLDERS as P } from "./config.js";

const N = APP_NAME;

export const T = {
  T1: `${N} to materiał edukacyjny do ćwiczenia decyzji na fikcyjnych scenariuszach. To nie jest wyrób medyczny. Aplikacja nie służy do diagnozowania, leczenia ani podejmowania decyzji przy realnym pacjencie i nie zastępuje procedur Twojego podmiotu, szkoleń ani wiedzy zawodowej. Nie używaj jej podczas udzielania świadczeń.`,
  // T3: linki renderowane osobno
  T3_pre: "Oświadczam, że zapoznałem/am się z ",
  T3_mid: " i ",
  T3_post: " i akceptuję ich treść.",
  T4: `Rozumiem, że ${N} jest wyłącznie materiałem edukacyjnym, nie jest wyrobem medycznym i nie wolno z niego korzystać przy realnym pacjencie ani podczas udzielania świadczeń.`,
  T5: "Oświadczam, że mam ukończone 18 lat i korzystam z aplikacji w celu szkolenia zawodowego lub nauki zawodu.",
  T6: `Wyrażam zgodę na otrzymywanie informacji handlowych o ${N} w powiadomieniach aplikacji. Zgodę mogę w każdej chwili wycofać w Ustawieniach.`,
  T8: "Wyrażam zgodę na rozpoczęcie świadczenia (dostęp do treści cyfrowych) przed upływem 14-dniowego terminu na odstąpienie od umowy i przyjmuję do wiadomości, że z chwilą rozpoczęcia świadczenia tracę prawo odstąpienia od umowy.",
  T8a: "Zamówienie z obowiązkiem zapłaty",
  T9: "To trening na fikcyjnym scenariuszu. To nie jest protokół postępowania i nie służy do użycia przy pacjencie.",
  T9short: "To był trening, nie protokół.",
  T10: "Wynik dotyczy tylko tego ćwiczenia. To nie jest ocena kompetencji zawodowych, certyfikat ani potwierdzenie punktów edukacyjnych.",
  T11: `Nagrania i materiały pochodzą w części z publicznie udostępnionych zbiorów i licencji otwartych. Ich autorzy nie są związani z ${N} i nie popierają aplikacji. Opisy kliniczne, scenariusze, opracowania i symulacje są autorstwa ${N}, o ile przy pozycji nie wskazano inaczej.`,
  T12: "Dźwięk: [źródło], [licencja], zmodyfikowany. Szczegóły: Źródła i licencje.",
  T12sim: `Symulacja ściszenia — opracowanie ${N}, nie oryginalne warunki osłuchiwania.`,
  T13: "Nie wpisuj danych pacjentów ani innych osób, miejsc ani dat rzeczywistych zdarzeń, ani własnych danych zdrowotnych.",
  T14: "Usunięcie konta jest nieodwracalne. Skasujemy dane konta i powiązane postępy przechowywane na naszych serwerach. Dokumenty rozliczeniowe, które musimy zachować na podstawie przepisów, zostaną zatrzymane przez wymagany okres.",
  T15: `${APP_NAME_TM} — materiał edukacyjny, nie wyrób medyczny.`,
  T16: `Treści treningowe są własnym opracowaniem ${N}, przygotowanym na podstawie publicznie dostępnych wytycznych ERC 2025 oraz wykazu leków z Dz.U. 2025 poz. 576. European Resuscitation Council ani Polska Rada Resuscytacji nie są powiązane z tą aplikacją, nie certyfikują jej, nie sponsorują i nie ponoszą odpowiedzialności za jej treść.`,
  T17: (date, version) => `Wytyczne: ERC 2025 · Wykaz leków: Dz.U. 2025 poz. 576 · Aktualizacja treści: ${date} · Wersja scenariusza: ${version}`,
  ERC_LABEL: "Oparte na wytycznych ERC 2025; ERC i PRC nie zatwierdziły tego materiału",
  T18: "Cena teraz: [x] zł (z VAT). Najniższa cena z 30 dni przed obniżką: [y] zł. Promocja do [data].",
  // Monitor wirtualny (karta 09 i kolejne): teksty uzgodnione z Prawnikiem. Pełna klauzula pod rozwiniętym monitorem i w „Źródła i licencje”.
  MON_SIM: "SYMULACJA – wartości fikcyjne",
  MON_CLAUSE: "Monitor wirtualny to uproszczony model edukacyjny. Nie odwzorowuje żadnego konkretnego urządzenia i nie jest powiązany z żadnym producentem sprzętu medycznego.",
  MON_SHORT: "Uproszczony model edukacyjny. Nie odwzorowuje żadnego urządzenia.",
  MON_SHORT_ALT: "Model edukacyjny, nie odwzorowuje urządzeń.",
  NOT_FOR_PATIENT: "Materiał edukacyjny, nie do użytku przy pacjencie.",
};

/** Zgoda na statystyki użycia (T7) — tekst ostateczny do prototypu od Prawnika. */
export const STATS_CONSENT = {
  title: `Pomóż nam ulepszać ${N}`,
  body: `Za Twoją zgodą aplikacja zapisze na tym urządzeniu losowy identyfikator instalacji i będzie wysyłać nam liczbę uruchomień powiązaną z tym identyfikatorem. Nie zbieramy imienia, e-maila, lokalizacji ani Twoich odpowiedzi w scenariuszach. Dane są przechowywane na serwerach Supabase w regionie UE (Frankfurt) i służą tylko do sprawdzania, jak często używana jest aplikacja. Zgoda jest dobrowolna: bez niej aplikacja działa tak samo. Możesz ją wycofać w każdej chwili w Ustawieniach.`,
  detailsPre: "Szczegóły znajdziesz w ",
  detailsLink: "Polityce prywatności",
  detailsPost: ".",
  yes: "Zgadzam się",
  no: "Nie, dziękuję",
  settingsLabel: "Statystyki użycia",
  settingsDesc: "Losowy identyfikator instalacji i liczba uruchomień. Bez imienia i e-maila.",
  withdrawnBase: "Zgoda wycofana. Aplikacja przestała liczyć i wysyłać statystyki, a identyfikator został usunięty z tego urządzenia. Wycofanie zgody nie wpływa na zgodność z prawem danych zebranych wcześniej.",
  withdrawnAskEmail: `Jeśli chcesz usunąć także dane zapisane na serwerze, napisz do nas: ${P.email}.`,
  withdrawnDeleted: "Dane statystyczne zostały usunięte",
};

/** Formularz zgłoszeń — teksty od Prawnika. */
export const FEEDBACK_TEXTS = {
  contactNote: `Podaj e-mail lub telefon tylko wtedy, gdy chcesz, żebyśmy odpowiedzieli na zgłoszenie. Użyjemy go wyłącznie do kontaktu w tej sprawie, na podstawie Twojej zgody wyrażonej przez podanie danych (art. 6 ust. 1 lit. a RODO). Dane są przechowywane w Supabase (UE, Frankfurt) i usuwamy je najpóźniej 12 miesięcy po zamknięciu zgłoszenia. Możesz w każdej chwili cofnąć zgodę i zażądać usunięcia danych: ${P.email}. Administrator: ${P.admin}.`,
  contactMore: "Więcej w ",
  contactMoreLink: "Polityce prywatności",
};

/** Typy zgłoszeń — wartości zapisywane w kolumnie feedback.type. */
export const FEEDBACK_TYPES = [
  { id: "pomysl", label: "Pomysł" },
  { id: "sugestia", label: "Sugestia" },
  { id: "blad-tresc", label: "Błąd w treści" },
  { id: "blad-aplikacja", label: "Błąd w działaniu" },
  { id: "watpliwosc", label: "Wątpliwość (treść)" },
];

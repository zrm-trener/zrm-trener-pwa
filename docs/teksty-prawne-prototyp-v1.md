# Teksty prawne do prototypu (od Prawnika, 2026-12-05)

UWAGA: losowe ID instalacji to dana pseudonimowa (RODO art. 4 pkt 1, motyw 30), NIE anonimowa. W UI i kodzie nigdy nie pisz "anonimowa"; pisz "bez imienia i e-maila". Bez zgody nie generuj nawet ID (PKE art. 399).

## Onboarding T7
Osobny ekran albo sekcja, nic nie jest wstępnie zaznaczone, oba przyciski równie widoczne.
Tytuł: Pomóż nam ulepszać ZRM Trener
Treść: Za Twoją zgodą aplikacja zapisze na tym urządzeniu losowy identyfikator instalacji i będzie wysyłać nam liczbę uruchomień powiązaną z tym identyfikatorem. Nie zbieramy imienia, e-maila, lokalizacji ani Twoich odpowiedzi w scenariuszach. Dane są przechowywane na serwerach Supabase w regionie UE (Frankfurt) i służą tylko do sprawdzania, jak często używana jest aplikacja. Zgoda jest dobrowolna: bez niej aplikacja działa tak samo. Możesz ją wycofać w każdej chwili w Ustawieniach. Szczegóły znajdziesz w Polityce prywatności [link].
Przyciski: „Zgadzam się” / „Nie, dziękuję”

## Ustawienia, przełącznik „Statystyki użycia”
Opis: Losowy identyfikator instalacji i liczba uruchomień. Bez imienia i e-maila.
Po wyłączeniu: Zgoda wycofana. Aplikacja przestała liczyć i wysyłać statystyki, a identyfikator został usunięty z tego urządzenia. Wycofanie zgody nie wpływa na zgodność z prawem danych zebranych wcześniej. Jeśli chcesz usunąć także dane zapisane na serwerze, napisz do nas: [e-mail].
Technicznie: skasuj ID lokalnie, zatrzymaj wysyłkę. Jeśli się da, wyślij żądanie usunięcia rekordów tego ID na serwerze; wtedy ostatnie zdanie zastąp: „Dane statystyczne zostały usunięte”.

## Formularz zgłoszeń
Nad polem opisu: Nie wpisuj danych pacjentów ani innych osób
Pod polem „Kontakt (opcjonalnie)”: Podaj e-mail lub telefon tylko wtedy, gdy chcesz, żebyśmy odpowiedzieli na zgłoszenie. Użyjemy go wyłącznie do kontaktu w tej sprawie, na podstawie Twojej zgody wyrażonej przez podanie danych (art. 6 ust. 1 lit. a RODO). Dane są przechowywane w Supabase (UE, Frankfurt) i usuwamy je najpóźniej 12 miesięcy po zamknięciu zgłoszenia. Możesz w każdej chwili cofnąć zgodę i zażądać usunięcia danych: [e-mail]. Administrator: [dane administratora]. Więcej w Polityce prywatności [link].

Placeholdery [e-mail], [dane administratora], [link] uzupełni Halinka. 12 miesięcy do potwierdzenia przez Michała. Teksty do prototypu; weryfikacja prawnika przed publicznym startem.

---

## Uzupełnienia potwierdzone przez Prawnika 2026-12-05

*(potwierdzone przez Prawnika 2026-12-05)*

### Formularz zgłoszeń: jedno ostrzeżenie nad polem opisu (T13, B17)
Jeden żółty box, bez drugiego akapitu i bez załączników ze zdjęciami. Tekst dosłownie:

> Nie wpisuj danych pacjentów ani innych osób, miejsc ani dat rzeczywistych zdarzeń, ani własnych danych zdrowotnych.

### Onboarding i Prywatność: zgoda na informacje handlowe (T6, N5)
Pusty (niezaznaczony), nieobowiązkowy checkbox. Tekst dosłownie:

> Wyrażam zgodę na otrzymywanie informacji handlowych o ZRM Trener w powiadomieniach aplikacji. Zgodę mogę w każdej chwili wycofać w Ustawieniach.

W Prywatności: etykieta „Informacje handlowe”, opis „powiadomienia”. Nigdzie nie wspominamy o e-mailu. Systemowe pozwolenie na powiadomienia to osobna sprawa i nie zastępuje tej zgody. Zgoda zapisywana lokalnie, z datą, z możliwością wycofania (`consents.t6`, `consents.t6At`; wersja tekstu zgód: `2026-12-05-v2`).

### Reguła zaliczenia scenariusza (N8/N9, 2026-12-05)
To nie jest tekst prawny, ale dopisek przy werdykcie musi brzmieć dokładnie: „Próg dydaktyczny, nie wymóg żadnego towarzystwa naukowego.” (jedno miejsce: `PASS_RULE.note` w `js/config.js`).

### Retencja zgłoszeń (N4)
Zdanie „usuwamy je najpóźniej 12 miesięcy po zamknięciu zgłoszenia” zostaje bez zmian do decyzji Michała. `pg_cron` pozostaje wyłączony.


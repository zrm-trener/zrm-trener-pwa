# Nauka — pytania wykluczone z tymczasowego dolosowania do Szybkiego quizu dnia — v1

**Data:** 01.01.2027 (Europe/Warsaw)  
**Źródło kanoniczne:** `pwa-build-testowy-97/content/nauka-urazy-v3.json`, MD5 `757fbaa26474d727edf675f7868b6efc`. Ten plik wczytuje `js/screens/tabs.js`.  
**Porównanie:** `pwa-build-testowy-97/content/quiz-przypomnienia.json`, qp-01…qp-60, MD5 `1d5252cdac1446fd9cecd388562be7d6`, oraz lista w `/workspace/dh68/uzupelnienie.md`.

## Podsumowanie

| Miara | Liczba |
|---|---:|
| Unikalne MCQ w PWA | 220 |
| Wykluczone z daily | **68 (30,91%)** |
| Pozostałe do dolosowania | **152 (69,09%)** |

Wcześniejsza liczba 258 zawyżała pulę: w 43 lekcjach `paths` pole `quiz` jest identyczną kopią `quizzes[0]`. Jest 215 pytań w `paths` i 5 w `highlight` (erc2025), gdzie lekcja ma tylko `quiz`. Indeksy `quizIndex` są liczone od 0; np. `als-l2-p1` z uzupełnienia to `als` / `l2` / `0`. Litery w kolumnie „Poprawna” to klucze zapisane w danych; aplikacja losuje kolejność wyświetlania opcji.

| Powód główny | Liczba | Odsetek wszystkich MCQ |
|---|---:|---:|
| `duplicate-daily` | 66 | 30,00% |
| `spoiler` | 2 | 0,91% |
| `lesson-context` | 0 | 0,00% |
| `needs-material` | 0 | 0,00% |

Każde pytanie występuje na liście raz. Cztery duplikaty dodatkowo zdradzają odpowiedź kolejnego pytania; mają oba powody w polu `reasons` pliku JSON. Po usunięciu tych wcześniejszych pytań późniejsze mogą zostać w daily.

| Ścieżka | Unikalne MCQ | Wykluczone | Pozostałe |
|---|---:|---:|---:|
| als | 60 | 26 | 34 |
| bls | 30 | 5 | 25 |
| urazy | 50 | 6 | 44 |
| torba | 45 | 18 | 27 |
| pulapki | 30 | 8 | 22 |
| erc2025 | 5 | 5 | 0 |

## Kryteria

- **Duplikaty:** wykluczono wszystkie 60 pytań Nauki wskazanych w uzupełnieniu oraz 6 dodatkowych, w których poprawna odpowiedź w dużej części powtarza pytanie z daily. Identycznych dosłownie treści pytań nie ma: 0. Zachowano pytania, które dotyczą tego samego leku lub stanu, ale sprawdzają inną wiedzę, np. glukagon u dziecka (`torba/l8/1`) wobec dorosłego (qp-45).
- **Spojlery:** sprawdzono pytania, odpowiedzi i omówienia w obrębie każdej lekcji. Wykluczono wcześniejsze pytanie, które zdradza późniejsze. Wspólny temat lub sama obecność tego samego słowa wśród dystraktorów nie wystarczała do wykluczenia.
- **Kontekst i materiał:** wszystkie pytania mają opis sytuacji lub samodzielne polecenie. Nie znaleziono pytania, którego rozwiązanie wymagałoby tabeli, ryciny, nagrania albo akapitu z lekcji. Fraza „Które z poniższych…” odnosi się do opcji odpowiedzi wyświetlanych razem z pytaniem.
- **Pytania domykające lekcję:** brak pytań o przebieg lub ukończenie lekcji.
- Nie wykluczano pytań z powodu trudności.

## Tabela wykluczeń

| pathId | lessonId | quizIndex (od 0) | Powód | Początek pytania | Poprawna | Uzasadnienie |
|---|---|---:|---|---|---|---|
| `als` | `l1` | 0 | `duplicate-daily` | Zespół ZRM zastaje nieprzytomnego 62-letniego mężczyznę leżącego na podłodze. Wykonuje on pojedyncze, głośne, rzadkie westchnięcia co kil… | B | Duplikat qp-11 |
| `als` | `l1` | 1 | `duplicate-daily` | Jakie są zalecane parametry wysokiej jakości uciśnięć klatki piersiowej u dorosłego pacjenta w NZK? | B | Duplikat qp-12 |
| `als` | `l2` | 0 | `duplicate-daily` | W którym momencie algorytmu ALS dla VF/pVT należy podać pierwszą dawkę adrenaliny (1 mg) oraz pierwszą dawkę amiodaronu (300 mg)? | C | Duplikat qp-01 Zdradza `als/l2/3`: Odpowiedź i omówienie podają, że po wyładowaniu należy natychmiast wznowić uciśnięcia. |
| `als` | `l2` | 1 | `duplicate-daily` | Jakie jest dawkowanie lidokainy jako alternatywy dla amiodaronu w opornym VF/pVT u dorosłego? | A | Duplikat qp-04 |
| `als` | `l2` | 2 | `duplicate-daily` | U 58-letniego pacjenta z VF utrzymuje się migotanie komór po 3 kolejnych wyładowaniach mimo prawidłowo przyklejonych elektrod AL. Która s… | B | Duplikat qp-05 |
| `als` | `l2` | 4 | `duplicate-daily` | Które zdanie dotyczące bezpieczeństwa tlenowego podczas defibrylacji w karetce jest prawidłowe? | B | Duplikat qp-08 |
| `als` | `l3` | 0 | `duplicate-daily` | Kiedy należy podać pierwszą dawkę adrenaliny (1 mg i.v./i.o.) w przypadku rozpoznania PEA lub asystolii u dorosłego? | B | Duplikat qp-02 |
| `als` | `l3` | 3 | `duplicate-daily` | Jaki warunek prawny musi spełnić ratownik medyczny w Polsce, aby samodzielnie wykonać badanie USG wg protokołów ratunkowych podczas RKO? | B | Duplikat qp-34 |
| `als` | `l4` | 0 | `duplicate-daily` | Którą interwencję w ramach 4T ratownik medyczny w ZRM „P” może wykonać samodzielnie na podstawie Załącznika nr 1 Rozp. MCR (t.j. Dz.U. 20… | B | Duplikat qp-51 |
| `als` | `l5` | 0 | `duplicate-daily` | Kiedy ratownik medyczny w Polsce może samodzielnie wykonać intubację dotchawiczą (bez zlecenia lekarza) zgodnie z Rozp. MCR (t.j. Dz.U. 2… | B | Duplikat qp-32 |
| `als` | `l5` | 3 | `duplicate-daily` | Jaki jest złoty standard potwierdzenia prawidłowego położenia rurki dotchawiczej i wykluczenia intubacji przełyku podczas RKO? | C | Duplikat qp-07 |
| `als` | `l5` | 4 | `duplicate-daily` | W sytuacji „nie mogę zaintubować, nie mogę wentylować” (niedrożność krtani) w ZRM „P” — jaki jest status prawny konikopunkcji dla ratowni… | B | Duplikat qp-33 |
| `als` | `l6` | 0 | `duplicate-daily` | Jaka jest zalecana strategia wyboru pierwszego dostępu naczyniowego u dorosłego pacjenta w NZK? | B | Duplikat qp-06 |
| `als` | `l6` | 1 | `duplicate-daily` | Jaki warunek techniczny stawia Rozp. MCR (t.j. Dz.U. 2025 poz. 576, Zał. nr 1 pkt 17) dla samodzielnego wykonania dostępu doszpikowego pr… | A | Duplikat qp-53 |
| `als` | `l6` | 4 | `duplicate-daily` | Który lek z wykazu ratownika medycznego jest lekiem z wyboru w częstoskurczu komorowym typu torsades de pointes? | A | Duplikat qp-47 |
| `als` | `l7` | 0 | `duplicate-daily` | Jakie jest zalecane dawkowanie atropiny u dorosłego z bradykardią i objawami niestabilności hemodynamicznej? | A | Duplikat qp-09 |
| `als` | `l8` | 0 | `duplicate-daily` | Do 64-letniego pacjenta wezwano ZRM z powodu nagłego kołatania serca. RR 78/45 mmHg, skóra zimna i spocona, ból w klatce piersiowej, na m… | B | Duplikat qp-49 |
| `als` | `l8` | 2 | `duplicate-daily` | Jak prawidłowo podaje się adenozynę (6 mg) u stabilnego dorosłego z regularnym częstoskurczem z wąskimi QRS po nieskutecznych manewrach w… | C | Duplikat qp-22 |
| `als` | `l9` | 4 | `duplicate-daily` | O czym należy pamiętać przy podawaniu noradrenaliny przez żyłę obwodową u niestabilnego pacjenta po ROSC zgodnie z ChPL? | B | Duplikat qp-24 |
| `als` | `l10` | 0 | `duplicate-daily` | Jakie są zasady defibrylacji w NZK z VF u pacjenta w głębokiej hipotermii (temperatura głęboka 27°C)? | B | Duplikat qp-56 |
| `als` | `l10` | 1 | `duplicate-daily` | Jak zmienia się dawkowanie adrenaliny w NZK u pacjenta z hipotermią o temperaturze głębokiej 32°C (przedział 30–35°C)? | B | Duplikat qp-57 |
| `als` | `l10` | 2 | `duplicate-daily` | Zespół ZRM podejmuje nieprzytomnego, nieoddychającego mężczyznę wyciągniętego z jeziora po podtopieniu. Od czego należy rozpocząć resuscy… | A | Duplikat qp-19 |
| `als` | `l10` | 3 | `duplicate-daily` | Jaka jest dawka i droga podania pierwszego rzutu adrenaliny u dorosłego pacjenta z podejrzeniem anafilaksji (obrzęk warg, świsty, RR 80/5… | A | Duplikat qp-41 |
| `als` | `l10` | 4 | `duplicate-daily` | U przytomnego pacjenta dializowanego z silnym osłabieniem i wysokimi spiczastymi załamkami T oraz poszerzeniem QRS w EKG — który lek z wy… | A | Duplikat qp-48 (dodany w tym przeglądzie) |
| `als` | `l11` | 0 | `duplicate-daily` | W urazowym zatrzymaniu krążenia (TCA) po wypadku komunikacyjnym z masywnym krwotokiem z uda i podejrzeniem odmy prężnej — co ma absolutne… | B | Duplikat qp-60 |
| `als` | `l11` | 2 | `duplicate-daily` | Dlaczego u pacjenta z podejrzeniem zatrucia mieszanego (benzodiazepiny + trójpierścieniowy lek przeciwdepresyjny) NIE należy podawać flum… | B | Duplikat qp-30 (dodany w tym przeglądzie) |
| `bls` | `l1` | 0 | `duplicate-daily` | Podczas zabezpieczania zdarzenia w miejscu publicznym widzisz leżącego 58-letniego mężczyznę. Miejsce jest bezpieczne, mężczyzna nie reag… | B | Duplikat qp-11 |
| `bls` | `l2` | 1 | `duplicate-daily` | Który zestaw parametrów prawidłowo opisuje wysokiej jakości ręczne uciśnięcia klatki piersiowej u dorosłego w NZK? | B | Duplikat qp-12 |
| `bls` | `l3` | 4 | `duplicate-daily` | Podczas resuscytacji pacjent miał założoną maskę tlenową z wolnym przepływem tlenu 15 l/min. AED właśnie zalecił wyładowanie. Jak zachowa… | B | Duplikat qp-08 |
| `bls` | `l4` | 1 | `duplicate-daily` | 8-miesięczne niemowlę podczas zabawy nagle przestało wydawać dźwięki, ma siniejące wargi, nie płacze i nie kaszle, ale jest jeszcze przyt… | B | Duplikat qp-18 |
| `bls` | `l6` | 1 | `duplicate-daily` | Którą technikę uciskania klatki piersiowej u niemowlęcia (<1. roku życia) jednoznacznie zaleca opracowanie oparte na wytycznych ERC 2025… | A | Duplikat qp-13 |
| `urazy` | `l1` | 3 | `duplicate-daily` | Które stwierdzenie dotyczące podania kwasu traneksamowego przez ratownika medycznego w ciężkim krwotoku urazowym jest PRAWDZIWE? | B | Duplikat qp-26, qp-52 |
| `urazy` | `l1` | 4 | `duplicate-daily` | Podczas oceny miejsca zdarzenia po ciężkim urazie u 28-letniego motocyklisty stwierdzasz zatrzymanie krążenia (TCA). Co odróżnia postępow… | B | Duplikat qp-60 |
| `urazy` | `l3` | 2 | `spoiler` | Dlaczego w niekontrolowanym krwotoku wewnętrznym unikamy przetaczania dużych objętości (np. 2–3 litrów) zimnych krystaloidów na miejscu z… | B | Zdradza `urazy/l3/3`: Odpowiedź wskazuje hipotermię i koagulopatię jako elementy triady śmierci; tylko jedna opcja kolejnego pytania zawiera oba te elementy. |
| `urazy` | `l4` | 2 | `spoiler` | U 68-letniego mężczyzny przyjmującego doustny antykoagulant doszło do upadku na chodniku i uderzenia w potylicę. Przy przyjeździe ZRM ma… | B | Zdradza `urazy/l4/3`: Omówienie wyjaśnia, że 5% glukoza staje się hipotoniczna i może nasilać obrzęk mózgu, co wskazuje odpowiedź kolejnego pytania. |
| `urazy` | `l9` | 2 | `duplicate-daily` | Jaką zasadę podawania metamizolu sodowego drogą dożylną u dorosłego pacjenta określa ChPL? | B | Duplikat qp-23 |
| `urazy` | `l9` | 3 | `duplicate-daily` | Po podaniu opioidu u 78-letniego pacjenta po złamaniu szyjki kości udowej częstość oddechów spadła do 5/min, a SpO2 do 85%. Jaka jest pra… | A | Duplikat qp-50 (dodany w tym przeglądzie) |
| `torba` | `l1` | 0 | `duplicate-daily` | U dorosłego pacjenta w NZK z rytmem asystolii zespół uzyskał dostęp dożylny. Kiedy należy podać pierwszą dawkę adrenaliny? | A | Duplikat qp-02 |
| `torba` | `l1` | 1 | `duplicate-daily` | Jaki rozpuszczalnik należy wybrać do rozcieńczenia amiodaronu podawanego dożylnie? | B | Duplikat qp-21 |
| `torba` | `l1` | 2 | `duplicate-daily` | Dorosły pacjent w NZK ma oporne VF po 3. i 5. wyładowaniu, a amiodaron jest niedostępny. Jakie dawki lidokainy przewidują opracowania na… | B | Duplikat qp-04 |
| `torba` | `l1` | 3 | `duplicate-daily` | Które zdanie najlepiej opisuje bezpieczne podawanie noradrenaliny w groźnym niedociśnieniu tętniczym w ZRM? | C | Duplikat qp-24 |
| `torba` | `l2` | 0 | `duplicate-daily` | Jak należy podać adenozynę pacjentowi z napadowym częstoskurczem nadkomorowym (SVT) po nieskutecznych manewrach wagalnych? | B | Duplikat qp-22 |
| `torba` | `l2` | 1 | `duplicate-daily` | U dorosłego z objawową bradykardią zatokową i objawami niepokojącymi przygotowujesz atropinę. Jaka jest zalecana dawka pojedyncza i maksy… | A | Duplikat qp-09 |
| `torba` | `l3` | 0 | `duplicate-daily` | Który z poniższych leków przeciwpłytkowych ratownik medyczny może podać samodzielnie przy podejrzeniu zawału serca, bez uprzedniej teletr… | C | Duplikat qp-43 |
| `torba` | `l5` | 1 | `duplicate-daily` | U dorosłego pacjenta z zachowanym oddechem własnym podajesz dożylnie fentanyl w silnym bólu pourazowym. Jaki jest zakres dawki początkowe… | A | Duplikat qp-28 |
| `torba` | `l5` | 2 | `duplicate-daily` | Jakie są kluczowe zasady bezpiecznego dożylnego podania metamizolu sodowego w ZRM? | B | Duplikat qp-23 |
| `torba` | `l5` | 3 | `duplicate-daily` | Przygotowujesz dożylny wlew paracetamolu u dorosłego o masie ciała 75 kg. Jaka jest dawka pojedyncza, czas wlewu i główna pułapka przy dz… | A | Duplikat qp-25 (dodany w tym przeglądzie) |
| `torba` | `l6` | 2 | `duplicate-daily` | Pacjent w wieku 72 lat wymaga płytkiej sedacji midazolamem do bolesnego zabiegu w ZRM. Jak wg ChPL zmienia się dawkowanie u osób ≥60 lat… | A | Duplikat qp-29 |
| `torba` | `l6` | 4 | `duplicate-daily` | Które z poniższych stwierdzeń prawidłowo opisuje stosowanie 15% mannitolu w obniżaniu ciśnienia śródczaszkowego? | A | Duplikat qp-54 (dodany w tym przeglądzie) |
| `torba` | `l7` | 0 | `duplicate-daily` | Dorosły pacjent po użądleniu owada ma duszność ze świstem, obrzęk warg i ciśnienie 75/45 mmHg. Jaki lek i jaką drogą podajesz jako PIERWS… | C | Duplikat qp-41 Zdradza `torba/l7/4`: Omówienie podaje, że klemastyna i glikokortykosteroidy są tylko leczeniem wspomagającym i nie mogą opóźniać adrenaliny. |
| `torba` | `l8` | 0 | `duplicate-daily` | Dorosły pacjent z cukrzycą jest nieprzytomny, glikemia wynosi 34 mg/dl, a zespół uzyskał dostęp dożylny. Jak bezpiecznie podać stężony ro… | A | Duplikat qp-46 |
| `torba` | `l8` | 2 | `duplicate-daily` | Jaka jest objętość pojedynczego bolusa zbilansowanego krystaloidu (np. PWE lub roztworu Ringera) we wstrząsie u dziecka wg opracowań na b… | A | Duplikat qp-20 |
| `torba` | `l8` | 4 | `duplicate-daily` | Dlaczego 5% roztwór glukozy do wlewu dożylnego nie jest płynem z wyboru do resuscytacji płynowej we wstrząsie hipowolemicznym? | A | Duplikat qp-58 |
| `torba` | `l9` | 0 | `duplicate-daily` | Podajesz kwas traneksamowy (1 g) dorosłemu pacjentowi z masywnym krwotokiem. Jaka droga podania i jakie tempo są prawidłowe wg ChPL? | A | Duplikat qp-26, qp-52 |
| `torba` | `l9` | 1 | `duplicate-daily` | Pacjent z podejrzeniem przedawkowania opioidów ma częstość oddechów 4/min i wąskie źrenice. Jaki jest cel miareczkowania naloksonu i co o… | A | Duplikat qp-50 |
| `pulapki` | `l1` | 0 | `duplicate-daily` | Który zestaw leków z Załącznika nr 1 pkt 31 Rozp. MCR (t.j. Dz.U. 2025 poz. 576) wymaga w ZRM uprzedniej teletransmisji EKG i konsultacji… | B | Duplikat qp-31 |
| `pulapki` | `l1` | 1 | `duplicate-daily` | Zespół ZRM „P” zabezpiecza drogi oddechowe u pacjenta z ciężkim urazem twarzoczaszki i zachowanym krążeniem. Która czynność mieści się w… | C | Duplikat qp-33 |
| `pulapki` | `l1` | 3 | `duplicate-daily` | Który warunek musi spełnić ratownik medyczny, aby samodzielnie wykonać badanie USG według protokołów ratunkowych w ZRM „P”? | C | Duplikat qp-34 |
| `pulapki` | `l2` | 0 | `duplicate-daily` | Podczas zajęć WF 12-letni uczeń doznał urazu głowy z krótkotrwałą utratą przytomności. Na miejscu jest nauczyciel, a telefon matki nie od… | C | Duplikat qp-36 |
| `pulapki` | `l2` | 2 | `duplicate-daily` | 17-letnia pacjentka po omdleniu bez zagrożenia życia zgadza się na przewóz do szpitala, natomiast jej obecna na miejscu matka stanowczo s… | C | Duplikat qp-37 (dodany w tym przeglądzie) |
| `pulapki` | `l3` | 0 | `duplicate-daily` | Policjanci wzywają ZRM „P” do komisariatu wyłącznie po to, aby ratownik wystawił zaświadczenie o braku przeciwwskazań do umieszczenia zat… | C | Duplikat qp-38 |
| `pulapki` | `l4` | 1 | `duplicate-daily` | Świadomy, pełnoletni pacjent po wysłuchaniu pełnej informacji o ryzyku zgonu podtrzymuje ustną odmowę transportu, ale mówi: „Nic wam nie… | B | Duplikat qp-39 Zdradza `pulapki/l4/2`: Odpowiedź i omówienie podają zapis czasu odmowy w KMCR co do sekundy. |
| `pulapki` | `l6` | 1 | `duplicate-daily` | ZRM „P” przyjeżdża do mieszkania i zastaje pacjenta z utrwalonymi plamami opadowymi oraz pełnym stężeniem pośmiertnym (zgon nastąpił wiel… | A | Duplikat qp-40 Zdradza `pulapki/l6/4`: Omówienie podaje, że akcja medyczna rozpoczyna się w chwili przyjęcia zgłoszenia przez dyspozytora. |
| `erc2025` | `l1` | 0 | `duplicate-daily` | Po trzech kolejnych wstrząsach u dorosłego nadal utrzymuje się VF, a elektrody w ułożeniu przednio-bocznym leżą prawidłowo. Co według ERC… | A | Duplikat qp-05 |
| `erc2025` | `l2` | 0 | `duplicate-daily` | Który sposób potwierdzenia, że rurka intubacyjna nie leży w przełyku, jest według ERC 2025 wymagany? | B | Duplikat qp-07 |
| `erc2025` | `l3` | 0 | `duplicate-daily` | Dorosły w zatrzymaniu krążenia. Dwie próby uzyskania dostępu dożylnego nie powiodły się. Co według ERC 2025 jest rozsądne? | C | Duplikat qp-06 |
| `erc2025` | `l4` | 0 | `duplicate-daily` | Dorosły z podejrzeniem anafilaksji ma obrzęk języka, świst wdechowy i spadek ciśnienia. Jakie jest pierwsze leczenie farmakologiczne wedł… | D | Duplikat qp-41 |
| `erc2025` | `l5` | 0 | `duplicate-daily` | Jakie ułożenie elektrod do defibrylacji jest według ERC 2025 zalecane u dziecka o masie poniżej 25 kg? | A | Duplikat qp-14 |

## Rekomendacja dla Defibrylatora

1. Użyj listy wykluczeń z `nauka-wykluczenia-daily-v1.json` i klucza **`pathId + lessonId + quizIndex`**. Sam `lessonId` nie wystarcza, bo `l1`, `l2` itd. powtarzają się w każdej ścieżce. Docelowo można dodać do pytań flagę `excludeFromDaily: true`, również bez zmiany quizów w lekcjach.
2. Buduj pulę z `content/nauka-urazy-v3.json` zgodnie z `lessonQuestions()` w `tabs.js`: używaj `quizzes`, a z `quiz` korzystaj tylko wtedy, gdy `quizzes` nie istnieje lub jest puste. Nie dodawaj obu pól, bo ponownie zdublujesz 43 pytania. Dla wyróżnionej ścieżki użyj `pathId = "erc2025"` i `quizIndex = 0`.
3. Filtruj przed scaleniem pul oraz przed wyborem pytań, także z kolejki powtórek, filtrów działów i ścieżek awaryjnych. Nadaj dolosowanym pytaniom unikalne ID, np. `nauka-<pathId>-<lessonId>-<quizIndex>`.
4. Przekonwertuj format Nauki na format daily: opcje jako teksty, `correctIndex` wyznaczony przez zgodność klucza opcji z `correct`, oraz przypisane `area`. Zachowaj wyjaśnienie, źródło i baner „Treść do weryfikacji”. Pięć pytań ERC 2025 ma formułę ERC/PRC tylko na poziomie ścieżki, więc przenieś ją do dolosowanych pytań.
5. Dodatkowe grupy z pola `avoidTogetherInSameSession` rozdzielaj w obrębie jednej sesji. Są to duplikaty między ścieżkami Nauki albo pytania, które tylko częściowo podpowiadają odpowiedzi z daily. Pozostają w puli. W jednej sesji wybierz najwyżej jedno pytanie z danej grupy.
6. Po dodaniu nowych pytań do daily ponownie sprawdź duplikaty względem rozszerzonego banku. Po zmianie kolejności pytań w lekcji wygeneruj listę na nowo lub porównaj MD5 źródła. Historia `answeredIds` jest przycinana do 200 wpisów — zwiększ ten limit, aby dolosowanie rzeczywiście ograniczyło powtórki.
7. Wdróż i sprawdź zmianę najpierw w buildzie testowym.

## Pozostałe uwagi

| Grupa — najwyżej jedno pytanie w sesji | Powód |
|---|---|
| `als/l9/0`, `torba/l4/0` | To samo pytanie o docelowe SpO₂ 94–98% po ROSC. |
| `als/l6/2`, `torba/l1/4` | Te same wskazania do wodorowęglanu sodu w NZK. |
| `als/l12/1`, `pulapki/l6/0` | Stwierdzenie zgonu i karta zgonu przy zgonie w trakcie akcji medycznej. |
| `qp-48`, `torba/l4/1` | Salbutamol 10–20 mg w ciężkiej hiperkaliemii. |
| `qp-48`, `urazy/l8/3` | Salbutamol 10–20 mg w ciężkiej hiperkaliemii. |
| `qp-47`, `torba/l2/3` | Siarczan magnezu 2 g w torsade de pointes. |
| `qp-39`, `pulapki/l4/2` | Zapis czasu odmowy co do sekundy. |
| `qp-35`, `pulapki/l5/0`, `pulapki/l5/1`, `pulapki/l5/2` | Zasady przymusu bezpośredniego; qp-35 obejmuje kilka elementów. |

Oznaczenia pytań Nauki mają postać `pathId/lessonId/quizIndex`.

Trzy pozostawione pytania można opcjonalnie doprecyzować, ale da się je rozwiązać bez lekcji:
- `bls/l1/4` pyta o „schemat 3 kroków” nazwany w lekcji; scenariusz i odpowiedzi są jednak samodzielne.
- `urazy/l10/1` zaczyna się od „W tym samym zdarzeniu masowym”; wszystkie dane potrzebne do segregacji START są w pytaniu.
- `urazy/l10/4` odsyła do „tego rozporządzenia”; z treści wynika, że chodzi o kwalifikację do Centrum Urazowego.

Poza zakresem pozostaje osobna ścieżka Osłuchiwania: 40 pytań w `content/osluchiwanie/nauka-osluchiwanie-v1.json`. Nie dodawaj jej automatycznie bez osobnego sprawdzenia, ponieważ część pytań wymaga dźwięku. W tej analizie nie zmieniono plików aplikacji.

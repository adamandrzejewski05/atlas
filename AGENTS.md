# Atlas: instrukcja dla AI (Claude, ChatGPT i inne)

Właściciel nie programuje. Pisz do niego po polsku, prosto, bez żargonu. Nie proś go o uruchamianie komend.

## Zasady, których nie wolno złamać
1. **Repozytorium jest publiczne.** Nie dodawaj do niego kopii planu (`Atlas-RTW-*.json`), kwot, zleceń, dat podróży ani tokenów. Dane żyją w przeglądarce właściciela, w jego pliku JSON i w **prywatnym** repozytorium `atlas-dane` (plik `plan.json`).
2. **Nie uruchamiaj płatnych skanów cen.** Skan kosztuje kredyty Apify właściciela. Najpierw zapytaj i podaj koszt. W aplikacji skan rusza tylko po kliknięciu w oknie z kosztem, nigdy sam.
3. **Nie proś o token Apify w czacie.** Właściciel wpisuje go w Atlasie: Rezerwacje → Ceny lotów → Ustawienia.
4. **Nie psuj zgodności kopii JSON** (`version: 2`). Nowe pola dodawaj jako opcjonalne w `normalize()` w `js/store.js`. Nie zmieniaj nazw istniejących pól ani kluczy `localStorage` (`atlas-plan`, `atlas-variants`, `atlas-apify`, `atlas-sync`, `atlas-sync-base`), bo właściciel straci dane.
5. Wygląd ma zostać taki sam, chyba że właściciel prosi o zmianę.

## Jak to działa
Zwykłe HTML, CSS i JS. Bez instalacji i bez budowania. GitHub Pages publikuje gałąź `main` z katalogu głównego: zapis w `main` = nowa wersja strony po około minucie.

| Plik | Za co odpowiada |
|---|---|
| `index.html` | szkielet i kolejność skryptów |
| `css/atlas.css` | cały wygląd, kolory w `:root` |
| `js/util.js` | daty, liczby, tekst |
| `js/store.js` | zapis w przeglądarce, kopie JSON, warianty |
| `js/plan.js` | daty, planer dni, budżet, zlecenia, dystans |
| `js/fares.js` | trasy, lotniska, wybór oferty, statusy |
| `js/apify.js` | **jedyne** połączenie z Apify; dostawcy w `PROVIDERS` |
| `js/sync.js` | synchronizacja planu z prywatnym repozytorium, łączenie zmian |
| `js/map.js` | mapa |
| `js/views.js` | HTML zakładek |
| `js/app.js` | okna, formularze, akcje `data-a` |
| `js/icons.js`, `js/map-data.js` | dane wygenerowane, nie edytuj ręcznie |

Zmiany planu rób przez `commit(p => { ... })` w `app.js`: zapisuje, odświeża i daje „Cofnij”. Tekst użytkownika wstawiaj przez `esc()`.

Po każdej zmianie plików JS lub CSS podnieś numer `?v=` przy wszystkich plikach w `index.html`, żeby przeglądarka nie mieszała starej i nowej wersji.

## Plan podróży: jak go czytać i zmieniać
Plan leży w `atlas-dane/plan.json`. Strona pobiera go przy otwarciu i co minutę, a zmiany właściciela wysyła sama. Możesz go czytać i, na prośbę właściciela, zmieniać:
- zawsze zacznij od najnowszej wersji pliku; zmieniaj tylko to, o co prosi, i zachowaj wszystkie `id`,
- daty dni wynikają z `start` i kolejności (`first`, dni z `stages`, `last`); nie zapisuj ich osobno,
- rezerwacja z `day` jedzie razem z tym dniem, a `day: ""` oznacza stałą datę `date`; statusy „Zarezerwowane” i „Opłacone” też trzymają datę,
- nowy element dostaje nowe, niepowtarzalne `id`; plik musi pozostać poprawnym JSON-em,
- stan skarbonki to suma `jar.entries`; nie poprawiaj samego `money.saved`.

## Ceny lotów: co już wiadomo
- Roboty czytające Google bywają odrzucane. Laptime (stary Atlas) i lergassy/google-flights-scraper nie zwróciły HKG→UBN, choć Google pokazuje tam loty (27.12.2026). Filtry nie były przyczyną. Nie wracaj do jednego takiego źródła.
- Teraz działa łańcuch w `js/apify.js` (`CHAIN`): Skyscanner → Google Flights (johnvc) → KAYAK. Dalej idą tylko trasy bez żadnego lotu, w granicach budżetu zatwierdzonego przez właściciela.
- Loty na Tannę (TAH) nie są widoczne w Google. Cenę wpisuje się ręcznie.
- Brak wyniku nie może kasować wcześniejszej ceny ani udawać, że lotów nie ma.
- Wynik ostatniego skanu każdej trasy jest w `plan.json`: `fares[].scan` (stan i odpowiedzi źródeł) oraz `fares[].quotes` (ceny).

## Loty: ważność, termin zakupu, linki, powiadomienia
- Pola opcjonalne w `fares[]`: `offers` (oferty z ostatniego skanu, do 5 na dzień), `prio` (A/B/C, wybór właściciela), `est` (szacunek, służy tylko do kolejności, nie pokazuj go jako ceny), `rt` (id rezerwacji powrotu = bilet w obie strony, jeden wiersz), `mark` i `markFor` (powiadomienie włączone i dla jakiej daty). W `quotes[]`: `level`, `below` (ocena Google) i `back` (data powrotu).
- Ważność (`tier`): od 1000 zł A, od 500 zł B, niżej C. Powiadomienia tylko dla drogich i dla Rapa Nui, nie dla lotów po ok. 300 zł.
- Daty w planie są ruchome, dopóki właściciel ich nie potwierdzi. Cena z lotu do 7 dni obok (`NEAR`) zostaje jako orientacyjna, a powiadomienie ma iść za datą z planu: gdy `markFor` różni się od daty lotu, `alertOff()` pokazuje je na liście „Alerty do zmiany”.
- Bagaż nadany liczy się zawsze (życzenie właściciela). W `quotes[]` i `offers[]` zapisuj cenę biletu ze źródła, bez walizki. `full()` przy odczycie dodaje dopłatę z `BAG` (szacunki według linii) albo z `fares[].bags` (kwota wpisana przez właściciela, np. `{"JQ": 98}`): `price` = z walizką, `base` = bilet. Ważność (`tier`) liczy się od `base`. Cenę wpisaną ręcznie traktuj jako już z walizką.
- `fares[].at` (np. `"09:30"`) to wybrana godzina wylotu. `pick()` i `status()` biorą wtedy lot do 60 minut obok, a gdy go nie ma, najlepszy z pozostałych. Ustawione dla lotów z analizy ryzyka (Praga, Cairns, Calama, Buenos Aires, Manaus), nie kasuj ich dla kilku złotych różnicy.
- Cel właściciela: jak najtaniej, jak najmniej przesiadek, ±2 dni. Domyślny skan to `isTop()` z zakresem `two`, a `better()` podpowiada lepszy dzień obok. Nie proponuj lotów ze zmianą lotniska ani długich nocnych przesiadek.
- Nowe dni etapu wchodzą przed dzień z lotem lub transportem wylotowym (`resize`), żeby wylot jechał z końcem etapu.
- Termin zakupu (`advice`): 133–50 dni przed lotem międzynarodowym, 57–22 przed krajowym. To średnie Google Flights, głównie z USA. Pisz „zwykle”, nigdy jako prognozę.
- Powiadomienia e-mail wysyła Google („Monitoruj ceny” na koncie właściciela), a nie Atlas. Strona nie ma serwera i nie zmieni ustawień Google sama. `markFor` zmieniaj dopiero, gdy nowe powiadomienie naprawdę jest włączone na koncie właściciela, a stare usunięte.
- Link do konkretnego lotu: Skyscanner `/config/{id}` albo `flightUrl()` z pola `segs`. Bez `segs` link otwiera listę lotów z danego dnia.
- Skarbonka: `budget().total` = odłożone + do wypłaty (`due`). Od tej sumy liczy się „brakuje” i procent.

## Przed zapisaniem zmian
`node tests/logika.cjs` musi przejść. Sprawdź wygląd przy szerokości 390 px i 1440 px. Po zmianie logiki dopisz test.

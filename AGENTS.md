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
- Stary dostawca (Laptime) czytał stronę Google, zanim doszły późniejsze wyniki. Dlatego gubił np. HKG→UBN, BNE→VLI, VLI→AKL, mimo że Google je pokazuje. Filtry bagażu i przesiadek nie były przyczyną.
- Domyślny dostawca to teraz Lergassy. Gdy pierwszy prawdziwy skan się uda, ustaw mu `tested: true` w `js/apify.js`.
- Loty na Tannę (TAH) nie są widoczne w Google. Cenę wpisuje się ręcznie.
- Brak wyniku nie może kasować wcześniejszej ceny ani udawać, że lotów nie ma.

## Przed zapisaniem zmian
`node tests/logika.cjs` musi przejść. Sprawdź wygląd przy szerokości 390 px i 1440 px. Po zmianie logiki dopisz test.

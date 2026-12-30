# Uruchomienie rezerwacji w kalendarzu iPhone'a

## 1. Skrypt (komputer, zalogowany na konto Google lokalu, np. junglespotgdansk@gmail.com)

1. Wejdź na script.google.com i kliknij **Nowy projekt**.
2. Usuń przykładowy kod i wklej całą zawartość pliku `Kod.gs`.
3. W `EMAIL_SZEFA` wpisz adres, który szef czyta na iPhonie. Zapisz.
4. W **Ustawieniach projektu** (zębatka) sprawdź, czy strefa czasowa to `Europe/Warsaw`.
5. Wybierz u góry funkcję `ustaw`, kliknij **Uruchom** i zaakceptuj uprawnienia. Powstaną kalendarze „JungleSpot CZEKA” i „JungleSpot ZAJĘTE”.
6. Kliknij **Wdróż > Nowe wdrożenie > Aplikacja internetowa**. Wykonaj jako: **Ja**. Dostęp ma: **Każdy**.
7. Skopiuj adres kończący się na `/exec` i wklej go do `APPS_SCRIPT_URL` w `script.js`.

Po każdej zmianie kodu: **Wdróż > Zarządzaj wdrożeniami > Edytuj > Nowa wersja** (adres zostaje ten sam).

## 2. iPhone szefa

1. **Ustawienia > Aplikacje > Kalendarz > Konta kalendarza > Dodaj konto > Google** i zaloguj się na to samo konto. Zostaw włączone **Kalendarze**.
2. Tam samo w **Pobieranie nowych danych** ustaw dla tego konta najczęstsze pobieranie.
3. W aplikacji Kalendarz stuknij **Kalendarze** i zaznacz oba kalendarze JungleSpot. Jeśli ich nie ma, zaznacz je na calendar.google.com/calendar/syncselect.
4. Jeśli kolory są inne, stuknij „i” obok kalendarza i wybierz pomarańczowy oraz czerwony.

## Codzienna obsługa

- Nowe zgłoszenie: szef dostaje maila, a w kalendarzu pojawia się pomarańczowy termin.
- Wpłata doszła: przycisk „Wpłata jest, zabukuj termin” z maila, albo w wydarzeniu **Edytuj > Kalendarz > JungleSpot ZAJĘTE**. Klient dostaje maila.
- Odrzucenie: przycisk w mailu (klient dostaje maila) albo usunięcie wydarzenia (bez maila).
- Rezerwacja telefoniczna: dodaj wydarzenie w „JungleSpot ZAJĘTE”, a strona pokaże dzień jako zajęty.

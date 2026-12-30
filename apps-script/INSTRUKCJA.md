# Rezerwacje w Kalendarzu Google

Wszystko jest w jednym kalendarzu: głównym kalendarzu konta lokalu (junglespotgdansk@gmail.com).

## Część 1. Skrypt (Jakub, na komputerze)

Zaloguj się na konto lokalu. Najwygodniej w oknie incognito, zalogowanym tylko na to konto.

1. Wejdź na https://script.google.com i otwórz projekt z rezerwacjami (albo kliknij **Nowy projekt**, jeśli go nie ma).
2. Usuń cały stary kod i wklej całą zawartość pliku `Kod.gs`.
3. Powiadomienia przychodzą na konto lokalu. Jeśli szef czyta inny adres, wpisz go między apostrofy w linii `const EMAIL_SZEFA = '';`.
4. Kliknij ikonę dyskietki (zapisz).
5. Zębatka po lewej (**Ustawienia projektu**): strefa czasowa ma być `Europe/Warsaw`. Wróć do kodu ikoną `< >`.
6. Na pasku nad kodem wybierz funkcję **ustaw** i kliknij **Uruchom**. Zrób to także wtedy, gdy uruchamiałeś ją ze starszym kodem.
7. Jeśli Google poprosi o uprawnienia, wybierz konto lokalu. Przy ostrzeżeniu o niezweryfikowanej aplikacji (to Twój własny skrypt) kliknij **Zaawansowane**, potem przejdź do projektu i zezwól.
8. Na dole pojawi się „Gotowe. Rezerwacje będą w kalendarzu…”. Sprawdź, czy jest tam adres konta lokalu.
9. **Wdróż > Zarządzaj wdrożeniami > ołówek**. Wersja: **Nowa wersja**. Uruchamianie jako: **Ja**. Dostęp: **Każdy** (nie „Każdy, kto ma konto Google”). Kliknij **Wdróż**. Adres `/exec` zostaje ten sam.
   Przy pierwszym wdrożeniu: **Wdróż > Nowe wdrożenie**, zębatka, **Aplikacja internetowa**, te same ustawienia.

Kalendarze „JungleSpot CZEKA” i „JungleSpot ZAJĘTE” z poprzedniej wersji nie są już używane i można je usunąć.

## Część 2. Telefon szefa (iPhone)

1. Aplikacja **Kalendarz Google** zalogowana na konto lokalu, z zaznaczonym głównym kalendarzem.
2. Aplikacja **Gmail** z kontem lokalu i włączonymi powiadomieniami. To mail od razu mówi o nowej rezerwacji.

Kolory trzeba zmieniać w aplikacji Kalendarz Google. Kalendarz Apple nie pokazuje kolorów pojedynczych wydarzeń.

## Codzienna obsługa

- **Nowe zgłoszenie:** pomarańczowe wydarzenie „Wynajem” i mail.
- **Wpłata doszła:** szef zmienia kolor wydarzenia na zwykły czerwony. Klient dostaje maila, a w opisie wpisuje się kaucja z datą. To samo robi przycisk „Wpłata jest, zabukuj termin” z maila.
- **Inny odcień:** jeśli skrypt go nie rozpozna, szef dostanie maila z pytaniem i przyciskiem.
- **Odrzucenie:** przycisk z maila (klient dostaje maila) albo usunięcie wydarzenia (bez maila).
- **Rezerwacja telefoniczna:** jak dotąd, wydarzenie z „Wynajem” w tytule, w dowolnym kolorze. Strona zablokuje ten dzień, żaden mail nie wychodzi.
- Nie usuwaj z opisu ostatniej linii „Rezerwacja nr …”, bo po niej skrypt rozpoznaje zgłoszenie.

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

Wszystko robi się kolorem w Kalendarzu Google. Mail do szefa tylko informuje.

- **Nowe zgłoszenie:** pomarańczowe wydarzenie „Wynajem” i mail.
- **Wpłata doszła:** zmień kolor na zwykły czerwony. Klient dostaje potwierdzenie, a w opisie wpisuje się kaucja z datą.
- **Czerwony przez pomyłkę:** zmień kolor z powrotem na pomarańczowy. Termin znowu czeka, wpis kaucji znika, a klient dostaje sprostowanie. Ponowny czerwony wysyła potwierdzenie jeszcze raz.
- **Odrzucenie:** usuń wydarzenie. Dzień od razu jest wolny, a klient dostaje maila zwykle po 1–2 minutach (najpóźniej po kilkunastu). Jeśli usuniesz przez pomyłkę, od razu kliknij „Cofnij”, a mail nie wyjdzie.
- **Inny odcień:** jeśli skrypt go nie rozpozna, szef dostanie maila z prośbą o zwykły czerwony.
- **Rezerwacja telefoniczna:** jak dotąd, wydarzenie z „Wynajem” w tytule, w dowolnym kolorze. Blokuje dzień i nigdy nie wysyła maili, także po usunięciu.
- Nie usuwaj z opisu ostatniej linii „Rezerwacja nr …”, bo po niej skrypt rozpoznaje zgłoszenie.

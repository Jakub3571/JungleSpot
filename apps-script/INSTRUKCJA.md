# Rezerwacje w Kalendarzu Google

Hasła nigdzie nie są potrzebne. Część 1 i 2 zajmują kilka minut, robi się je raz.

## Część 1. Skrypt (Jakub, na komputerze)

Użyj konta Google lokalu, np. junglespotgdansk@gmail.com. Najwygodniej w oknie incognito, zalogowanym tylko na to konto.

1. Wejdź na https://script.google.com i kliknij **Nowy projekt**.
2. Usuń cały przykładowy kod i wklej całą zawartość pliku `Kod.gs`.
3. Na górze kodu jest linia `const EMAIL_SZEFA = '';`. Między apostrofy wpisz adres, który szef czyta w telefonie. Jeśli zostanie pusto, powiadomienia przyjdą na konto lokalu.
4. Kliknij ikonę dyskietki (zapisz).
5. Kliknij zębatkę po lewej (**Ustawienia projektu**) i sprawdź, czy strefa czasowa to Warszawa (`Europe/Warsaw`). Wróć do kodu ikoną `< >`.
6. Na pasku nad kodem wybierz z listy funkcję **ustaw** i kliknij **Uruchom**.
7. Google poprosi o uprawnienia: wybierz konto lokalu. Może się pojawić ostrzeżenie, że aplikacja jest niezweryfikowana. To normalne, bo to Twój własny skrypt: kliknij **Zaawansowane**, potem **Otwórz projekt** i **Zezwól**.
8. Na dole pojawi się „Gotowe”. Na https://calendar.google.com są teraz dwa nowe kalendarze: **JungleSpot CZEKA** i **JungleSpot ZAJĘTE**.
9. U góry po prawej kliknij **Wdróż > Nowe wdrożenie**. Kliknij zębatkę przy „Wybierz typ” i wybierz **Aplikacja internetowa**.
10. Ustaw: uruchamianie **jako Ja**, dostęp dla **każdego** (nie „każdy z kontem Google”). Kliknij **Wdróż**.
11. Skopiuj adres aplikacji internetowej, który kończy się na `/exec`, i wyślij go Claude'owi. To nie jest hasło.

## Część 2. Telefon szefa (iPhone)

Najprościej przez aplikację Google:

1. Zainstaluj z App Store aplikację **Kalendarz Google** i zaloguj się na konto lokalu.
2. Otwórz menu (trzy kreski) i zaznacz **JungleSpot CZEKA** oraz **JungleSpot ZAJĘTE**.
3. Zainstaluj **Gmail**, zaloguj się na konto z powiadomieniami i włącz powiadomienia. To mail od razu mówi o nowej rezerwacji.

Jeśli szef woli zwykły Kalendarz Apple: **Ustawienia > Aplikacje > Kalendarz > Konta kalendarza > Dodaj konto > Google**. Nowe terminy mogą się tam pojawiać z opóźnieniem. Gdy brakuje kalendarzy, zaznacz je na https://calendar.google.com/calendar/syncselect.

## Codzienna obsługa

- **Nowe zgłoszenie:** pomarańczowy termin w kalendarzu i mail z przyciskiem.
- **Wpłata doszła:** w mailu „Zabukuj lub odrzuć”, potem „Wpłata jest, zabukuj termin”. Termin robi się czerwony, w opisie wpisuje się kaucja z datą, klient dostaje maila. Można też edytować wydarzenie i zmienić jego kalendarz na JungleSpot ZAJĘTE.
- **Odrzucenie:** przycisk z maila (klient dostaje maila) albo usunięcie wydarzenia (bez maila).
- **Rezerwacja telefoniczna:** dodaj wydarzenie w kalendarzu JungleSpot ZAJĘTE albo, tak jak dotąd, wydarzenie „Wynajem” w głównym kalendarzu. Strona zablokuje ten dzień. Inne wydarzenia z głównego kalendarza nie blokują niczego.

## Gdy zmienia się kod skryptu

**Wdróż > Zarządzaj wdrożeniami > ołówek > Nowa wersja > Wdróż**. Nie twórz nowego wdrożenia, bo zmieni się adres.

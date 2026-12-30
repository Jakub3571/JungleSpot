# Rezerwacje w iPhonie szefa, na samym Netlify

## 1. iPhone szefa

1. W aplikacji Kalendarz: **Kalendarze > Dodaj kalendarz** (konto iCloud). Utwórz dwa, z dokładnie takimi nazwami:
   - `JungleSpot CZEKA`, kolor pomarańczowy
   - `JungleSpot ZAJĘTE`, kolor czerwony
2. Na account.apple.com: **Logowanie i bezpieczeństwo > Hasła do aplikacji** i utwórz hasło o nazwie JungleSpot. Wymaga włączonego uwierzytelniania dwupoziomowego. Zmiana hasła do konta Apple kasuje to hasło i trzeba wtedy utworzyć nowe.

## 2. Skrzynka lokalu

Dla Gmaila: włącz weryfikację dwuetapową i utwórz hasło na myaccount.google.com/apppasswords.

## 3. Netlify

**Project configuration > Environment variables** i dodaj:

| Nazwa | Wartość |
|---|---|
| `ICLOUD_LOGIN` | adres konta Apple szefa |
| `ICLOUD_HASLO` | hasło do aplikacji z kroku 1 |
| `POCZTA_LOGIN` | adres skrzynki lokalu |
| `POCZTA_HASLO` | hasło do aplikacji z kroku 2 |
| `EMAIL_SZEFA` | adres, który szef czyta na iPhonie |

Skrzynka inna niż Gmail: dodaj też `POCZTA_SERWER` i `POCZTA_PORT`.
Haseł nie wpisuj w repozytorium, w panelu CMS ani w wiadomościach. Potem **Deploys > Trigger deploy**.

## Codzienna obsługa

- Nowe zgłoszenie: pomarańczowy termin w Kalendarzu i mail z przyciskami.
- Wpłata doszła: przycisk z maila (klient od razu dostaje maila), albo w wydarzeniu **Edytuj > Kalendarz > JungleSpot ZAJĘTE** (mail do klienta w ciągu godziny).
- Odrzucenie: przycisk z maila (klient dostaje maila) albo usunięcie wydarzenia (bez maila).
- Rezerwacja telefoniczna: dodaj wydarzenie w „JungleSpot ZAJĘTE”. Każdy termin dodaj osobno, wydarzenia powtarzalne nie są obsługiwane.

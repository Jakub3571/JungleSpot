// ============================================================
// JungleSpot: rezerwacje ze strony -> Kalendarz Google szefa
//
// Wszystko jest w jednym, głównym kalendarzu konta lokalu ("Mój kalendarz"):
//   pomarańczowe wydarzenie "Wynajem" = zgłoszenie ze strony czeka na wpłatę
//   czerwone                          = zabukowane, klient dostaje potwierdzenie
//   z czerwonego znów pomarańczowe    = pomyłka cofnięta, klient dostaje sprostowanie
//   usunięte                          = odrzucone, klient dostaje maila, dzień jest wolny
//   "Wynajem" w innym kolorze         = rezerwacja wpisana ręcznie, też zajmuje dzień
//
// Instrukcja uruchomienia: apps-script/INSTRUKCJA.md
// ============================================================

// Widać ją w dzienniku po uruchomieniu ustaw(), żeby było jasne, który kod działa.
const WERSJA = '30.12.2026, wersja 7';
// Adres, na który szef dostaje powiadomienia. Pusty = konto, na którym działa skrypt.
const EMAIL_SZEFA = '';
// true: pomarańczowego dnia nikt inny nie może wybrać. false: blokuje dopiero czerwony.
const BLOKUJ_OCZEKUJACE = true;
// Po tym słowie w tytule skrypt poznaje rezerwację. Inne wydarzenia, np. prywatne, pomija.
const TYTUL = 'Wynajem';
// Przypomnienie dzień przed o 17:00, czyli 7 godzin przed północą.
const PRZYPOMNIENIE_MIN = 7 * 60;
// Tyle sekund wydarzenia musi nie być w kalendarzu, zanim klient dostanie maila o odrzuceniu.
const USUNIECIE_PO_SEK = 60;
const STREFA = 'Europe/Warsaw';
const MIESIECY_NAPRZOD = 24;
const MAX_OCZEKUJACYCH_NA_OSOBE = 2;
const KAUCJA = '800zł';
const TELEFON = '667 436 655';
const ODBIORCA = 'DANIEL KOWALSKI WYNAJEM';
const NUMER_KONTA = '50 1020 1909 0000 3902 0335 4578';
// Stopka każdego maila do klienta. Skrypt nie dołącza sam stopki ustawionej w Gmailu.
const STOPKA = ['Jungle Spot Imprezowe Studio', 'Żwirki i Wigury 4A/15, 80-463 Gdańsk', 'tel: ' + TELEFON, 'junglespot.pl'].join('\n');

// ---------- URUCHOM RĘCZNIE PO WKLEJENIU KODU (można wiele razy) ----------
function ustaw() {
  if (Session.getScriptTimeZone() !== STREFA) {
    throw new Error('Ustaw strefę czasową projektu na ' + STREFA + ' (Ustawienia projektu).');
  }
  console.log('Kod: ' + WERSJA);
  // Licznik zaczyna od losowej liczby, żeby numery nie powtarzały się z innymi kopiami skryptu.
  const pamiec = PropertiesService.getScriptProperties();
  if (Number(pamiec.getProperty('NUMER') || 0) < 10000) {
    pamiec.setProperty('NUMER', String(10000 + Math.floor(Math.random() * 80000)));
  }
  const kalendarz = CalendarApp.getDefaultCalendar();
  // Usuwa stare wyzwalacze, także te z poprzedniej wersji z dwoma kalendarzami.
  ScriptApp.getProjectTriggers()
    .filter(t => t.getHandlerFunction() === 'poZmianieKalendarza')
    .forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('poZmianieKalendarza').forUserCalendar(kalendarz.getId()).onEventUpdated().create();
  // Regularne sprawdzanie: zapas dla zmian koloru i potwierdzanie, że wydarzenie na pewno usunięto.
  ScriptApp.newTrigger('poZmianieKalendarza').timeBased().everyMinutes(5).create();
  console.log('Automatyczne sprawdzanie włączone, reguły: ' + ScriptApp.getProjectTriggers().length + ' (powinny być 2).');
  console.log('Gotowe. Rezerwacje będą w kalendarzu: ' + kalendarz.getName() + ' (' + kalendarz.getId() + ')');
  poZmianieKalendarza();
  console.log('Koniec sprawdzania.');
}

// ---------- STRONA PYTA O ZAJĘTE TERMINY ----------
function doGet() {
  return json_(dni_());
}

// ---------- NOWE ZGŁOSZENIE Z FORMULARZA ----------
function doPost(e) {
  let z;
  try {
    z = oczysc_(JSON.parse(e.postData.contents));
  } catch (blad) {
    return json_({ ok: false, blad: 'Nieprawidłowe zgłoszenie.' });
  }
  if (z.pulapka) return json_({ ok: false, blad: 'Nieprawidłowe zgłoszenie.' });

  const problem = sprawdz_(z);
  if (problem) return json_({ ok: false, blad: problem });

  // Blokada: dwie osoby klikające ten sam dzień naraz nie dostaną go obie.
  const blokada = LockService.getScriptLock();
  if (!blokada.tryLock(15000)) {
    return json_({ ok: false, blad: 'Serwer jest zajęty, spróbuj za chwilę.' });
  }

  try {
    const dni = dni_();
    const zablokowane = BLOKUJ_OCZEKUJACE ? dni.zaplacone.concat(dni.oczekujace) : dni.zaplacone;
    if (zablokowane.indexOf(z.data) !== -1) {
      return json_({ ok: false, kod: 'zajete', blad: 'Ten termin został właśnie zajęty. Wybierz inny dzień.' });
    }
    if (ileOczekujacych_(z.email) >= MAX_OCZEKUJACYCH_NA_OSOBE) {
      return json_({ ok: false, blad: 'Masz już zgłoszenia czekające na potwierdzenie. Zadzwoń: ' + TELEFON });
    }

    z.numer = nowyNumer_();
    z.status = 'oczekuje';
    const w = CalendarApp.getDefaultCalendar().createAllDayEvent(TYTUL, naDate_(z.data), { description: opis_(z) });
    w.setColor(CalendarApp.EventColor.ORANGE);
    w.addPopupReminder(PRZYPOMNIENIE_MIN);
    z.wydarzenie = w.getId();
    zapisz_(z);
  } finally {
    blokada.releaseLock();
  }

  // Termin już jest w kalendarzu, więc problem z pocztą nie może go cofnąć.
  bezpiecznie_(() => mailDoSzefa_(z));
  bezpiecznie_(() => mailDoKlientaZgloszenie_(z));

  return json_({ ok: true, numer: z.numer, dataPL: dataPL_(z.data) });
}

// ---------- SZEF ZMIENIŁ COŚ W KALENDARZU ----------
function poZmianieKalendarza(e) {
  const poZmianie = Boolean(e && e.calendarId); // Google zgłosił zmianę, a nie zwykłe sprawdzanie co 5 minut
  let znikniete = sprawdzWszystkie_();
  if (poZmianie && !znikniete) {
    // Tuż po usunięciu Google może jeszcze przez chwilę pokazywać wydarzenie.
    Utilities.sleep(20000);
    znikniete = sprawdzWszystkie_();
  }
  if (!znikniete) return;
  // Coś zniknęło z kalendarza: po chwili sprawdza drugi raz i dopiero wtedy odrzuca.
  console.log('Brakuje wydarzenia. Za minutę sprawdzę ponownie, poczekaj...');
  Utilities.sleep((USUNIECIE_PO_SEK + 5) * 1000);
  sprawdzWszystkie_();
}

// Zwraca true, gdy jakieś zgłoszenie właśnie zniknęło z kalendarza.
function sprawdzWszystkie_() {
  const blokada = LockService.getScriptLock();
  if (!blokada.tryLock(15000)) return false;
  let znikniete = false;
  try {
    const wydarzenia = rezerwacje_(); // błąd odczytu przerywa całość, więc nikt nie dostanie maila przez awarię
    zgloszenia_().forEach(z => {
      const w = wydarzenia.filter(x => toZgloszenie_(x, z))[0];
      console.log('Rezerwacja ' + z.numer + ' na ' + z.data + ': ' + z.status + ', w kalendarzu: ' + (w ? 'tak' : 'NIE'));
      if (w) sprawdzKolor_(w, z); else if (sprawdzUsuniecie_(z)) znikniete = true;
    });
  } finally {
    blokada.releaseLock();
  }
  return znikniete;
}

// Znane wydarzenie poznaje tylko po identyfikatorze. Sam numer z opisu nie wystarcza, bo szef może
// skopiować opis do innego wydarzenia i wtedy usunięcie oryginału przeszłoby niezauważone.
function toZgloszenie_(w, z) {
  if (z.wydarzenie) return w.getId() === z.wydarzenie;
  return numerZ_(w) === z.numer && tekstOpisu_(w).indexOf(z.email) !== -1;
}

function sprawdzKolor_(w, z) {
  const przed = JSON.stringify(z);
  z.wydarzenie = w.getId();
  z.data = klucz_(poczatek_(w)); // szef mógł przesunąć termin
  delete z.brakOd;
  if (znanyKolor_(w)) delete z.zapytano;

  if (z.status === 'oczekuje' && czerwone_(w)) {
    zabukuj_(w, z);
  } else if (z.status === 'zajete' && pomaranczowe_(w)) {
    cofnij_(w, z);
  } else if (z.status === 'oczekuje' && !znanyKolor_(w) && !z.zapytano) {
    // Lepiej dopytać szefa, niż wysłać klientowi potwierdzenie przez pomyłkę.
    z.zapytano = true;
    zapisz_(z);
    bezpiecznie_(() => mailDoSzefa_(z, 'Nieznany kolor: ' + dataPL_(z.data) + ', ' + z.imie,
      'Kolor tego terminu się zmienił, ale skrypt nie rozpoznaje odcienia, więc klient nic nie dostał. ' +
      'Jeśli wpłata jest, wybierz w kalendarzu zwykły czerwony.'));
  } else if (JSON.stringify(z) !== przed) {
    zapisz_(z);
  }
}

function zabukuj_(w, z) {
  z.status = 'zajete';
  const opis = tekstOpisu_(w);
  // Wpisuje kwotę i dzień wpłaty, chyba że szef wpisał je już sam.
  if (/^Kaucja:[ \t]*$/m.test(opis)) {
    z.kaucja = 'Kaucja: ' + KAUCJA.replace(/\D/g, '') + ' - ' + Utilities.formatDate(new Date(), STREFA, 'dd.MM');
    w.setDescription(opis.replace(/^Kaucja:[ \t]*$/m, z.kaucja));
  }
  zapisz_(z);
  bezpiecznie_(() => mailDoKlienta_(z.email, 'JungleSpot: termin ' + dataPL_(z.data) + ' potwierdzony',
    'Dzień dobry,\n\npotwierdzamy rezerwację nr ' + z.numer + ' na ' + dataPL_(z.data) +
    '.\n\nW razie pytań: ' + TELEFON + '\n\nDo zobaczenia w JungleSpot!'));
}

// Czerwony był pomyłką: termin znowu czeka, a klient dowiaduje się, że potwierdzenie nie obowiązuje.
function cofnij_(w, z) {
  z.status = 'oczekuje';
  if (z.kaucja) { // tylko wpis skryptu, wpis szefa zostaje
    w.setDescription(tekstOpisu_(w).split('\n').map(l => (l.trim() === z.kaucja ? 'Kaucja: ' : l)).join('\n'));
    delete z.kaucja;
  }
  zapisz_(z);
  bezpiecznie_(() => mailDoKlienta_(z.email, 'JungleSpot: termin ' + dataPL_(z.data) + ' czeka na potwierdzenie',
    'Dzień dobry,\n\npoprzednia wiadomość z potwierdzeniem rezerwacji nr ' + z.numer + ' na ' + dataPL_(z.data) +
    ' została wysłana przez pomyłkę. Termin jest dla Państwa wstępnie zarezerwowany i nadal czeka na potwierdzenie. ' +
    'Potwierdzimy go osobną wiadomością po zaksięgowaniu wpłaty kaucji.\n\nPrzepraszamy za zamieszanie. W razie pytań: ' + TELEFON));
}

// Usunięcie = odrzucenie. Mail wychodzi dopiero, gdy wydarzenia nie ma przy dwóch sprawdzeniach
// i nie zostało przeniesione na odległą datę ani do innego kalendarza.
function sprawdzUsuniecie_(z) {
  if (z.data < klucz_(new Date())) {
    console.log('Rezerwacja ' + z.numer + ': termin minął, maila nie wysyłam.');
    return false;
  }
  if (!z.brakOd) {
    z.brakOd = Date.now();
    zapisz_(z);
    return true;
  }
  if (Date.now() - z.brakOd < USUNIECIE_PO_SEK * 1000) return false;

  const teraz = new Date();
  const od = new Date(teraz.getFullYear(), teraz.getMonth() - 3, 1);
  const doKiedy = new Date(teraz.getFullYear() + 4, teraz.getMonth(), 1);
  const jest = CalendarApp.getAllOwnedCalendars()
    .some(k => k.getEvents(od, doKiedy).some(w => toZgloszenie_(w, z)));
  if (jest) {
    console.log('Rezerwacja ' + z.numer + ' jest w innym miejscu kalendarza, maila nie wysyłam.');
    return false;
  }

  const dzien = dataPL_(z.data);
  try {
    mailDoKlienta_(z.email, 'JungleSpot: termin ' + dzien, 'Dzień dobry,\n\n' +
      (z.status === 'zajete' ? 'rezerwacja nr ' + z.numer + ' na ' + dzien + ' została anulowana'
        : 'niestety nie możemy potwierdzić rezerwacji na ' + dzien) +
      '. Zapraszamy do wyboru innego dnia lub kontaktu: ' + TELEFON + '.');
    console.log('Rezerwacja ' + z.numer + ': wysłano mail o odrzuceniu.');
  } catch (blad) {
    console.error('Rezerwacja ' + z.numer + ': mail o odrzuceniu nie wyszedł: ' + blad);
    z.proby = (z.proby || 0) + 1;
    if (z.proby < 5) { // spróbuje przy następnym sprawdzaniu
      zapisz_(z);
      return false;
    }
  }
  PropertiesService.getScriptProperties().deleteProperty('REZ_' + z.numer);
  return false;
}

// ---------- MAILE ----------
function mailDoSzefa_(z, temat, wstep) {
  MailApp.sendEmail(EMAIL_SZEFA || Session.getEffectiveUser().getEmail(),
    temat || 'Nowa rezerwacja ' + dataPL_(z.data) + ': ' + z.imie,
    (wstep || 'Nowa rezerwacja na ' + dataPL_(z.data) + '. Jest w kalendarzu na pomarańczowo i czeka na wpłatę kaucji.') +
    '\n\n' + opis_(z) + '\n\nW Kalendarzu Google:\n' +
    '- wpłata doszła: zmień kolor na czerwony, klient dostanie potwierdzenie\n' +
    '- odrzucasz rezerwację: usuń wydarzenie, klient dostanie maila, a dzień będzie wolny',
    { name: 'JungleSpot', replyTo: z.email });
}

function mailDoKlienta_(email, temat, tresc) {
  MailApp.sendEmail(email, temat, tresc + '\n\n' + STOPKA, { name: 'JungleSpot' });
}

function mailDoKlientaZgloszenie_(z) {
  const dzien = dataPL_(z.data);
  mailDoKlienta_(z.email, 'JungleSpot: zgłoszenie rezerwacji na ' + dzien, [
    'Dzień dobry,',
    '',
    'otrzymaliśmy zgłoszenie rezerwacji nr ' + z.numer + ' na ' + dzien + '. Celem potwierdzenia rezerwacji prosimy ' +
      'o wpłatę kaucji na konto w wysokości ' + KAUCJA + '. Kaucja zwracana jest na konto po zakończeniu najmu jeśli nic ' +
      'nie zostanie uszkodzone, wszystkie informacje na ten temat znajdują się w umowie najmu.',
    '',
    'Odbiorca: ' + ODBIORCA,
    'Numer konta: ' + NUMER_KONTA,
    'Tytuł przelewu: KAUCJA ' + dzien,
    '',
    'Następnie przygotujemy dla Państwa umowę najmu, przelew za wynajem należy wykonać oddzielnie dopiero po odesłaniu ' +
      'podpisanej umowy. Jeśli chcą Państwo obejrzeć salę przed podjęciem decyzji lub mają Państwo dodatkowe pytania ' +
      'zapraszamy do kontaktu.'
  ].join('\n'));
}

// ---------- KALENDARZ ----------
function rezerwacje_() {
  const teraz = new Date();
  return CalendarApp.getDefaultCalendar().getEvents(
    new Date(teraz.getFullYear(), teraz.getMonth(), teraz.getDate()),
    new Date(teraz.getFullYear(), teraz.getMonth() + MIESIECY_NAPRZOD, teraz.getDate() + 1))
    .filter(w => w.getTitle().toLowerCase().indexOf(TYTUL.toLowerCase()) !== -1 || zgloszenie_(numerZ_(w)));
}

const kolor_ = w => String(w.getColor());
const pomaranczowe_ = w => kolor_(w) === String(CalendarApp.EventColor.ORANGE);
const czerwone_ = w => [CalendarApp.EventColor.RED, CalendarApp.EventColor.PALE_RED].map(String).indexOf(kolor_(w)) !== -1;
const znanyKolor_ = w => /^([1-9]|1[01])$/.test(kolor_(w));
const poczatek_ = w => (w.isAllDayEvent() ? w.getAllDayStartDate() : w.getStartTime());

// Po edycji w Kalendarzu Google opis bywa zapisany jako HTML, więc wraca do zwykłego tekstu.
function tekstOpisu_(w) {
  return (w.getDescription() || '')
    .replace(/<br\s*\/?>|<\/(?:p|div|li)>/gi, '\n').replace(/<\/?[a-z][^>]*>/gi, '')
    .replace(/&nbsp;|\u00a0/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
}

// Ostatnie trafienie, bo wyżej jest notatka klienta, w której może być dowolny tekst.
function numerZ_(w) {
  const m = tekstOpisu_(w).match(/^Rezerwacja nr \d+/gm);
  return m ? m[m.length - 1].replace(/\D/g, '') : '';
}

function dni_() {
  const wszystkie = rezerwacje_();
  const zaplacone = dniWydarzen_(wszystkie.filter(w => !pomaranczowe_(w)));
  return {
    oczekujace: dniWydarzen_(wszystkie.filter(pomaranczowe_)).filter(d => zaplacone.indexOf(d) === -1),
    zaplacone: zaplacone,
    blokujOczekujace: BLOKUJ_OCZEKUJACE
  };
}

function dniWydarzen_(lista) {
  const dni = {};
  lista.forEach(w => {
    if (!w.isAllDayEvent()) {
      dni[klucz_(w.getStartTime())] = true; // impreza 17:00-7:00 zajmuje dzień rozpoczęcia
      return;
    }
    const koniec = w.getAllDayEndDate();
    const d = new Date(w.getAllDayStartDate().getTime());
    do {
      dni[klucz_(d)] = true;
      d.setDate(d.getDate() + 1);
    } while (d < koniec);
  });
  return Object.keys(dni).sort();
}

// ---------- ZGŁOSZENIA ----------
// Trzymane w pamięci skryptu. Z wydarzeniem łączy je numer w ostatniej linii opisu.
function zapisz_(z) {
  const pamiec = PropertiesService.getScriptProperties();
  pamiec.setProperty('REZ_' + z.numer, JSON.stringify(z));
  const wczoraj = new Date();
  wczoraj.setDate(wczoraj.getDate() - 1);
  zgloszenia_().filter(x => x.numer !== z.numer && x.data < klucz_(wczoraj)).forEach(x => pamiec.deleteProperty('REZ_' + x.numer));
}

function zgloszenia_() {
  const wszystko = PropertiesService.getScriptProperties().getProperties();
  return Object.keys(wszystko).filter(k => k.indexOf('REZ_') === 0).map(k => JSON.parse(wszystko[k]));
}

function zgloszenie_(numer) {
  const tekst = numer && PropertiesService.getScriptProperties().getProperty('REZ_' + numer);
  return tekst ? JSON.parse(tekst) : null;
}

function ileOczekujacych_(email) {
  const wKalendarzu = rezerwacje_().map(numerZ_);
  return zgloszenia_().filter(z => z.status === 'oczekuje' && z.email === email && wKalendarzu.indexOf(z.numer) !== -1).length;
}

function nowyNumer_() {
  const pamiec = PropertiesService.getScriptProperties();
  const n = Number(pamiec.getProperty('NUMER') || 1000) + 1;
  pamiec.setProperty('NUMER', String(n));
  return String(n);
}

// ---------- POMOCNICZE ----------
function oczysc_(d) {
  const t = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u0009\u000b-\u001f]/g, ' ').trim().slice(0, max);
  const linia = (v, max) => t(v, max).replace(/\n/g, ' ');
  const tn = v => (v === 'tak' ? 'tak' : 'nie');
  return {
    imie: linia(d.imie, 80), email: linia(d.email, 120).toLowerCase(), telefon: linia(d.telefon, 30),
    data: linia(d.data, 10), rodzaj: linia(d.rodzaj, 60), wiadomosc: t(d.wiadomosc, 1000),
    dj: tn(d.dj), ochrona: tn(d.ochrona), katering: tn(d.katering), barman: tn(d.barman),
    pulapka: linia(d.strona, 50)
  };
}

function sprawdz_(z) {
  if (!z.imie || !z.telefon) return 'Podaj imię i telefon.';
  if (!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(z.email)) return 'Sprawdź adres e-mail.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(z.data) || klucz_(naDate_(z.data)) !== z.data) return 'Wybierz datę z kalendarza.';
  const teraz = new Date();
  if (z.data < klucz_(teraz)) return 'Ta data już minęła.';
  if (naDate_(z.data) > new Date(teraz.getFullYear(), teraz.getMonth() + MIESIECY_NAPRZOD, teraz.getDate())) {
    return 'Ten termin jest zbyt odległy. Zadzwoń: ' + TELEFON;
  }
  return '';
}

// Układ opisu, którego szef używa w swoim kalendarzu. Wynajem i Umowę uzupełnia sam,
// Kaucja wpisuje się przy potwierdzeniu wpłaty.
function opis_(z) {
  const uslugi = [['dj', 'DJ'], ['ochrona', 'Ochrona'], ['katering', 'Katering'], ['barman', 'Barman']]
    .filter(u => z[u[0]] === 'tak').map(u => u[1]).join(', ');
  return ['Kaucja: ', 'Wynajem: ', 'Umowa: ', 'Dodatkowe usługi: ' + uslugi, 'Tel: ' + z.telefon,
    'Imię i nazwisko: ' + z.imie, '', 'Notatka: ' + z.wiadomosc, '',
    'Rodzaj imprezy: ' + z.rodzaj, 'E-mail: ' + z.email, 'Rezerwacja nr ' + z.numer].join('\n');
}

function naDate_(k) { const c = k.split('-').map(Number); return new Date(c[0], c[1] - 1, c[2]); }
function klucz_(d) { return Utilities.formatDate(d, STREFA, 'yyyy-MM-dd'); }
function dataPL_(k) { return k.split('-').reverse().join('/'); }
function bezpiecznie_(f) { try { f(); } catch (blad) { console.error(blad); } }
function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

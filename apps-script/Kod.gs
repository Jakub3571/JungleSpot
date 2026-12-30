// ============================================================
// JungleSpot: rezerwacje ze strony -> Kalendarz Google szefa
//
// Dwa kalendarze na koncie Google lokalu, widoczne w telefonie szefa. Są dwa, bo
// Kalendarz Apple w iPhonie pokazuje kolor kalendarza, a nie wydarzenia:
//   pomarańczowy "JungleSpot CZEKA"  = zgłoszenie czeka na wpłatę
//   czerwony     "JungleSpot ZAJĘTE" = termin zabukowany
//   brak wydarzenia                  = termin wolny
//
// Instrukcja uruchomienia: apps-script/INSTRUKCJA.md
// ============================================================

// Adres, na który szef dostaje powiadomienia. Pusty = konto, na którym działa skrypt.
const EMAIL_SZEFA = '';
// true: pomarańczowego dnia nikt inny nie może wybrać. false: blokuje dopiero czerwony.
const BLOKUJ_OCZEKUJACE = true;
// Rezerwacje wpisane ręcznie w głównym kalendarzu konta ("Mój kalendarz") też zajmują dzień,
// jeśli mają to słowo w tytule. Inne wydarzenia, np. prywatne, są pomijane.
const TYTUL = 'Wynajem';
// Przypomnienie dzień przed o 17:00, czyli 7 godzin przed północą.
const PRZYPOMNIENIE_MIN = 7 * 60;
const STREFA = 'Europe/Warsaw';
const MIESIECY_NAPRZOD = 24;
const MAX_OCZEKUJACYCH_NA_OSOBE = 2;
const KAUCJA = '800zł';
const TELEFON = '667 436 655';
const ODBIORCA = 'DANIEL KOWALSKI WYNAJEM';
const NUMER_KONTA = '50 1020 1909 0000 3902 0335 4578';
// Stopka każdego maila do klienta. Skrypt nie dołącza sam stopki ustawionej w Gmailu.
const STOPKA = ['Jungle Spot Imprezowe Studio', 'Żwirki i Wigury 4A/15, 80-463 Gdańsk', 'tel: ' + TELEFON, 'junglespot.pl'].join('\n');

// ---------- URUCHOM RAZ, RĘCZNIE ----------
function ustaw() {
  if (Session.getScriptTimeZone() !== STREFA) {
    throw new Error('Ustaw strefę czasową projektu na ' + STREFA + ' (Ustawienia projektu).');
  }
  kalendarz_('CZEKA', true);
  const zajete = kalendarz_('ZAJETE', true);
  const jest = ScriptApp.getProjectTriggers()
    .some(t => t.getHandlerFunction() === 'poZmianieKalendarza');
  if (!jest) {
    try {
      ScriptApp.newTrigger('poZmianieKalendarza').forUserCalendar(zajete.getId()).onEventUpdated().create();
    } catch (blad) { // gdyby Google odmówił śledzenia zmian, wystarczy sprawdzanie co godzinę
      ScriptApp.newTrigger('poZmianieKalendarza').timeBased().everyHours(1).create();
    }
  }
  console.log('Gotowe. Kalendarze JungleSpot CZEKA i JungleSpot ZAJĘTE są utworzone.');
}

// ---------- STRONA PYTA O TERMINY / SZEF KLIKA LINK Z MAILA ----------
function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.numer) return stronaDecyzji_(p.numer, p.token);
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
    z.token = Utilities.getUuid();

    z.status = 'oczekuje';
    zapisz_(z);
    dodaj_('CZEKA', z.data, opis_(z));
  } finally {
    blokada.releaseLock();
  }

  // Termin już jest w kalendarzu, więc problem z pocztą nie może go cofnąć.
  bezpiecznie_(() => mailDoSzefa_(z));
  bezpiecznie_(() => mailDoKlientaZgloszenie_(z));

  return json_({ ok: true, numer: z.numer, dataPL: dataPL_(z.data) });
}

// ---------- SZEF PRZENIÓSŁ WYDARZENIE DO "ZAJĘTE" W IPHONIE ----------
function poZmianieKalendarza() {
  const blokada = LockService.getScriptLock();
  if (!blokada.tryLock(15000)) return;
  try {
    wydarzenia_('ZAJETE').forEach(w => {
      const z = zgloszenie_(numerZ_(w));
      if (z && z.status === 'oczekuje') oznaczZajete_(w, z);
    });
  } finally {
    blokada.releaseLock();
  }
}

// ---------- DECYZJA SZEFA Z LINKU W MAILU ----------
// Sam link tylko pokazuje stronę. Dopiero przycisk zmienia termin, bo programy
// pocztowe potrafią same otwierać linki z maili.
function stronaDecyzji_(numer, token) {
  const z = zgloszenie_(numer, token);
  if (!z) return html_('<h1>Nie ma takiego zgłoszenia</h1><p>Termin został zwolniony albo link jest nieprawidłowy.</p>');

  const info = '<h1>' + esc_(z.imie) + '</h1><p class="d">' + dataPL_(z.data) + '</p><pre>' + esc_(opis_(z)) + '</pre>';
  if (z.status !== 'oczekuje') return html_(info + '<p>Ten termin jest już zabukowany.</p>');

  const dane = JSON.stringify([z.numer, z.token]);
  return html_(info +
    '<div id="p"><button class="t" onclick="d(\'potwierdz\')">Wpłata jest, zabukuj termin</button>' +
    '<button class="n" onclick="d(\'odrzuc\')">Odrzuć i zwolnij dzień</button></div><p id="s"></p>' +
    '<script>var a=' + dane + ';function d(x){document.getElementById("p").style.display="none";' +
    'var s=document.getElementById("s");s.textContent="Zapisuję...";' +
    'google.script.run.withSuccessHandler(function(t){s.textContent=t})' +
    '.withFailureHandler(function(){s.textContent="Nie udało się. Odśwież stronę i spróbuj ponownie."})' +
    '.decyzja(a[0],a[1],x)}</script>');
}

function decyzja(numer, token, co) {
  const blokada = LockService.getScriptLock();
  blokada.waitLock(15000);
  try {
    const z = zgloszenie_(numer, token);
    if (!z) return 'Tego zgłoszenia już nie ma.';
    if (z.status !== 'oczekuje') return 'Ten termin jest już zabukowany.';
    const czeka = wydarzenia_('CZEKA').filter(w => numerZ_(w) === z.numer);

    if (co === 'potwierdz') {
      if (!czeka.length) return 'Tego wydarzenia nie ma już w kalendarzu. Dodaj je ręcznie do JungleSpot ZAJĘTE.';
      // Szef mógł przesunąć zgłoszenie na inny dzień w telefonie, więc liczy się dzień z kalendarza.
      z.data = klucz_(czeka[0].isAllDayEvent() ? czeka[0].getAllDayStartDate() : czeka[0].getStartTime());
      if (dni_().zaplacone.indexOf(z.data) !== -1) return 'Ten dzień jest już zabukowany przez kogoś innego.';
      const nowe = dodaj_('ZAJETE', z.data, tekstOpisu_(czeka[0])); // z dopiskami szefa
      czeka.forEach(w => w.deleteEvent());
      oznaczZajete_(nowe, z);
      return 'Zabukowane. Termin jest na czerwono, klient dostał maila.';
    }
    if (co === 'odrzuc') {
      czeka.forEach(w => w.deleteEvent());
      PropertiesService.getScriptProperties().deleteProperty('REZ_' + z.numer);
      bezpiecznie_(() => mailDoKlienta_(z.email, 'JungleSpot: termin ' + dataPL_(z.data),
        'Dzień dobry,\n\nniestety nie możemy potwierdzić rezerwacji na ' + dataPL_(z.data) +
        '. Zapraszamy do wyboru innego dnia lub kontaktu: ' + TELEFON + '.'));
      return 'Odrzucone. Dzień jest znowu wolny, klient dostał maila.';
    }
    return 'Nieznana decyzja.';
  } finally {
    blokada.releaseLock();
  }
}

function oznaczZajete_(w, z) {
  z.status = 'zajete';
  z.data = klucz_(w.isAllDayEvent() ? w.getAllDayStartDate() : w.getStartTime());
  zapisz_(z);
  // Wpisuje kwotę i dzień wpłaty, chyba że szef wpisał je już sam.
  w.setDescription(tekstOpisu_(w).replace(/^Kaucja:[ \t]*$/m,
    'Kaucja: ' + KAUCJA.replace(/\D/g, '') + ' - ' + Utilities.formatDate(new Date(), STREFA, 'dd.MM')));
  bezpiecznie_(() => mailDoKlienta_(z.email, 'JungleSpot: termin ' + dataPL_(z.data) + ' potwierdzony',
    'Dzień dobry,\n\npotwierdzamy rezerwację nr ' + z.numer + ' na ' + dataPL_(z.data) +
    '.\n\nW razie pytań: ' + TELEFON + '\n\nDo zobaczenia w JungleSpot!'));
}

// ---------- MAILE ----------
function mailDoSzefa_(z) {
  const link = ScriptApp.getService().getUrl() + '?numer=' + z.numer + '&token=' + z.token;
  MailApp.sendEmail(EMAIL_SZEFA || Session.getEffectiveUser().getEmail(),
    'Nowa rezerwacja ' + dataPL_(z.data) + ': ' + z.imie,
    opis_(z) + '\n\nZabukuj albo odrzuć: ' + link,
    {
      name: 'JungleSpot',
      replyTo: z.email,
      htmlBody: '<h2>Nowa rezerwacja: ' + dataPL_(z.data) + '</h2><p>' +
        esc_(opis_(z)).replace(/\n/g, '<br>') + '</p><p><a href="' + link +
        '" style="background:#e67c00;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none">' +
        'Zabukuj lub odrzuć</a></p>'
    });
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
function kalendarz_(ktory, utworz) {
  const pamiec = PropertiesService.getScriptProperties();
  const id = pamiec.getProperty('KALENDARZ_' + ktory);
  const istniejacy = id && CalendarApp.getCalendarById(id);
  if (istniejacy) return istniejacy;
  if (!utworz) throw new Error('Najpierw uruchom funkcję ustaw().');
  const nowy = ktory === 'CZEKA'
    ? CalendarApp.createCalendar('JungleSpot CZEKA', { timeZone: STREFA, color: CalendarApp.Color.ORANGE })
    : CalendarApp.createCalendar('JungleSpot ZAJĘTE', { timeZone: STREFA, color: CalendarApp.Color.RED });
  pamiec.setProperty('KALENDARZ_' + ktory, nowy.getId());
  return nowy;
}

function dodaj_(ktory, data, opis) {
  const w = kalendarz_(ktory).createAllDayEvent(TYTUL, naDate_(data), { description: opis });
  w.addPopupReminder(PRZYPOMNIENIE_MIN);
  return w;
}

function wydarzenia_(ktory) {
  const teraz = new Date();
  const kalendarz = ktory === 'GLOWNY' ? CalendarApp.getDefaultCalendar() : kalendarz_(ktory);
  const lista = kalendarz.getEvents(
    new Date(teraz.getFullYear(), teraz.getMonth(), teraz.getDate()),
    new Date(teraz.getFullYear(), teraz.getMonth() + MIESIECY_NAPRZOD, teraz.getDate() + 1));
  return ktory === 'GLOWNY'
    ? lista.filter(w => w.getTitle().toLowerCase().indexOf(TYTUL.toLowerCase()) !== -1)
    : lista;
}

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

// W kalendarzach JungleSpot liczy się każde wydarzenie, w głównym tylko te z tytułem "Wynajem".
function dni_() {
  const oczekujace = dniKalendarza_('CZEKA');
  const zaplacone = dniKalendarza_('ZAJETE').concat(dniKalendarza_('GLOWNY'))
    .filter((d, i, lista) => lista.indexOf(d) === i).sort();
  return {
    oczekujace: oczekujace.filter(d => zaplacone.indexOf(d) === -1),
    zaplacone: zaplacone,
    blokujOczekujace: BLOKUJ_OCZEKUJACE
  };
}

function dniKalendarza_(ktory) {
  const dni = {};
  wydarzenia_(ktory).forEach(w => {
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
// Trzymane w pamięci skryptu, bo przeniesienie wydarzenia w iPhonie może zgubić
// ukryte dane wydarzenia. Z wydarzeniem łączy je numer w ostatniej linii opisu.
function zapisz_(z) {
  const pamiec = PropertiesService.getScriptProperties();
  pamiec.setProperty('REZ_' + z.numer, JSON.stringify(z));
  const wczoraj = new Date();
  wczoraj.setDate(wczoraj.getDate() - 1);
  zgloszenia_().filter(x => x.data < klucz_(wczoraj)).forEach(x => pamiec.deleteProperty('REZ_' + x.numer));
}

function zgloszenia_() {
  const wszystko = PropertiesService.getScriptProperties().getProperties();
  return Object.keys(wszystko).filter(k => k.indexOf('REZ_') === 0).map(k => JSON.parse(wszystko[k]));
}

function zgloszenie_(numer, token) {
  if (!numer) return null;
  const tekst = PropertiesService.getScriptProperties().getProperty('REZ_' + numer);
  const z = tekst ? JSON.parse(tekst) : null;
  return z && (arguments.length < 2 || (token && z.token === String(token))) ? z : null;
}

function ileOczekujacych_(email) {
  const wKalendarzu = wydarzenia_('CZEKA').map(numerZ_);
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
function esc_(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function bezpiecznie_(f) { try { f(); } catch (blad) { console.error(blad); } }
function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
function html_(tresc) {
  return HtmlService.createHtmlOutput('<style>body{font:17px sans-serif;max-width:480px;margin:24px auto;padding:0 16px}' +
    'pre{white-space:pre-wrap;font:inherit;background:#f3f3f3;padding:14px;border-radius:10px}.d{font-size:22px;font-weight:700}' +
    'button{display:block;width:100%;padding:16px;margin:10px 0;border:0;border-radius:10px;font-size:17px;color:#fff}' +
    '.t{background:#c62828}.n{background:#666}</style>' + tresc)
    .setTitle('JungleSpot').addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

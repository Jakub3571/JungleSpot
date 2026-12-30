// Kalendarze w iCloud szefa, przez CalDAV (hasło do aplikacji w zmiennych Netlify).
import { randomUUID } from 'node:crypto';

export const STREFA = 'Europe/Warsaw';
const BAZA = () => process.env.CALDAV_URL || 'https://caldav.icloud.com/';
const NAZWY = { CZEKA: 'JungleSpot CZEKA', ZAJETE: 'JungleSpot ZAJĘTE' };

let adresy; // adresy kalendarzy, pamiętane między wywołaniami tej samej instancji

async function zapytaj(metoda, url, { tresc, naglowki = {}, ok = [] } = {}) {
  const host = new URL(url).hostname;
  if (!process.env.CALDAV_URL && host !== 'icloud.com' && !host.endsWith('.icloud.com')) {
    throw new Error('Nieoczekiwany serwer kalendarza: ' + host);
  }
  const login = `${process.env.ICLOUD_LOGIN}:${process.env.ICLOUD_HASLO}`;
  const odp = await fetch(url, {
    method: metoda,
    body: tresc,
    headers: { Authorization: 'Basic ' + Buffer.from(login).toString('base64'), ...naglowki },
    signal: AbortSignal.timeout(8000)
  });
  if (!odp.ok && !ok.includes(odp.status)) throw new Error(`iCloud ${metoda}: ${odp.status}`);
  return { status: odp.status, tekst: await odp.text() };
}

const XML = { 'Content-Type': 'application/xml; charset=utf-8' };

function odkoduj(s) {
  const cdata = /^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/.exec(s);
  if (cdata) return cdata[1];
  return s.replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
}
const znaczniki = (xml, n) =>
  [...xml.matchAll(new RegExp(`<(?:[\\w-]+:)?${n}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:[\\w-]+:)?${n}>`, 'g'))].map(m => m[1]);
const znacznik = (xml, n) => znaczniki(xml, n)[0] || '';
const href = xml => odkoduj(znacznik(xml, 'href')).trim();

async function wlasciwosc(url, nazwa, ns) {
  const { tekst } = await zapytaj('PROPFIND', url, {
    naglowki: { ...XML, Depth: '0' },
    tresc: `<?xml version="1.0"?><d:propfind xmlns:d="DAV:" xmlns:x="${ns}"><d:prop><x:${nazwa}/></d:prop></d:propfind>`
  });
  const adres = href(znacznik(tekst, nazwa));
  if (!adres) throw new Error('iCloud nie zwrócił ' + nazwa);
  return new URL(adres, url).href;
}

async function kalendarz(ktory) {
  if (!adresy) {
    const osoba = await wlasciwosc(BAZA(), 'current-user-principal', 'DAV:');
    const dom = await wlasciwosc(osoba, 'calendar-home-set', 'urn:ietf:params:xml:ns:caldav');
    const { tekst } = await zapytaj('PROPFIND', dom, {
      naglowki: { ...XML, Depth: '1' },
      tresc: '<?xml version="1.0"?><d:propfind xmlns:d="DAV:"><d:prop><d:displayname/></d:prop></d:propfind>'
    });
    const lista = znaczniki(tekst, 'response')
      .map(r => ({ nazwa: odkoduj(znacznik(r, 'displayname')).trim().normalize('NFC'), url: new URL(href(r), dom).href }));
    const znalezione = {};
    for (const [klucz, nazwa] of Object.entries(NAZWY)) {
      const k = lista.find(x => x.nazwa.toLowerCase() === nazwa.toLowerCase());
      if (!k) throw new Error(`W iCloud nie ma kalendarza „${nazwa}”`);
      znalezione[klucz] = k.url.endsWith('/') ? k.url : k.url + '/';
    }
    adresy = znalezione;
  }
  return adresy[ktory];
}

// ---------- daty: zawsze tekst RRRR-MM-DD w czasie polskim ----------
export const dzien = d => new Intl.DateTimeFormat('sv-SE', { timeZone: STREFA }).format(d);
export const dzis = () => dzien(new Date());
export function przesun(k, ile) {
  const d = new Date(k + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + ile);
  return d.toISOString().slice(0, 10);
}
const zwarta = k => k.replace(/-/g, '');
const stempel = d => d.toISOString().replace(/[-:]|\.\d+/g, '');

// ---------- odczyt ----------
function pole(ics, nazwa) {
  const m = new RegExp(`^${nazwa}((?:;[^:\\r\\n]*)?):(.*)$`, 'm').exec(ics);
  return m ? { parametry: m[1], wartosc: m[2].trim() } : null;
}
const bezUcieczek = s => s.replace(/\\([nN,;\\])/g, (_, z) => (z.toLowerCase() === 'n' ? '\n' : z));

function dataPola(p) {
  const [, r, m, d, reszta] = /^(\d{4})(\d{2})(\d{2})(.*)$/.exec(p.wartosc);
  const u = /^T(\d{2})(\d{2})(\d{2})Z$/.exec(reszta);
  return u ? dzien(new Date(Date.UTC(r, m - 1, d, u[1], u[2], u[3]))) : `${r}-${m}-${d}`;
}

function czytaj(ics) {
  const plaski = ics.replace(/\r\n/g, '\n').replace(/\n[ \t]/g, '');
  const w = (/BEGIN:VEVENT\n([\s\S]*?)END:VEVENT/.exec(plaski) || [])[1];
  if (!w) return null;
  const bezAlarmu = w.replace(/BEGIN:VALARM[\s\S]*?END:VALARM\n?/g, '');
  const start = pole(bezAlarmu, 'DTSTART');
  if (!start || (pole(bezAlarmu, 'STATUS') || {}).wartosc === 'CANCELLED') return null;
  const od = dataPola(start);
  const dni = [od];
  const koniec = pole(bezAlarmu, 'DTEND');
  // Całodniowe zajmuje wszystkie swoje dni, impreza 17:00-7:00 tylko dzień rozpoczęcia.
  if (start.wartosc.length === 8 && koniec) {
    for (let d = przesun(od, 1); d < dataPola(koniec) && dni.length < 400; d = przesun(d, 1)) dni.push(d);
  }
  const opis = bezUcieczek((pole(bezAlarmu, 'DESCRIPTION') || { wartosc: '' }).wartosc);
  return {
    dni, opis,
    tytul: bezUcieczek((pole(bezAlarmu, 'SUMMARY') || { wartosc: '' }).wartosc),
    numer: (/^Rezerwacja nr (\d+)/.exec(opis) || [])[1] || '',
    email: (/^E-mail: (\S+)$/m.exec(opis) || [])[1] || ''
  };
}

export async function wydarzenia(ktory, miesiecy) {
  const url = await kalendarz(ktory);
  const od = zwarta(przesun(dzis(), -1)) + 'T000000Z';
  const doDnia = zwarta(przesun(dzis(), miesiecy * 31)) + 'T000000Z';
  const { tekst } = await zapytaj('REPORT', url, {
    naglowki: { ...XML, Depth: '1' },
    tresc: '<?xml version="1.0"?><c:calendar-query xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav">' +
      '<d:prop><d:getetag/><c:calendar-data/></d:prop><c:filter><c:comp-filter name="VCALENDAR"><c:comp-filter name="VEVENT">' +
      `<c:time-range start="${od}" end="${doDnia}"/></c:comp-filter></c:comp-filter></c:filter></c:calendar-query>`
  });
  return znaczniki(tekst, 'response').map(r => {
    const w = czytaj(odkoduj(znacznik(r, 'calendar-data')));
    return w && { ...w, url: new URL(href(r), url).href };
  }).filter(Boolean);
}

// ---------- zapis ----------
const ucieczka = s => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');

function zawin(linia) { // RFC 5545: najwyżej 75 bajtów w linii
  const wynik = [];
  let teraz = '', ile = 0;
  for (const z of linia) {
    const b = Buffer.byteLength(z);
    if (ile + b > 73) { wynik.push(teraz); teraz = ''; ile = 0; }
    teraz += z; ile += b;
  }
  return [...wynik, teraz].join('\r\n ');
}

function ics({ tytul, data, opis, alarm }) {
  const teraz = new Date();
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//JungleSpot//Rezerwacje//PL', 'BEGIN:VEVENT',
    'UID:' + randomUUID(), 'DTSTAMP:' + stempel(teraz),
    'DTSTART;VALUE=DATE:' + zwarta(data), 'DTEND;VALUE=DATE:' + zwarta(przesun(data, 1)),
    'SUMMARY:' + ucieczka(tytul), 'DESCRIPTION:' + ucieczka(opis), 'TRANSP:TRANSPARENT',
    // Alarm za 3 minuty: dzięki niemu iPhone sam wyświetla powiadomienie o nowym zgłoszeniu.
    ...(alarm ? ['BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + ucieczka(tytul),
      'TRIGGER;VALUE=DATE-TIME:' + stempel(new Date(teraz.getTime() + 180000)), 'END:VALARM'] : []),
    'END:VEVENT', 'END:VCALENDAR', ''].map(zawin).join('\r\n');
}

// Zwraca false, gdy plik o tej nazwie już jest. Nazwa z datą działa jak blokada:
// z dwóch zgłoszeń na ten sam dzień wysłanych naraz serwer przyjmie jedno.
export async function dodaj(ktory, dane, nazwa = randomUUID()) {
  const { status } = await zapytaj('PUT', (await kalendarz(ktory)) + nazwa + '.ics', {
    naglowki: { 'Content-Type': 'text/calendar; charset=utf-8', 'If-None-Match': '*' }, tresc: ics(dane), ok: [412]
  });
  return status !== 412;
}

export async function zmienTytul(w, tytul) {
  const { tekst } = await zapytaj('GET', w.url);
  const nowy = tekst.replace(/(BEGIN:VEVENT[\s\S]*?\n)SUMMARY[^\r\n]*(?:\r?\n[ \t][^\r\n]*)*/,
    (_, przed) => przed + zawin('SUMMARY:' + ucieczka(tytul)));
  await zapytaj('PUT', w.url, { naglowki: { 'Content-Type': 'text/calendar; charset=utf-8' }, tresc: nowy });
}

export const usun = w => zapytaj('DELETE', w.url, { ok: [404] });

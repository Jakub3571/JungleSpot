// /api/rezerwacje
//   GET                 -> zajęte i oczekujące dni dla kalendarza na stronie
//   POST (JSON)         -> nowe zgłoszenie z formularza: pomarańczowy termin u szefa
//   GET ?numer=&k=      -> strona dla szefa z przyciskami (link z maila)
//   POST (formularz)    -> decyzja szefa
import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { wydarzenia, dodaj, usun, dzis, przesun } from '../lib/icloud.mjs';
import * as poczta from '../lib/poczta.mjs';

const MIESIECY_NAPRZOD = 24;
const MAX_OCZEKUJACYCH_NA_OSOBE = 2;
const KAUCJA = { tak: '400 zł', nie: '800 zł' }; // odpowiedź na "wszyscy goście 20+?"
// true: pomarańczowego dnia nikt inny nie wybierze. false: blokuje dopiero czerwony.
const BLOKUJ_OCZEKUJACE = true;

export const config = {
  path: '/api/rezerwacje',
  rateLimit: { windowLimit: 60, windowSize: 60, aggregateBy: ['ip', 'domain'] }
};

export default async function (req, context) {
  if (!process.env.ICLOUD_LOGIN || !process.env.ICLOUD_HASLO) {
    return json({ ok: false, blad: `Rezerwacja online jest chwilowo niedostępna. Zadzwoń: ${poczta.TELEFON}.` }, 503);
  }
  const url = new URL(req.url);
  try {
    if (req.method === 'GET') {
      return url.searchParams.has('numer') ? await stronaDecyzji(url.searchParams) : await terminy();
    }
    if (req.method === 'POST') {
      const typ = req.headers.get('content-type') || '';
      return typ.includes('application/json')
        ? await noweZgloszenie(await req.json().catch(() => null), url, context)
        : await decyzja(new URLSearchParams(await req.text()));
    }
    return json({ ok: false, blad: 'Nieobsługiwana metoda.' }, 405);
  } catch (blad) {
    console.error(blad);
    return json({ ok: false, blad: `Nie udało się połączyć z kalendarzem. Spróbuj ponownie albo zadzwoń: ${poczta.TELEFON}.` }, 502);
  }
}

// ---------- TERMINY ----------
async function dni() {
  const [czeka, zajete] = await Promise.all([wydarzenia('CZEKA', MIESIECY_NAPRZOD), wydarzenia('ZAJETE', MIESIECY_NAPRZOD)]);
  const zaplacone = [...new Set(zajete.flatMap(w => w.dni))].sort();
  const oczekujace = [...new Set(czeka.flatMap(w => w.dni))].filter(d => !zaplacone.includes(d)).sort();
  return { czeka, zajete, zaplacone, oczekujace };
}

async function terminy() {
  const { zaplacone, oczekujace } = await dni();
  return json({ zaplacone, oczekujace, blokujOczekujace: BLOKUJ_OCZEKUJACE });
}

// ---------- NOWE ZGŁOSZENIE ----------
async function noweZgloszenie(dane, url, context) {
  const z = oczysc(dane || {});
  const problem = z.pulapka ? 'Nieprawidłowe zgłoszenie.' : sprawdz(z);
  if (problem) return json({ ok: false, blad: problem }, 400);

  const teraz = await dni();
  const wolny = d => !d.zaplacone.includes(z.data) && !(BLOKUJ_OCZEKUJACE && d.oczekujace.includes(z.data));
  if (!wolny(teraz)) return zajete();
  if (teraz.czeka.filter(w => w.email === z.email).length >= MAX_OCZEKUJACYCH_NA_OSOBE) {
    return json({ ok: false, blad: `Masz już zgłoszenia czekające na potwierdzenie. Zadzwoń: ${poczta.TELEFON}` }, 429);
  }

  z.numer = String(randomInt(100000, 1000000));
  z.kwota = KAUCJA[z.wiek];
  const opis = opisz(z);
  const wydarzenie = { tytul: 'CZEKA: ' + z.imie, data: z.data, opis, alarm: true };
  if (!await dodaj('CZEKA', wydarzenie, 'junglespot-' + z.data)) {
    // Nazwa zajęta: ktoś był szybszy, albo szef przesunął tamto zgłoszenie na inny dzień.
    if (!wolny(await dni())) return zajete();
    await dodaj('CZEKA', wydarzenie);
  }

  const link = `${url.origin}/api/rezerwacje?numer=${z.numer}&k=${podpis(z.numer)}`;
  const maile = Promise.all([poczta.doSzefa(z, opis, link), poczta.zgloszenie(z)]);
  if (context && context.waitUntil) context.waitUntil(maile); else await maile;

  return json({ ok: true, numer: z.numer, dataPL: poczta.dataPL(z.data), kwota: z.kwota });
}

const zajete = () => json({ ok: false, kod: 'zajete', blad: 'Ten termin został właśnie zajęty. Wybierz inny dzień.' }, 409);

function oczysc(d) {
  const t = (v, max) => String(v ?? '').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').trim().slice(0, max);
  const linia = (v, max) => t(v, max).replace(/\n/g, ' ');
  const tn = v => (v === 'tak' ? 'tak' : 'nie');
  return {
    imie: linia(d.imie, 80), email: linia(d.email, 120).toLowerCase(), telefon: linia(d.telefon, 30),
    data: linia(d.data, 10), wiek: tn(d.wiek), rodzaj: linia(d.rodzaj, 60), wiadomosc: t(d.wiadomosc, 1000),
    dj: tn(d.dj), ochrona: tn(d.ochrona), katering: tn(d.katering), barman: tn(d.barman), pulapka: linia(d.strona, 50)
  };
}

function sprawdz(z) {
  if (!z.imie || !z.telefon) return 'Podaj imię i telefon.';
  if (!/^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/.test(z.email)) return 'Sprawdź adres e-mail.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(z.data) || Number.isNaN(Date.parse(z.data)) || przesun(z.data, 0) !== z.data) {
    return 'Wybierz datę z kalendarza.';
  }
  if (z.data < dzis()) return 'Ta data już minęła.';
  if (z.data > przesun(dzis(), MIESIECY_NAPRZOD * 30)) return `Ten termin jest zbyt odległy. Zadzwoń: ${poczta.TELEFON}`;
  return '';
}

const opisz = z => ['Rezerwacja nr ' + z.numer, 'Telefon: ' + z.telefon, 'E-mail: ' + z.email, 'Rodzaj: ' + z.rodzaj,
  'Wszyscy 20+: ' + z.wiek, 'Kaucja: ' + z.kwota,
  `DJ: ${z.dj}, ochrona: ${z.ochrona}, katering: ${z.katering}, barman: ${z.barman}`,
  z.wiadomosc && 'Wiadomość: ' + z.wiadomosc].filter(Boolean).join('\n');

// ---------- DECYZJA SZEFA ----------
// Link z maila jest podpisany, więc nikt nie zgadnie cudzego. Samo otwarcie linku niczego
// nie zmienia, bo programy pocztowe potrafią same otwierać linki.
const podpis = numer => createHmac('sha256', 'linki:' + process.env.ICLOUD_HASLO).update(numer).digest('hex').slice(0, 32);

function dobryPodpis(numer, k) {
  const a = Buffer.from(podpis(numer)), b = Buffer.from(k);
  return a.length === b.length && timingSafeEqual(a, b);
}

async function stronaDecyzji(p) {
  const numer = p.get('numer') || '', k = p.get('k') || '';
  if (!dobryPodpis(numer, k)) return html('<h1>Nieprawidłowy link</h1>', 403);
  const d = await dni();
  const w = d.czeka.find(x => x.numer === numer);
  if (!w) {
    return html(d.zajete.some(x => x.numer === numer)
      ? '<h1>Ten termin jest już zabukowany</h1>'
      : '<h1>Nie ma już tego zgłoszenia</h1><p>Termin został zwolniony.</p>');
  }
  return html(`<h1>${poczta.esc(w.tytul.replace(/^CZEKA: /, ''))}</h1><p class="d">${poczta.dataPL(w.dni[0])}</p>` +
    `<pre>${poczta.esc(w.opis)}</pre><form method="post" action="/api/rezerwacje">` +
    `<input type="hidden" name="numer" value="${poczta.esc(numer)}"><input type="hidden" name="k" value="${poczta.esc(k)}">` +
    '<button class="t" name="co" value="zabukuj">Wpłata jest, zabukuj termin</button>' +
    '<button class="n" name="co" value="odrzuc">Odrzuć i zwolnij dzień</button></form>');
}

async function decyzja(p) {
  const numer = p.get('numer') || '';
  if (!dobryPodpis(numer, p.get('k') || '')) return html('<h1>Nieprawidłowy link</h1>', 403);
  const d = await dni();
  const w = d.czeka.find(x => x.numer === numer);
  if (!w) return html('<h1>To zgłoszenie jest już załatwione</h1>');
  const data = w.dni[0]; // dzień z kalendarza, bo szef mógł go przesunąć w telefonie
  const oMailu = wyslany => wyslany ? 'Klient dostał maila.' : `Mail do klienta nie wyszedł, daj mu znać: ${poczta.esc(w.email)}`;

  if (p.get('co') === 'zabukuj') {
    if (d.zaplacone.includes(data)) return html('<h1>Ten dzień jest już zabukowany przez kogoś innego</h1>');
    if (!await dodaj('ZAJETE', { tytul: w.tytul.replace(/^CZEKA: /, 'ZAJĘTE: '), data, opis: w.opis }, 'rezerwacja-' + numer)) {
      return html('<h1>To zgłoszenie jest już załatwione</h1>');
    }
    await usun(w);
    return html(`<h1>Zabukowane</h1><p class="d">${poczta.dataPL(data)}</p><p>${oMailu(await poczta.potwierdzenie(w.email, numer, data))}</p>`);
  }
  if (p.get('co') === 'odrzuc') {
    await usun(w);
    return html(`<h1>Odrzucone, dzień jest wolny</h1><p class="d">${poczta.dataPL(data)}</p><p>${oMailu(await poczta.odmowa(w.email, data))}</p>`);
  }
  return html('<h1>Nieznana decyzja</h1>', 400);
}

// ---------- ODPOWIEDZI ----------
const json = (o, status = 200) => Response.json(o, { status, headers: { 'Cache-Control': 'no-store' } });
const html = (tresc, status = 200) => new Response(
  '<!DOCTYPE html><html lang="pl"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">' +
  '<meta name="robots" content="noindex"><title>JungleSpot</title><style>body{font:17px system-ui,sans-serif;max-width:480px;' +
  'margin:24px auto;padding:0 16px}pre{white-space:pre-wrap;overflow-wrap:anywhere;font:inherit;background:#f3f3f3;padding:14px;' +
  'border-radius:10px}.d{font-size:22px;font-weight:700}button{display:block;width:100%;padding:16px;margin:10px 0;border:0;' +
  `border-radius:10px;font:inherit;color:#fff}.t{background:#c62828}.n{background:#666}</style>${tresc}</html>`,
  { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } });

// Maile ze skrzynki lokalu: do szefa i do klienta.
import nodemailer from 'nodemailer';

export const TELEFON = '667 436 655';
const ODBIORCA = 'DANIEL KOWALSKI WYNAJEM';
const NUMER_KONTA = '50 1020 1909 0000 3902 0335 4578';

export const dataPL = k => k.split('-').reverse().join('/');
export const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Zwraca true/false. Awaria poczty nie może cofnąć terminu zapisanego w kalendarzu.
async function wyslij(wiadomosc) {
  const { POCZTA_LOGIN, POCZTA_HASLO, POCZTA_SERWER = 'smtp.gmail.com', POCZTA_PORT = '465' } = process.env;
  if (!POCZTA_LOGIN || !POCZTA_HASLO) return false;
  try {
    await nodemailer.createTransport({
      host: POCZTA_SERWER, port: Number(POCZTA_PORT), secure: POCZTA_PORT === '465',
      requireTLS: POCZTA_PORT !== '465',
      auth: { user: POCZTA_LOGIN, pass: POCZTA_HASLO },
      connectionTimeout: 7000, greetingTimeout: 7000, socketTimeout: 7000
    }).sendMail({ from: { name: 'JungleSpot', address: POCZTA_LOGIN }, ...wiadomosc });
    return true;
  } catch (blad) {
    console.error('Mail nie wyszedł:', blad.message);
    return false;
  }
}

export const doSzefa = (z, opis, link) => wyslij({
  to: process.env.EMAIL_SZEFA || process.env.POCZTA_LOGIN,
  replyTo: z.email,
  subject: `Nowa rezerwacja ${dataPL(z.data)}: ${z.imie}`,
  text: `${opis}\n\nZabukuj albo odrzuć: ${link}`,
  html: `<h2>Nowa rezerwacja: ${dataPL(z.data)}</h2><p>${esc(opis).replace(/\n/g, '<br>')}</p><p><a href="${esc(link)}" ` +
    'style="background:#e67c00;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none">Zabukuj lub odrzuć</a></p>'
});

export const zgloszenie = z => wyslij({
  to: z.email,
  subject: `JungleSpot: zgłoszenie rezerwacji na ${dataPL(z.data)}`,
  text: `Dzień dobry,\n\notrzymaliśmy zgłoszenie rezerwacji nr ${z.numer} na ${dataPL(z.data)}. Termin czeka na potwierdzenie.\n\n` +
    `Kaucja: ${z.kwota}\nOdbiorca: ${ODBIORCA}\nNumer konta: ${NUMER_KONTA}\nTytuł przelewu: KAUCJA ${dataPL(z.data)}\n\n` +
    `Gdy potwierdzimy termin, wyślemy osobną wiadomość. Pytania: ${TELEFON}\n\nJungleSpot`
});

export const potwierdzenie = (email, numer, data) => wyslij({
  to: email,
  subject: `JungleSpot: termin ${dataPL(data)} potwierdzony`,
  text: `Dzień dobry,\n\npotwierdzamy rezerwację nr ${numer} na ${dataPL(data)}.\n\nW razie pytań: ${TELEFON}\n\nDo zobaczenia w JungleSpot!`
});

export const odmowa = (email, data) => wyslij({
  to: email,
  subject: `JungleSpot: termin ${dataPL(data)}`,
  text: `Dzień dobry,\n\nniestety nie możemy potwierdzić rezerwacji na ${dataPL(data)}. ` +
    `Zapraszamy do wyboru innego dnia lub kontaktu: ${TELEFON}.\n\nJungleSpot`
});

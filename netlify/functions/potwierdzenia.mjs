// Co godzinę: gdy szef przeniósł zgłoszenie do „JungleSpot ZAJĘTE” ręcznie w iPhonie,
// zmienia tytuł z „CZEKA” na „ZAJĘTE” i wysyła klientowi potwierdzenie.
import { wydarzenia, zmienTytul } from '../lib/icloud.mjs';
import { potwierdzenie } from '../lib/poczta.mjs';

export const config = { schedule: '@hourly' };

export default async function () {
  if (!process.env.ICLOUD_LOGIN || !process.env.ICLOUD_HASLO) return;
  for (const w of await wydarzenia('ZAJETE', 24)) {
    if (!w.numer || !w.email || !w.tytul.startsWith('CZEKA: ')) continue;
    await zmienTytul(w, w.tytul.replace('CZEKA: ', 'ZAJĘTE: ')); // najpierw tytuł, żeby mail nie wyszedł dwa razy
    await potwierdzenie(w.email, w.numer, w.dni[0]);
  }
}

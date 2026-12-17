// Wczytuje teksty z pliku JSON wskazanego w atrybucie data-json
// (domyślnie content.json — strona główna).
// Klucze mogą być zagnieżdżone, np. data-content="hero.tytul".
(function () {
  var skrypt = document.querySelector('script[data-json]');
  var plik = (skrypt && skrypt.getAttribute('data-json')) || 'content.json';

  function pobierz(obiekt, sciezka) {
    return sciezka.split('.').reduce(function (o, k) {
      return (o === undefined || o === null) ? undefined : o[k];
    }, obiekt);
  }

  function niepusty(t) { return t !== undefined && t !== null && String(t).trim() !== ''; }

  function el(tag, klasa, html) {
    var e = document.createElement(tag);
    if (klasa) { e.className = klasa; }
    if (html !== undefined) { e.innerHTML = html; }
    return e;
  }

  // Lista punktów z ptaszkiem (np. "Co oferujemy?")
  function rysujListe(ul, punkty) {
    ul.innerHTML = '';
    punkty.filter(niepusty).forEach(function (p) { ul.appendChild(el('li', '', p)); });
  }

  // Galeria zdjęć
  function rysujGalerie(box, zdjecia) {
    box.innerHTML = '';
    zdjecia.forEach(function (z) {
      if (!z || !niepusty(z.zdjecie)) { return; }
      var fig = el('figure', 'gallery-item');
      var img = document.createElement('img');
      img.src = z.zdjecie;
      img.alt = z.podpis || '';
      img.loading = 'lazy';
      fig.appendChild(img);
      if (niepusty(z.podpis)) { fig.appendChild(el('figcaption', '', z.podpis)); }
      box.appendChild(fig);
    });
  }

  // Karty cennika
  function rysujCennik(box, pakiety) {
    box.innerHTML = '';
    pakiety.forEach(function (p) {
      if (!p) { return; }
      var karta = el('div', 'price-card' + (p.wyrozniony ? ' price-card-featured' : ''));
      if (niepusty(p.odznaka)) { karta.appendChild(el('span', 'badge', p.odznaka)); }
      karta.appendChild(el('h3', '', p.nazwa || ''));
      if (niepusty(p.czas)) { karta.appendChild(el('p', 'price', p.czas)); }
      var ul = el('ul');
      rysujListe(ul, p.punkty || []);
      karta.appendChild(ul);
      if (niepusty(p.przycisk)) {
        var a = el('a', 'btn ' + (p.wyrozniony ? 'btn-primary' : 'btn-secondary'), p.przycisk);
        a.href = 'rezerwacja.html';
        karta.appendChild(a);
      }
      box.appendChild(karta);
    });
  }

  fetch(plik)
    .then(function (res) { return res.json(); })
    .then(function (tresci) {
      document.querySelectorAll('[data-content]').forEach(function (e) {
        var wartosc = pobierz(tresci, e.getAttribute('data-content'));
        if (wartosc === undefined) { return; }
        e.innerHTML = String(wartosc);
        // Puste pole w CMS = element ukryty
        e.hidden = !niepusty(wartosc);
      });
      document.querySelectorAll('[data-image]').forEach(function (e) {
        var wartosc = pobierz(tresci, e.getAttribute('data-image'));
        if (niepusty(wartosc)) { e.src = wartosc; }
      });
      var bloki = [['data-list', rysujListe], ['data-gallery', rysujGalerie], ['data-pricing', rysujCennik]];
      bloki.forEach(function (b) {
        document.querySelectorAll('[' + b[0] + ']').forEach(function (e) {
          var dane = pobierz(tresci, e.getAttribute(b[0]));
          if (Array.isArray(dane)) { b[1](e, dane); }
        });
      });
    });
})();

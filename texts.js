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
  function rysujListe(ul, punkty, sciezka) {
    ul.innerHTML = '';
    punkty.forEach(function (p, i) {
      if (!niepusty(p)) { return; }
      var li = el('li', '', p);
      li.setAttribute('data-cms', sciezka + '.' + i);
      ul.appendChild(li);
    });
  }

  // Galeria zdjęć
  function rysujGalerie(box, zdjecia, sciezka) {
    box.innerHTML = '';
    zdjecia.forEach(function (z, i) {
      var s = sciezka + '.' + i;
      if (!z || !niepusty(z.zdjecie)) { return; }
      var fig = el('figure', 'gallery-item');
      var img = document.createElement('img');
      img.src = z.zdjecie;
      img.alt = z.podpis || '';
      img.loading = 'lazy';
      img.setAttribute('data-cms', s + '.zdjecie');
      fig.setAttribute('data-cms-grupa', s);
      fig.appendChild(img);
      if (niepusty(z.podpis)) {
        var cap = el('figcaption', '', z.podpis);
        cap.setAttribute('data-cms', s + '.podpis');
        fig.appendChild(cap);
      }
      box.appendChild(fig);
    });
  }

  // Karty cennika
  function rysujCennik(box, pakiety, sciezka) {
    box.innerHTML = '';
    pakiety.forEach(function (p, i) {
      if (!p) { return; }
      var s = sciezka + '.' + i;
      function z(e, pole) { e.setAttribute('data-cms', s + '.' + pole); return e; }
      var karta = el('div', 'price-card' + (p.wyrozniony ? ' price-card-featured' : ''));
      karta.setAttribute('data-cms-grupa', s);
      if (niepusty(p.odznaka)) { karta.appendChild(z(el('span', 'badge', p.odznaka), 'odznaka')); }
      karta.appendChild(z(el('h3', '', p.nazwa || ''), 'nazwa'));
      if (niepusty(p.czas)) { karta.appendChild(z(el('p', 'price', p.czas), 'czas')); }
      var ul = el('ul');
      rysujListe(ul, p.punkty || [], s + '.punkty');
      karta.appendChild(ul);
      if (niepusty(p.przycisk)) {
        var a = el('a', 'btn ' + (p.wyrozniony ? 'btn-primary' : 'btn-secondary'), p.przycisk);
        a.href = 'rezerwacja.html';
        karta.appendChild(z(a, 'przycisk'));
      }
      box.appendChild(karta);
    });
  }

  function zastosuj(tresci) {
    document.querySelectorAll('[data-content]').forEach(function (e) {
      var klucz = e.getAttribute('data-content');
      e.setAttribute('data-cms', klucz);
      var wartosc = pobierz(tresci, klucz);
      if (wartosc === undefined) { return; }
      e.innerHTML = String(wartosc);
      // Puste pole w CMS = element ukryty
      e.hidden = !niepusty(wartosc);
    });
    document.querySelectorAll('[data-image]').forEach(function (e) {
      var klucz = e.getAttribute('data-image');
      e.setAttribute('data-cms', klucz);
      var wartosc = pobierz(tresci, klucz);
      if (niepusty(wartosc)) { e.src = wartosc; }
    });
    var bloki = [['data-list', rysujListe], ['data-gallery', rysujGalerie], ['data-pricing', rysujCennik]];
    bloki.forEach(function (b) {
      document.querySelectorAll('[' + b[0] + ']').forEach(function (e) {
        var sciezka = e.getAttribute(b[0]);
        var dane = pobierz(tresci, sciezka);
        if (Array.isArray(dane)) { b[1](e, dane, sciezka); }
      });
    });
  }

  // ===== Tryb podglądu w panelu CMS (strona otwarta z ?cms-podglad) =====
  if (/[?&]cms-podglad/.test(location.search)) {
    var styl = document.createElement('style');
    styl.textContent =
      '[data-cms]{cursor:pointer}' +
      '[data-cms]:hover{outline:2px dashed #39ff14;outline-offset:3px}' +
      '.cms-blysk{outline:3px solid #39ff14 !important;outline-offset:4px;transition:outline-color .3s}' +
      '.fade-in{opacity:1 !important;transform:none !important}';
    document.head.appendChild(styl);

    window.addEventListener('message', function (e) {
      if (e.origin !== location.origin || !e.data) { return; }
      if (e.data.typ === 'cms-dane') { zastosuj(e.data.dane); }
      if (e.data.typ === 'cms-przewin') { pokazElement(e.data.sciezka); }
    });

    // Kliknięcie w tekst / zdjęcie -> panel przewija do pola edycji
    document.addEventListener('click', function (e) {
      var cel = e.target.closest('[data-cms]');
      if (e.target.closest('a, button, form')) { e.preventDefault(); }
      if (!cel) { return; }
      e.preventDefault();
      e.stopPropagation();
      window.top.postMessage({ typ: 'cms-edytuj', sciezka: cel.getAttribute('data-cms') }, location.origin);
    }, true);
    document.addEventListener('submit', function (e) { e.preventDefault(); }, true);

    // Pole edycji w panelu -> podgląd przewija do elementu
    var pokazElement = function (sciezka) {
      var czesci = sciezka.split('.');
      var cel = null;
      while (czesci.length && !cel) {
        var s = czesci.join('.');
        cel = document.querySelector('[data-cms="' + s + '"], [data-cms-grupa="' + s + '"]');
        czesci.pop();
      }
      if (!cel || cel.hidden) { return; }
      cel.scrollIntoView({ behavior: 'smooth', block: 'center' });
      cel.classList.add('cms-blysk');
      setTimeout(function () { cel.classList.remove('cms-blysk'); }, 1500);
    };

    window.top.postMessage({ typ: 'cms-gotowy' }, location.origin);
    return;
  }

  fetch(plik)
    .then(function (res) { return res.json(); })
    .then(zastosuj);
})();

// ============================================================
// Podgląd strony w panelu CMS
// - obok pól widać prawdziwą stronę z wpisywanymi na bieżąco zmianami
// - kliknięcie tekstu/zdjęcia w podglądzie przewija panel do jego pola
// - kliknięcie w pole w panelu przewija podgląd do tego miejsca na stronie
// ============================================================
(function () {
  var STRONY = {
    'strona-glowna': 'index.html',
    'rezerwacja': 'rezerwacja.html',
    'regulamin': 'regulamin.html',
    'potwierdzenie': 'rezerwacja-potwierdzenie.html'
  };
  var aktywnaRamka = null;

  function czyZdjecie(t) { return typeof t === 'string' && /\.(jpe?g|png|webp|gif|svg|avif)$/i.test(t); }

  // Podmienia ścieżki zdjęć na adresy, które działają także dla świeżo wgranych plików
  function adresyZdjec(dane, getAsset) {
    if (Array.isArray(dane)) { return dane.map(function (d) { return adresyZdjec(d, getAsset); }); }
    if (dane && typeof dane === 'object') {
      var wynik = {};
      Object.keys(dane).forEach(function (k) { wynik[k] = adresyZdjec(dane[k], getAsset); });
      return wynik;
    }
    if (czyZdjecie(dane)) {
      try { return String(getAsset(dane)) || dane; } catch (e) { return dane; }
    }
    return dane;
  }

  function utworzPodglad(plikStrony) {
    return createClass({
      wyslij: function () {
        var ramka = this.ramka;
        if (!ramka || !ramka.contentWindow) { return; }
        var dane = this.props.entry.getIn(['data']);
        dane = dane && dane.toJS ? dane.toJS() : {};
        dane = adresyZdjec(dane, this.props.getAsset);
        ramka.contentWindow.postMessage({ typ: 'cms-dane', dane: dane }, location.origin);
      },
      componentDidMount: function () {
        // ramka podglądu Decap też nie może być tłumaczona przez przeglądarkę
        var dok = this.ramka && this.ramka.ownerDocument;
        if (dok && dok.documentElement) {
          dok.documentElement.setAttribute('lang', 'pl');
          dok.documentElement.setAttribute('translate', 'no');
          dok.documentElement.classList.add('notranslate');
        }
      },
      componentDidUpdate: function () { this.wyslij(); },
      componentWillUnmount: function () { if (aktywnaRamka === this.ramka) { aktywnaRamka = null; } },
      render: function () {
        var self = this;
        return h('iframe', {
          ref: function (el) { self.ramka = el; if (el) { aktywnaRamka = el; } },
          src: location.origin + '/' + plikStrony + '?cms-podglad=1',
          title: 'Podgląd strony',
          onLoad: function () { self.wyslij(); },
          style: { width: '100%', height: '100vh', border: '0', display: 'block' }
        });
      }
    });
  }

  Object.keys(STRONY).forEach(function (nazwa) {
    CMS.registerPreviewTemplate(nazwa, utworzPodglad(STRONY[nazwa]));
  });

  // ---------- Panel: znajdowanie pola po ścieżce, np. "cennik.pakiety.1.nazwa" ----------
  function etykieta(kontekst, nazwa) {
    var wzor = new RegExp('^' + nazwa.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '-field-\\d+$');
    var wszystkie = kontekst.querySelectorAll('label[for]');
    for (var i = 0; i < wszystkie.length; i++) {
      if (wzor.test(wszystkie[i].getAttribute('for'))) { return wszystkie[i]; }
    }
    return null;
  }

  function elementyListy(kontener) {
    // lista Decap: [nagłówek, pojemnik z elementami]
    var pojemnik = kontener.children[1];
    return pojemnik ? Array.prototype.slice.call(pojemnik.children) : [];
  }

  function znajdzPole(sciezka) {
    var kontekst = document;
    var ostatniaEtykieta = null;
    var czesci = sciezka.split('.');
    for (var i = 0; i < czesci.length; i++) {
      var c = czesci[i];
      if (/^\d+$/.test(c)) {
        var el = elementyListy(kontekst)[+c];
        if (!el) { break; }
        kontekst = el;
        ostatniaEtykieta = null;
      } else {
        var et = etykieta(kontekst, c);
        if (!et) { break; }
        ostatniaEtykieta = et;
        kontekst = document.getElementById(et.getAttribute('for')) || et;
      }
    }
    if (kontekst === document) { return null; }
    var pole = kontekst.matches && kontekst.matches('input, textarea') ? kontekst
      : kontekst.querySelector('input:not([type=hidden]), textarea');
    var ramka = (ostatniaEtykieta || kontekst).closest('[aria-label$=" field"]') || kontekst;
    return { pole: pole, ramka: ramka };
  }

  function widoczny(el) { return el && el.getClientRects().length > 0; }

  // Rozwija zwinięte sekcje i elementy list, aż pole będzie widoczne
  function rozwin(el, gotowe, proba) {
    proba = proba || 0;
    if (widoczny(el) || proba > 8) { return gotowe(); }
    var ukryty = null;
    for (var n = el; n && n !== document.body; n = n.parentElement) {
      if (!widoczny(n)) { ukryty = n; }
    }
    var przycisk = ukryty && ukryty.parentElement && ukryty.parentElement.querySelector('button');
    if (!przycisk) { return gotowe(); }
    przycisk.click();
    setTimeout(function () { rozwin(el, gotowe, proba + 1); }, 120);
  }

  function pokazPole(sciezka) {
    var cel = znajdzPole(sciezka);
    if (!cel) { return; }
    rozwin(cel.ramka, function () {
      cel.ramka.scrollIntoView({ behavior: 'smooth', block: 'center' });
      cel.ramka.style.transition = 'box-shadow .3s';
      cel.ramka.style.boxShadow = '0 0 0 3px #39ff14';
      setTimeout(function () { cel.ramka.style.boxShadow = ''; }, 1600);
      if (!cel.pole && document.activeElement && document.activeElement.blur) { document.activeElement.blur(); }
      if (cel.pole) {
        setTimeout(function () {
          cel.pole.focus({ preventScroll: true });
          // kursor na końcu tekstu
          var naKoniec = function () {
            try { var d = cel.pole.value.length; cel.pole.setSelectionRange(d, d); } catch (e) {}
          };
          naKoniec();
          setTimeout(naKoniec, 50);
        }, 350);
      }
    });
  }

  window.addEventListener('message', function (e) {
    if (e.origin !== location.origin || !e.data) { return; }
    if (e.data.typ === 'cms-edytuj') { pokazPole(e.data.sciezka); }
  });

  // ---------- Panel -> podgląd: z klikniętego pola wyznacz ścieżkę ----------
  function sciezkaPola(el) {
    var czesci = [];
    for (var n = el; n && n !== document.body; n = n.parentElement) {
      var m = n.id && /^(.+)-field-\d+$/.exec(n.id);
      if (m) { czesci.unshift(m[1]); continue; }
      // element listy: rodzic jest pojemnikiem elementów listy
      var lista = n.parentElement && n.parentElement.parentElement;
      if (lista && lista.id && /-field-\d+$/.test(lista.id) && lista.children[1] === n.parentElement &&
          (lista.closest('[aria-label$=" field"]') || {}).getAttribute &&
          lista.closest('[aria-label$=" field"]').getAttribute('aria-label') === 'list field') {
        var idx = Array.prototype.indexOf.call(n.parentElement.children, n);
        // lista pojedynczych pól (np. punkty) — pomiń nazwę pola wewnątrz
        if (n.querySelectorAll('label[for]').length === 1 && czesci.length) { czesci.shift(); }
        czesci.unshift(String(idx));
      }
    }
    return czesci.join('.');
  }

  window.cmsSciezkaPola = sciezkaPola;
  document.addEventListener('focusin', function (e) {
    if (!aktywnaRamka || !aktywnaRamka.contentWindow) { return; }
    if (!e.target.closest || !e.target.closest('[aria-label$=" field"]')) { return; }
    var s = sciezkaPola(e.target);
    if (s) { aktywnaRamka.contentWindow.postMessage({ typ: 'cms-przewin', sciezka: s }, location.origin); }
  });
})();

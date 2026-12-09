# Locomotion: obserwacje czasu (C64 PAL)

Zrodlo: zdekodowany plik `tools/unpacked_game.bin`, pochodzacy z programu C64
w repozytorium; adresy mozna odtworzyc przez `python3 tools/dis2.py ADRES ILOSC`.
Katalog Drive zawiera generowane przez Restore 64 listingi dla tych wydan C64,
a nie zrodlo wersji Amiga. Nie sa to pomiary z filmu.

- `$6A56–$6A5B` wybiera wartosc `$6C17` z tabeli `$6C11`: 6, 5, 4, 3, 2, 1,
  0. `$6A9C–$6AA3` inicjalizuje liczniki `$3F` i `$3C`.
- W przerwaniu `$6E05–$6E1D`, jesli warunek przyspieszenia nie jest aktywny,
  `DEC $3F` bramkuje jednoczesnie spawner, ruch i pozostale procedury. Dla
  niezerowej wartosci N krok symulacji wypada co N przerwan. Dla PAL 50 Hz
  jest to N/50 s; nie N/100 s. Warunkowa sciezka `$6DF5–$6E02` omija to
  oczekiwanie, ale nie jest dowodem na mnoznik turbo wersji Amiga.
- `$6A88–$6A92` inicjalizuje losowo licznik `$6C7E` dla stacji; `$6AB3`
  zmniejsza te liczniki podczas prob spawnu (tempo dodatkowo zalezne od
  `$3D`). Nie ma podstaw, by przyjac staly czas do pierwszego migniecia.
- `$6ADF–$6AE1` wpisuje 100 do `$6C6A`; `$6BA0–$6BAA` zmniejsza go na
  kroku symulacji, a `$6BAF–$6BD6` przy wartosci 1 uruchamia `$6AE5`.
  Od rozpoczecia tego stanu do proby materializacji A1 (N=2) wychodzi ok.
  99*2/50 = 3,96 s PAL bez turbo; to nie obejmuje wczytywania dyskietki,
  czasu przed pierwsza zapowiedzia ani nie dowodzi takiego samego czasu Amigi.
- Przed pomiarem filmu remake mial sztuczny timer pierwszej zapowiedzi 2 s
  symulacji i zapowiedz 2–2,8 s symulacji. Przy NORMAL_PACE=0,75 dawalo to
  odpowiednio ok. 2,67 s i 2,67–3,73 s rzeczywiste, bez ladowania. Nowsza
  korekta na podstawie filmu jest opisana ponizej; nie jest to emulacja C64.

Nie skalowac automatycznie wszystkich poziomow na podstawie powyzszego:
remake ma inny spawner (tylko jedna jednoczesna zapowiedz), stoper i ruch,
zas film referencyjny jest wersja Amiga. Brak dostepu do klatek longplaya
uniemozliwia pomiar jego tempa i oddzielenie turbo od normalnej gry.

## Pomiar filmu Amiga (plik 360p z Drive, A1)

Probkowanie klatek z czasu nagrania, nie od klikniecia START ani ladowania:
- plansza jest widoczna ok. 01:14, litera stacji B zaczyna migac ok. 01:19;
- pociag pojawia sie na B ok. 01:26, poczatek odjazdu ok. 01:34–01:35.
  Zapowiedz wynosi wiec ok. 6–7 s, postoj ok. 8–9 s w tym fragmencie.
  Mozliwe jest przyspieszanie/edycja nagrania, dlatego to oszacowanie dla
  tego przykladu, nie dowod jednakowych stalych we wszystkich poziomach.
- W przyblizeniu 01:45,5–01:49,5 pociag przesuwa sie wzdluz gornej prostej
  z x~112 do x~216 w obrazie o szerokosci 640 px, tj. ~26 px/s lub ~0,4
  kafla/s (przy odleglosci srodkow kafli ~64 px). Aktualne tempo remake'u
  wynosi srednio ok. 0,44 kafla/s przy NORMAL_PACE=0,75 i typowym speed=0,6;
  nie zmieniano go ponownie bez pomiaru innych odcinkow i stanu turbo.
- W tym fragmencie licznik spada mniej wiecej z 133 do 129 przez kilkanascie
  sekund; nie jest to dowod, ze zawsze odlicza 1 na sekunde rzeczywista.
  Kod C64 `$7008–$7014` odejmuje liczbe aktywnych pociagow od akumulatora,
  a nie czas scienny. Mechanika zegara Amigi i jego zachowanie przy roznej
  liczbie pociagow wymaga osobnego pomiaru; w remake'u dotad jest inne.
- Przejrzano probki calego filmu co 20 s oraz geste klatki wybranego odcinka;
  nie ustalono, czy predkosc zalezy od odleglosci do celu ani kiedy trzymane
  bylo turbo. Nie nalezy twierdzic, ze to potwierdzono.

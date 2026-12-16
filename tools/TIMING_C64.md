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

## Dodatkowe sprawdzenie koncowki filmu LemonAmiga i turbo

Material to 17:22 playthrough LemonAmiga, nie 4:45:55 longplay. Przyklady
wybrane z koncowki, probkowanie co 2 sekundy; ponizsze czasy sa czasem
nagrania, a pozycje pikselami obrazu 640x360, wiec to pomiary przyblizone:
- 16:20 (980 s): dolny licznik ~241; 16:30 (990 s): ~205. Spadek ok.
  36 jednostek na 10 s nagrania (w tym rozne ilosci pociagow i kolizja).
  Miedzy 16:30 a 16:42 licznik ~205 -> ~166, czyli ok. 3,25 jednostki/s.
  To tempo licznika w danej sytuacji, nie bezposredni pomiar mnoznika turbo.
- Niebieski pociag w poblizu prawej krawedzi jest ok. (609,185) w 16:20
  i ok. (609,320) w 16:22; przejechal ok. 135 px pionowo w 2 s, czyli
  ~67 px/s. Przy ok. 64 px na kafel to ~1,05 kafla/s w tym fragmencie.
  Na pierwszym poziomie w 01:45,5–01:49,5 mierzono ~26 px/s = ~0,4 kafla/s.
  To rozne poziomy i nagranie ma montaz/przyspieszone fragmenty; nie mozna
  z tych liczb dowiesc ani konkretnego mnoznika turbo ani tempa normalnego.
- Automatyczna transkrypcja YouTube podaje wypowiedz o turbo: "speeds up
  the trains another 200%", a pozniej o zegarze: "time will also speed up
  double". Pierwsza fraza jest niejednoznaczna (200% predkosci czy o 200%
  wiecej), druga wyraznie wskazuje 2x dla zegara. Transkrypcja moze miec
  bledy; bez niezaleznego porownania nie twierdzimy, ze potwierdza 2x dla
  pociagow. W remake'u turbo obecnie skaluje cala symulacje 2x.

## Nagranie C64 dostarczone pozniej (4:13, 320x208)

Nagranie zaczyna sie juz na planszy; nie znamy czasu od START. Proby obrazu
co 3 s (rzeczywiste srodki przedzialow to ok. 13,5, 16,5 i 19,5 s): bialy
pociag na dolnej prostej jest przy x~29, 104, 179. To ok. 25 px/s; odstep
sasiednich pionowych osi planszy ~50 px, czyli ok. 0,5 jednostki planszy/s.
Pociag dojezdza i licznik zmienia 05 na 04 ok. 26 s; nastepny pociag
pojawia sie ok. 34–35 s. Obraz 240p i ewentualna obrobka nagrania
ograniczaja dokladnosc. Nie mozna na jego podstawie gwarantowac, ze kazda
wylosowana trasa zakonczy sie przed nastepnym miganiem.

Remake przywraca wczesniejsze tempo glownej symulacji 1,0 (zamiast 0,75),
zostawiajac opcjonalne turbo 2x. Ostrzezenie trwa 4–4,4 s symulacji, postoj
4 s, na A1 po pierwszym pojawieniu jest 24–26 s do kolejnej zapowiedzi;
pozniej stosowane jest dotychczasowe tempo ruchu. Jest to przyblizenie
nagrania, nie dokladne odtworzenie mechanizmu C64. Tempo standardowe A1
0,54–0,69 jednostki/s zalezy od losowej predkosci pociagu.

## Korekta pomiaru nagrania C64 (4:13)

W poprzedniej notatce blednie przyjeto ~50 px na kafel: plansza 10-kolumnowa
ma szerokosc ~240 px w obrazie, wiec kafel to ~24 px. Na dolnej prostej
pociag jest przy x~29, 104, 179 na probkach oddalonych o 3 s: ~25 px/s,
czyli ~1,04 kafla/s, nie ~0,5. To jeden pociag i jeden fragment nagrania,
bez pewnosci co do ewentualnego przyspieszenia obrazu. W remake A1 predkosc
wynosila srednio 0,615 kafla/s, wiec wspolczynnik ruchu 1,65 daje ok. 1,01;
to przyblizenie, nie dowod, ze pozostale poziomy maja identyczny wspolczynnik.
Nie przyspiesza to zegara, spawnienia ani efektow.

Probki co 0,5 s poczatku filmu: pociag widoczny ok. 4,5 s, stoi do ok.
7,5 s, ruch wyrazny ok. 8 s; przyblizony postoj 3–3,5 s. Remake ma teraz
3 s zamiast 4 s; nagranie rozpoczyna sie na juz widocznej planszy, nie przy
START. Pozostale dwa filmy Drive sa ponad limitem pobierania 100 MiB. Proba
uruchomienia podanej witryny w przegladarce sandboxa zakonczyla sie bledem
ERR_CONNECTION_CLOSED; nie twierdzimy, ze zagralismy w emulatorze.

## 50h87 — przejscie na orientacyjne tempo Amigi

Priorytetem jest teraz prosba o wolne normalne tempo z zegarem w sekundach,
nie predkosc obliczona dla innego filmu C64. Mierzony fragment A1 Amigi
(01:45,5–01:49,5, plansza 640x360) dawal ~0,4 kafla/s; stan turbo i montaz
nie sa znane. Nowy mnoznik 0,65 daje w A1 ok. 0,35–0,45 kafla/s,
srednio ok. 0,40. To przyblizenie, nie ustalenie stanu turbo oryginalu.

Zapowiedz stacji skrocono na prosbe gracza do 2–2,4 s symulacji; wczesniejszy
pomiar 6–7 s w jednym ujeciu Amigi (01:19–01:26) nie potwierdza tej liczby,
a zrodel roznicy nie mozna ustalic z posiadanych klatek. Postoj 3 s pozostaje
bez zmiany, za to usunieto specjalna 24–26 s przerwe pierwszego spawnu z C64;
wszystkie spawny uzywaja istniejacej ogolnej formuly 2,6–5,42 s po pojawieniu.

Przyjeto trzy wybierane kliknieciem tryby 1x/2x/4x jako PROPOZYCJE zgodna z
obserwacja uzytkownika, nie potwierdzony pomiar wersji Amiga. Symulacja i zegar
przyspieszaja razem, 1 sekunda gry to 1 sekunda rzeczywista tylko przy 1x.
Koniec poziomu pozostaje 1,2 s czasu rzeczywistego. W probie Playwright
1,2 s rzeczywiste dawalo 1,20 / 2,40 / 4,87 s symulacji i zegara.
A1 bylo wykonalne w 30/30 probach przy idealnym routingu bez kolizji;
to jedynie test mozliwosci, nie gwarancja balansu pozostalych plansz.

## 50h88 — licznik jako cykle, nie sekundy

Uzytkownik doprecyzowal przyklad: na Amidze A1 ma 135, zas A3 ma 270 i po
ukonczeniu zostaje ok. 100 (poprzednio w rozmowie pomylono A3 z A7). Brak
pomiaru czasu trwania tego przejazdu i stanow przyspieszenia, wiec nie jest
on dowodem konkretnej czestotliwosci licznika. A1 i A3 ustawiono na wartosci
referencyjne; pozostale limity pozostaja z danych zrodlowych, zamiast ich
nieuzasadnionego proporcjonalnego przeliczania.

Roboczo licznik wszystkich plansz odejmuje 0,5 cyklu na sekunde symulacji:
tryby 1x/2x/4x daja odpowiednio ok. 0,5/1/2 cykli na sekunde rzeczywista.
Przejazd, spawny i licznik zmieniaja tempo razem, zatem turbo nie zabiera
wiecej cykli na identyczny przejazd. UI pokazuje cykle jako liczbe, nie mm:ss.
Realny czas gry dla danego limitu jest dwukrotnie wiekszy niz w 50h87.
Pomiary przegladarki: po 1,2 s sciennych ubytek ~0,61/1,20/2,40 cyklu.
30 testow A3 przy idealnym routingu i bez kolizji: zostalo 206–220, mediana
213 cykli, nie ~100; to test gornego pulapu zapasu, nie odtworzenie gry
czlowieka. Dalsza kalibracja wymaga porownania rzeczywistej trasy i tempa
z nagraniem, bez twierdzenia ze ten model juz wiernie odtwarza Amige.

## 50h89 — korekta poziomu

Uzytkownik poprawil powyzsza informacje: 270 dotyczy A2, nie A3 ani A7.
A1 = 135, A2 = 270, A3 wraca do 250 z danych zrodlowych. Tempo licznika
bez zmian. W 30 symulacjach A2 z idealnym routingiem, bez kolizji, pozostalo
215–228 cykli (mediana 222); nie dowodzi to zgodnosci z przejazdem czlowieka.

## 50i00 — korekta po obserwacji gracza

Na prosbe gracza zapowiedz wynosi dokladnie 4 s symulacji, a postoj po
pojawieniu nadal 3 s; ochrona trwa lacznie 6,2 s (wczesniej 6,8). Predkosc
wszystkich robotow na planszy jest rowna i o 10% wyzsza niz w 50h99: A1 ok.
0,44 kafla/s w trybie 1x. Po pojawieniu pociagu kolejna zapowiedz zaczyna
sie po 6 + 2*traffic + losowe 0–7 s, a jej miganie trwa dalsze 4 s.
Zegar ubywa 0,45 zamiast 0,5 jednostki na sekunde symulacji, czyli limit
wystarcza na ok. 11% wiecej czasu przy tym samym tempie; liczby startowe
poziomow nie zostaly zmienione. Ruch i zegar nadal przyspieszaja razem.

Kontrolny test 50 losowan na poziom, z idealnym routingiem bez kolizji:
wczesniej A1/A2 sredni odstep pierwszych pojawien ~6,2/~6,5 s i srednia
liczba aktywnych ~2,50/~2,92; teraz odpowiednio ~13,46/~14,02 s i
~1,97/~1,52. Na A2 w tych probach jeden robot jechal srednio przez lacznie
ok. 63 s (niekoniecznie jednym nieprzerwanym odcinkiem). A1 i A2 zaliczono
50/50 prob; po jednym idealnym losowaniu pozostale plansze tez wykonalne.
To NIE jest pomiar pelnej ludzkiej gry ani potwierdzenie wiernosci Amigi.

## Analiza kodu C64: budzet, losowosc i koszt aktywnych pociagow

Ponizsze ustalenia wynikaja z dezasemblacji `tools/unpacked_game.bin` i danych
`tools/deparsed/LOCOMOTION_DATA{A-L}.bin`, nie z oryginalnego kodu zrodlowego
z komentarzami. Polecenia kontrolne: `python3 tools/dis2.py 86ba 27`,
`python3 tools/dis2.py 86f0 25`, `python3 tools/dis2.py 7002 30`,
`python3 tools/dis2.py 71f1 12`. Nie jest to dowod zachowania wersji Amiga.

- Rekord poziomu wskazuje plansze oraz parametry, m.in. liczbe zamowien
  (w1) i parametr czasu na zamowienie (w2). `$86F3–$870A` wczytuje je
  odpowiednio do `$14` i `$888E`. `$86BA–$86DC` ustawia trzy dziesietne
  cyfry `$10,$11,$12` na 0,2,0 i dodaje 1 dokladnie w1*w2 razy, przez
  procedure dziesietnego dodawania `$86DD`. `$6A29` kopiuje cyfry do
  licznika gry `$6C1F..$6C21`. Zatem **limit poczatkowy = 20 + w1*w2**
  (dla normalnych wartosci w zakresie trzech cyfr), nie samo w1*w2.
  To koryguje zalozenie skryptu eksportujacego `build_c64_boards.py` i
  pola `time` w `levels.json`: pomijaja stala 20. Jednostki sa licznikiem
  gry, a nie bezwarunkowo sekundami zegara sciennego.
- Przyklady z DATAA: A1: 5*25+20=145, A2: 10*25+20=270, A3:
  10*25+20=270, A4: 10*23+20=250, A5: 10*20+20=220,
  A6: 10*22+20=240, A7: 15*21+20=335, A8: 15*18+20=290,
  A9: 15*20+20=320. W szczegolnosci A1=145 dla tego pakietu C64 rozni sie
  od zgloszonego 135 w Amidze; nie nalezy bez sprawdzenia nadpisywac
  ustawienia Amigi wartoscia z innej wersji.
- W samej powyzszej procedurze nie ma mierzenia torow, liczby stacji ani
  losowania: limit wynika z pol wpisanych w rekordzie poziomu. Liczba stacji
  i dlugosc torow mogly wplynac na RECZNIE DOBRANY parametr w2 przez autora,
  ale nie widac tu automatycznej formuly od geometrii. Ta sama plansza A1
  uzywana jest np. w A1, A4 i A7 z innymi w1/w2. Prawdopodobne zwiazki w2
  z rozmiarem planszy nie dowodza obliczania na podstawie torow.
- `$6802–$680C` inicjalizuje stan generatora z rejestrow obrazu VIC-II
  `$D012/$D011`; `$71F1–$7207` pobiera bajt spod adresu w `$58/$59`,
  przesuwa ten wskaznik i XOR-uje z licznikami `$5A/$5B`. Nie jest to
  standardowy generator z jednym stalym ziarnem; wynik zalezy od odczytanego
  stanu i kolejnych wywolan. `$6A88–$6A92` i `$6AD4–$6AD9` uzywaja go do
  licznikow stacji: losowosc dotyczy wiec terminow zapowiedzi, nie
  poczatkowego budzetu. Nie wyciagamy wniosku o niezaleznym rozkladzie
  ani o dokladnej repetytywnosci pomiedzy uruchomieniami bez emulacji.
- Zegar `$7002–$7052` odejmuje od akumulatora `$56` licznik `$6C25`.
  Ten licznik jest inkrementowany po materializacji (`$6B70`), a
  dekrementowany przy dostawie/kolizji (`$7573`, `$716B–$716E`). Przy
  przejsciu akumulatora ponizej zera jest on ustawiany na 49 i licznik
  planszy spada o 1. Jesli `$6C25=0`, zegar nie ubywa; dla stalej liczby
  n > 0 jedna jednostka schodzi co ceil(50/n) krokow symulacji (reszta
  jest odrzucana). W normalnym PAL A1, przy 25 krokach/s, orientacyjnie
  oznacza to dla 1/2/3 aktywnych: 0,5/1/1,47 jednostki/s. Turbo i inna
  konfiguracja poziomu zmieniaja czestotliwosc krokow. W C64 licznik wiec
  uwzglednia LICZBE aktywnych pociagow, a nie bezposrednio dlugosc toru;
  pociag bedacy dluzej na planszy posrednio zwieksza koszt czasu. Aktywnosc
  od materializacji nie dowodzi rozpoczecia liczenia dopiero od ruchu.
- Remake w 50i00 odejmuje stale 0,45 na sekunde symulacji po pierwszym
  ruchu, niezaleznie od liczby robotow. Nie odtwarza opisanej mechaniki C64;
  zmiana na nia wymagalaby osobnej kalibracji wobec Amigi i regresji.

## 50i01 — wdrozenie licznika C64

Remake stosuje inicjalny limit C64 `20 + orders*w2` (A1=145, A2=270;
zastapiono poprzednie osobne wartosci Amiga). Skrypt eksportu poprawiono,
a dane poziomow powiekszono o brakujace 20. Na pustej planszy licznik stoi;
od materializacji kazdy zywy robot, rowniez podczas postoju na stacji,
obciaza akumulator C64 49..0; po przepelnieniu odejmowane jest 1 i reszta
jest odrzucana. Kroki zegara maja czestotliwosc PAL 50/N, gdzie N pochodzi
z zapisanego dzielnika poziomu, takze podczas turbo zgodnie z symulacja.
Czas ladowania, sama zapowiedz stacji i martwe roboty nie sa liczone.
Trener nieskonczonego czasu zatrzymuje licznik. Poziom uzytkownika domyslnie
ma dzielnik 2. Zachowano dotychczasowe tempo ruchu, generator i pipeline
pojawiania: NIE sa to pelne procedury ruchu i spawnow oryginalnego C64.

Regresja: jednostkowe 0, 1, 2, 3, 4 roboty, przelaczanie trenera, przegrana,
postoj i smierc, rozne dzielniki; A1 i A2 po 30/30 idealnych przejazdow.
Przy idealnych trasach i jednym losowaniu na poziom 104/108 zaliczone;
D2, D5, E2, E5 zabraklo odpowiednio 1, 2, 1, 2 dostaw. Ten sygnal nie
wykazuje niewykonalnosci wszystkich losowan, ale oznacza ryzyko balansu:
oryginalny zegar polaczony z obecna predkoscia i generatorem moze zabrac
zbyt wiele czasu. Nie zmieniano tego zegara ani limitow, by sztucznie
poprawic wynik, i nie twierdzimy, ze to pelne odtworzenie C64.

## 50i02 — predkosc wzgledem licznika C64

Sprawdzono pliki w `prg/` oraz `asm/`: to pliki wykonywalne/dane PRG,
nie tekstowy kod zrodlowy. `asm/FLT-LOCOMOTION+2.PRG` ($0801) to ten,
z ktorego wczesniejsze skrypty odtworzyly `unpacked_game.bin`;
`asm/LOCOMOTION DATAA.PRG` i pozostale pliki DATA sa osobnymi danymi.
`prg/LOCOMOTION   [I].PRG` ($0801) i `prg/LOCOMOTION IFFL!.PRG` ($1901)
sa innymi obrazami; nie udalo sie tu niezaleznie rozpakowac i porownac
ich kodu, wiec ponizsze adresy odnosza sie do obrazu FLT, nie dowodza
zgodnosci wszystkich wersji. Proba wczesniejszej dekompresji DATA za
pomoca `depack4.py` zakonczyla sie bledem emulatora, a pliki wynikowe
nie zostaly uzyte jako nowe potwierdzenie.

W tym obrazie `$6E0E–$6E1A` wywoluje ruch `$750E` oraz licznik `$7002`
w tym samym logicznym kroku. W zwyklym kroku trasy `$75F0–$7642` bity
kierunku zmieniaja pozycje o jeden piksel; `$6E05–$6E0C` wyznacza okres
logicznego kroku. W PAL A1 i A2 maja dzielnik 2, tj. ok. 25 krokow i
pikseli/s na prostej, co przy 24 px/kafel daje 25/24 = 1,042 kafla/s.
To zgadza sie z oszacowaniem ~25 px/s w nagraniu C64 opisanym wyzej.
Poprzednie 50i01 stosowalo ~0,44 kafla/s przy liczniku C64: 2,37 razy
wolniej, wiec transport kosztowal nieproporcjonalnie duzo jednostek czasu.

50i02 stosuje jednostajna predkosc robotow 50 / dzielnik / 24 kafla/s,
z zachowaniem implementacji lukow i zwrotnic remake'u. Nie jest to pelna
emulacja tablic toru C64 ani zmiana spawnera. Budzet A2 nadal wynosi 270
JEDNOSTEK LICZNIKA, nie sekund; licznik wciaz zalezy od liczby aktywnych
robotow i stoi, gdy nie ma zadnego. 1x/2x/4x skaluja ruch i zegar razem.
Ochrona pozostaje przez 3 s postoju i ok. 1,4 kafla po odjezdzie, zamiast
trwac dodatkowo 3,2 s przy nowej wyzszej predkosci.

Test przegladarki i kodu: 25 px na prostej przez sekunde symulacji A2;
sprawdzone dzielniki i jednakowa predkosc wszystkich 108 poziomow, kolejka,
kolizje, ochrona i zegar. Idealne trasy bez kolizji: A1 i A2 po 30/30,
A2 pozostalo 202–224 jednostek, mediana 213; kazdy z 108 poziomow
ukonczony w jednym idealnym losowaniu. To nie jest ludzka gra ani dowod,
ze budzet bedzie zawsze wystarczal przy bledach lub innych losowaniach.

## 50i03 — spokojny poczatek A1 i krotsze miganie

Na prosbe uzytkownika zapowiedz stacji trwa teraz 2,5 zamiast 4 sekund
symulacji. Pierwsza przerwa na A1 wynosi 24–26 s od pojawienia pierwszego
pociagu do nastepnej zapowiedzi; potem jest jeszcze 2,5 s zapowiedzi.
Dotyczy tylko pierwszego pociagu kampanii A1. Kolejne pociagi i inne poziomy
korzystaja z dotychczasowego generatora. To nie jest blokada na dostawe:
przy niepoprawnej trasie, zatrzymaniu albo kolizji nastepny pociag nadal
sie pojawi. Jest to kalibracja do obserwacji uzytkownika i wczesniejszego
nagrania, nie dowod wzoru oryginalnego C64.

Test 100 powtarzalnych losowan remake'u: pierwszy B→A przy idealnym wyborze
trasy i bez kolizji dociera po 21,25 s od pojawienia; nastepne miganie
rozpoczyna sie 2,77–4,75 s po dostawie. Test obejmuje rowniez zatrzymanego
pierwszego robota, by nie zakleszczyc generatora. W przegladarce przyklad:
sygnal 2,02, pojawienie 4,53, dostawa 25,77, kolejny sygnal 28,53,
pojawienie nastepnego 31,05 s; poczatek pomiaru to gra, nie ladowanie.
100/100 dotyczy WYŁĄCZNIE symulacji remake'u, nie nowych prob na C64.
A1/A2 po 30/30 i 108/108 jednego idealnego przejazdu kazdej planszy;
rzeczywiste sterowanie moze byc wolniejsze.

Restore64: witryna nie jest osiagalna z tego srodowiska (SSL connection
error), nie wygenerowano nowego listingu. Odczytano dostepne na Drive
istniejace wyniki Restore64: FLT ma 1517 bajtow rozpoznanego kodu z 53549,
IFFL tylko 178 z 30312, a [I] 12736 z 38463. Listing FLT pokazuje
rozpakowany etap intro, a IFFL w znacznej czesci dane; nie sa one same
wystarczajacym dowodem oryginalnego opoznienia spawnu. Pozostala analiza
procedur pochodzi z istniejacego zrzutu `unpacked_game.bin`.

## Ponowne uruchomienie depackera DATA A–L

`tools/depack4.py` poprawiono: symulowany powrot z KERNAL musi odtworzyc
6502 RTS (adres ze stosu + 1), a zakonczenie dekompresji nalezy wykrywac
na `$CFC2`, bezposrednio po powrocie z `$B500`; `$CFC3` to argument
instrukcji, nie adres powrotu. Wczesniejszy blad na `$914A` i pozniejsze
zapetlenie wynikaly z tych dwoch bledow skryptu, nie z plikow DATA.

Wszystkie oryginalne `asm/LOCOMOTION DATA{A-L}.PRG` przechodza depacker
z glownego programu. Dla kazdego sprawdzono zapis wszystkich 456 bajtow
(3 plansze po 80 bajtow oraz 9 rekordow po 24 bajty), zamiast polegac na
resztkach starej pamieci; wynik DATAA jest identyczny ze zrzutem gry na
calym tym zakresie. Plansze porownano po bajtach, gdyz nazwy A1/A2/A3 w
grywalnym eksporcie nie musza odpowiadac stalej kolejnosci blokow pliku.

`python3 tools/verify_c64_data.py` sprawdza 36 plansz oraz rekordy 108
poziomow (wyjscie 1 oznacza wykryta roznice). Wynik: jedyna roznica to B8:
oryginal ma 20 zamowien i 7 jednostek na zamowienie, czyli 160 z poczatkowym
bonusem 20; gra ma 300. Poziom zmieniono CELOWO w buildzie 50ec po zgloszeniu,
ze przy owczesnej symulacji idealna gra nie miescila sie w budzecie (wtedy
140→280, przed pozniejszym dodaniem 20). Wniosek o niewykonalnosci dotyczyl
OWCZESNEGO silnika i nie dowodzi niewykonalnosci teraz. Nie nadpisywano go
bez osobnej oceny, bo byl wczesniej poprawka na zgloszenie gracza.
Pozostale porownane wartosci czasu, liczby zamowien, kolizji, limitu,
dzielnika, traffic i speed zgadzaja sie z obecnym mapowaniem eksportu.
Mapowanie traffic i speed jest przyblizeniem webowej symulacji, nie dowodem
identycznego generatora ani tempa; dane liczbowe nie rozstrzygaja np.
odstepu pierwszego pociagu A1. Automatyczna regresja:
`python3 -m unittest discover -s tools -p test_depack4.py -v`.

## 50i04 — fundament weryfikacji 1:1 (nie pelne wdrozenie)

Cel: oryginalne zachowanie logiczne C64 przy 1x, z interpolowanym
renderingiem i turbo 2x/4x jako dodatkiem. Aktualny remake wciaz nie jest
1:1: ma sztuczny specjalny odstep pierwszego pociagu A1, stala zapowiedz
2,5 s, trzysekundowy postoj i pojedynczy pipeline, podczas gdy C64 ma
liczniki stacji, inna sekwencje i generator bajtow. Nie uznawac zgodnosci
z sama predkoscia prostej lub przebiegiem ghost za dowod zgodnosci klikow.

Nowy eksperymentalny port `$6AB3`, `engine/c64Spawner.ts`, NIE jest jeszcze
podlaczony do rozgrywki: najpierw trzeba odtworzyc inicjalizacje i RNG,
rezerwacje/zwalnianie slotow, `$6B6A`, miganie `$6BA0/$6BAF`, tworzenie
pociagow i ich docelowe stacje, ruch po tablicach, kolizje oraz porzadek
wywolan w przerwaniu. Narzedzie `tools/c64_spawn_oracle.py` wykonuje REALNY
kod 6502 z `unpacked_game.bin` w repozytoryjnym emulatorze, podstawiajac
te same bajty losowe w `$71F1`; 41 roznych przypadkow, 12300 wywolan,
porownuje wszystkie liczniki, kolejke, kierunek, rezerwacje i bajty losowe
z portem. Jest to izolowany test jednej procedury, nie test calej gry ani
weryfikacja rzeczywistego rozkladu RNG. `c64_clock_oracle.py` wykonuje
oryginalny `$7002` dla 1800 zmiennych liczb pociagow; model arytmetyki
zgadza sie co krok, ale nie zweryfikowano kolejnosci w calej petli.

Skala: oryginalny kafel ma 24 piksele, a webowy `CELL` to niezalezna
wielkosc renderowania. Wzor prostej wyraza predkosc w kaflach/s jako
50 / dzielnik / 24; zastapiono dzielenie przez webowy CELL jawna stala
C64_TILE_PIXELS=24 (obecnie wynik jest ten sam). Ruch na lukach i etapach
stacji wymaga porownania sladow w czasie, nie zalozenia ze prosta wystarcza.
Nastepny etap: integrowac pelny spawner i zegar we wspolnym kroku PAL,
testowac identyczne ziarna i klikniecia co tick, a dopiero po potwierdzeniu
wlaczyc do silnika bez psucia turbo, trainerow i kolizji.

## Kontynuacja portu rozgrywki 1:1 — RNG, zapowiedzi i interpreter trasy

To nadal etap prac, nie gotowa wersja gry. Nowe klasy sa odizolowane od
obecnego silnika, dlatego nie zmieniono jeszcze jego zachowania ani nie
uznano poprzedniego 50i04/50i03 za 1:1. Wyniki porownano z wykonaniem
rzeczywistych fragmentow z `unpacked_game.bin` w `tools/emu6502.py`:

- `$71F1`: `c64Random.ts` czyta kolejne bajty pamieci C64, XOR z dwoma
  licznikami 8-bit i inkrementuje wskaznik. 12 288 porownanych wywolan
  uwzglednia przejscie strony i licznikow przez zero. Nie jest to zastapione
  `Math.random` ani tylko liczba seed; wymagany jest poprawny biezacy obraz
  pamieci. Inicjalne $58/$5A wynikaja z odczytu rastra, $59=68, $5B=$D011.
- `$6BAF` na kazdej klatce PAL i `$6BA0` na kroku logiki: `c64Warnings.ts`.
  9600 klatek zgodnych z CPU, 35 wywolan stworzenia przechwyconych w tescie;
  samo tworzenie jest w tym tescie zaslepione, wiec nie dowodzi jego wiernosci.
- Lacznie `$6A76`, `$71F1`, `$6BAF`, `$6AB3`, `$6BA0` w kolejnosci z
  `$6DBE`: 16 800 klatek i 21 sztucznych zdarzen materializacji zgodnych.
  Zwolnienia slotow sa sztuczne; nie obejmuje to trasy, trafienia, pelnego
  IRQ ani dokladnego stanu pamieci dzialajacego programu.
- `$75C6`: `c64Motion.ts` interpretuje ruch o jeden oryginalny piksel,
  pauze `$FD` (80 logicznych krokow), przejscie `$FF` i zatrzymanie na
  nieaktywnym wejsciu toru; `$FE` (dostawa/wjazd na stacje) nie jest jeszcze
  zaimplementowane. 4800 krokow dla syntetycznych tras ruch/pauza; oddzielnie
  rzeczywista inicjalizacja planszy A1 i utworzenie B→A (`$6A29/$7856/`
  `$7321/$6A76/$6AE5/$750E`) porownana przez 1200 krokow, z kilkoma
  kliknieciami oryginalnego handlera `$7183` na zablokowanych zwrotnicach.
  Pierwszy widoczny ruch w tym konkretnym scenariuszu przypada na 81. krok
  po utworzeniu (PAL A1: 25 krokow/s); nie jest to dowod kazdego innego
  wariantu stacji ani dokladnego czasu dojazdu do celu.

Przed podlaczeniem do gry pozostaje w szczegolnosci `$FE`, tworzenie i
usuwanie slotow bez zaslepienia, wybor celow, kolizje/ochrona, rzeczywiste
klikniecia oraz wspolny scheduler 50 Hz/oryginalny dzielnik i synchronizacja
licznika. Dopiero wynik testu calego scenariusza przy tych samych stanach,
zdarzeniach i klikach moze wykazac zgodnosc, a turbo jest rozszerzeniem.
Grafika i dzwiek nie sa celem tej pracy.

### Component integration progress (not playable integration)

The experimental core now combines the original component ports in IRQ routine order. `tools/c64_core_oracle.py` initializes original A1 in the 6502 emulator and invokes the real routines each frame; `game/tools/c64-core-oracle-test.ts` compares the resulting component state against the TypeScript core for 7,800 frames across three seeded cases, with twelve accepted switch clicks. These traces include real creation and collisions, but no successful deliveries. Successful and wrong-station arrivals, collision pair ordering, crash cleanup and pool allocation also have separate original-routine comparisons (`c64-{arrival,collision,explosion,train-spawn}-oracle-test.ts`).

This is not a full machine/IRQ/input or end-to-end gameplay oracle: raster reads are approximated by the emulator, input scanning and display/audio are not emulated, and the core begins from an original initialization snapshot. It has not been connected to the playable engine. Delivery-containing traces, other levels, real input timing, live memory interactions and rendering/coordinate integration remain to be checked before claiming 1:1 gameplay.

### HD engine station dwell (50i05)

The existing smooth HD engine now derives the station hold from 80 original `$FD` logic periods (`80 * divider / 50` seconds), rather than the old fixed three seconds. The original A1 `$750E` trace starts movement at logic tick 81. The web engine continues to use its 60 Hz interpolated graph movement and resumes within two web steps of the derived duration; it is not yet synchronized to the exact PAL materialization phase. The pre-existing post-station protection, spawner, warnings, path traversal, collision presentation and overall ordering are not thereby proven C64-faithful. Existing graphics, robot rendering and turbo remain in place.

Original board bitmap captures and six tile atlases already exist in `tools/visuals/`, extracted via `tools/extract_tiles.py` from the game's bitmap and color RAM. They are not a complete original visual mode: dynamic switches, station animation, robot sprites, HUD and their color/timing need separate verified extraction and integration. No original-graphics toggle is shipped yet.

### HD station warning duration (50i06)

An original announcement sets the warning counter to 100 in `$6AB3`, and the same logic tick's `$6BA0` immediately makes it 99. `$6BAF` runs before the logic tick and materializes at 1: from the scheduling tick to materialization this is `98 * divider + 1` PAL frames (197 frames / 3.94 seconds at divider 2). `tools/c64_warning_duration_oracle.py` executes those original 6502 routines for dividers 1–6. The HD engine uses this elapsed duration for each level, checked against the oracle and across all 108 levels within one 60 Hz engine step. It does not yet reproduce PAL frame phase, original announcement scheduling, destination selection, or exact RNG. Those are separate work; this change retains the existing smooth renderer, flashing presentation and turbo.

### HD clock ordering and zero (50i07)

Original `$6E0E` executes spawning, movement, collision, crash cleanup and then `$7002`; `$7002` decrements the visible decimal count from 1 to 0 without ending play, and sets timeout only on the next decrement attempt while already at 0. The HD engine now applies its clock after that web step's movement/deliveries/collisions and allows the displayed zero to persist until the next clock underflow. `tools/c64_clock_zero_oracle.py` and `game/tools/c64-clock-order-test.ts` compare the full 100-tick transition against actual `$7002`, and exercise materialization and delivery at a clock boundary. This is not a cycle-exact full IRQ integration: the web engine remains 60 Hz and its spawn/collision lifecycle are approximations. No sprite positions, movement rendering or turbo were changed.

The synthetic seeded A1 oracle exercises some openings in which the second warning arrives before the first delivery, contrary to the user's 100 observed runs. Its raster seed and execution environment are artificial; this does not establish the distribution of original starts. Do not replace the playable opening based on those seeds alone; investigate true initialization and sample against actual original execution first.

### Smooth HD curves with original tile duration (50i08)

`tools/c64_tile_duration_oracle.py` enters the real route scripts for tile IDs 1–24 and executes `$750E` until the `$FF` tile-exit marker, independently for all 48 open entries. The C64 uses 24 motion ticks for a straight tile and 15 for a right-angle curve; C64 diagonal movement is why the duration differs. The HD engine still renders the existing continuous arc and body orientation, but advances the arc parameter at 24/15 times its straight rate over the curved tile's two half-edges. Crossing a half-edge within a web step is split rather than quantized. `game/tools/c64-curve-pace-test.ts` compares both counts to the 6502 output and checks elapsed time and continuity in eight orientations. Existing switch, collisions, following, turbo and ideal-route regressions passed. This preserves visually smooth motion; it does not reproduce C64 sprite coordinates, variable acceleration within the original scripts, or guarantee whole-route timing and switch-phase equivalence.

### No spawn shield (50i09)

The original `$6AE5` immediately sets the allocated slot to state 2; `$70CF/$7104` tests coordinate proximity and whether both slots are state 2, with no check of station delay, age, animation or shield. `tools/c64_spawn_contact_oracle.py` invokes real A1 initialization and `$6AE5` twice, then `$70CF`: both trains still have delay 80 and collide immediately when within the original thresholds. This verifies collision vulnerability, not the normal probability of two trains spawning at the same station.

Removed the HD-only `spawnGrace` field and all immunity checks, including the pass-through checks, and removed the corresponding translucent blink. `game/tools/spawn-protection-test.ts` covers actual C64 creation/collision, a contact on the exact HD materialization step, a stationary newborn, the collision trainer and opaque non-blinking HD art. HD collision geometry and the approximate spawn pipeline remain separate outstanding fidelity issues; existing ideal-route tests do not prove human balance.

### HD crash lifecycle (50i10)

In original `$70CF` the two colliding slots become state 3 and cease contributing to `$6C25` (active count). `$7053`, called on the same logic tick and on later ticks, counts down each slot's 32-tick crash lifetime. When each individual slot is freed it decrements `$6C24` (reserved slots) and, if nonzero, `$6C1A` (remaining crash budget); reaching zero sets game over. A two-robot collision therefore normally consumes **two** units, not one. `tools/c64_crash_budget_oracle.py` executes the original cleanup for budgets 0, 1, 2, 3 and 10, and `game/tools/c64-crash-lifecycle-test.ts` checks every tick against the HD engine, including reservation and pause behavior.

The existing HD explosion/sparks remain visual-only, without C64 sprite movement. Collision detection in the HD engine is still continuous at 60 Hz, so the moment a new crash first enters the PAL logic tick is approximate; spawn scheduling and score rules are not yet original. Result handling remains the existing web presentation. The earlier descriptions that deducted one unit per collision were incorrect for this C64 executable.

### Collision count and a full A1 trip: evidence

`tools/c64_collision_count_oracle.py` invokes actual `$6AE5` twice, `$70CF`, then `$7053` for 32 ticks. In this 6502 executable each ordinary pair collision consumes two budget units; if the budget is 1, the two slot releases saturate at zero and the total decrease is one. In normal exported campaign records the only initial budgets are 4, 6, 8 and 10, and collisions always create pairs whose timers start together, so there is no ordinary one-unit decrement from those even starting values without an external state change. This is separate from whether HD should show *remaining robot losses* or half that number as *remaining collisions*: changing presentation was not performed. No fixed +500 level award exists in the current engine.

`tools/c64_a1_trip_oracle.py` sets a fixed unblocked switch path, creates a single A1 B→A train using original routines and runs `$750E` to actual delivery; `game/tools/c64-a1-trip-test.ts` traverses the same path in HD. At PAL 50 Hz / logic divider 2, original first movement is tick 81 (3.24 s) and delivery tick 483 (19.32 s) measured from appearance; HD is 3.2333 s and 19.2833 s. All 19 tile entry checkpoints are within 0.08 s; first move and delivery are within one original 0.04 s logic tick. 2x and 4x halve/quarter the simulated elapsed time. This is an isolated route with fixed switches, no other trains, warnings, crashes, IRQ or render-time measurement, and does not establish all-level or complete real-time fidelity.

### Switch entry and blocked retry (50i11)

The original 6502 code at `$75B6` handles `$FF` by advancing the tile and entry, then `$75CA` reads the current tile's route pointer. A zero high byte returns without movement; the next `$75C6` call retries the lookup. A nonzero pointer is retained while executing the selected path, so changing the switch later cannot reroute that train mid-tile. This follows from the original machine code, not a human-play timing estimate. `tools/c64_blocked_switch_oracle.py` checks the original routines for one concrete A1 scenario.

The HD engine previously stopped about 10 board pixels before the entry boundary. It now reaches the boundary, stops if closed and preserves the selected exit after entering. `game/tools/c64-blocked-switch-test.ts` checks waiting, reopening, opening and closing before the next step, and changing the switch after entry. The renderer remains smooth. The web loop/input still run at 60 Hz rather than exact original IRQ phases; other scenarios and interactions remain to be integrated and verified.

### Wrong-station reversal (50i12)

The four original station path scripts (tiles 30–33) execute twelve inward motion instructions and `$FE`. `$7559` compares the station with the train destination. On a mismatch, control reaches `$75AB`, skips the marker and immediately executes the next movement instruction in the opposite direction; it does not start `$FD` or reset the 80-tick station delay. On a match it removes the train and reduces the remaining orders. `tools/c64_wrong_station_oracle.py` executes the actual route tables and both `$75C6/$7559` branches for all four orientations.

HD already reversed, but discarded the fractional remainder of the current 60 Hz movement step at the station. It now carries that remainder onto the outgoing edge, preserving the smooth renderer. `game/tools/c64-wrong-station-test.ts` checks both original branches and all four HD directions. This is a targeted rule correction, not proof of complete tick-by-tick integration.

### Campaign-wide scheduler and destination investigation

The level record's w4 indexes `$6A70`; `$6A4A–$6A4F` copies the exact byte into `$3D`. `$6AB3` decrements `$3C` on every logic tick and reloads `$3D` when it becomes negative, so scheduler attempts occur every `$3D + 1` logic ticks (when initialized to `$3D`). `levels.json` now retains that original byte as `spawnInterval`, separately from the older approximate `traffic`. This is data preparation, not a change to the HD spawning algorithm. The exact values in the current 108 records are 4, 6, 8 and 10; the original table also contains 0 and 2, which the old clamped traffic mapping cannot distinguish.

`$71E0` advances the *global destination* on every scheduler attempt when capacity is available, whether or not a station starts warning. `$6AB3` scans station counters from highest to lowest, reserves capacity and sets that station's warning to 100. `$6BAF` later calls `$6AE5` at warning count 1; `$6B50–$6B53` copies the **then-current** global destination into the train. The source contains no exclusion for destination equal to the departure station. Multiple warnings can overlap. This is materially different from HD: it allows one pending warning and chooses a different destination randomly at materialization. It would be incorrect to freeze the global destination at the beginning of each warning.

`tools/c64_campaign_spawner_oracle.py` depacks all 12 actual DATA files, initializes each of the 108 levels using original routines, then runs `$6BAF`, `$6AB3`, `$6BA0` and actual `$6AE5` in their original relative order for 2,500 frames per level. `game/tools/c64-campaign-spawner-test.ts` compares each frame with the independent TypeScript scheduler: counters, warnings, global destination, reservations, slot allocation/destination and RNG state. The experiment uses artificial raster seeds and scripted slot releases, and feeds the byte from the 6502's live memory to the TS RNG on each frame. Across these cases: 164 materializations, 5,495 frames with concurrent warnings, 30 same-station destinations and 127 materializations whose destination differed from the global value at warning start. These counts are test coverage, not probabilities or claims about real starts. Movement, collisions, input, live hardware raster and full IRQ timing are excluded.

In particular, this test initially exposed a trap: after the RNG pointer crosses `$68FF`, a static copy of the `$6800` page is no longer enough. The source `$71F1` reads successive addresses in live C64 memory, which may change; faithfully integrating that behavior into HD remains unresolved. The production engine's approximate spawner and first-A1 timing remain unchanged rather than presenting an arbitrary substitute RNG as original or discarding the user's opening observation.

### RNG bootstrap, reset and memory banking

`$84AF–$84B2` starts the C64 game by calling `$6800`; `$6802` reads `$D012` into both `$58` (pointer low byte) and `$5A`, and `$6809` reads `$D011` into `$5B`. The two hardware reads are separate; their values and the exact raster phase depend on the machine and startup timing, which the included test CPU does not simulate. On screen initialization `$69D8` sets `$59` to `$68` but leaves `$58/$5A/$5B` alone; subsequent calls `$71F1` read the byte at `$58/$59`, increment the full pointer and both counters. The next normal level calls `$6800` again and obtains new VIC values; a screen reset via `$69D8` alone does not reseed. `C64Random.firstLevel` and `resetScreen` implement these specific operations, without claiming to emulate the VIC.

`tools/c64_rng_bootstrap_oracle.py` executes the actual startup instructions, `$69D8` and `$71F1` with 256 controlled `$D012` values and two controlled `$D011` values, and four screen initializations each. `game/tools/c64-rng-bootstrap-test.ts` verifies 27,648 calls including pointer and counter wraps, supplying the original CPU's live read bytes. These are controlled inputs, not measured distributions or real hardware phase.

A review of the test CPU also found that I/O/character ROM visibility in `$D000–$DFFF` was wrongly conditioned only on HIRAM. On a 6510 either HIRAM or LORAM makes that range visible (CHAREN chooses I/O vs character ROM); with both clear it is RAM. `tools/emu6502.py` now handles all eight port configurations and no longer returns raster/joystick stubs when RAM or character ROM is mapped there. The relevant test stubs remain approximate, not cycle-accurate VIC/CIA emulation. `tools/test_emu6502_banking.py` checks all configurations and RAM-under-ROM writes. Existing RNG, component, combined, campaign and A1 oracles were rerun after this correction.

### Original result-screen scoring

In `$84C9–$84EB`, failure zeroes the captured remaining time and crash-budget digits before computing the score; success retains them. `$9B14` uses decimal digit addition in `$9C0D/$9C12`: level score is **2 × remaining time + 10 × remaining crash budget + 8 × successful deliveries + turbo count**, then added to the previous six-digit score modulo 1,000,000. The delivered count is `$1A/$1B`, maintained at `$7593–$75A1`; remaining crash digits are copied from the display conversion of `$6C1A`. Turbo count is the decimal `$21–$23`, incremented on a clock underflow by `$7002` only when both `$53` and `$37` are set. `$717E/$7183` updates those input-dependent flags; this is not automatically equivalent to either of the HD 2×/4× settings.

`tools/c64_score_oracle.py` executes actual `$84C9` and `$9B14` for 384 cases including failure, carry and six-digit overflow; `game/tools/c64-score-oracle-test.ts` checks each breakdown against the isolated `c64Score.ts`. It supplies captured digits explicitly and does not model when the outer main loop captures them or the HD turbo mapping. **This scoring calculation is not connected to the playable HD engine**: its existing delivery/extra/crash/time scoring remains different. In particular there is no evidence here for mapping HD bonus packages or 4× turbo to original C64 score inputs; doing so silently would be a guess.

### Turbo counter connected in HD (50i13)

The original has **two distinct values**: the descending time budget `$6C1F–$6C21`, and the accumulated turbo score `$21–$23`. Both are driven by the same `$7002` underflow. Each original logic tick subtracts active train count `$6C25` from `$56`; when negative, it reloads 49, reduces the time budget and, if `$53` and `$37` are both nonzero, increments the decimal turbo count modulo 1000. If the displayed time is already zero, the same underflow can still increment turbo before setting timeout. When active count is zero neither counter changes. For fixed active counts 1–7, successive underflows take respectively 50, 25, 17, 13, 10, 9, 8 logic ticks. With changing counts the accumulator carries across ticks, not a fractional continuous rate.

`$6C25` increases on materialization at `$6B70`, decreases on correct delivery at `$7573` and decreases twice on collision at `$716B/$716E`; a held train remains active. `$7002` contains no direct dependence on delivery count, station count, tile/route geometry or route length. These can influence results indirectly, e.g. by changing how long trains remain active. `tools/c64_turbo_dependencies.py` traces every branch of the original routine and changes those unrelated inputs; its data reads are only `$1E,$21–$23,$37,$53,$56,$6C1F–$6C21,$6C25`. This is a property of the disassembled executable and modeled memory, not proof that every surrounding HD system matches the original.

In C64 `$6DF5–$6E09` bypasses the PAL logic divider while both input flags are set, giving one logic tick per video frame; its speedup therefore depends on the level's normal divider. This is **not** literally the HD 2×/4× selector. At the user's direction, both HD modes set the equivalent boolean for awarding turbo points; the existing loop supplies the corresponding 2×/4× number of simulation steps. Award is one point per clock underflow, not an extra factor of two or four. The HUD shows BONUS TURBO and the result screen includes it. Pause freezes it, and the infinite-time trainer freezes the existing clock accumulator and therefore this counter too (trainer behavior is a web extension).

The result screen now uses the original `$84C9/$9B14` scoring model already verified with 384 6502 cases: time ×2, remaining crash units ×10, deliveries ×8 and turbo units ×1; on failure time and remaining crash components are zero. Score is added at result rather than at each delivery; the old 100/200 delivery awards, immediate −50 crash penalty, ×5 time bonus and bonus-package scoring were removed. The HD parcel appearance is decorative. Existing stored scores/progress are not wiped, so scores earned under the old formula are not directly comparable to new scores.

`tools/c64_turbo_clock_oracle.py` executes `$7002` for 1,920 combinations of active count, two flags, accumulator, turbo digit carry and time/timeout; `game/tools/c64-turbo-engine-test.ts` checks the HD clock against those outputs, 2×/4× mapping, pause, trainer, simultaneous deliveries, and scored/practice success/failure. The complete HD engine still advances at 60 Hz and does not reproduce the exact PAL input/IRQ phase, original spawning, or C64 turbo control; no claim of complete game 1:1 is implied.

### Straight stop signals and DATA B8 (50i14)

The `$6D10` toggle table includes two more switch pairs beyond the previously integrated Y and four-way points: 25↔26 (horizontal) and 27↔28 (vertical). `$C979` entries for 25 and 27 have null movement pointers in both directions; 26 and 28 have the corresponding ordinary straight routes. In `$75CA` a null pointer leaves the train at the tile-entry boundary and retries, and `$7183` toggles the tile. A train already inside retains its nonzero script pointer after a later toggle. `tools/c64_stop_signal_oracle.py` runs these original routines in both directions for both pairs, including closed retries, opening, and closing after entry.

One real campaign board contains such a signal: J2, at column 5 row 3 (zero-based), initially tile 27/closed. It is used by levels J2, J5 and J8. The old graph treated it as an ordinary unconditionally open straight, with no clickable control. It now has a two-arm selectable signal with a closed/no-route state; the normal boundary blocking/retry and committed-route rules apply. The white-ring marker remains beneath the rails, with a small HD red/green light to distinguish its state. `game/tools/c64-stop-signal-test.ts` checks the 6502 observations, all four tile types/directions in HD, the three campaign levels, and rear-end collision against a waiting train. The extra light is a modern visual indicator, not an extracted C64 graphic.

The independently depacked DATA B record specifies B8 time `20 + 20×7 = 160`; the older 300 was a deliberate workaround for an older remake, not original data. The user has since prioritized original C64 parameters and source evidence, so B8 now uses 160. `tools/verify_c64_data.py` now reports zero differences for the compared fields of all 36 boards and 108 level records. It does not establish that spawn timing, full gameplay or the Amiga version matches C64. The 60 Hz movement/clock interaction and PAL phase are still approximate; neither a full timing integration nor the original spawner was silently enabled by this change.

### Sampling at PAL logic boundaries (50i15)

Original IRQ executes materialization `$6BAF` before the logic-tick branch; the latter runs `$6AB3`, `$750E`, `$70CF`, `$7053`, `$7002`, `$6BA0` in that order. The HD engine previously processed a whole 1/60-second step and only then applied every due PAL logic tick. If a train materialized or arrived *after* a PAL tick but before the end of that web step, the clock and crash cleanup could incorrectly use that later state for the earlier tick.

The HD outer step is now subdivided at each due logic boundary. Movement remains continuous in each slice, with no direct 6502 sprite positions; the renderer retains the outer step's previous position and any crossed bend across slices. The existing clock and explosion cleanup are evaluated at the boundary after events processed up to that boundary, then remaining HD motion continues. A paused/resolving simulation does not advance the gameplay phase, and the public `onTick` callback fires only once per outer step.

`tools/c64_phase_order_oracle.py` executes actual `$6AE5`, `$750E/$7559` and `$7002` with creation or delivery before/after a clock tick. `game/tools/c64-phase-boundary-test.ts` checks corresponding controlled HD events on opposite sides of a PAL boundary within the same 60 Hz step, along with interpolation across a curved vertex and pause/notification behavior. The original routines establish ordering, not exact C64 event timestamps in this continuous HD simulation. Materialization is still driven by the approximate HD spawner, motion and collision detection still happen continuously, and initial IRQ/input phase and complete frame pipeline are not exact C64. Regression tests cover those existing mechanics, 108 levels, 2×/4× and build; browser smoke checks interface only.

### Campaign traffic integrated without CPU emulation (50i16)

The scheduler described above is now connected to the playable campaign. `C64Traffic` applies the source-derived station counters, overlapping warnings, capacity reservations and global destination at materialization. It takes an injected random-byte source; normal browser play uses independent randomness rather than simulating the C64 raster, memory or processor. Thus neither the original RNG sequence nor its real-play distribution is claimed. The previous single-warning scheduler remains available for editor/manual setups; older isolated tests explicitly opt into it and are not evidence of campaign spawn balance.

The continuous HD engine splits its simulation at 50 Hz frame and logic boundaries: materialization precedes the logic scheduler, which precedes motion/collision/clock, and warnings decrement afterwards. Successful deliveries are released for scheduler capacity at the next scheduling attempt, preserving the original ordering even when a smooth delivery falls between logic boundaries. Rendering and movement remain smooth, not C64 sprite playback; the exact initial IRQ phase, real-world random distribution, and complete motion/collision trace remain unverified adaptations.

`game/tools/c64-engine-traffic-test.ts` compares the actual integrated engine with original routines over 108 levels × 2,500 controlled PAL frames, with original CPU RNG bytes and synthetic releases: 164 births and 5,495 frames with overlapping warnings. It deliberately excludes normal movement/collision. `tools/c64_reservation_order_oracle.py` and `game/tools/c64-traffic-smooth-test.ts` check the controlled full-capacity/delivery ordering against original code, 50/60 Hz stepping, pause, 2×/4×, overlapping warnings and same-station destination. Eight smooth curve orientations are checked with traffic both enabled and disabled. These are source-driven automated checks, not a human playtest or proof of full-game equivalence. Earlier sections describe the state at their respective versions; their statements that campaign spawning was not integrated have been superseded by this section.

### Momentary fire and turbo (50i17)

The actual joystick fire path is `$6E44` (reads active-low bit 4 of `$DC00`): it sets `$53` on the press edge and clears it on release, without a latch. `$717E/$7183` handles that edge: a switchable tile toggles and clears `$37`; a non-switchable tile sets `$37`. Holding fire does not retrigger the switch, and the decision remains in force until release. `$6DF5` bypasses the normal logic divider only while **both** `$53` and `$37` are nonzero; there is one binary C64 turbo, not two C64 speed levels. `tools/c64_turbo_input_oracle.py` executes these original instructions with controlled joystick values, switch/non-switch tiles, holding, release and divider decisions. It intercepts drawing and does not emulate physical joystick timing.

The HD controls now activate turbo only while a mouse button is held outside the switch hit area, releasing it on pointer-up/cancellation, lost capture, window blur, backgrounding or pause. A press on a switch toggles it instead and does not start turbo. The UI retains 2× and 4× as selectable remake speeds; the separate held button also works for touch, but selecting a speed never latches turbo. These multipliers scale the smooth whole simulation, not the C64's precise divider bypass, and 4× is an Amiga-inspired extension, not a second C64 mode. Automatic UI checks cover press/release and source-oracle checks cover the original input path; this is not a gameplay playtest.

### Level-dependent turbo and final-tick arbitration (50i18)

`$6A29` initializes `$6C17` from the level DATA, and `$6DF5` runs one logic tick each 50 Hz video frame while turbo is held, instead of once per divider frames. The real 108 levels use dividers 2, 3, 4 and 5 (respectively 2, 61, 42 and 3 levels). Thus a fixed 2× simulation was only an appropriate normal/turbo **rate ratio** on the two divider-2 levels. `tools/c64_turbo_rate_oracle.py` depacks all original DATA records, executes `$6A29` and 300 controlled frame decisions each with and without turbo; `game/tools/c64-turbo-rate-test.ts` checks all 108 level ratios against the HD implementation. The held C64 selection now scales the smooth simulation by the actual level divider; the separate 4× selection remains a remake extension and may be slower than C64 turbo on divider-5 levels. Scaling the entire HD simulation is an approximation: the original keeps its video frame rate at 50 Hz while bypassing its logic divider, and input/IRQ phase and frame-only operations are not reproduced cycle-for-cycle.

A successful last delivery sets `$1E=$28` in `$7559`, but `$6E0E` continues its current logic tick through collision cleanup `$7053` and clock `$7002` before the outer loop observes the result. On that tick an exhausted crash budget writes `$1E=1`; a clock underflow at zero writes `$1E=$11` later still. `tools/c64_completion_priority_oracle.py` executes the real routines in four controlled combinations: success, last crash, timeout, and both. The campaign engine now delays final success until its next logic boundary and lets those failure conditions take precedence in that order. `game/tools/c64-completion-priority-test.ts` verifies these cases, including pause before the boundary. The fallback editor/manual scheduler retains its previous behavior. HD movement remains continuous, and the boundary is a source-derived ordering approximation, not a full 6502 IRQ or exact timestamp simulation.

### Tile-sized switch targeting and same-station safeguard (50i19)

Switch hit-testing and hover now use the same board tile as the cursor, not the old 1.2-tile radius (hover previously used a separate 40-pixel radius). The whole switch tile is clickable; every other tile can start held turbo with either mouse button. `game/tools/switch-tile-hit-test.ts` checks tile interiors/edges and actual toggle behavior on all 108 boards. The Amiga-inspired extra turbo mode and its selector have been removed; only held C64-level-dependent turbo remains. The separate hold button remains for touch/accessibility. Scaling smooth HD simulation still approximates C64 turbo timing as described in 50i18.

The same-station case was checked again against actual original instructions rather than presumed to be a bug in transcription. `$6AB3` advances the global destination independently of the station selected for warning, and `$6AE5/$6B50` copies it without excluding the origin. `tools/c64_same_station_oracle.py` creates controlled A→A, B→B and C→C cases using original A1 initialization and creation: the stored destination, station ID and rendered letter glyph agree; after 81 motion calls the train has departed, and a controlled later `$FE` return to its own station counts as a delivery. The return marker is injected, not a complete route or empirical playtest. The 108-level scheduler oracle also contains 30 such controlled births. This confirms that original C64 can require a return trip; it does not prove a real-play probability.

At the user's request/concern, the remake now intentionally prevents that case: when the source-selected destination equals the departure station, it assigns the next station index cyclically, without changing the original global scheduler, its counters, warning cadence or capacity bookkeeping. Nonmatching destinations are unchanged. This is a **deliberate gameplay adaptation, not an original C64 safeguard**; it changes the destination distribution. All 108 campaign boards have at least two stations. `game/tools/same-station-safeguard-test.ts` checks every origin/destination pair on those boards, and `game/tools/c64-engine-traffic-test.ts` compares the original controlled traces while explicitly accounting for the 30 remapped cases. Older sections describing same-station destinations in playable HD or an extra 4× mode describe historical versions and are superseded here.

### Same-station destinations restored; smooth departure subdivision (50i20)

The user confirmed that same-station return trips should stay if the original allows them. The 50i19 remake-only remapping is therefore removed: campaign materialization again uses the global C64 destination unchanged, including A→A and C→C. `game/tools/c64-same-station-engine-test.ts` checks original destination/glyph/return behavior, every origin/destination pair on 108 levels, and a controlled HD departure followed by an injected return. `game/tools/c64-engine-traffic-test.ts` again matches the original birth destinations exactly across 270,000 controlled frames (including 30 same-station cases). These artificial seeds and releases are coverage, not evidence of the probability of repeated same-station births in real play. The HD browser uses independent random bytes, not the original raster/RAM RNG; frequency of the user's observed sequence cannot be inferred from these tests.

The HD station hold still represents 80 original logic periods. Previously when it expired midway through a smooth simulation slice, the entire slice was discarded; the amount of lost motion depended on slice size and the 50/60 Hz boundary. The remaining part is now used for continuous motion, and waiting/turning use only the post-hold portion. `game/tools/c64-hold-slice-test.ts` compares controlled off-boundary holds at 50 and 60 Hz with campaign traffic both enabled and disabled, and checks pause. This improves consistency, not 6502 sprite playback. On the existing fixed A1 B→A oracle the smooth HD delivery is now 19.267 s versus 19.32 s in the original, within two 0.04 s C64 logic ticks rather than the prior one-tick tolerance. This is a known limitation, not a claim of improved exact trip timing; initial phase and continuous interpolation remain adaptations.

### Source-derived startup counter tuples and station departures (50i21)

The previous HD startup picked each station's initial `$6C7E` counter independently from the browser. In the original, `$6802` seeds the low memory pointer and `$5A` from the same raster byte, `$6809` seeds `$5B` from `$D011`, and `$6A76` calls `$71F1` repeatedly in descending station order. Those outputs are correlated by the executable bytes read and the changing counters. `tools/build_c64_traffic_bootstrap.py` executes the original initialization and `$6A76` for 256 controlled low-raster bytes with `$D011=$1B` on a twelve-station board, then checks the descending-order suffix against all 108 levels for two controlled low bytes. It generates a compact table of initial counter tuples. At level start the HD engine selects one tuple using a browser random byte; it does not simulate a processor, VIC or live C64 memory. Later station-counter resets still use independent browser random bytes, so this does not reproduce the complete C64 RNG or prove the real probability of any opening. In particular the actual VIC high bit, seed frequency and mutable memory reads are not modeled. No artificial ban on A→A, repeated destinations, concurrent warnings or close departures has been introduced.

`tools/c64_opening_rng_oracle.py` executes the actual initialization, `$6AB3` and `$6BA0` for A1 and A2, each with all 256 controlled low bytes and fixed `$D011=$1B`. It stops after two warnings and does not simulate movement, releases, VIC timing or a complete IRQ. `game/tools/c64-opening-bootstrap-test.ts` compares all 512 initial tuples and subsequent first two warning events, injecting the original reset-counter values. In these controlled cases, the first two warning intervals overlap for 30 A1 seeds and 39 A2 seeds; these counts are not real-play probabilities. Example controlled seeds allow warning starts separated by five A1 logic ticks (0.2 s at divider 2), or seven A2 ticks (0.28 s). `$6AB3` does not forbid simultaneous warnings, and `$6BAF` iterates every station, so two stations **can** flash concurrently in the original. This is a source property, not a claim that every observed HD sequence has the same original likelihood.

For the reported movement concern, `tools/c64_station_departure_oracle.py` executes original creation and `$750E` through the first movement for every station on every level; `game/tools/c64-station-departure-test.ts` compares 575 departures on 108 levels with the playable HD engine. All four station tile directions and the 80-tick hold/first movement on tick 81 match at the rule level. Existing A1 fixed-route, curves, blocked switches, wrong-station reversal, collision and 50/60 Hz interpolation regressions were rerun. These tests do not prove that all movement trajectories, animations or collisions are identical, and no human gameplay observation was used. The known smooth A1 trip discrepancy and interpolation approximations from 50i20 remain.

### Source RNG arithmetic, opening idle time, and same-station recheck (50i22)

The subsequent original random routine is `$71F1`: read the byte addressed by `$58/$59`, XOR with `$5A` and `$5B`, then increment the pointer and both byte counters. Calls occur for each initial station counter, a new station-warning counter, and each collision (`$6A8B`, `$6AD4`, `$714E`). The playable engine now uses the existing ordinary TypeScript `C64Random` rule port after station initialization, including a draw for each collision at the next logic boundary after scheduling. It does not run 6502 instructions. `tools/build_c64_random_snapshot.py` extracts 2,560 original executable snapshot bytes at `$6800–$71FF` as a bounded read source. **This is not live C64 RAM**: some addresses may change during actual play, `$D011` is fixed at `$1B` in the bootstrap, initial raster seed distribution is unknown, and reads beyond the snapshot use browser entropy. Thus the arithmetic is transferred, while the entire original random sequence/distribution is not claimed. `tools/c64_rng_snapshot_oracle.py` and `game/tools/c64-gameplay-rng-test.ts` compare 18,432 controlled `$71F1` outputs with actual instructions when the original reads the same static snapshot.

A source-derived startup tuple can have large counters: with the controlled fixed-raster inputs from 50i21, A2 can wait many seconds before the *first warning*. Treating all 256 raster bytes as uniformly likely was not established by original code or hardware timing; it created long blank starts in HD. To address the user's report, HD now fast-forwards only empty scheduler attempts before the first warning, so a station starts blinking within 100 PAL frames (2 simulation seconds). It retains the selected source tuple's relative counters, advances the global destination by the same number of skipped attempts, consumes no RNG and creates no robot while skipping. Subsequent warning duration and station hold remain unchanged. This is a deliberate **startup usability adaptation**, not a claim that the C64 always warns within two seconds. `game/tools/c64-gameplay-rng-test.ts` verifies the skip against the actual scheduler model for all 108 levels × 256 entropy bytes, and checks real Engine warnings for representative seeds. At turbo or under a stalled browser, wall-clock timing can differ.

For the concern about self-destinations, the original source was rechecked end-to-end rather than adding an unsupported exclusion. `$7321` labels each station with its own row-major index and the matching `$C678` glyph; `$6AB3` changes the global target and `$6AE5/$6B50` copies it without comparing it to the origin. `$7559` accepts a matching station on return. `tools/c64_first_trains_oracle.py` executes actual original initialization, scheduling, warnings and materialization for 64 controlled seeds each on A1 and A2 (with no train movement, collisions or slot releases). It produces same-station orders and consecutive pairs, e.g. controlled A1 seed 3 yields C→C followed by A→A. `game/tools/c64-first-trains-test.ts` compares the first three birth times and destinations after the idle skip, injecting original reset values; `game/tools/c64-first-trains-snapshot-test.ts` also matches all 128 controlled sequences using the gameplay snapshot RNG without injected draws. These tests prove such sequences are possible in the modeled source, **not** that they occur at a particular real-world rate: actual seed timing, live RAM, movement and collisions are excluded. No source-proven same-station frequency safeguard was found, and none has been invented. Overlapping warnings remain possible as in original code.

### Empty-board idle gaps after deliveries and crashes (50i23)

The 50i22 startup fast-forward only ran when a level was created. After the last robot had been delivered, the original-source station counters could still take many seconds to reach the next warning while the active-train clock was stopped. The HD usability policy now also skips *empty* scheduler attempts when the board is genuinely empty, so the next station begins warning within 100 PAL frames (2 simulation seconds), not just at initial level start. This applies with the ordinary stopped-when-idle clock and with the infinite-time trainer. Normal warning duration, robot hold, motion, same-station orders, concurrent warnings and collision effects are unchanged.

Only attempts before any counter reaches zero are skipped: the station counters are decremented by the same number of attempts and the global destination advances modulo station count. The existing interval timer and sub-tick phase stay unchanged, because the skip covers whole scheduler periods; no RNG value is consumed. The optimization does not run while paused, a robot is active, any station warning exists, a crash slot is still reserved, a delivery is awaiting its original-order scheduler boundary, or a collision RNG draw is pending. It begins only after those reservations clear. This shortens idle time in the remake and is **not** an assertion that the original C64 had a two-second limit.

`tools/c64_idle_scheduler_oracle.py` executes the original `$6AB3` on 63 controlled idle configurations with different timer phases, destinations, counters and wrapped zero values. `game/tools/c64-idle-traffic-test.ts` compares the resulting timer/counter/destination/RNG state, exercises all 108 campaign levels with and without the infinite-time trainer, checks excluded active/reserved/paused states, and drives actual delivery and crash cleanup into idle. Other original-code, motion, turbo and rendering regressions and production build were rerun. The two-second limit is simulation time; background throttling or dropped frame backlog may change wall-clock time.

### Detailed active-train clock audit (source and HD, 2026-12-08)

Original `$69D8` sets `$56=49`. `$6AE5/$6B70` marks a newly materialized train active and increments `$6C25` immediately; `$6BAF` does this before the logic-tick branch. Flashing alone is a reservation, not an active train. On each logic tick, after movement/delivery and collision, `$7002` subtracts `$6C25` from `$56`. If the result is negative it resets `$56` to 49 and decrements the displayed budget once. A train waiting on `$FD` for 80 ticks, or blocked at a closed signal, stays active and contributes. Successful delivery at `$7573` decrements `$6C25`; collision decrements it twice at `$716B/$716E` even though the crash slots remain reserved through cleanup. With zero active trains, subtracting zero preserves both `$56` and the displayed budget, even if warnings or crash animations exist. The partially consumed accumulator is **not** reset during the gap; the next materialized train resumes from the previous value. The periodic logic phase itself continues, so the first subtraction is on the next applicable logic tick (or on the materialization frame if that frame has such a tick), not necessarily at the exact instant the graphic appears.

For constant active counts 1–7 the decrement periods are 50, 25, 17, 13, 10, 9 and 8 logic ticks, because the original resets to 49 and does not carry overshoot. At A1 normal divider 2, one tick is 0.04 s: one, two and three active trains produce one decrement every 2.00 s, 1.00 s and 0.68 s respectively, once the accumulator is aligned. Changing counts preserves the current accumulator, so the next individual decrement can occur sooner or later than those steady-state periods. Turbo changes wall-clock pace; infinite-time trainer freezes the HD accumulator and displayed budget and is a remake feature.

`tools/c64_clock_lifecycle_oracle.py` executes actual initialization, `$6AE5`, `$750E`, `$75CA`, `$70CF`, `$7053`, `$7559` and `$7002` under controlled conditions. `game/tools/c64-clock-lifecycle-test.ts` compares 293 successive lifecycle observations against the HD engine: empty board, flashing-only, materialization, 80 held ticks, first movement, closed-signal waiting, 1–3 active trains, collision reservations, final delivery, 60 empty ticks and resumption from the preserved accumulator. It separately exercises the actual campaign warning/materialization/hold/delivery path on all 108 levels, plus pause/trainer. `tools/c64_clock_rate_oracle.py` runs original `$7002` for fixed counts 0–7 and compares three underflows (or 300 empty ticks) with the HD engine. The tests control inputs and do not reproduce full original game timing or prove every motion/collision trace. The source-derived empty-board scheduler fast-forward from 50i23 is a remake usability adaptation and does not subtract from the stopped clock.

### Campaign-wide level start and generator state (50i24)

The start of a level was previously proved only for A1 and A2, and the HD
bootstrap table was checked on all 108 levels for two raster bytes only.
`tools/c64_campaign_startup_oracle.py` now executes, for every campaign level
and every raster low byte, the original's own seeding routine (`$6802`:
`$D012` into `$5A`/`$58`, `$D011` into `$5B`), the original level start
(`$69D8` → `$6A29` → `$7856` → `$7321`), the original station counters
(`$6A76`) and the original scheduler (`$6AB3`) up to the first station
warning. The scheduler is fired by forcing `$3C` to 0 before each call, which
changes only the number of logic ticks between firings, never their order.

Result: **108 levels × 256 raster bytes = 27 648 cases** agree on the station
counters, the RNG pointer `$58/$59`, the counters `$5A`/`$5B`, the program
bytes read at `$6800+seed`, and the first draw of the scheduler. Two runs per
level are used: a perturbed run (every counter set to 1) that reaches the
warning on the first firing, so the draw is observable for every raster byte,
and a natural run on 32 bytes per level that waits for the first counter to
reach zero exactly as the original does.

New fact: the whole RNG read path `$6800-$6BFF` is **byte-identical for all
108 campaign levels**, so the start-up counters depend only on the raster
byte, the control byte and the number of stations. That is what allows one
bootstrap table to describe the whole campaign.

`game/tools/c64-campaign-startup-test.ts` compares the original with the
production `sourceBootstrapCounters()`, `C64Random` and the static RNG
snapshot, and for 216 cases (the two fastest raster bytes per level) with the
real `Engine`: the playable engine reproduces the first station warning, its
station and its drawn counter. The campaign transition was checked as well:
starting the next level on the same machine re-seeds the generator and
rebuilds the station counters (107 transitions; level 108 has no successor).

The pointer is reset by the seeding routine at every level start and moves
one byte per draw. A level creates at most `orders + maxRobots` trains, each
with one warning draw and one draw per two colliding trains, so the pointer
cannot pass `$6943` even with the worst raster byte `$FF`. The static HD RNG
snapshot (`$6800-$71FF`) therefore covers the whole read path of every
campaign level; the observed pointer range is `$6802-$690C`. `$6B93` is the
first byte the original changes at runtime, so in a normal level the
generator reads program memory only: the HD RNG is exact for the whole
campaign, and the live-field model matters only for artificially positioned
pointers.

The control byte is 0 in the original because `$8591` zeroes `$D011` before
every `$6800` call; the HD production start uses 0 accordingly. Controlled
VIC values are inputs, not a raster timing model: no hardware distribution of
the seed is claimed, and no IRQ, movement, delivery or drawing runs here.

### Tile timing is one pixel per tick; the second script byte is not a delay (50i35)

The tile scripts in `$C979` store **pairs**: a movement byte and a second
byte that `$7631` writes into `$70,X`. That byte looks like a per-step
delay and the previous balance sheet listed it as the missing piece of
"timing 1:1". It is not a delay.

`$7053` is the only caller of the movement routine and it runs **once per
logic tick** from `$6E17`. Inside `$75F0` the movement byte's four
direction bits are walked at `$7613`..`$7628`, one pixel per set bit, and
the next script byte is fetched at `$762E`. Nothing in that path waits on
`$70,X`: a run of the real handler on tile 1 (straight) performs
**24 movements in 24 ticks**, and tile 4 (right-angle) **15 in 15**.

So the original already moves exactly one pixel per logic tick and the
"acceleration" visible inside a tile script (`$2A $29 $29 $28 $27 $26 …`)
is the **animation frame** written to `$70,X`, not a movement delay. The
step count per tile is what matters, and HD matches it.

`tools/c64_tile_trace_oracle.py` records the full per-tick position for
all 48 open tile entries, which makes the shape of the motion checkable
and not just its duration:

| tile kind | ticks | net | Manhattan | diagonal ticks | max step |
|-----------|-------|-----|-----------|----------------|----------|
| straight  | 24 | 24 px on one axis | 24 | 0 | 1 px |
| curve     | 15 | 12 px on each axis | 24 | 9 | 1 px |

A curve covers the same one cell of distance in 15 ticks instead of 24 by
taking **nine diagonal steps**, which is why the original's curves are
visibly "faster" than its straights. HD renders a smooth arc rather than
the staircase, so per-tick pixel positions differ, but the tick count,
the distance and the absence of jumps now match — checked by
`npm run test:c64:tile-trace` (negative-tested by changing
`C64_CURVE_TICKS` to 16, which fails on the first curve entry).

Remaining difference in assumption 12 is only the rendering shape (smooth
arc versus C64 staircase), not the timing.

### Robot color ring across spawns and campaign levels (50i25)

`$6AE5` reads the current head of `$6B93-$6B9F` as the train's local VIC
color, then rotates the 13-byte ring. Its initial data is
`01 02 03 04 05 06 07 08 09 0A 0D 0E 0F`, but subsequent spawn colors follow
the **rotated head**: `01, 0F, 0E, 0D, 0A, 09, ...`, not the static table
order. Level initialization (`$69D8/$6A29/$7856/$7321`) does not restore the
ring. `tools/c64_palette_ring_transition_oracle.py` verifies preservation
on the same CPU for every one of 107 campaign transitions and every valid ring
offset. The playable renderer previously used the static table order, so
train colors after the first birth could disagree with the C64 even within a
level. `c64TrainColor()` now resolves the live ring head, and the App carries
the materialization count across Engine instances/levels. This is source-derived
color order; exact frame timing or VIC palette hardware is not claimed.
`npm run test:c64:palette-ring` checks the source level transitions, active
engine materialization, renderer color, and all 13 ring positions.

### Blank sprite frame at materialization (50i26)

`$6AE5` initially selects animation `$34` (frame data at `$0D00`) for a new
train. The VIC sprite is enabled, but that frame's body is blank; the separate
destination glyph written into byte 3 is visible by itself. On the first
`$750E` path step the script writes its directional body frame (A1's B→A uses
`$20`), even though the train then remains stationary for the rest of its
80-logic-tick hold. A natural-IRQ trace with controlled seed 1 finds this
transition 1 PAL frame after birth at dividers 2 (A1/A2), and 2 frames after
birth at divider 3 (A3). These are controlled examples, not a claim about
hardware raster phase for every session.

The Authentic C64 renderer previously drew body and destination glyph on the
materialization frame. The natural IRQ captures split initialization into two
visible phases: the birth IRQ writes the glyph into sprite RAM but leaves the
slot's VIC X/Y at zero, so the full source sprite layer contains no train at
its station; the next IRQ's `$7283` writes X/Y and exposes exactly 24 pixels of
the destination glyph at `(118..123, 96..101)`, still with no body. The source
body then appears on the first future `$750E` movement step (one PAL frame
later in the controlled A1/A2 traces, two at A3). The port now mirrors these
stages: hide the whole train through its birth frame, reveal the glyph after
the next PAL frame, and reveal the source-authored body only on the movement
tick. Once positioned, the renderer also holds VIC X/Y and the associated
turn-frame selection between divider-gated movement IRQs instead of following
the HD interpolation; that prevents destination-glyph pixels from stepping
one half-period ahead of the source sprite. HD rendering and collision/active-
slot timing are unchanged. `npm run test:c64:spawn-visibility` asserts the full
source sprite captures, port birth-frame invisibility, next-frame glyph
placement, latched X/Y and divider-gated body/pixel transitions, then runs the
source VIC raster audit.

The flashing station letter and the train's destination glyph are different
things. The flash marks the **departure station** in bitmap RAM. The train's
sprite glyph is written by `$6AE5` from the **current global destination**
`$6C22` at materialization, alongside the initial blank `$34` frame. The
scheduler can advance `$6C22` on later attempts while that warning is still
counting down, so the destination at warning start is not frozen. In one
controlled original A1 seed-8 trace, the global target is A when the station
warning starts, then B at birth; `$6AE5` stores B and draws its glyph before
the body frame. This demonstrates the possible source ordering, not its
real-play frequency or hardware seed likelihood. `test:c64:spawn-visibility`
pins this controlled case.

### Empty-board spawn wait and held turbo follow-up (50i107 investigation)

The 8-step cap in `useGameLoop.ts` is not a release-triggered backlog mechanism:
excess accumulator is explicitly discarded, leaving less than one 60 Hz step.
At 60 rendered FPS the campaign's 2×–5× turbo needs at most five fixed steps
per frame, below the cap of eight. Below 37.5 rendered FPS at 5×, the cap can
slow simulation relative to the requested turbo rate; it still drops, rather
than banks, the excess. The 6502 campaign oracle also confirms that station
warnings overlap naturally (5,495 overlapping-warning frames in its controlled
108-level run), so nearby or simultaneous train materializations are not by
themselves evidence of a release event.

A distinct usability issue is the generator's random station-counter refill:
after a birth, counters are reset to `$80`–`$FF`. With no active trains, the
source can therefore spend a long time making scheduler-only attempts before
another warning starts. The existing playable adaptation bounded this only
before the first train; later empty-board intervals retained that source delay.
The playable engine now applies the same safe idle compression whenever the
board has no active/crashing trains, pending warning, or delivery reservation.
It skips only empty scheduler attempts that cannot warn, allocate a train, or
consume RNG, preserving active-traffic and warning behavior. The raw source
oracle remains opt-out (`trafficBootstrapRaw: true`). This is explicitly a
usability adaptation, not a source behavior claim.

`npm run test:c64:idle-traffic` now covers all 108 levels in both initial and
post-materialization empty states (normal and infinite-time modes), plus fixed
60 FPS paced runs at each turbo divider and a saturated 20 FPS/5× case. It
confirms traffic materializes while turbo is still held on both empty and
active boards, and that a release frame has no dropped-backlog catch-up (it
resumes at the current render pace).
`npm run test:c64:campaign-spawner` still matches the controlled original
scheduler/RNG traces. These tests establish the code-path behavior; real-browser
performance below the cap-saturation threshold and the user's exact observed
sequence still need playtest confirmation.

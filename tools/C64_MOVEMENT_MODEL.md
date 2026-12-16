# Ruch pociagu w oryginale: skrypty kafli, porty stacji i dostawa

## Model: skrypt per kafel i per kierunek

Oryginalny C64 nie wyznacza trasy pociagu przez graf. Kazdy kafel planszy ma
**skrypt ruchu dla kazdego kierunku wejscia**, a pociag wykonuje ten skrypt
krok po kroku. To zmienia sposob myslenia o grze: **cel (`$6C22`) nie
wyznacza trasy** - wyznacza miejsce, gdzie pociag ma sie zatrzymac.

### Tablica skryptow kafli

```
75CA: LDY $A2,Y         ; indeks kafla w mapie $78E5
75CC: LDA $78E5,Y       ; kod kafla
75CF: ASL A
75D1: LDA $6D3A,Y       ; mlozszy bajt adresu tabeli kafla
75D4: CLC / ADC #$79
75D7: STA $54
75D9: LDA $6D3B,Y       ; starszy bajt
75DC: ADC #$C9
75DE: STA $55           ; tablica kafla pod $C979 + offset
75E0: LDY $A3,Y         ; numer kierunku (0..3)
75E2: LDA ($54),Y       ; nizszy bajt adresu skryptu
75E4: STA $A0,X
75E7: LDA ($54),Y       ; starszy bajt (Y+1)
75E9: STA $A1,X
```

Adresy skryptow sa **okienkami dwubajtowymi** na jednym bajcie: kierunek
`d` czyta slowo pod `baza+d` i `baza+d+1`, wiec cztery adresy mieszcza sie
w pieciu bajtach `b0..b4` (kierunek 0: `b0,b1`; 1: `b1,b2`; 2: `b2,b3`;
3: `b3,b4`).

Stacje sa wyjatkiem: ich skrypt wskazuje osobna tabela `$C953`/`$C957`
(mlodszy i starszy bajt adresu, indeksowane kodem kafla).

### Rozkazy w skrypcie

| bajt | znaczenie |
|---|---|
| bit0 | `y -= 1` (w gore) |
| bit1 | `x += 1` (w prawo) |
| bit2 | `y += 1` (w dol) |
| bit3 | `x -= 1` (w lewo) |
| `$FD` | zwrotnica (odczyt stanu, `JMP $752E`) |
| `$FE` | **postoj na stacji** (`JMP $7559`) |
| `$FF` | przejscie na nastepny kafel: dwa bajty danych to przyrost indeksu mapy i nowy numer kierunku |

Bajty `$20`, `$2A`, `$AA`, `$A5`, `$E5` to znaczniki bez ruchu (dolne cztery
bity daja 0 lub ruch w obu osiach jednoczesnie).

Skrypt konczy sie bajtem `$00`.

## Port stacji: jeden, wyznaczony przez kod kafla

Skrypty stacji sa jednoznaczne:

```
stacja $1E (lewo):  skrypt $CD71  -> 00 2A FD 08 2A 08 2A ... (x-1)
stacja $1F (dol):   skrypt $CD53  -> 00 20 FD 04 20 04 20 ... (y+1)
stacja $20 (prawo): skrypt $CD8F  -> 00 2A FD 02 2A 02 2A ... (x+1)
stacja $21 (gora):  skrypt $CD35  -> 00 20 FD 01 20 01 20 ... (y-1)
```

To dokladnie odpowiada maskom portow z `$9A21` (`$1E`=$08 lewo, `$1F`=$04
dol, `$20`=$02 prawo, `$21`=$01 gora). **Stacja ma jeden port** i pociag
zawsze odchodzi przez niego. Nie ma losowania kierunku wyjscia.

W HD kazdy wierzcholek stacji ma dokladnie **jedna krawedz**, i wskazuje
ona w tym samym kierunku co port oryginalu. Sprawdzone dla wszystkich
575 stacji 108 poziomow: zero niezgodnosci, zero stacji o stopniu
wiekszym niz 1 (`game/tools/c64-station-discovery-test.ts`).

## Dostawa: `$6CA6` versus `$6C2D`

```
7559: STX $6F
755B: LDY $A2,Y         ; indeks kafla, na ktorym stoi pociag
755D: LDX $65          ; slot
755F: LDA $6CA6,Y      ; numer stacji w tym kaflu mapy
7562: CMP $6C2D,X      ; czy to cel pociagu?
7565: BNE $75AB        ; nie -> inna droga
7567: LDA #$01 / STA $6C26,X   ; zwolnij slot
756C: LDA #$34 / STA $70,X
7570: DEC $6C24        ; licznik pociagow w locie
7573: DEC $6C25
```

Roznica z HD jest tu **czysto kosmetyczna**: oryginal porownuje numer
stacji w kaflu (`$6CA6`) z celem (`$6C2D`), HD porownuje `v.stationIdx` z
`r.dest`. Obie wersje dostarczaja wtedy i tylko wtedy, gdy pociag stoi na
kaflu stacji bedacej jego celem.

## Zla stacja: odwrocenie

Gdy pociag dociera do stacji, ktora nie jest jego celem, `$75AB` odwraca
go. Ten skrypt jest w skrypcie **samej stacji** (bajty po `$FE`), wiec
kierunek powrotu jest zapisany w danych oryginalu, a nie wyliczany.
Potwierdzone przez `tools/c64_wrong_station_oracle.py` i test
`game/tools/c64-wrong-station-test.ts`.

## Przełączenie zwrotnicy: co robi oryginał i co robi HD

Zwrotnica to rdzeń gry: pociąg, który wjedzie na zamknięte ramię, stoi
i czeka, aż gracz ją przełączy.

Oryginał:

```
75C6: LDA $A1,X / BNE $75F0    ; skrypt jeszcze trwa -> interpretuj
75CA: LDY $A2,X / LDA $78E5,Y  ; inaczej: czytaj kod kafla PO RAZ
      ...                        ; skrypt dla kierunku $A3
75EB: LDA $A1,X / BNE $75F0
75EF: RTS                        ; brak skryptu -> pociag stoi
```

Ten sam kod kafla (`$78E5`) jest czytany **przy każdym kroku**, dopóki
pociąg stoi. Przełączenie zwrotnicy to `$7183`: czyta kod kafla z `$78E5`,
bierze partnera z `$6D10` i zapisuje go z powrotem do `$78E5`. Pociąg
stojący przed zamkniętym ramieniem widzi więc nowy stan przy najbliższym
kroku i rusza.

W HD: `Junction.pairings[state]` to para ramion w danym stanie, a
`Engine.toggleJunction()` zmienia stan i wypuszcza robota, który stoi
przed tą zwrotnicą (`r.to === j.vertex`, `r.state = 'run'`).

**Rozstrzygniete 50i20.** `tools/c64_route_execution.py --flip` uruchamia
prawdziwy kod 6502 z przełączeniem (`$7183`), `reactive_route()` w
`tools/c64_route_oracle.py` modeluje to samo w interpreterze, a
`game/tools/c64-engine-flip-test.ts` porównuje oba z prawdziwym silnikiem
HD. Wynik dla 575 stacji kampanii: **9063 komórki, 407 przełączeń,
0 niezgodności** — oryginał, oracle i HD przełączają tę samą zwrotnicę w
tym samym miejscu. Reguła porównania: jedno przełączenie na trasę, dalej
30 komórek po przełączeniu; pętla (pociąg jeżdżący w kółko) jest ucinana
w tej samej komórce w obu modelach.

## Co pozostaje nierozstrzygniete

- **Skrypt stacji nie zawiera trasy.** `$6B5C` wypelnia 6 rekordow (po 3
  bajty) bufora trasy w slotach `$0E45`, `$0E85`, `$0EC5`, `$0F05`, `$0F45`,
  `$0F85`, `$0FC5` z tablicy `$C678 + cel*8` (bajty XOR `$FF`). Ruch
  (`$754D`) zeruje pierwszy bajt kazdego rekordu, wiec te bajty sa
  odczytem, a nie zapisem. **Znaczenie tych 6 bajtow nie jest ustalone.**
  Tablica `$C678` jest statyczna i indeksowana **tylko numerem celu**, nie
  stacja startowa, wiec nie opisuje trasy od stacji do stacji.
  **Rozstrzygniete 50i18: bufor trasy NIE wplywa na trase.** `tools/c64_route_execution.py`
  prowadzi pociag prawdziwym kodem 6502 (`$6AE5` + `$750E`) i dla wszystkich
  575 stacji kampanii odwiedzone komorki sa identyczne z trasami oracle'a,
  ktory bufora w ogole nie modeluje. Bufor jest wiec czyms innym niz opis
  trasy (prawdopodobnie dane animacji), a sama trasa jest wylacznie
  skryptami kafli.
  **Rozstrzygniete 50i30: bufor trasy jest zapisem bez odczytu.**
  `tools/c64_cfg.py` buduje graf sterowania od punktow wejscia (nie
  liniowy sweep, bo obraz miesza kod z danymi) i `tools/c64_route_buffer_audit.py`
  wykonuje prawdziwy 6502 dla **wszystkich 108 poziomow i 575 tras**
  stacji, logujac kazdy odczyt i zapis regionu `$0E40-$0FFF`. Wynik:
  **0 odczytow** bufora trasy, a zapisy pochodza wylacznie z dwoch
  miejsc: `$6B61` (`$6B50`, wypelnienie przy materializacji) i `$754D`
  (`$7540`, czyszczenie co 80 tickow logiki). W osiągalnym kodzie nie ma
  ani jednego odczytu regionu adresowanego bezwzglednie. Odczyty przez
  `$5C/$5D` w `$C88B`-`$C96C` naleza do procedury `$C875`, ktora kopiuje
  64-bajtowy rekord pociagu z szablonu `$0D00` do slotu `$0E40+64*slot`:
  tam `$5C/$5D` jest **zrodlem**, a `$5E/$5F` **celem**, wiec te odczyty
  nie dotycza bufora trasy. Regresja: `cd game && npm run test:buffer`.
  Z tego wynika, ze **zapisany bufor nie jest nigdzie czytany** przez
  oryginal: ma wiec najpewniej znaczenie tylko dla obrazu (VIC) albo jest
  polem zarezerwowanym na wersje, ktora go uzywa. Regresja trzyma
  575 tras, 35 526 zapisow, 0 odczytow i jedno miejsce odczytu flagi
  `$3E`.
- **Skrypty wszystkich kodow kafli** nie sa zdekodowane; ustalono
  prosty (`$03`/`$05`/`$07`/`$09`/`$14` pionowo, `$01`/`$0B`/`$0F`/`$11`/
  `$13` poziomo, `$15`/`$16`/`$17`/`$18` luki, `$23`..`$26` skrzyzowania)
  oraz stacje. Nie wykonano pelnej tabeli 256 kodow.
  **Rozstrzygniete 50i21: pelna tabela 256 kodow.** `tools/c64_tile_table.py`
  dekoduje wszystkie kody z trzech tabel ROM-u (maska portow `$9A21`,
  skrypty `$C979 + 8*kod`, partner `$6D10`) i porownuje z produkcyjna
  tabela HD `TILE_PAIRS` — **zgadzaja sie dla kazdego kodu**. Kody `$22`+
  nie sa torem (ich skrypt wskazuje w RAM, `$2A08`). Pelna tabela:
  `tools/C64_TILE_TABLE.md`, regresja `cd game && npm run test:tiles`.
- **Wybór wyjscia na skrzyzowaniu.** HD w skrzyzowaniu (a nie na zwrotnicy)
  wybiera wyjscie BFS w kierunku celu, preferujac prosto. Oryginal na
  skrzyzowaniu uzywa skryptu kafla, a ten nie zalezy od celu. Czy skrypt
  skrzyzowania zawsze prowadzi na wprost, nie zostalo jeszcze sprawdzone
  dla wszystkich skrzyzowan kampanii.
  **Rozstrzygniete 50i17: w kampanii nie ma skrzyzowan.** Wszystkie komorki
  4-portowe kampanii maja kod `$01`, a to zwrotnica z dwoma stanami
  (E-W / N-S), nie skrzyzowanie z wyborem wyjscia. Wszystkie komorki
  3-portowe maja kody `$03`/`$05`/`$07`/`$09`/`$0B`/`$0D`/`$0F`/`$11`, wiec
  w kampanii nie wystepuje ani jeden przypadek, w ktorym HD musialby wybrac
  wyjscie BFS. Regula BFS HD dotyczy tylko 36 planszow edytora, ktore nie
  pochodza z oryginalu.
- **Flaga `$3E` (`ZIEL-ANZEIGE`) i bufor sprite'a celu.** Korekta wcześniejszego
  wniosku z 50i30: brak odczytów CPU bufora nie oznacza braku efektu obrazu —
  trzecia kolumna rekordu sprite'a jest bezpośrednio czytana przez VIC.
  Inicjalizator `$6A6A` kopiuje pole z offsetu `$0F` rekordu o stride `$18`
  do `$3E`; jedyne odczytanie flagi jest w `$753A`. Przy wartości 0 rutyna
  `$754D` zeruje co trzeci bajt slotu pociągu, w tym sześć bajtów glifu celu,
  a przy wartości 1 omija czyszczenie. `$6AE5` wcześniej zapisuje glif do
  `$0E45,$0E48,$0E4B,$0E4E,$0E51,$0E54` przez `$6B63`.
  `python3 tools/c64_goal_display_flag_audit.py` sprawdza rekord→`$3E` dla
  wszystkich **108** poziomów i wykonuje kontrolowany ślad na parach 78/79:
  na 78 (`$3E=1`) bajty glifu pozostają, a na 79 (`$3E=0`) znikają przy
  81. wywołaniu `$750E`. W historycznej kampanii opcja jest wyłączona na
  79–81, 88–90, 97–99 i 107 (10 plansz), a włączona na pozostałych 98.
  To potwierdza per-planszowy efekt widoczności glifu, nie pierścień portowy.
  Probe jest śladem instrukcji/memory, nie cyklo-dokładnym rasterem VIC. Port
  zapisuje glif przy narodzinach i na flagach 0 ukrywa go po 81. aktualizacji
  logiki; na razie używa wieku per pociąg, nie fazy współdzielonego licznika
  źródłowego `$77`, więc zachowanie przy wielu aktywnych pociągach nadal jest
  aproksymacją.

## Zgodnosci HD

- `game/tools/c64-station-discovery-test.ts`: liczba stacji, pozycje
  (`$C768`/`$C7D0` i reshape 13 kolumn), kolejnosc, kody `$1E..$21`, maski
  `$9A21`, parametry poziomu oraz kierunek krawedzi stacji.
- `game/tools/c64-wrong-station-test.ts`: odwrocenie na zlej stacji.
- `game/tools/c64-station-departure-test.ts`, `game/tools/c64-arrival-oracle-test.ts`:
  wyjscie ze stacji i dostawa.

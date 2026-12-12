# Pelna tabela kafli oryginalu: co laczy kazdy kod

Oryginalny C64 nie trzyma geometrii torow w osobnej strukturze. Kafel
planszy to **kod**, a jego zachowanie jest w trzech tabelach ROM-u:

| tabela | adres | znaczenie |
|---|---|---|
| maska portow | `$9A21 + kod` | ktore ramiona ma kafel (1=N, 2=E, 4=S, 8=W) |
| tabela skryptow | `$C979 + 8*kod` | skrypt kafla dla kazdego kierunku jazdy |
| partner zwrotnicy | `$6D10 + kod` | kod drugiego stanu kafla (przełącznik `$7183` zapisuje go do `$78E5`) |

Skrypt odczytuje sie tak jak w `$75CA`: kod kafla z okna mapy `$78E5`,
adres skryptu z `$C979 + 2*kod`, a **kierunek w skrypcie to kierunek
jazdy**, nie ramię, z którego pociąg przyjechał. Brak skryptu = ramię
zamknięte: pociąg stoi na granicy kafla i czeka na przełączenie
zwrotnicy.

Narzędzie `tools/c64_tile_table.py` dekoduje to dla **wszystkich 256
kodów** i porównuje z produkcyjną tabelą HD (`TILE_PAIRS` w
`game/src/game/level.ts`):

```bash
python3 tools/c64_tile_table.py --check
cd game && npm run test:tiles      # regresja w repo
```

Wynik: **model HD zgadza sie z ROM-em dla kazdego kodu kafla**.

## Kody z torem

| kod | ramiona | polaczenia (wejscie -> wyjscie) | partner | HD | rola |
|---|---|---|---|---|---|
| `$01` | NESW | E->W W->E | `$02` | E-W N-S | zwrotnica 4-ramienna E-W / N-S |
| `$02` | NESW | N->S S->N | `$01` | N-S E-W | zwrotnica 4-ramienna, stan N-S |
| `$03` | NES | N->S S->N | `$04` | N-S E-S | zwrotnica 3-ramienna, stan A |
| `$04` | NES | E->S S->E | `$03` | E-S N-S | zwrotnica 3-ramienna, stan B |
| `$05` | NSW | N->S S->N | `$06` | N-S S-W | zwrotnica 3-ramienna, stan A |
| `$06` | NSW | S->W W->S | `$05` | S-W N-S | zwrotnica 3-ramienna, stan B |
| `$07` | NES | N->S S->N | `$08` | N-S E-N | zwrotnica 3-ramienna, stan A |
| `$08` | NES | E->N N->E | `$07` | E-N N-S | zwrotnica 3-ramienna, stan B |
| `$09` | NSW | N->S S->N | `$0A` | N-S N-W | zwrotnica 3-ramienna, stan A |
| `$0A` | NSW | N->W W->N | `$09` | N-W N-S | zwrotnica 3-ramienna, stan B |
| `$0B` | ESW | E->W W->E | `$0C` | E-W S-W | zwrotnica 3-ramienna, stan A |
| `$0C` | ESW | S->W W->S | `$0B` | S-W E-W | zwrotnica 3-ramienna, stan B |
| `$0D` | NEW | E->W W->E | `$0E` | E-W N-W | zwrotnica 3-ramienna, stan A |
| `$0E` | NEW | N->W W->N | `$0D` | N-W E-W | zwrotnica 3-ramienna, stan B |
| `$0F` | ESW | E->W W->E | `$10` | E-W E-S | zwrotnica 3-ramienna, stan A |
| `$10` | ESW | E->S S->E | `$0F` | E-S E-W | zwrotnica 3-ramienna, stan B |
| `$11` | NEW | E->W W->E | `$12` | E-W E-N | zwrotnica 3-ramienna, stan A |
| `$12` | NEW | E->N N->E | `$11` | E-N E-W | zwrotnica 3-ramienna, stan B |
| `$13` | EW | E->W W->E | `$00` | - | prosty E-W |
| `$14` | NS | N->S S->N | `$00` | - | prosty N-S |
| `$15` | ES | E->S S->E | `$00` | - | luk S-E |
| `$16` | SW | S->W W->S | `$00` | - | luk S-W |
| `$17` | NE | E->N N->E | `$00` | - | luk N-E |
| `$18` | NW | N->W W->N | `$00` | - | luk N-W |
| `$19` | EW | wszystkie ramiona zamkniete | `$1A` | - | semafor E-W ZAMKNIETY |
| `$1A` | EW | E->W W->E | `$19` | - | semafor E-W otwarty |
| `$1B` | NS | wszystkie ramiona zamkniete | `$1C` | - | semafor N-S ZAMKNIETY |
| `$1C` | NS | N->S S->N | `$1B` | - | semafor N-S otwarty |
| `$1D` | EW | E->W W->E | `$00` | - | prosty E-W (kopia $13) |
| `$1E` | W | W->ARRIVE | `$00` | - | stacja W |
| `$1F` | S | S->ARRIVE | `$00` | - | stacja S |
| `$20` | E | E->ARRIVE | `$00` | - | stacja E |
| `$21` | N | N->ARRIVE | `$00` | - | stacja N |

Kody `$22` i wyzej nie sa torem: maska portow jest pusta albo skrypt
wskazuje w RAM (`$2A08`), a zadna trasa kampanii przez nie nie przechodzi.
W 36 planszach HD wystepuja kody `$22`-`$29` jako grafika.

## Co to zmienia w modelu HD

- **Tabela `TILE_PAIRS` jest kompletnym odtworzeniem ROM-u**, a nie
  dopasowaniem: 18 kodow (12 zwrotnic w dwoch stanach) pokrywa dokladnie
  to, co robia skrypty kafla w ROM-ie. Regresja `npm run test:tiles`
  porownuje produkcyjna tabele z dekodowanym ROM-em dla kazdego kodu.
- **Semafor** to nie skrzyzowanie: `$19`/`$1B` to stany ZAMKNIETE (w ROM-ie
  nie ma skryptu dla zadnego kierunku), `$1A`/`$1C` to stany otwarte.
  W modelu HD `signal` to `tile >= 25 && tile <= 28` — to liczby **dziesietne**
  (`$19`-`$1C`), a nie szesnastkowe `$19`-`$1C`.
- **Kody `$1E`-`$21` to stacje** — po jednym porcie (`$08` W, `$04` S, `$02`
  E, `$01` N) i skryptem, konczacym sie `$FE` (postoj i odwrot).
- **Ramiona w maskach portow sa jednoznaczne**: skrypt dla kafla, ktorego
  maska nie zawiera danego ramienia, to dane martwe (`$04` ma skrypt dla
  wejscia od W, ale maska `$07` = N+S+E go nie dopuszcza), wiec model HD
  (ramiona z maski, polaczenia ze skryptow) jest tu pelny.

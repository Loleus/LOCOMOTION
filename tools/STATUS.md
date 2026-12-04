# Status rekonstrukcji plansz (stan: 2026-12-04)

## Co jest pewne (zweryfikowane w kodzie C64)
- 12 gier A-L × 9 poziomów = 108; każdy poziom gra na 1 z 3 PLANSZ (BRETT 1-3)
  tablica offsetów $6A6D = 00 50 A0; dispatch wyboru $6FB1-$6FC7 (X=0,1,2)
- Plansza = siatka 10×8 kawałków (kawałek = 3×3 znaki); blob 80 B = grid ID kawałków
- Tabela ID→sygnatura 9 znaków: 98.4% spójności (tools/pieces_rails.json)
- Hasła oryginału: AYTB..AYTL ($80F1)

## Czego brakuje do 1:1
1. PRAWDZIWY charset (SHAPES1-6 MPIC, zaszyfrowane) — obecny level_state.bin
   to charset menu; przez to detekcja portów kawałków z glifów jest zawodna.
   => w toku: emulacja dekryptera loadera ($B5CD/$B500, serial load)
2. Semantyka kawałków z klas krawędzi (tools/make_levels12.py, WIP):
   {E,W}=prosty H, {N,S}=prosty V, 3 porty=zwrotnica, 4=krzyżowanie,
   1=ślepy, {}=pusty. A1 daje 6 zwrotnic / 10 krzyżowań (v10 piksele dawały 30+!)
   ale sieć się fragmentuje — trzeba najpierw (1).
3. Tabela parametrów 108 poziomów (ogonki blobów po 3×80 B) — dekodowanie w toku.

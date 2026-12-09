# Wersja POPRAWNA

Na życzenie użytkownika „wersja POPRAWNA” oznacza grywalny stan przed
podłączeniem eksperymentalnego silnika C64: commit
`4a192993cb0c032e4d8c9f88d2bd7adaf376c9da`. Eksperymentalne moduły C64 w tym
commicie nie są podłączone do gry. Mechanika może być porównywana z tym
stanem; nie jest to deklaracja pełnej zgodności z oryginałem. Turbo i pozostałe
cechy działającej gry należą do tej wersji.

## Kierunek prac po odrzuceniu eksperymentu

Eksperymentalny widok A1 został usunięty: nie spełniał wymagań dotyczących
płynnego ruchu, czytelnych liter, kolizji i tempa. Nie przenosić do remake'u
wizualnych ograniczeń ani efektów sprzętu C64. Gra ma zachować renderer, czytelne
litery, płynne łuki i sterowanie z wersji POPRAWNEJ oraz turbo; przenoszone
mają być reguły i ich timing. Nie utożsamiać porównania procedur 6502 z
potwierdzeniem jakości grywalnej integracji.

Sprawdzono projekt `Loleus/wozzle-c64`, commit
`223dfd0a7942738b3e5b1de6126bde77bf22f427`: `src/wozzle/logic/wozzleEngine.ts`
zapisuje reguły gry jako funkcje TypeScript, a `src/wozzle/phaser/WozzleScene.ts`
prowadzi oddzielny akumulator PAL i wizualizację/animacje. W Locomotion należy
podobnie oddzielić reguły i zegar od renderingu; nie oznacza to kopiowania
renderera ani zakładania, że reguły obu gier są identyczne.

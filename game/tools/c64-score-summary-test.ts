import assert from 'node:assert/strict'
import {createElement} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {calculateC64Score} from '../src/game/engine/c64Score'
import {LevelScoreBreakdown} from '../src/components/LevelScoreBreakdown'
import {Engine} from '../src/game/engine/Engine'
import type {C64ScoreResult} from '../src/game/engine/c64Score'
for(const [remainingTime,remainingCrashes,delivered,turbo] of [[135,6,5,17],[0,0,0,0],[42,3,10,2]] as const){
 const points=calculateC64Score({success:true,time:remainingTime,crashes:remainingCrashes,delivered,turbo,prior:123})
 const html=renderToStaticMarkup(createElement(LevelScoreBreakdown,{summary:{...points,remainingTime,remainingCrashes}}))
 assert.ok(html.includes(`Pozostały czas: ${remainingTime} × 2 = ${points.timePoints} pkt`),html)
 assert.ok(html.includes(`Pozostały limit kolizji: ${remainingCrashes} × 10 = ${points.crashPoints} pkt`),html)
 assert.ok(html.includes(`Punkty za dostawy: ${points.deliveryPoints} pkt`),html)
 assert.ok(html.includes(`Bonus turbo: ${points.turboPoints} pkt`),html)
}
let observed:C64ScoreResult|undefined
const engine=new Engine(46,0,{onDeliver(){},onCrash(){},onTick(){},onLevelClear(s){observed=s},onGameOver(){}},()=>.5)
engine.timeLeft=135;engine.crashesLeft=6;engine.delivered=5
const intern=engine as unknown as {pendingResult:'levelclear'|null;finishPendingResult():void}
intern.pendingResult='levelclear';intern.finishPendingResult()
assert.ok(observed)
const html=renderToStaticMarkup(createElement(LevelScoreBreakdown,{summary:{...observed,remainingTime:engine.timeLeft,remainingCrashes:engine.crashesLeft}}))
assert.ok(html.includes('Pozostały limit kolizji: 6 × 10 = 60 pkt'),html)
assert.ok(html.includes('Pozostały czas: 135 × 2 = 270 pkt'),html)
console.log('Level summary distinguishes actual remaining counters from source-derived points, including 6 × 10 = 60')

import { useEffect, useRef, useState } from 'react'
import { Engine } from './engine/Engine'
import { C64Core, type C64CoreInitial } from './engine/c64Core'
import { renderFrame, drawRobot } from './render'
import type { Robot } from './engine/types'

/** A deliberately separate A1 test: campaign/progress stays on the old engine. */
export default function C64Trial() {
  const canvas=useRef<HTMLCanvasElement>(null)
  const [status,setStatus]=useState('Ładowanie A1…')
  const [speed,setSpeed]=useState<1|2|4>(1)
  const [restart,setRestart]=useState(0)
  const speedRef=useRef<1|2|4>(1)
  useEffect(()=>{speedRef.current=speed},[speed])
  useEffect(()=>{
    let cancelled=false, raf=0
    let click:((e:MouseEvent)=>void)|undefined
    const turbo=(e:MouseEvent)=>{e.preventDefault();setSpeed(s=>s===1?2:s===2?4:1)}
    const c=canvas.current!
    c.addEventListener('contextmenu',turbo)
    async function start(){
      const [mr,ir]=await Promise.all([fetch('c64/a1-memory.bin'),fetch('c64/a1-initial.json')])
      if(!mr.ok||!ir.ok)throw new Error('Nie udało się wczytać danych C64 A1')
      const memory=new Uint8Array(await mr.arrayBuffer())
      const initial=await ir.json() as C64CoreInitial
      if(memory.length!==65536)throw new Error('Nieprawidłowy obraz pamięci C64')
      if(cancelled)return
      const core=new C64Core(initial,a=>memory[a],(a,v)=>{memory[a]=v})
      const noop=()=>{}
      const view=new Engine(1,0,{onDeliver:noop,onCrash:noop,onLevelClear:noop,onGameOver:noop,onTick:noop})
      for(const j of view.level.junctions)j.state=0
      view.phase='running'
      const scale=3
      let last=performance.now(), acc=0, frame=0
      const headings=Array.from({length:7},()=>({x:1,y:0}))
      click=(e:MouseEvent)=>{
        if(e.button!==0 || core.result) return
        const rect=c.getBoundingClientRect(), x=(e.clientX-rect.left)*view.level.widthPx/rect.width, y=(e.clientY-rect.top)*view.level.heightPx/rect.height
        let nearest=-1, dist=14*14
        for(const j of view.level.junctions){const d=(j.vertex.px-x)**2+(j.vertex.py-y)**2;if(d<dist){nearest=j.idx;dist=d}}
        if(nearest<0)return
        const j=view.level.junctions[nearest]
        const tx=Math.floor(j.vertex.px/24),ty=Math.floor(j.vertex.py/24)
        if(core.toggleTile(ty*13+tx))j.state=1-j.state
      }
      c.addEventListener('click',click)
      function draw(now:number){
        if(cancelled)return
        const dt=Math.min((now-last)/1000,0.25);last=now
        if(!core.result){
          acc+=dt*speedRef.current
          let n=0
          while(acc>=0.02&&n++<40){
            acc-=0.02
            const before=core.slots.map(s=>({x:s.x,y:s.y,state:s.state}))
            core.frame();frame++
            core.slots.forEach((s,i)=>{if(s.state===2&&before[i].state===2){let dx=s.x-before[i].x,dy=s.y-before[i].y;if(dx>127)dx-=256;if(dx< -128)dx+=256;if(dy>127)dy-=256;if(dy< -128)dy+=256;if(dx||dy)headings[i]={x:dx,y:dy}}})
            if(core.result)break
          }
          if(acc>0.8)acc=0
        }
        view.time=frame/50;view.timeLeft=core.time;view.delivered=initial.remaining-core.remaining;view.crashesLeft=core.crashesLeft
        view.pendingEntries=core.spawner.warnings.flatMap((n,station)=>n?[{station,remaining:n,total:100}]:[])
        renderFrame(c,view,1,{scale,showBoardCounter:true})
        c.style.height='auto' // preserve aspect ratio when the canvas is narrowed on mobile
        const ctx=c.getContext('2d')!,dpr=c.width/(view.level.widthPx*scale)
        ctx.setTransform(scale*dpr,0,0,scale*dpr,0,0)
        core.slots.forEach((s,i)=>{
          if(s.state!==2&&s.state!==3)return
          const r={dest:s.destination,destLetter:String.fromCharCode(65+s.destination),state:'run',holdT:0,spawnGrace:0,wobble:frame/10,bonus:false,angle:Math.atan2(headings[i].y,headings[i].x)} as Robot
          if(s.state===3)ctx.globalAlpha=0.5
          // C64 sprite origin -> web board centre: +12 sprite centre, minus screen offset.
          drawRobot(ctx,r,s.x-16,s.y-37,headings[i].x,headings[i].y,1,now/1000)
          ctx.globalAlpha=1
        })
        const message=core.result===0x28?'Poziom ukończony':core.result?'Koniec gry':`Dostawy ${initial.remaining-core.remaining}/${initial.remaining} · Cykle ${core.time} · Kolizje ${core.crashesLeft}`
        setStatus(message)
        raf=requestAnimationFrame(draw)
      }
      raf=requestAnimationFrame(draw)
    }
    start().catch(e=>{if(!cancelled)setStatus(String(e))})
    return()=>{cancelled=true;cancelAnimationFrame(raf);if(click)c.removeEventListener('click',click);c.removeEventListener('contextmenu',turbo)}
  },[restart])
  return <main style={{minHeight:'100vh',padding:'20px',background:'#171a1c',color:'#fff',fontFamily:'sans-serif',textAlign:'center'}}>
    <h1>LOCOBOTS — test silnika C64, A1</h1>
    <p>Eksperymentalny tryb A1, bez zapisu postępów. Kliknij zwrotnicę; prawy przycisk myszy zmienia turbo. Prędkość: <button style={{color:'#fff',background:'#57442e',padding:'6px 12px'}} onClick={()=>setSpeed(speed===1?2:speed===2?4:1)}>{speed}×</button> <button style={{color:'#fff',background:'#57442e',padding:'6px 12px'}} onClick={()=>setRestart(x=>x+1)}>Od nowa</button> <a href={location.pathname} style={{color:'#ffdb75'}}>Wersja POPRAWNA</a></p>
    <p>{status}</p>
    <canvas ref={canvas} style={{maxWidth:'100%',height:'auto',cursor:'pointer',touchAction:'manipulation'}} />
    <p>Testowy stan początkowy i przybliżony odczyt pamięci losowania; inne poziomy i pełna integracja jeszcze nie są gotowe.</p>
  </main>
}

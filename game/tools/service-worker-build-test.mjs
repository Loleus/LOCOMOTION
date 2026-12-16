import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'

const source=fs.readFileSync('scripts/templates/sw.js','utf8').replaceAll('__BUILD__','test').replace('__PRECACHE__','[]')
const listeners=new Map(),store=new Map()
const canonical=k=>typeof k==='string'?new URL(k,'https://example.test/game/').href:k.url
const cache={async match(key){return store.get(canonical(key))},async put(key,value){store.set(canonical(key),value)},async addAll(){}}
let online=true,networkCalls=0
const response=body=>({ok:true,type:'basic',body,clone(){return response(body)}})
store.set('https://example.test/game/build.json',response('old'))
store.set('https://example.test/game/assets/a.js',response('cached script'))
const self={location:new URL('https://example.test/game/sw.js'),registration:{scope:'https://example.test/game/'},
 clients:{async claim(){}},async skipWaiting(){},addEventListener(name,fn){listeners.set(name,fn)}}
const sandbox={self,URL,Request,Promise,Map,setTimeout,clearTimeout,caches:{async open(){return cache},async keys(){return []}},
 async fetch(request,options){networkCalls++;assert.equal(options?.cache,'no-store');if(!online)throw Error('offline');return response('new')}}
vm.runInNewContext(source,sandbox)
async function request(url){let promise;listeners.get('fetch')({request:{method:'GET',mode:'cors',url},respondWith(p){promise=p}});assert.ok(promise);return await promise}
assert.equal((await request('https://example.test/game/build.json?nocache=111')).body,'new')
assert.equal(store.get('https://example.test/game/build.json').body,'new')
assert.equal(store.size,2,'query strings do not accumulate cache entries')
online=false
assert.equal((await request('https://example.test/game/build.json?nocache=222')).body,'new','offline fallback')
assert.equal((await request('https://example.test/game/assets/a.js')).body,'cached script')
assert.equal(networkCalls,2,'only identity attempted network')
const build=fs.readFileSync('src/game/build.ts','utf8').match(/BUILD_ID = '([^']+)'/)?.[1]
assert.equal(build,JSON.parse(fs.readFileSync('public/build.json','utf8')).v)
console.log(`Build ${build}: menu/source identity agrees; SW checks network and keeps offline fallback`)

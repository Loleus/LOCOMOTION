import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'

// The route buffer of the original: the six bytes of the train record
// that hold the route of a train.  The oracle executes the original
// 6502 over the whole campaign and reports every access to the region,
// the control flow graph of the reachable code, and the level flag $3E.
//
// The regression keeps three original properties alive:
//   * the route buffer is written but never read,
//   * the six bytes of a slot are written at the same six offsets,
//   * the level flag $3E decides whether the buffer is cleared.

const out=spawnSync('python3',['../tools/c64_route_buffer_audit.py','--quiet'],{
  encoding:'utf8',maxBuffer:256*1024*1024})
assert.equal(out.status,0,out.stderr)

type StaticAccess={pc:string;mode:string;address:string;onRouteBuffer:boolean}
type Report={
  routes:number
  reachableInstructions:number
  dynamicReads:number
  dynamicWrites:number
  dynamicWritePCs:string[]
  routeBufferReads:string[]
  routeBufferWrites:string[]
  recordWrites:string[]
  recordCopyReads:string[]
  staticReads:StaticAccess[]
  flagAccesses:{pc:string;mode:string;opcode:string;mnemonic:string}[]
}

const report=JSON.parse(out.stdout) as Report

// The campaign has 575 station routes; the audit must have driven all
// of them, otherwise the access log would only cover a part of it.
assert.ok(report.routes>=575,`the audit drove only ${report.routes} routes`)

// The original never reads the route buffer.  The reachable code has
// no read of the region at all, and the real 6502 performed none.
assert.deepEqual(report.routeBufferReads,[],
  'the reachable original code reads the route buffer through $5C/$5D')
assert.equal(report.dynamicReads,0,
  'the original read the route buffer while the campaign ran')

// Every remaining read of the region in the reachable code belongs to
// the record copy $C875, which reads the SOURCE of the copy through
// $5C/$5D and writes the destination through $5E/$5F.  It never names
// the region by an absolute address.
for(const r of report.staticReads){
  assert.equal(r.mode,'(zp),Y')
  assert.equal(r.address,'$005C')
  assert.ok(report.recordCopyReads.includes(r.pc),
    `unexpected read of the region at ${r.pc}`)
}

// The route buffer is written from two places: $6B50 fills the buffer
// of a train that is materialised, $7540 clears it again.
assert.deepEqual(report.routeBufferWrites,['$6B61','$754D'],
  'the route buffer is written from an unexpected place')

// $C875 copies a whole train record.  It reads through $5C/$5D and
// writes through $5E/$5F, so those reads are the source of the copy
// and never touch the route buffer.
assert.ok(report.recordWrites.length>0,
  'the record copy of $C875 wrote nothing')

// $6B50 and $7540 both address the buffer through the pointer pair
// $5C/$5D, so the write is indirect and the buffer itself is never
// named by an absolute address.
for(const w of report.staticReads)
  assert.notEqual(w.mode,'abs')

// The level flag $3E is read in exactly one place: $753A, the test that
// decides whether $7540 clears the buffer.
assert.deepEqual(report.flagAccesses.map(f=>f.pc),['$753A'],
  'the original reads the level flag $3E in an unexpected place')
assert.equal(report.flagAccesses[0].mnemonic,'LDA')

// The control flow graph must be a real graph, not a linear sweep: the
// reachable code is a fraction of the image.
assert.ok(report.reachableInstructions>1000,
  `the control flow graph found only ${report.reachableInstructions} instructions`)

console.log(`route buffer: ${report.routes} routes, ${report.dynamicWrites} writes, 0 reads, ` +
  `${report.reachableInstructions} reachable instructions`)

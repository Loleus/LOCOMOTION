/** BUILD identity — MUST match public/build.json (checked at boot).
 *  Bump together with every commit that changes anything the browser can
 *  cache (bundle, gfx, sw). If the server's build.json differs, the boot
 *  self-heal force-reloads ONCE — a stale tab (old JS + old SW cache) can
 *  never keep running after an update. */
export const BUILD_ID = '50i206'

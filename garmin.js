// Page side of the Garmin connection. The session lives in memory only and is gone when the app closes.
const Garmin = (() => {
  const KEY = 'ridgeline-garmin', b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), te = new TextEncoder();
  let session = '', until = 0, ready = null, kind = '';
  const url = () => { try { return localStorage.getItem(KEY) || ''; } catch { return ''; } };
  // nothing here may wait for ever: phones drop connections when an app goes to the background
  const late = (ms, more) => { const c = new AbortController(), t = setTimeout(() => c.abort(), ms); more?.(c); return [c.signal, () => clearTimeout(t)]; };
  async function call(path, body, base = url()) {
    const [signal, done] = late(/file$/.test(path) ? 90000 : 25000);
    let r; try { r = await fetch(base + path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json', ...(path === '/device' ? { Authorization: 'Bearer ' + session } : {}) }, body: JSON.stringify(body), signal } : { headers: { Authorization: 'Bearer ' + session }, signal }); if (r.ok) r = new Response(await r.arrayBuffer(), { status: r.status, headers: r.headers }); } catch { throw Error('The relay did not answer. Check its address and your connection.'); } finally { done(); }
    if (r.ok) return r; if (r.status === 401) session = ''; throw Error((await r.json().catch(() => ({}))).error || 'The relay answered with an error.');
  }
  // fetched ahead of the tap, because Safari wants Face ID to follow the tap directly
  const prepare = (base = url()) => { if (base && !(ready && ready.base === base && Date.now() - ready.at < 110000)) ready = { base, at: Date.now(), p: call('/challenge', {}, base).then(r => r.json()).then(j => te.encode(j.challenge)) }; ready?.p.catch(() => { ready = null; }); return ready?.p; };
  const spend = async base => { const c = await prepare(base); ready = null; return c; };
  const keep = async (r, k = 's') => { session = (await r.json()).session; kind = k; until = Date.now() + 19 * 60000; };
  // the device's own key for automatic import: made here, not exportable, kept in the browser's key storage
  const AUTO = KEY + '-auto', keys = f => new Promise((ok, no) => { const r = indexedDB.open('ridgeline-key', 1); r.onupgradeneeded = () => r.result.createObjectStore('k'); r.onerror = () => no(r.error); r.onsuccess = () => { const d = r.result, t = d.transaction('k', 'readwrite'), q = f(t.objectStore('k')); t.oncomplete = () => { d.close(); ok(q.result); }; t.onerror = t.onabort = () => { d.close(); no(t.error); }; }; });
  const SYNC = KEY + '-sync', synced = () => { try { return !!localStorage.getItem(SYNC); } catch { return false; } }, mine = () => keys(s => s.get('device')).catch(() => null);
  const flag = v => { try { v ? localStorage.setItem(AUTO, '1') : localStorage.removeItem(AUTO); } catch {} }, isAuto = () => { try { return !!localStorage.getItem(AUTO); } catch { return false; } };
  const sign = async (k, what) => { const { challenge } = await (await call('/challenge', {})).json(); return { id: k.id, challenge, signature: b64(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, k.key, te.encode(`ridgeline-device|${location.origin}|${what}|${challenge}`))) }; };
  // one Face ID request at a time; stop() ends one that shows no sign of life, so that the next tap can ask again
  let asking = null;
  const face = async f => { asking?.abort(); const [signal, done] = late(75000, c => { asking = c; }), mine = asking; try { return await f(signal); } catch (e) { throw signal.aborted ? Error('Face ID did not answer. Please tap again.') : e; } finally { done(); if (asking === mine) asking = null; } };
  const proof = async challenge => { const c = await face(signal => navigator.credentials.get({ signal, publicKey: { challenge, rpId: location.hostname, userVerification: 'required', timeout: 60000 } })), r = c.response; return { id: c.id, clientDataJSON: b64(r.clientDataJSON), authenticatorData: b64(r.authenticatorData), signature: b64(r.signature) }; };
  const friendly = e => e.name === 'NotAllowedError' ? Error('Face ID did not finish. Please tap again.') : e.name === 'InvalidStateError' ? Error('This device already has a passkey for Ridgeline.') : e;
  return {
    get auto() { return !!url() && isAuto(); },
    get synced() { return !!url() && synced(); },
    // sync signs in with the same device key as automatic import; the key goes when neither needs it
    set synced(v) { try { v ? localStorage.setItem(SYNC, '1') : localStorage.removeItem(SYNC); } catch {} },
    async autoOn() { await this.enroll(); flag(true); },
    async enroll() {
      if (await mine()) try { session = ''; await this.quiet(); return; } catch (e) { if (!/no longer allowed/.test(e.message)) throw e; }
      if (session && kind !== 's') session = ''; await this.unlock(true); const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign', 'verify']);
      let id; try { ({ id } = await (await call('/device', { publicKey: b64(await crypto.subtle.exportKey('spki', pair.publicKey)) })).json()); } catch (e) { throw e.message === 'Not found.' ? Error('Your relay needs its latest version for automatic import.') : e; }
      await keys(s => s.put({ key: pair.privateKey, id }, 'device'));
    },
    async autoOff() { flag(false); await this.leave(); },
    async leave() { if (isAuto() || synced()) return; try { const k = await keys(s => s.get('device')); if (k && url()) await call('/device/login', { ...await sign(k, 'remove'), remove: true }); } catch {} await keys(s => s.delete('device')).catch(() => {}); },
    // signs in without asking, with the device's own key
    async quiet() { if (this.unlocked) return; const k = await keys(s => s.get('device')); if (!k) { flag(false); throw Error('Automatic import is no longer allowed for this device.'); } try { await keep(await call('/device/login', await sign(k, 'login')), 'd'); } catch (e) { if (/no longer allowed/.test(e.message)) { flag(false); await keys(s => s.delete('device')).catch(() => {}); } throw e; } },
    get connected() { return !!url(); }, get asking() { return !!asking; }, stop() { asking?.abort(); }, get unlocked() { return !!session && Date.now() < until; }, prepare,
    clean(s) { let u; try { u = new URL(/^https?:/.test(s) ? s : 'https://' + s.trim()); } catch { throw Error('That does not look like a relay address.'); } if (u.protocol !== 'https:' && u.hostname !== 'localhost') throw Error('The relay address must start with https.'); return u.origin; },
    async setup(address, setupCode) {
      const base = this.clean(address), challenge = await spend(base);
      try {
        // no setup code: another device of the same person is connected already, and its passkey came along in the keychain
        if (!setupCode.trim()) { await keep(await call('/login', await proof(challenge), base)); localStorage.setItem(KEY, base); return; }
        const c = await face(signal => navigator.credentials.create({ signal, publicKey: { challenge, rp: { id: location.hostname, name: 'Ridgeline' }, user: { id: crypto.getRandomValues(new Uint8Array(16)), name: 'Ridgeline', displayName: 'Ridgeline Garmin access' }, pubKeyCredParams: [{ type: 'public-key', alg: -7 }], authenticatorSelection: { residentKey: 'required', userVerification: 'required' }, timeout: 60000 } })), r = c.response;
        await keep(await call('/register', { setupCode: setupCode.trim(), id: c.id, clientDataJSON: b64(r.clientDataJSON), authenticatorData: b64(r.getAuthenticatorData()), publicKey: b64(r.getPublicKey()) }, base));
        localStorage.setItem(KEY, base);
      } catch (e) { throw friendly(e); }
    },
    async unlock(face) {
      if (this.unlocked) return; if (!face && (this.auto || this.synced)) return this.quiet(); const challenge = await spend();
      try { await keep(await call('/login', await proof(challenge))); } catch (e) { throw friendly(e); }
    },
    list: async start => (await call('/activities?start=' + (start || 0))).json(),
    file: async id => (await call(`/activities/${id}/file`)).arrayBuffer(),
    // with Face ID in any case, for steps that cannot be undone
    async face() { if (session && kind !== 's') session = ''; await this.unlock(true); },
    async vault(path, body) { let r; const go = () => fetch(url() + '/sync' + path, { signal: late(150000)[0], method: body === undefined ? 'GET' : 'POST', headers: { Authorization: 'Bearer ' + session, ...(body ? { 'Content-Type': 'application/octet-stream' } : {}) }, ...(body ? { body } : {}) }); await this.unlock(); try { r = await go(); if (r.status === 401) { session = ''; await this.unlock(); r = await go(); } } catch (e) { throw e instanceof TypeError || e.name === 'AbortError' ? Error('The relay did not answer. Check its address and your connection.') : e; }
      if (r.ok || r.status === 409) return r; const m = (await r.json().catch(() => ({}))).error; throw Error(m === 'Not found.' ? 'Your relay needs its latest version for sync.' : m || 'The relay answered with an error.'); },
    async forget() { this.synced = false; await this.autoOff(); session = ''; try { localStorage.removeItem(KEY); } catch {} }
  };
})();

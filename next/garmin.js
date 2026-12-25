// Page side of the Garmin connection. The session lives in memory only and is gone when the app closes.
const Garmin = (() => {
  const KEY = 'ridgeline-garmin', b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), te = new TextEncoder();
  let session = '', until = 0, ready = null;
  const url = () => { try { return localStorage.getItem(KEY) || ''; } catch { return ''; } };
  async function call(path, body, base = url()) {
    let r; try { r = await fetch(base + path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : { headers: { Authorization: 'Bearer ' + session } }); } catch { throw Error('The relay did not answer. Check its address and your connection.'); }
    if (r.ok) return r; if (r.status === 401) session = ''; throw Error((await r.json().catch(() => ({}))).error || 'The relay answered with an error.');
  }
  // fetched ahead of the tap, because Safari wants Face ID to follow the tap directly
  const prepare = (base = url()) => { if (base && !(ready && ready.base === base && Date.now() - ready.at < 120000)) ready = { base, at: Date.now(), p: call('/challenge', {}, base).then(r => r.json()).then(j => te.encode(j.challenge)) }; ready?.p.catch(() => { ready = null; }); return ready?.p; };
  const spend = async base => { const c = await prepare(base); ready = null; return c; };
  const keep = async r => { session = (await r.json()).session; until = Date.now() + 19 * 60000; };
  const friendly = e => e.name === 'NotAllowedError' ? Error('Face ID was cancelled.') : e.name === 'InvalidStateError' ? Error('This device already has a passkey for Ridgeline.') : e;
  return {
    get connected() { return !!url(); }, get unlocked() { return !!session && Date.now() < until; }, prepare,
    clean(s) { let u; try { u = new URL(/^https?:/.test(s) ? s : 'https://' + s.trim()); } catch { throw Error('That does not look like a relay address.'); } if (u.protocol !== 'https:' && u.hostname !== 'localhost') throw Error('The relay address must start with https.'); return u.origin; },
    async setup(address, setupCode) {
      const base = this.clean(address), challenge = await spend(base);
      try {
        const c = await navigator.credentials.create({ publicKey: { challenge, rp: { id: location.hostname, name: 'Ridgeline' }, user: { id: crypto.getRandomValues(new Uint8Array(16)), name: 'Ridgeline', displayName: 'Ridgeline Garmin access' }, pubKeyCredParams: [{ type: 'public-key', alg: -7 }], authenticatorSelection: { residentKey: 'required', userVerification: 'required' }, timeout: 120000 } }), r = c.response;
        await keep(await call('/register', { setupCode: setupCode.trim(), id: c.id, clientDataJSON: b64(r.clientDataJSON), authenticatorData: b64(r.getAuthenticatorData()), publicKey: b64(r.getPublicKey()) }, base));
        localStorage.setItem(KEY, base);
      } catch (e) { throw friendly(e); }
    },
    async unlock() {
      if (this.unlocked) return; const challenge = await spend();
      try { const c = await navigator.credentials.get({ publicKey: { challenge, rpId: location.hostname, userVerification: 'required', timeout: 120000 } }), r = c.response;
        await keep(await call('/login', { id: c.id, clientDataJSON: b64(r.clientDataJSON), authenticatorData: b64(r.authenticatorData), signature: b64(r.signature) })); } catch (e) { throw friendly(e); }
    },
    list: async start => (await call('/activities?start=' + (start || 0))).json(),
    file: async id => (await call(`/activities/${id}/file`)).arrayBuffer(),
    forget() { session = ''; try { localStorage.removeItem(KEY); } catch {} }
  };
})();

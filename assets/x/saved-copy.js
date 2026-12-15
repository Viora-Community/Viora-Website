/* A copy, kept in this browser, of what the server last said about credits, points and the shop, so the pages can
   still show it while the server or its storage is down. Display only: nothing here is ever sent back, so editing it
   changes nothing on the account. The next good answer from the server replaces it. */
(function (root) {
  const owner = () => { try { return JSON.parse(localStorage.getItem('viora_session') || 'null')?.email || ''; } catch { return ''; } };
  const key = name => 'viora_saved_' + name + '_' + owner();
  root.VioraSaved = {
    save(name, data) { try { if (owner()) localStorage.setItem(key(name), JSON.stringify({ at: Date.now(), data })); } catch {} },
    read(name) { try { return owner() ? JSON.parse(localStorage.getItem(key(name)) || 'null') : null; } catch { return null; } },
    when(saved) { return new Date(saved.at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); }
  };
})(typeof window !== 'undefined' ? window : globalThis);

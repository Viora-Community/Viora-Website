/* The browser copy of profile fields. The account service owns the profile; this copy keeps the page and Community useful when it is offline. */
(function () {
  function key(email) { return 'viora_profile_' + String(email || 'local').toLowerCase(); }
  function read(email) {
    try {
      const value = JSON.parse(localStorage.getItem(key(email)) || '{}');
      return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
    } catch { return {}; }
  }
  function write(email, value) {
    try { localStorage.setItem(key(email), JSON.stringify(value)); return true; }
    catch { return false; }
  }
  window.VioraProfile = { key, read, write };
})();

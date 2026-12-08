/* ROCK CANDY — namespace bootstrap. Loaded first in the browser; required by node tests. */
var RC = (typeof RC !== 'undefined') ? RC : {};
['core', 'content', 'sim', 'or', 'models', 'gams', 'ai', 'app', 'net', 'ui'].forEach(function (k) { RC[k] = RC[k] || {}; });
if (typeof globalThis !== 'undefined') globalThis.RC = RC;
if (typeof module !== 'undefined') module.exports = RC;

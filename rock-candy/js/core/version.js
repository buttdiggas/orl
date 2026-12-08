/* ROCK CANDY — core/version.js: app, rules and log schema versions. */
var RC = (typeof RC !== 'undefined') ? RC : (typeof require !== 'undefined' ? require('../rc.js') : {});
RC.core = RC.core || {};
RC.core.version = { app: '0.1.0', rules: 1, log: 1 };
if (typeof module !== 'undefined') module.exports = RC.core.version;

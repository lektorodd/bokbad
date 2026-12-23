// Node 25 and later has its own localStorage, which is undefined without --localstorage-file
// and hides the one from jsdom. Tests must use the one from jsdom, as in a browser.
for (const name of ['localStorage', 'sessionStorage']) {
  Object.defineProperty(globalThis, name, {
    configurable: true,
    value: globalThis.jsdom.window[name]
  });
}

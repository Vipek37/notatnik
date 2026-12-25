(() => {
  "use strict";
  // Synchronizacja chmurowa została wyłączona. Notatki są zapisywane lokalnie
  // przez główny skrypt aplikacji (localStorage).
  window.notatnikCloudSync = {
    enabled: false,
    sync() { return Promise.resolve(false); }
  };
})();

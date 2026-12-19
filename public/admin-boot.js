// Starts the admin once every script above has loaded.
if (token) { show(true); go('dashboard'); loadAll(); } else { show(false); step('login'); }

const msg = (k, v) => chrome.i18n.getMessage(k, v);
document.documentElement.lang = chrome.i18n.getUILanguage().slice(0, 2);
for (const e of document.querySelectorAll("[data-i18n]")) e.textContent = msg(e.dataset.i18n);
for (const e of document.querySelectorAll("[data-label]")) e.setAttribute("aria-label", msg(e.dataset.label));

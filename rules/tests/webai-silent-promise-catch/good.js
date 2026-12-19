export const load = (url) => fetch(url).catch(() => null /* offline: the caller shows the saved copy */);
export const close = (c) => c.close().catch(() => { /* closed already */ });

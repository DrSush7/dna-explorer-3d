// Where the page's own data files come from. On a site of its own, index.html lists a short version of every data file or folder (window.DATA_VER);
// it goes into the address, so a browser can keep a file for good and still gets the new one when the data change.
const V = window.DATA_VER || {};
export const at = (u) => { const v = V[u] || V[u.split('/')[0]]; return v ? `${u}?v=${v}` : u; };
export const get = (u) => fetch(at(u));

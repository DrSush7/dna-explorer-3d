// The large data files. On claude.ai they are assets of the artifact (/_blob/<id>); a copy on a site of its own keeps them in a folder that its index.html names (window.DATA_DIR = 'data/').
const dir = window.DATA_DIR;
export const blob = (id, what) => fetch(dir ? `${dir}${id}.json` : `/_blob/${id}`).then((r) => { if (!r.ok) throw new Error(`${what} ${r.status}`); return r.json(); });

// A chave do grupo fica guardada no aparelho e some depois do cadastro.
const STORAGE = 'convite-chave';

export const readKey = () => localStorage.getItem(STORAGE);
export const saveKey = (key: string) => localStorage.setItem(STORAGE, key);
export const clearKey = () => localStorage.removeItem(STORAGE);

/** Lê um valor do fragmento do endereço, como `#k=...`. */
export const fromHash = (hash: string, name: string) => new URLSearchParams(hash.slice(1)).get(name);

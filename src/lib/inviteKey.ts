// A chave do grupo fica só nesta aba e some depois do cadastro.
const STORAGE = 'convite-chave';

export const readKey = () => sessionStorage.getItem(STORAGE);
export const saveKey = (key: string) => sessionStorage.setItem(STORAGE, key);
export const clearKey = () => sessionStorage.removeItem(STORAGE);

/** Lê um valor do fragmento do endereço, como `#k=...`. */
export const fromHash = (hash: string, name: string) => new URLSearchParams(hash.slice(1)).get(name);

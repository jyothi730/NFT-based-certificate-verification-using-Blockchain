import { create } from 'zustand';

const STORAGE_KEY = 'certchain_wallet_auth';

function loadStored() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { address: null, isIssuer: false, isOwner: false, user: null };
    const data = JSON.parse(raw);
    const address = data.address || null;
    const isIssuer = !!data.isIssuer;
    const isOwner = !!data.isOwner;
    const user = address
      ? { id: address, name: address.slice(0, 6) + '...' + address.slice(-4), role: isOwner ? 'admin' : 'issuer', email: '' }
      : null;
    return { address, isIssuer, isOwner, user };
  } catch {
    return { address: null, isIssuer: false, isOwner: false, user: null };
  }
}

const useAuth = create((set, get) => ({
  ...loadStored(),

  setAuth: ({ address, isIssuer, isOwner }) => {
    const user = address
      ? { id: address, name: address.slice(0, 6) + '...' + address.slice(-4), role: isOwner ? 'admin' : 'issuer', email: '' }
      : null;
    if (address) {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ address, isIssuer: !!isIssuer, isOwner: !!isOwner })
      );
    } else {
      localStorage.removeItem(STORAGE_KEY);
    }
    set({ address: address || null, isIssuer: !!isIssuer, isOwner: !!isOwner, user });
  },

  logout: () => {
    localStorage.removeItem(STORAGE_KEY);
    set({ address: null, isIssuer: false, isOwner: false, user: null });
  },
}));

export default useAuth;

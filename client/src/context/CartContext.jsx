import { createContext, useContext, useEffect, useState } from 'react';

const CART_STORAGE_KEY = 'mojo_pizza_cart_v1';

const defaultCart = {
  items: [],
  serviceType: 'Delivery',
  deliveryAddress: '',
  notes: '',
};

const CartContext = createContext(null);

export function CartProvider({ children }) {
  const [cart, setCart] = useState(() => {
    try {
      const raw = localStorage.getItem(CART_STORAGE_KEY);
      if (!raw) return defaultCart;
      const parsed = JSON.parse(raw);
      return {
        items: Array.isArray(parsed.items) ? parsed.items : [],
        serviceType: parsed.serviceType || 'Delivery',
        deliveryAddress: parsed.deliveryAddress || '',
        notes: parsed.notes || '',
      };
    } catch {
      return defaultCart;
    }
  });

  useEffect(() => {
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
  }, [cart]);

  useEffect(() => {
    const handleLogout = () => {
      localStorage.removeItem(CART_STORAGE_KEY);
      setCart(defaultCart);
    };
    window.addEventListener('mojo:auth-logout', handleLogout);
    return () => window.removeEventListener('mojo:auth-logout', handleLogout);
  }, []);

  const addItem = (item) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setCart((prev) => ({
      ...prev,
      items: [...prev.items, { ...item, cartItemId: id }],
    }));
  };

  const removeItem = (cartItemId) => {
    setCart((prev) => ({
      ...prev,
      items: prev.items.filter((i) => i.cartItemId !== cartItemId),
    }));
  };

  const updateQuantity = (cartItemId, quantity) => {
    const qty = Math.max(1, Math.min(20, Number(quantity) || 1));
    setCart((prev) => ({
      ...prev,
      items: prev.items.map((i) =>
        i.cartItemId === cartItemId ? { ...i, quantity: qty } : i
      ),
    }));
  };

  const setServiceType = (serviceType) =>
    setCart((prev) => ({ ...prev, serviceType }));

  const setDeliveryAddress = (deliveryAddress) =>
    setCart((prev) => ({ ...prev, deliveryAddress }));

  const setNotes = (notes) => setCart((prev) => ({ ...prev, notes }));

  const clearCart = () => setCart(defaultCart);

  const itemCount = cart.items.reduce((sum, i) => sum + (i.quantity || 1), 0);
  const subtotalPaise = cart.items.reduce(
    (sum, i) => sum + (i.unitPricePaise || 0) * (i.quantity || 1),
    0
  );

  return (
    <CartContext.Provider
      value={{
        items: cart.items,
        serviceType: cart.serviceType,
        deliveryAddress: cart.deliveryAddress,
        notes: cart.notes,
        itemCount,
        subtotalPaise,
        addItem,
        removeItem,
        updateQuantity,
        setServiceType,
        setDeliveryAddress,
        setNotes,
        clearCart,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used inside CartProvider');
  return ctx;
}

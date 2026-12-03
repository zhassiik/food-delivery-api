// The shopping cart. It is kept in localStorage, so it survives a page reload.
// A cart belongs to ONE restaurant (one order = one restaurant, like in the backend).

import { createContext, useContext, useEffect, useState } from "react";

const CART_KEY = "food_delivery_cart";
const EMPTY_CART = { restaurant: null, items: [] };

const CartContext = createContext(null);

function loadCart() {
  try {
    return JSON.parse(localStorage.getItem(CART_KEY)) || EMPTY_CART;
  } catch {
    return EMPTY_CART;
  }
}

export function CartProvider({ children }) {
  // restaurant: {id, name, delivery_fee, min_order_amount}; items: [{id, name, price, quantity}]
  const [cart, setCart] = useState(loadCart);

  // Save after every change
  useEffect(() => {
    localStorage.setItem(CART_KEY, JSON.stringify(cart));
  }, [cart]);

  // Returns false when the cart has food from another restaurant and the user does not want to clear it
  function add(restaurant, item) {
    if (cart.restaurant && cart.restaurant.id !== restaurant.id) {
      const ok = window.confirm(
        `Your cart has food from ${cart.restaurant.name}. Clear it and start a new order from ${restaurant.name}?`,
      );
      if (!ok) return false;
      setCart({ restaurant: pickRestaurant(restaurant), items: [{ ...pickItem(item), quantity: 1 }] });
      return true;
    }
    setCart((current) => {
      const exists = current.items.find((line) => line.id === item.id);
      const items = exists
        ? current.items.map((line) => (line.id === item.id ? { ...line, quantity: line.quantity + 1 } : line))
        : [...current.items, { ...pickItem(item), quantity: 1 }];
      return { restaurant: pickRestaurant(restaurant), items };
    });
    return true;
  }

  function changeQuantity(itemId, change) {
    setCart((current) => {
      const items = current.items
        .map((line) => (line.id === itemId ? { ...line, quantity: line.quantity + change } : line))
        .filter((line) => line.quantity > 0);
      return items.length ? { ...current, items } : EMPTY_CART;
    });
  }

  function clear() {
    setCart(EMPTY_CART);
  }

  const itemsTotal = cart.items.reduce((sum, line) => sum + line.price * line.quantity, 0);
  const count = cart.items.reduce((sum, line) => sum + line.quantity, 0);
  const deliveryFee = cart.restaurant ? cart.restaurant.delivery_fee : 0;
  const minOrder = cart.restaurant ? cart.restaurant.min_order_amount : 0;

  const value = {
    cart,
    count,
    itemsTotal,
    deliveryFee,
    total: itemsTotal + deliveryFee,
    missingForMinimum: Math.max(0, minOrder - itemsTotal), // > 0: the backend would answer 400
    quantityOf: (itemId) => cart.items.find((line) => line.id === itemId)?.quantity || 0,
    add,
    changeQuantity,
    clear,
  };
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

function pickRestaurant(r) {
  return { id: r.id, name: r.name, delivery_fee: r.delivery_fee, min_order_amount: r.min_order_amount };
}

function pickItem(item) {
  return { id: item.id, name: item.name, price: item.price };
}

export function useCart() {
  return useContext(CartContext);
}

// Small pop-up messages in the corner: toast.success("Saved"), toast.error("Something went wrong")

import { createContext, useCallback, useContext, useMemo, useState } from "react";

const ToastContext = createContext(null);
let nextId = 1;

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const remove = useCallback((id) => setToasts((list) => list.filter((t) => t.id !== id)), []);

  const show = useCallback(
    (type, text) => {
      const id = nextId++;
      setToasts((list) => [...list, { id, type, text }]);
      setTimeout(() => remove(id), 4000); // disappears after 4 seconds
    },
    [remove],
  );

  const toast = useMemo(
    () => ({ success: (text) => show("success", text), error: (text) => show("error", text) }),
    [show],
  );

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast toast-${t.type}`} onClick={() => remove(t.id)}>
            {t.text}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}

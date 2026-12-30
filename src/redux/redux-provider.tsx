'use client'
import React from "react";
import { Provider } from "react-redux";
import { store } from "./store";
import CartPersist from "./cart-persist";
import DesignFiles from "./design-files";

const ReduxProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    return (
        <Provider store={store}>
            <CartPersist />
            {children}
            <DesignFiles />
        </Provider>
    )
}

export default ReduxProvider

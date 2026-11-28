import { createSlice, PayloadAction } from "@reduxjs/toolkit";

interface IInitialState {
    sizes?: Array<{name: string, qty: number, userQty: number}>,
}

const initialState: IInitialState = {}

const utilsSlice = createSlice({
    name: 'utils',
    initialState,
    reducers: {
        setInitialSizes: (state, action: PayloadAction<Array<{name: string, qty: number, userQty: number}>>) => {
            return {
                ...state,
                sizes: action.payload
            }
        },
        resetStateSizes: (state) => {
            state.sizes = [];
        },
        updateSizes: (state, action: PayloadAction<{ id: string, name: string }>) => {
            state.sizes?.forEach((item) => {
                if (item.name === action.payload.name) {
                    if (action.payload.id === 'increase' && item.userQty < item.qty) item.userQty += 1;
                    if (action.payload.id === 'decrease' && item.userQty > 0) item.userQty -= 1;
                }
            })
        },
    }
})

export const { actions, reducer } = utilsSlice;

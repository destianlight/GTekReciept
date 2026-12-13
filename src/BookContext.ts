import { createContext, useContext } from 'react';

export const BookContext = createContext<{ bookId: number; name: string }>({ bookId: 0, name: '' });
export const useBook = () => useContext(BookContext);

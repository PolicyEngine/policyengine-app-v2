import { createContext } from 'react';

/**
 * Whether an error message offers "Try again". False where nothing can be
 * pressed, such as a small picture of a chart: the message says only why.
 */
export const OffersRetryContext = createContext(true);

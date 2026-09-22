// This file is now primarily for defining the initial shape of the data.
// All data mutations and state management are handled in the DataContext.

import type { Party, Advance, Expense } from './types';

// Let's assume 'user-alice' is the admin's ID
const adminUserId = 'user-alice';
const regularUserId = 'user-charlie';


export const initialParties: Party[] = [];

export const initialAdvances: Advance[] = [];

export const initialExpenses: Expense[] = [];

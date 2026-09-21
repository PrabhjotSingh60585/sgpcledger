# **App Name**: LedgerLink

## Core Features:

- Advance Register: Record party-wise advances with details like date, purpose, and amount, and automatically calculate the balance.
- Expense Booking: Book expenses against existing advances, automatically reducing the advance liability. Supports partial and multiple adjustments.
- Bill Upload: Upload bills (PDF/JPG) and link them to expense entries. One bill can be linked to one or split across multiple expenses.
- Accounting Logic Automation: Automate accounting entries. Advance given is treated as an asset, and expense booking creates an expense debit and advance credit entry. Prevents double expense booking.
- Excel Import - Advances: Import advances from Excel, with columns for date, name, purpose, amount, mode, and reference. Automatically validates totals and duplicates.
- Excel Import - Expense Adjustment: Import expense adjustments from Excel. Map expense rows to advance IDs, and generate error reports if advance balance is insufficient.
- Suggest Advance Adjustments: AI tool suggests which advance to adjust against the entered expense. It can also optionally allow you to adjust based on a first in, first out rule, or date based adjustment option

## Style Guidelines:

- Primary color: Deep Blue (#1E3A8A) to evoke trust and professionalism.
- Background color: Light gray (#F5F7FA) for a clean, uncluttered interface.
- Accent color: Teal (#38BDF8) to highlight important actions and information.
- Font pairing: 'Inter' (sans-serif) for both headlines and body text, providing a modern and neutral appearance.
- Use simple, clear icons to represent different types of transactions and actions.
- Maintain a clean and organized layout, focusing on data clarity and easy navigation.
- Subtle animations and transitions to enhance user experience without being distracting.
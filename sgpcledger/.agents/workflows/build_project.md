# Building LedgerLink

Follow these steps to install dependencies, clean up conflicts, and compile/build the LedgerLink Next.js application.

## Step 1: Install Dependencies
Ensure all npm packages and type definitions are installed:
```bash
npm install
npm install -D @types/jspdf
```

## Step 2: Clean up Invalid Files and Conflicts
If there are compilation issues, ensure that:
1. `src/firebase/rules.ts` is deleted (this is a duplicate Firestore security rules file with `.ts` extension that fails TypeScript compilation).
2. Any merge conflicts in `src/app/dashboard/salary/review-salary-tab.tsx` are resolved (look for `<<<<<<< HEAD` at the end of the file).

## Step 3: Run TypeScript Type Check (Optional)
To verify TypeScript sanity across the codebase:
```bash
npm run typecheck
```

## Step 4: Build for Production
To compile and bundle the Next.js application:
```bash
npm run build
```

/** Shared, fixed en-IN presentation formatters. Never use for accounting arithmetic. */
export const inrRoundedFormatter = /* @__PURE__ */ new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
export const integerDecimalFormatter = /* @__PURE__ */ new Intl.NumberFormat('en-IN', { style: 'decimal', minimumFractionDigits: 0, maximumFractionDigits: 0 });
export const inrWholeFormatter = /* @__PURE__ */ new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 0, maximumFractionDigits: 0 });
export const twoDecimalFormatter = /* @__PURE__ */ new Intl.NumberFormat('en-IN', { style: 'decimal', minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const inrOptionalPaiseFormatter = /* @__PURE__ */ new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 0 });
export const inrMinimumPaiseFormatter = /* @__PURE__ */ new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2 });
export const roundedNumberFormatter = /* @__PURE__ */ new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
export const inrPaiseFormatter = /* @__PURE__ */ new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 });

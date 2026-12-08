import { jsPDF } from 'jspdf';
import { applyPlugin } from 'jspdf-autotable';

// AutoTable 5 no longer patches jsPDF as a side effect of importing the package.
// Keep existing doc.autoTable call sites working while using the supported API.
applyPlugin(jsPDF);

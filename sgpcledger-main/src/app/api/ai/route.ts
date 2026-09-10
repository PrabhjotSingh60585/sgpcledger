import { NextResponse } from "next/server";
import { ai } from "@/ai/genkit";
import { googleAI } from "@genkit-ai/google-genai";
import { collection, query, where, getDocs, setDoc, doc } from "firebase/firestore";
import { firestore } from "@/firebase/firebase";
import { v4 as uuidv4 } from 'uuid';
import { z } from "genkit";

export async function POST(req: Request) {
    try {
        const { prompt, history, mediaUrl, branchId, role, userId } = await req.json();

        const currentBranchId = branchId || null;
        const currentUserId = userId || null;

        // --- READ TOOLS ---
        const listEmployeesTool = ai.defineTool(
          {
            name: 'listEmployees',
            description: 'Retrieve the list of employees/staff members for the current branch, including designations, salary amounts, biometric IDs, etc.',
            inputSchema: z.object({}),
            outputSchema: z.any(),
          },
          async () => {
            if (!currentBranchId) return { error: "No branch ID provided" };
            const q = query(collection(firestore, 'employees'), where('branchId', '==', currentBranchId));
            const snap = await getDocs(q);
            return snap.docs.map(d => {
                const data = d.data();
                return {
                    id: d.id,
                    name: data.name,
                    designation: data.designation,
                    contractType: data.contractType,
                    amount: data.amount,
                    calculationSource: data.calculationSource,
                    biometricId: data.biometricId,
                    status: data.status
                };
            });
          }
        );

        const listAdvancesTool = ai.defineTool(
          {
            name: 'listAdvances',
            description: 'Retrieve the list of financial advances and manual credits for the current branch.',
            inputSchema: z.object({}),
            outputSchema: z.any(),
          },
          async () => {
            if (!currentBranchId) return { error: "No branch ID provided" };
            const q = collection(firestore, 'users', currentBranchId, 'advances');
            const snap = await getDocs(q);
            return snap.docs.map(d => {
                const data = d.data();
                return {
                    id: d.id,
                    employeeId: data.employeeId,
                    amount: data.amount,
                    purpose: data.purpose || data.description,
                    date: data.date,
                    status: data.status,
                    adjustedAmount: data.adjustedAmount
                };
            });
          }
        );

        const listExpensesTool = ai.defineTool(
          {
            name: 'listExpenses',
            description: 'Retrieve the list of expenses and bills for the current branch.',
            inputSchema: z.object({}),
            outputSchema: z.any(),
          },
          async () => {
            if (!currentBranchId) return { error: "No branch ID provided" };
            const q = collection(firestore, 'users', currentBranchId, 'expenses');
            const snap = await getDocs(q);
            return snap.docs.map(d => {
                const data = d.data();
                return {
                    id: d.id,
                    headId: data.headId,
                    amount: data.amount,
                    description: data.description,
                    date: data.date,
                    status: data.status,
                    vendorName: data.vendorName
                };
            });
          }
        );

        const listSalariesTool = ai.defineTool(
          {
            name: 'listSalaries',
            description: 'Retrieve the list of salaries and payroll sheets for the current branch.',
            inputSchema: z.object({}),
            outputSchema: z.any(),
          },
          async () => {
            if (!currentBranchId) return { error: "No branch ID provided" };
            const q = query(collection(firestore, 'salaries'), where('branchId', '==', currentBranchId));
            const snap = await getDocs(q);
            return snap.docs.map(d => {
                const data = d.data();
                return {
                    id: d.id,
                    employeeId: data.employeeId,
                    month: data.month,
                    year: data.year,
                    cl: data.cl,
                    ml: data.ml,
                    lwp: data.lwp,
                    breakDays: data.breakDays,
                    status: data.status,
                    totalDays: data.totalDays
                };
            });
          }
        );

        const listPartiesTool = ai.defineTool(
          {
            name: 'listParties',
            description: 'Retrieve the list of beneficiaries (parties) for the current branch.',
            inputSchema: z.object({}),
            outputSchema: z.any(),
          },
          async () => {
            if (!currentBranchId) return { error: "No branch ID provided" };
            const q = collection(firestore, 'users', currentBranchId, 'parties');
            const snap = await getDocs(q);
            return snap.docs.map(d => {
                const data = d.data();
                return {
                    id: d.id,
                    name: data.name,
                    accountNo: data.accountNo,
                    ifscCode: data.ifscCode,
                    bankName: data.bankName,
                    category: data.category
                };
            });
          }
        );

        // --- WRITE TOOLS ---
        const createAdvanceRequestTool = ai.defineTool(
          {
            name: 'createAdvanceRequest',
            description: 'Create/request a new financial advance for an employee. Automatically sets status to Draft.',
            inputSchema: z.object({
              employeeId: z.string().describe("The ID of the employee receiving the advance"),
              amount: z.number().describe("The advance amount"),
              purpose: z.string().describe("The purpose or description of the advance"),
              date: z.string().describe("The date in YYYY-MM-DD format")
            }),
            outputSchema: z.any(),
          },
          async ({ employeeId, amount, purpose, date }) => {
            if (!currentBranchId) return { error: "No branch ID provided" };
            const id = uuidv4();
            await setDoc(doc(firestore, 'users', currentBranchId, 'advances', id), {
              id,
              employeeId,
              amount,
              purpose,
              date,
              branchId: currentBranchId,
              adjustedAmount: 0,
              status: 'Draft',
              userId: currentUserId || ''
            });
            return { success: true, message: `Successfully created advance request with ID ${id}` };
          }
        );

        const createPurchaseOrderTool = ai.defineTool(
          {
            name: 'createPurchaseOrder',
            description: 'Create a new purchase order. Automatically sets status to Pending Bill Review.',
            inputSchema: z.object({
              title: z.string().describe("Title of the purchase order"),
              vendorName: z.string().describe("Name of the vendor"),
              totalAmount: z.number().describe("Total amount of the purchase order"),
              budgetHeadId: z.string().optional().describe("Associated budget head ID if any"),
              items: z.array(z.object({
                name: z.string().describe("Item name"),
                quantity: z.number().describe("Quantity"),
                rate: z.number().describe("Rate per item")
              })).describe("List of items in the purchase order")
            }),
            outputSchema: z.any(),
          },
          async ({ title, vendorName, totalAmount, budgetHeadId = null, items }) => {
            if (!currentBranchId) return { error: "No branch ID provided" };
            const id = uuidv4();
            const poItems = items.map(it => ({
              poItemId: uuidv4(),
              name: it.name,
              quantity: it.quantity,
              rate: it.rate
            }));
            await setDoc(doc(firestore, 'purchase_orders', id), {
              id,
              title,
              vendorName,
              totalAmount,
              budgetHeadId,
              branchId: currentBranchId,
              createdBy: currentUserId || '',
              createdAt: new Date().toISOString(),
              status: 'Pending Bill Review',
              items: poItems
            });
            return { success: true, message: `Successfully created purchase order with ID ${id}` };
          }
        );

        const createCashBookEntryTool = ai.defineTool(
          {
            name: 'createCashBookEntry',
            description: 'Create a new cash book entry for the BRS terminal. Automatically sets isMatched to false.',
            inputSchema: z.object({
              date: z.string().describe("The entry date in YYYY-MM-DD format"),
              type: z.enum(["Income", "Expense"]).describe("Whether this is Income or Expense"),
              amount: z.number().describe("The transaction amount"),
              description: z.string().describe("Description or particulars of the cash book entry"),
              voucherNo: z.string().describe("Voucher number")
            }),
            outputSchema: z.any(),
          },
          async ({ date, type, amount, description, voucherNo }) => {
            if (!currentBranchId) return { error: "No branch ID provided" };
            const id = uuidv4();
            await setDoc(doc(firestore, 'users', currentBranchId, 'cashBookEntries', id), {
              id,
              date,
              type,
              amount,
              description,
              voucherNo,
              createdByUserId: currentUserId || '',
              branchId: currentBranchId,
              createdAt: new Date().toISOString(),
              isMatched: false
            });
            return { success: true, message: `Successfully created cash book entry with ID ${id}` };
          }
        );

        // Build messages array for Genkit
        const messages: any[] = [];

        // If history is provided, add history messages
        if (history && Array.isArray(history)) {
            for (const turn of history) {
                let content = turn.content;
                if (typeof content === 'string') {
                    content = [{ text: content }];
                }
                messages.push({
                    role: turn.role === 'model' ? 'model' : 'user',
                    content: content
                });
            }
        }

        // Add current prompt and optional media (image/pdf evidence)
        const currentParts: any[] = [];
        if (mediaUrl) {
            const match = mediaUrl.match(/^data:([^;]+);base64,(.+)$/);
            if (match) {
                const contentType = match[1];
                currentParts.push({
                    media: {
                        url: mediaUrl,
                        contentType: contentType
                    }
                });
            } else {
                currentParts.push({ text: `[Evidence File: ${mediaUrl}]` });
            }
        }
        currentParts.push({ text: prompt });

        messages.push({
            role: 'user',
            content: currentParts
        });

        // Generate stream using Genkit with registered tools
        const { stream } = ai.generateStream({
            model: googleAI.model('gemini-3.5-flash'),
            messages: messages,
            tools: [
                listEmployeesTool,
                listAdvancesTool,
                listExpensesTool,
                listSalariesTool,
                listPartiesTool,
                createAdvanceRequestTool,
                createPurchaseOrderTool,
                createCashBookEntryTool
            ],
            system: "You are the LedgerLink Institutional Audit and Finance Assistant. You help branch admins and auditors audit vouchers, manage stock categories, review salary bases, handle advances, and cross-reconcile bank statements against cash book entries.\n\nYou have direct write and read tools to query and manipulate the branch's records (employees, advances, expenses, salaries, parties). Use them when asked about actual database records or when requested to perform actions like creating advances, purchase orders, or cash book entries. Answer in a professional, concise, and structured tone."
        });

        // Create ReadableStream to stream chunks back to the client
        const encoder = new TextEncoder();
        const readable = new ReadableStream({
            async start(controller) {
                try {
                    for await (const chunk of stream) {
                        const text = chunk.text;
                        if (text) {
                            controller.enqueue(encoder.encode(text));
                        }
                    }
                    controller.close();
                } catch (err) {
                    controller.error(err);
                }
            }
        });

        return new Response(readable, {
            headers: {
                "Content-Type": "text/plain; charset=utf-8",
                "Transfer-Encoding": "chunked",
            }
        });

    } catch (e: any) {
        console.error("AI Route Error:", e);
        return NextResponse.json({ error: e.message || "AI execution failed" }, { status: 500 });
    }
}

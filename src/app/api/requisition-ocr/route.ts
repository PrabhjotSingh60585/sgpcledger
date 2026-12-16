import { hasCompletedAccountingTwoFactor } from '@/lib/accounting-auth';
import { requestAdvisoryChatCompletion } from '@/lib/ai/provider-router';
import { getRequestPrincipal } from '@/lib/api-auth';
import { NextRequest, NextResponse } from 'next/server';
import { SGPC_BUDGET_HEADS, findBudgetHead } from '@/lib/sgpc-budget-heads';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

const REQUISITION_OCR_PROMPT = `
You are an expert institutional auditor and OCR assistant for SGPC Educational Institutions (ਸ਼੍ਰੋਮਣੀ ਗੁਰਦੁਆਰਾ ਪ੍ਰਬੰਧਕ ਕਮੇਟੀ).
The document provided is a scanned handwritten or printed official Purchase Requisition Request / Indent Order Form (ਲੋੜਵੰਦੀਆਂ ਵਸਤਾਂ / ਮੰਗ ਪੱਤਰ), often written in Punjabi (Gurmukhi) or English.

Analyze the image carefully and extract all procurement information:
1. Requisition Purpose / Justification (ਮੰਤਵ / ਕਾਰਜ) in English or Punjabi.
2. Suggested SGPC Budget Allocation Head (ਖ਼ਰਚਾ ਮੱਦ / ਬਜਟ ਹੈੱਡ) from common institutional heads (e.g., Furniture, Langar Rashan, Sports Material, Stationery & Printing, Building Maintenance, Lab Equipment, IT & Computers, General Repairs).
3. Specific Items List (ਲੋੜੀਂਦੀਆਂ ਵਸਤਾਂ ਦਾ ਵੇਰਵਾ):
   - Item Name (ਵਸਤੂ ਦਾ ਨਾਮ)
   - Quantity (ਗਿਣਤੀ) as number
   - Weight (ਵਜ਼ਨ e.g. 50kg, 2 ਕਵਿੰਟਲ) if specified
   - Length / Dimension (ਲੰਬਾਈ / ਸਾਈਜ਼ e.g. 10m, 6x3 ਫੁੱਟ) if specified
   - Estimated Amount in Rupees (ਅਨੁਮਾਨਿਤ ਰਕਮ ₹)
4. Signatures Identified (ਦਸਤਖ਼ਤ):
   - Detect whether the applicant / teacher / store incharge signature is present.
   - Detect whether the Principal's written sanction / signature is present.
   - Extract signatory name / designation if legible.

ALLOWED SGPC BUDGET HEADS:
${JSON.stringify(SGPC_BUDGET_HEADS.slice(0, 30))}

Respond ONLY with a valid JSON object matching this exact schema:
{
  "purpose": "string (clear summary of purchase requisition in English)",
  "purposePunjabi": "string (original Punjabi text if present)",
  "budgetHeadName": "string (matched SGPC budget head or category)",
  "items": [
    {
      "name": "string (item name in English or Gurmukhi)",
      "quantity": number,
      "weight": "string or empty",
      "length": "string or empty",
      "estimatedAmount": number
    }
  ],
  "totalEstimatedAmount": number,
  "signatures": {
    "applicantSigned": boolean,
    "applicantName": "string or null",
    "principalSigned": boolean,
    "principalName": "string or null",
    "notes": "string (e.g. 'Signed by Store Incharge & Recommended by Principal')"
  },
  "confidence": number (0 to 100)
}
`;

export async function POST(req: NextRequest) {
  if (process.env.SGPC_USER_DATA_DIR && process.env.SGPC_APP_ROOT) {
    const {forwardDesktopAiRequest} = await import('@/lib/ai/desktop-gateway');
    const remote = await forwardDesktopAiRequest(req, '/api/requisition-ocr');
    if (remote) return remote;
  }

  try {
    const p=await getRequestPrincipal(req);
    if (!p || (!p.isStaff && !p.isManagement) || !await hasCompletedAccountingTwoFactor(req,p)) return NextResponse.json({error:'Institutional sign-in required.'},{status:403});
    const formData = await req.formData();
    const file = formData.get('image') as File | null;
    const directBase64 = formData.get('base64') as string | null;

    let base64Image = '';
    let mimeType = 'image/jpeg';

    if (file) {
      if (file.size > MAX_IMAGE_BYTES) {
        return NextResponse.json({ error: 'Image file exceeds 5MB limit.' }, { status: 400 });
      }
      mimeType = file.type || 'image/jpeg';
      const arrayBuffer = await file.arrayBuffer();
      base64Image = Buffer.from(arrayBuffer).toString('base64');
    } else if (directBase64) {
      const parts = directBase64.split(',');
      base64Image = parts.length > 1 ? parts[1] : parts[0];
      if (directBase64.startsWith('data:')) {
        const mimeMatch = directBase64.match(/data:([^;]+);/);
        if (mimeMatch) mimeType = mimeMatch[1];
      }
    } else {
      return NextResponse.json({ error: 'No image provided for requisition scan.' }, { status: 400 });
    }

    const imageUrl = `data:${mimeType};base64,${base64Image}`;
    if (!['image/jpeg','image/png','image/webp'].includes(mimeType) || base64Image.length>Math.ceil(MAX_IMAGE_BYTES/3)*4) return NextResponse.json({error:'Select a JPEG, PNG or WebP image up to 5 MB.'},{status:400});
    const result=await requestAdvisoryChatCompletion({module:'ocr',actor:p.uid,institution:p.branchId || (p.isBranch ? p.uid : undefined),systemPrompt:REQUISITION_OCR_PROMPT,userPayload:'Extract the legible fields.',imageUrl});
    if(!result.text) return NextResponse.json({error:result.fallbackReason},{status:503});
    const data=JSON.parse(result.text.replace(/\x60\x60\x60(?:json)?/gi,'').trim());
    if(!Array.isArray(data.items) || typeof data.signatures?.principalSigned!=='boolean') throw new Error();
    return NextResponse.json({success:true,provider:result.provider,data});
  } catch { return NextResponse.json({error:'Scan unavailable. Review the original requisition.'},{status:422}); }
}

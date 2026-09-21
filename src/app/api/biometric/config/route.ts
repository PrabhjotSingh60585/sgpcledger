import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { ip, port } = body;

    if (!ip) {
      return NextResponse.json({ success: false, error: 'IP Address is required' }, { status: 400 });
    }

    const CONFIG_PATH = path.join(process.cwd(), 'biometric.config.json');
    const newConfig = {
      machine: {
        ip: ip,
        port: port || 4370
      }
    };

    fs.writeFileSync(CONFIG_PATH, JSON.stringify(newConfig, null, 2), 'utf-8');

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('Failed to save biometric config:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function GET() {
  try {
    const CONFIG_PATH = path.join(process.cwd(), 'biometric.config.json');
    if (fs.existsSync(CONFIG_PATH)) {
      const config = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf-8'));
      return NextResponse.json({ success: true, data: config.machine });
    }
    return NextResponse.json({ success: true, data: { ip: '', port: 4370 } });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

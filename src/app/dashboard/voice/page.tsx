import { redirect } from 'next/navigation';

/**
 * Voice Control is now integrated inside AI Connect Centre (`/dashboard/ai-connect?tab=voice`).
 */
export default function VoicePage() {
  redirect('/dashboard/ai-connect?tab=voice');
}

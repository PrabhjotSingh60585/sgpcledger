import { redirect } from 'next/navigation';

/**
 * Student Ranking, Performance & Awards have been consolidated inside
 * Academic Management → Performance. Redirect legacy links seamlessly.
 */
export default function StudentRankingPage() {
  redirect('/dashboard/academics?tab=performance');
}

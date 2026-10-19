import { Redirect } from 'expo-router';

import { useSession } from '@/state/session';

export default function NotFound() {
  const { status } = useSession();
  return <Redirect href={status === 'signedIn' ? '/' : '/login'} />;
}

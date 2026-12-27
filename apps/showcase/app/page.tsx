import { Experience } from '@/components/experience';
import { latestVersion } from '@/lib/links';

export default async function Page() {
  return <Experience version={await latestVersion()} />;
}

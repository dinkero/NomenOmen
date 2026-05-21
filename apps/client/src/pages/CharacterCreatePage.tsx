// ---------------------------------------------------------------------------
// CharacterCreatePage — wraps the creation wizard — Milestone 1
// ---------------------------------------------------------------------------

import { useSearchParams } from 'react-router';
import { CharacterCreateWizard } from '../components/character/CharacterCreateWizard';

export function CharacterCreatePage() {
  const [searchParams] = useSearchParams();
  const campaignId = searchParams.get('campaignId') ?? undefined;
  return <CharacterCreateWizard campaignId={campaignId} />;
}

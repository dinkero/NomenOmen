// ---------------------------------------------------------------------------
// ContentLibraryPage — Campaign content library management page
// ---------------------------------------------------------------------------

import { useParams } from 'react-router';
import { useAuthStore } from '../stores/authStore';
import { useCampaign } from '../hooks/useCampaigns';
import { ImportedSourcesList } from '../components/content/ImportedSourcesList';
import { SourceBookSelector } from '../components/content/SourceBookSelector';
import { ContentBrowser } from '../components/content/ContentBrowser';

export function ContentLibraryPage() {
  const { id: campaignId } = useParams<{ id: string }>();
  const currentUserId = useAuthStore((s) => s.user?.id);
  const { data: campaign, isLoading } = useCampaign(campaignId ?? '');

  const isDm = !!campaign && campaign.campaign.dmUserId === currentUserId;

  if (!campaignId) return null;

  return (
    <div className="page-container">
      <div className="page-header">
        <h1 className="page-title">Content Library</h1>
        {campaign && <p className="page-subtitle">{campaign.campaign.name}</p>}
      </div>

      {isLoading ? (
        <div className="loading-state">
          <p>Loading…</p>
        </div>
      ) : (
        <div className="content-library-layout">
          {isDm && (
            <aside className="content-library-sidebar">
              <div className="content-library-section">
                <h2 className="section-title">Imported Sources</h2>
                <ImportedSourcesList campaignId={campaignId} isDm={isDm} />
              </div>
              <div className="content-library-section">
                <h2 className="section-title">Import New Sources</h2>
                <SourceBookSelector campaignId={campaignId} />
              </div>
            </aside>
          )}
          <main className="content-library-main">
            <ContentBrowser campaignId={campaignId} isDm={isDm} />
          </main>
        </div>
      )}
    </div>
  );
}

import { getCurrentIssue, getIssueByNumber, listArchive } from '@/lib/data';
import { fixtureTitle, phaseOf } from '@/lib/format';
import { prepare } from '@/lib/view';
import EmbedReader from '@/components/public/EmbedReader';

export const dynamic = 'force-dynamic';
export const fetchCache = 'force-no-store';

export async function generateMetadata({ searchParams }: { searchParams: { number?: string; preview?: string } }) {
  let issue = null;
  if (searchParams.number) {
    issue = await getIssueByNumber(Number(searchParams.number)).catch(() => null);
  }
  if (!issue) {
    issue = await getCurrentIssue(searchParams.preview).catch(() => null);
  }
  const title = issue ? `Match Programme · ${fixtureTitle(issue)}` : 'Match Programme · Καλαμάτα';
  return {
    title,
    robots: { index: false, follow: false },
  };
}

export default async function EmbedPage({
  searchParams,
}: {
  searchParams: { number?: string; preview?: string };
}) {
  let issue = null;

  if (searchParams.number) {
    issue = await getIssueByNumber(Number(searchParams.number)).catch(() => null);
  }

  if (!issue) {
    issue = await getCurrentIssue(searchParams.preview).catch(() => null);
  }

  // Fallback to latest archive issue if no active match
  if (!issue) {
    const archive = await listArchive().catch(() => []);
    issue = archive[0] || null;
  }

  if (!issue) {
    return (
      <div className="flex h-[100dvh] w-full flex-col items-center justify-center p-6 text-center bg-stage text-ink">
        <img src="/brand/crest.png" alt="Καλαμάτα" className="h-16 w-auto mb-4" />
        <h2 className="font-brand text-xl font-bold">Match Programme</h2>
        <p className="mt-1 text-xs text-ink-60">Το πρόγραμμα αγώνα θα ανακοινωθεί σύντομα.</p>
      </div>
    );
  }

  const { pages, toc } = prepare(issue);
  const phase = phaseOf(issue);

  return <EmbedReader issue={issue} pages={pages} toc={toc} phase={phase} />;
}
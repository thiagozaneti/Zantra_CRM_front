import { useState } from 'react';
import FatCowIcon from './FatCowIcon';
import { useToast } from './Toast';
import type { ClubReport } from '../lib/clubReportPdf';

export default function PdfButton({ label, report }: { label: string; report: () => ClubReport | Promise<ClubReport> }) {
  const { showToast } = useToast();
  const [busy, setBusy] = useState(false);
  return <button type="button" className="btn-secondary px-2 py-1" disabled={busy} onClick={async () => {
    setBusy(true);
    try {
      const { downloadClubReport } = await import('../lib/clubReportPdf');
      await downloadClubReport(await report());
    } catch (error) {
      showToast('error', error instanceof Error ? error.message : 'Não foi possível gerar o PDF.');
    } finally { setBusy(false); }
  }}><FatCowIcon name="page_white_get" size={16}/>{busy ? 'Gerando PDF...' : label}</button>;
}

import { createElement as h, useEffect, useState } from 'react';
import { InlineLoading, Select, SelectItem, TextArea, TextInput } from '@carbon/react';
import { useAccount } from './account.js';
import { reportScopeLabels } from './community-report.js';
import { locale, t } from './i18n.js';
import { safeEvidenceUrl } from './query.js';
import { Alert, Button, Card, Link } from './ui/primitives.js';

const endpoint = '/api/editorial/proposals';
const labels = { flood: 'Flood', flooding: 'Flood', inundation: 'Inundation', flash_flood: 'Flash flood' };
const dateFormat = new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeZone: 'UTC' });
const monthFormat = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' });

function proposalDate(proposal) {
  const { occurred_year: year, occurred_month: month, occurred_day: day } = proposal;
  if (!year) return t('Unknown date');
  if (!month) return String(year);
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day || 1);
  return (day ? dateFormat : monthFormat).format(date);
}

function proposalTitle(proposal) {
  return [proposal.locality, proposal.subdivision_code, t(labels[proposal.event_type] ?? proposal.event_type),
    proposalDate(proposal)].filter(Boolean).join(' · ');
}

async function editorialRequest(path, options) {
  const response = await fetch(path, { cache: 'no-store', ...options });
  if (!response.ok) throw new Error(String(response.status));
  return response.json();
}

export function EditorialPage() {
  const session = useAccount();
  if (!session) return h(InlineLoading, { description: t('Loading account status.') });
  if (!session.authenticated) return h(Link, { href: '/entrar' }, t('Sign in'));
  if (!session.can_review) return h('p', null, t('This account has no editorial access.'));
  return h('div', null, h(EditorialQueue), h(IngestionRuns));
}

function IngestionRuns() {
  const [runs, setRuns] = useState(null);
  const [error, setError] = useState(false);
  const [revision, setRevision] = useState(0);
  const refresh = () => setRevision(value => value + 1);

  useEffect(() => {
    const controller = new AbortController();
    setError(false);
    editorialRequest('/api/editorial/runs', { signal: controller.signal })
      .then(items => { if (!controller.signal.aborted) setRuns(items); })
      .catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [revision]);

  const statuses = { queued: 'Queued', running: 'Running', succeeded: 'Succeeded', failed: 'Failed' };
  const counts = {
    municipalities: 'Municipalities', created: 'Proposals created', repeated: 'Duplicates',
    missing: 'Municipalities not found', invalid: 'Invalid rows',
  };
  const runTime = new Intl.DateTimeFormat(locale, { dateStyle: 'short', timeStyle: 'short' });

  return h(Card, { className: 'ingestion-runs' },
    h('h2', null, t('Recent imports')),
    h(ImportForm, { onQueued: refresh }),
    h(Button, { variant: 'outline', onClick: refresh }, t('Refresh history')),
    error ? h(Alert, null, t('Could not load import history.'))
      : !runs ? h(InlineLoading, { description: t('Loading imports.') })
        : !runs.length ? h('p', null, t('No import runs yet.'))
          : h('ol', null, ...runs.map(run => h('li', { key: run.id },
            h('strong', null, ['#' + run.id, run.connector.toUpperCase(), run.region, run.municipality_code]
              .filter(Boolean).join(' · ')),
            h('div', null, t(statuses[run.status]), ' · ', runTime.format(new Date(run.started_at))),
            run.counts && h('div', null, Object.entries(run.counts)
              .map(([name, count]) => t(counts[name] ?? name) + ': ' + count).join(' · ')),
          ))),
  );
}

const importRegions = {
  norte: 'North', nordeste: 'Northeast', sudeste: 'Southeast', sul: 'South', 'centro-oeste': 'Central-West',
};

function ImportForm({ onQueued }) {
  const [connector, setConnector] = useState('ibge');
  const [notice, setNotice] = useState('');
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);

  async function queue(event) {
    event.preventDefault();
    if (saving) return;
    const fields = new FormData(event.currentTarget);
    setSaving(true);
    setNotice('');
    setFailed(false);
    try {
      const result = await editorialRequest('/api/editorial/runs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          connector, region: fields.get('region'), municipality: fields.get('municipality')?.trim() || null,
        }),
      });
      setNotice(t('Import {id} queued.', { id: result.run_id }));
      onQueued();
    } catch {
      setFailed(true);
    } finally {
      setSaving(false);
    }
  }

  return h('form', { className: 'editorial-import-form', onSubmit: queue },
    h(Select, { id: 'import-connector', labelText: t('Import source'), value: connector,
      onChange: event => setConnector(event.target.value) },
    h(SelectItem, { value: 'ibge', text: 'IBGE' }),
    h(SelectItem, { value: 'atlas', text: 'Atlas Digital' })),
    h(Select, { id: 'import-region', name: 'region', labelText: t('Import region'), defaultValue: 'sudeste' },
      Object.entries(importRegions).map(([value, label]) => h(SelectItem, { key: value, value, text: t(label) }))),
    connector === 'atlas' && h(TextInput, { id: 'import-municipality', name: 'municipality',
      labelText: t('Municipality IBGE code (optional)'), inputMode: 'numeric', pattern: '[0-9]{7}', maxLength: 7 }),
    h(Button, { type: 'submit', disabled: saving }, t('Queue an import')),
    notice && h('p', { role: 'status' }, notice),
    failed && h(Alert, null, t('Could not queue the import.')),
  );
}

function EditorialQueue() {
  const [page, setPage] = useState({ after: 0, items: null });
  const [selected, setSelected] = useState(null);
  const [revision, setRevision] = useState(0);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const after = page.after;
    setError(false);
    editorialRequest(endpoint + '?after_id=' + after, { signal: controller.signal })
      .then(items => { if (!controller.signal.aborted) setPage({ after, items }); })
      .catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [page.after, revision]);

  function move(after) {
    setSelected(null);
    setPage({ after, items: null });
  }

  function decided(id, result) {
    setSelected(current => current === id ? null : current);
    setNotice(result.occurrence_id
      ? t('Occurrence {id} published.', { id: result.occurrence_id })
      : t('Proposal rejected.'));
    setRevision(value => value + 1);
  }

  return h('div', { className: 'editorial-layout' },
    h(Card, { className: 'editorial-queue' },
      h('h2', null, t('Pending proposals')),
      notice && h('p', { role: 'status' }, notice),
      error ? h(Alert, null, t('Could not load the editorial queue.'),
        h(Button, { variant: 'outline', onClick: () => setRevision(value => value + 1) }, t('Try again')))
        : !page.items ? h(InlineLoading, { description: t('Loading proposals.') })
          : page.items.length ? h('ul', { className: 'editorial-items' }, ...page.items.map(item =>
            h('li', { key: item.id }, h(Button, { kind: 'ghost', 'aria-pressed': selected === item.id,
              onClick: () => { setSelected(item.id); setNotice(''); } }, proposalTitle(item)))))
            : h('p', null, t('No pending proposals on this page.')),
      h('div', { className: 'editorial-actions' },
        page.after > 0 && h(Button, { variant: 'outline', onClick: () => move(0) }, t('First page')),
        page.items?.length === 50 && h(Button, { variant: 'outline', onClick: () => move(page.items.at(-1).id) },
          t('Next page')),
      ),
    ),
    selected && h(ProposalDetail, { key: selected, id: selected, onDecision: decided }),
  );
}

function ProposalDetail({ id, onDecision }) {
  const [proposal, setProposal] = useState(null);
  const [reason, setReason] = useState('');
  const [outcome, setOutcome] = useState(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const path = endpoint + '/' + id;

  useEffect(() => {
    const controller = new AbortController();
    editorialRequest(path, { signal: controller.signal })
      .then(result => { if (!controller.signal.aborted) setProposal(result); })
      .catch(() => { if (!controller.signal.aborted) setError(t('Could not load the proposal.')); });
    return () => controller.abort();
  }, [path]);

  async function decide(event) {
    event.preventDefault();
    if (!outcome || !reason.trim() || saving) return;
    setSaving(true);
    setError('');
    try {
      const result = await editorialRequest(path + '/decision', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ outcome, reason }),
      });
      onDecision(id, result);
    } catch (failure) {
      setError(t(failure.message === '409'
        ? 'The proposal can no longer be reviewed. Reopen it to see its current status.'
        : 'Could not save the editorial decision.'));
    } finally {
      setSaving(false);
    }
  }

  return h(Card, { className: 'editorial-detail' },
    error && h(Alert, null, error),
    !proposal ? !error && h(InlineLoading, { description: t('Loading proposals.') }) : [
      h('h2', { key: 'title' }, proposalTitle(proposal)),
      proposal.community_scope && h('p', { key: 'scope' }, t(reportScopeLabels[proposal.community_scope])),
      proposal.location_label && h('p', { key: 'location' }, proposal.location_label),
      proposal.import_evidence && h('blockquote', { key: 'excerpt' }, proposal.import_evidence),
      proposal.community_description && h('blockquote', { key: 'report' }, proposal.community_description),
      h('ul', { key: 'sources' }, ...proposal.evidence.map((entry, index) => {
        const url = safeEvidenceUrl(entry.original_url);
        return h('li', { key: index }, url
          ? h(Link, { href: url, target: '_blank', rel: 'noopener noreferrer' }, entry.source)
          : entry.source);
      })),
      proposal.status === 'pending' ? h('form', { key: 'form', onSubmit: decide },
        h(TextArea, { id: 'editorial-reason', labelText: t('Reason for decision'), value: reason,
          maxLength: 2000, required: true, onChange: event => setReason(event.target.value) }),
        h('div', { className: 'editorial-actions' },
          h(Button, { 'aria-pressed': outcome === 'approve', disabled: !proposal.evidence.length,
            onClick: () => setOutcome('approve') }, t('Approve and publish')),
          h(Button, { variant: 'outline', 'aria-pressed': outcome === 'reject',
            onClick: () => setOutcome('reject') }, t('Reject')),
          outcome && h(Button, { type: 'submit', disabled: saving || !reason.trim() },
            t(outcome === 'approve' ? 'Confirm publication' : 'Confirm rejection')),
        ),
      ) : h('p', { key: 'outcome', role: 'status' }, t('This proposal has already been reviewed.')),
    ],
  );
}

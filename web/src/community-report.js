import { createElement as h, useEffect, useState } from 'react';
import { InlineLoading, Select, SelectItem, TextArea, TextInput } from '@carbon/react';
import { useAccount } from './account.js';
import { t } from './i18n.js';
import { Alert, Button, Card, Link } from './ui/primitives.js';

const types = { flood: 'Flood', inundation: 'Inundation', flash_flood: 'Flash flood' };
export const reportScopeLabels = { municipality: 'Municipality only', address: 'Address', street_segment: 'Street segment', street_unknown: 'Street, segment unknown', whole_street: 'Whole street' };

function options(values) {
  return Object.entries(values).map(([value, label]) => h(SelectItem, { key: value, value, text: t(label) }));
}

export function CommunityReportPage() {
  const account = useAccount();
  const localityId = new URLSearchParams(location.search).get('municipio');
  if (!localityId || !/^[1-9][0-9]{0,18}$/.test(localityId)) {
    return h(Link, { href: '/pesquisar' }, t('Choose a municipality to report an occurrence.'));
  }
  if (!account) return h(InlineLoading, { description: t('Loading account status.') });
  if (!account.enabled) return h('p', { role: 'status' }, t('Sign-in is currently unavailable.'));
  if (!account.authenticated) return h(Link, { href: '/entrar' }, t('Sign in'));
  return h(ReportForm, { localityId });
}

function ReportForm({ localityId }) {
  const [locality, setLocality] = useState(null);
  const [scope, setScope] = useState('municipality');
  const [error, setError] = useState('');
  const [receipt, setReceipt] = useState(null);
  const [saving, setSaving] = useState(false);
  const [requestId] = useState(() => crypto.randomUUID());

  useEffect(() => {
    const controller = new AbortController();
    const year = new Date().getFullYear();
    fetch('/api/localities/' + localityId + '/occurrences?year=' + year + '&limit=1', { signal: controller.signal })
      .then(response => { if (!response.ok) throw new Error(); return response.json(); })
      .then(page => { if (!controller.signal.aborted) setLocality(page.locality); })
      .catch(() => { if (!controller.signal.aborted) setError(t('Could not load the municipality.')); });
    return () => controller.abort();
  }, [localityId]);

  async function submit(event) {
    event.preventDefault();
    if (saving) return;
    const fields = new FormData(event.currentTarget);
    const optional = name => fields.get(name)?.trim() || null;
    const integer = name => optional(name) && Number(optional(name));
    setSaving(true);
    setError('');
    try {
      const response = await fetch('/api/community/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          request_id: requestId, locality_id: localityId, event_type: fields.get('event_type'),
          scope, location: scope === 'municipality' ? null : optional('location'),
          year: integer('year'), month: integer('month'), day: integer('day'),
          description: optional('description'), evidence_url: optional('evidence_url'),
        }),
      });
      if (!response.ok) throw new Error(String(response.status));
      setReceipt((await response.json()).proposal_id);
    } catch (failure) {
      const messages = {
        401: 'Sign in again and reopen the report.',
        422: 'Check the date, location, description and evidence link.',
        429: 'Daily report limit reached. Try again later.',
      };
      setError(t(messages[failure.message] ?? 'Could not submit the report.'));
    } finally {
      setSaving(false);
    }
  }

  if (receipt) return h('p', { role: 'status' }, t('Report {id} sent for review.', { id: receipt }));
  if (!locality) return error ? h(Alert, null, error) : h(InlineLoading, { description: t('Loading municipality.') });

  return h(Card, { className: 'community-report' },
    h('h2', null, [locality.name, locality.subdivision_code].filter(Boolean).join(' · ')),
    h('p', null, t('Describe what happened. Include only information you are comfortable sharing with the reviewers.')),
    error && h(Alert, null, error),
    h('form', { onSubmit: submit },
      h(Select, { id: 'report-type', name: 'event_type', labelText: t('Occurrence type') }, options(types)),
      h(Select, { id: 'report-scope', name: 'scope', labelText: t('Area affected'), value: scope,
        onChange: event => setScope(event.target.value) }, options(reportScopeLabels)),
      scope !== 'municipality' && h(TextInput, { id: 'report-location', name: 'location',
        labelText: t('Street, number or segment'), required: true, maxLength: 180 }),
      h('fieldset', { className: 'report-date' },
        h('legend', null, t('Occurrence date, if known')),
        ...[['year', 'Year', 9999], ['month', 'Month', 12], ['day', 'Day', 31]].map(([name, label, max]) =>
          h(TextInput, { key: name, id: 'report-' + name, name, labelText: t(label), type: 'number', min: 1, max })),
      ),
      h(TextArea, { id: 'report-description', name: 'description', labelText: t('Description'),
        required: true, minLength: 10, maxLength: 2000 }),
      h(TextInput, { id: 'report-evidence', name: 'evidence_url', labelText: t('Evidence link (optional)'),
        type: 'url', maxLength: 2048, helperText: t('The evidence link may become public after review.') }),
      h(Button, { type: 'submit', disabled: saving }, t('Send for review')),
    ),
  );
}

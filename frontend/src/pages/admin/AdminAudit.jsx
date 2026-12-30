import { useEffect, useState } from 'react';
import { ChevronDown, ScrollText, ShieldCheck } from 'lucide-react';
import api, { getErrorMessage } from '../../api/client';
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  PageHeader,
  PageLoader,
  Pagination,
  SearchInput,
  Select,
} from '../../components/ui';
import { capitalize, formatDateTime } from '../../utils/format';

const ACTIONS = [
  'AUTH_LOGIN',
  'AUTH_LOGOUT',
  'AUTH_REGISTER',
  'PASSWORD_CHANGED',
  'PROFILE_UPDATED',
  'QR_TOKEN_GENERATED',
  'MEAL_VERIFIED',
  'PAYMENT_RECORDED',
  'STUDENT_CREATED',
  'STUDENT_UPDATED',
  'STUDENT_PASSWORD_RESET',
  'STAFF_CREATED',
  'STAFF_UPDATED',
  'STAFF_PASSWORD_RESET',
  'PACKAGE_CREATED',
  'PACKAGE_UPDATED',
  'PACKAGE_DEACTIVATED',
  'ANNOUNCEMENT_CREATED',
  'ANNOUNCEMENT_UPDATED',
  'ANNOUNCEMENT_DELETED',
  'KNOWLEDGE_CREATED',
  'KNOWLEDGE_UPDATED',
  'KNOWLEDGE_DELETED',
];

function actionTone(action = '') {
  if (action.includes('DELETED') || action.includes('DEACTIVATED')) return 'danger';
  if (action.includes('MEAL')) return 'success';
  if (action.includes('PAYMENT')) return 'gold';
  if (action.includes('KNOWLEDGE')) return 'info';
  if (action.startsWith('AUTH')) return 'neutral';
  return 'info';
}

function formatDetails(details) {
  if (!details) return '';
  if (typeof details === 'string') {
    try {
      return JSON.stringify(JSON.parse(details), null, 2);
    } catch {
      return details;
    }
  }
  return JSON.stringify(details, null, 2);
}

export default function AdminAudit() {
  const [data, setData] = useState({ items: [], pagination: { page: 1, totalPages: 1, total: 0 } });
  const [search, setSearch] = useState('');
  const [querySearch, setQuerySearch] = useState('');
  const [action, setAction] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setQuerySearch(search.trim());
      setPage(1);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [search]);

  async function load() {
    setLoading(true);
    setError('');
    try {
      const params = { page, limit: 20 };
      if (querySearch) params.search = querySearch;
      if (action) params.action = action;
      const response = await api.get('/admin/audit-logs', { params });
      setData(response.data.data);
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Could not load audit logs.'));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [page, querySearch, action]);

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="Security and compliance"
        title="Audit logs"
        description="A permanent record of authentication, meal verification, payment and information management actions."
        actions={<Badge tone="neutral">{data.pagination.total} events</Badge>}
      />

      <Card className="mb-5 p-4">
        <div className="grid gap-3 sm:grid-cols-[1.6fr_1fr_auto]">
          <SearchInput value={search} onChange={setSearch} placeholder="Search action, entity or actor" />
          <Select
            value={action}
            onChange={(event) => {
              setAction(event.target.value);
              setPage(1);
            }}
            aria-label="Filter by action"
          >
            <option value="">All actions</option>
            {ACTIONS.map((item) => (
              <option key={item} value={item}>
                {capitalize(item)}
              </option>
            ))}
          </Select>
          <Button
            variant="outline"
            onClick={() => {
              setSearch('');
              setQuerySearch('');
              setAction('');
              setPage(1);
            }}
          >
            Reset
          </Button>
        </div>
      </Card>

      {error && (
        <Alert tone="error" className="mb-5">
          {error}
        </Alert>
      )}

      <Card>
        {loading ? (
          <PageLoader />
        ) : data.items.length ? (
          <>
            <div className="overflow-x-auto scroll-thin">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">Time</th>
                    <th scope="col">Actor</th>
                    <th scope="col">Action</th>
                    <th scope="col">Entity</th>
                    <th scope="col">IP address</th>
                    <th scope="col">Details</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((entry) => {
                    const details = formatDetails(entry.details);
                    return (
                      <tr key={entry.id}>
                        <td className="whitespace-nowrap">
                          <p className="text-xs font-medium text-navy-700">{formatDateTime(entry.created_at)}</p>
                          <p className="mt-0.5 text-[10px] text-navy-300">#{entry.id}</p>
                        </td>
                        <td>
                          <p className="text-xs font-semibold text-navy-800">{entry.actor_name || 'System'}</p>
                          {entry.actor_role && (
                            <p className="mt-0.5 text-[10px] uppercase tracking-wider text-navy-300">
                              {entry.actor_role}
                            </p>
                          )}
                        </td>
                        <td>
                          <Badge tone={actionTone(entry.action)}>{capitalize(entry.action)}</Badge>
                        </td>
                        <td>
                          <p className="text-xs font-medium text-navy-600">{capitalize(entry.entity)}</p>
                          {entry.entity_id && (
                            <p className="mt-0.5 font-mono text-[10px] text-navy-300">ID {entry.entity_id}</p>
                          )}
                        </td>
                        <td className="whitespace-nowrap font-mono text-[10px] text-navy-400">{entry.ip || '—'}</td>
                        <td>
                          {details ? (
                            <details className="group">
                              <summary className="flex cursor-pointer list-none items-center gap-1 text-[11px] font-semibold text-navy-600 hover:text-navy-900">
                                View
                                <ChevronDown className="h-3 w-3 transition group-open:rotate-180" />
                              </summary>
                              <pre className="mt-2 max-w-xs overflow-x-auto rounded-lg bg-navy-950 p-2.5 text-[10px] leading-5 text-navy-100 scroll-thin">
                                {details}
                              </pre>
                            </details>
                          ) : (
                            <span className="text-[11px] text-navy-300">No details</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <Pagination page={data.pagination.page} totalPages={data.pagination.totalPages} onChange={setPage} />
          </>
        ) : (
          <EmptyState
            icon={ScrollText}
            title="No audit events found"
            description="System activity will be recorded here automatically."
            action={
              <Button
                variant="outline"
                onClick={() => {
                  setSearch('');
                  setQuerySearch('');
                  setAction('');
                  setPage(1);
                }}
              >
                Reset filters
              </Button>
            }
          />
        )}
      </Card>

      <div className="mt-4 flex items-center gap-2 text-[11px] text-navy-400">
        <ShieldCheck className="h-4 w-4" />
        Audit records are append-only and include the actor, IP address and structured details.
      </div>
    </div>
  );
}

import { useEffect, useState } from 'react';
import { Bot, CircleHelp, Pencil, Plus, Sparkles, Trash2 } from 'lucide-react';
import api, { getErrorMessage, getFieldErrors } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardHeader,
  ConfirmDialog,
  EmptyState,
  FormField,
  Input,
  Modal,
  PageHeader,
  PageLoader,
  SearchInput,
  Select,
  Textarea,
} from '../../components/ui';
import { formatDateTime, timeAgo, titleCase } from '../../utils/format';

const emptyForm = {
  category: '',
  question: '',
  answerEn: '',
  answerRw: '',
  keywords: '',
  officeName: '',
  officeContact: '',
};

export default function AdminKnowledge() {
  const { toast } = useToast();
  const [items, setItems] = useState([]);
  const [categories, setCategories] = useState([]);
  const [queries, setQueries] = useState([]);
  const [search, setSearch] = useState('');
  const [querySearch, setQuerySearch] = useState('');
  const [category, setCategory] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [modal, setModal] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [formErrors, setFormErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setQuerySearch(search.trim());
    }, 350);
    return () => window.clearTimeout(timer);
  }, [search]);

  async function load() {
    setLoading(true);
    setError('');
    try {
      const params = {};
      if (querySearch) params.search = querySearch;
      if (category) params.category = category;
      const response = await api.get('/admin/knowledge', { params });
      setItems(response.data.data.items);
      setCategories(response.data.data.categories);
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Could not load the knowledge base.'));
    } finally {
      setLoading(false);
    }
  }

  async function loadQueries() {
    try {
      const response = await api.get('/admin/ai-queries', { params: { limit: 8 } });
      setQueries(response.data.data.items);
    } catch {
      setQueries([]);
    }
  }

  useEffect(() => {
    load();
  }, [querySearch, category]);

  useEffect(() => {
    loadQueries();
  }, []);

  function openCreate(question = '') {
    setForm({ ...emptyForm, question, category });
    setFormErrors({});
    setFormError('');
    setModal({ mode: 'create' });
  }

  function openEdit(entry) {
    setForm({
      category: entry.category,
      question: entry.question,
      answerEn: entry.answer_en,
      answerRw: entry.answer_rw,
      keywords: entry.keywords || '',
      officeName: entry.office_name || '',
      officeContact: entry.office_contact || '',
    });
    setFormErrors({});
    setFormError('');
    setModal({ mode: 'edit', entry });
  }

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
    setFormErrors((current) => ({ ...current, [field]: undefined }));
  }

  async function save(event) {
    event.preventDefault();
    setFormError('');
    setFormErrors({});
    setSaving(true);
    try {
      if (modal.mode === 'create') {
        await api.post('/admin/knowledge', form);
        toast('Knowledge entry created.');
      } else {
        await api.patch(`/admin/knowledge/${modal.entry.id}`, form);
        toast('Knowledge entry updated.');
      }
      setModal(null);
      load();
      loadQueries();
    } catch (requestError) {
      setFormError(getErrorMessage(requestError, 'Could not save the knowledge entry.'));
      setFormErrors(getFieldErrors(requestError));
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/admin/knowledge/${deleteTarget.id}`);
      toast('Knowledge entry deleted.');
      setDeleteTarget(null);
      load();
      loadQueries();
    } catch (requestError) {
      toast(getErrorMessage(requestError, 'Could not delete the knowledge entry.'), 'error');
    } finally {
      setDeleting(false);
    }
  }

  const unmatchedCount = queries.filter((query) => !query.matched_knowledge_id).length;

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="AI information management"
        title="Knowledge base"
        description="Approve the bilingual answers used by the university assistant. Unmatched questions are listed for follow-up."
        actions={
          <>
            <Badge tone="neutral">{items.length} entries</Badge>
            <Button onClick={() => openCreate()}>
              <Plus className="h-4 w-4" /> Add knowledge
            </Button>
          </>
        }
      />

      <Card className="mb-5 p-4">
        <div className="grid gap-3 sm:grid-cols-[1.6fr_1fr_auto]">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search question, answer, keyword or category"
          />
          <Select
            value={category}
            onChange={(event) => setCategory(event.target.value)}
            aria-label="Filter by category"
          >
            <option value="">All categories</option>
            {categories.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </Select>
          <Button
            variant="outline"
            onClick={() => {
              setSearch('');
              setQuerySearch('');
              setCategory('');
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
        ) : items.length ? (
          <div className="overflow-x-auto scroll-thin">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Category</th>
                  <th scope="col">Question and approved answers</th>
                  <th scope="col">Office contact</th>
                  <th scope="col">Updated</th>
                  <th scope="col" className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((entry) => (
                  <tr key={entry.id}>
                    <td>
                      <Badge tone="info">{entry.category}</Badge>
                    </td>
                    <td className="max-w-md">
                      <p className="font-semibold text-navy-800">{entry.question}</p>
                      <p className="mt-1 line-clamp-2 text-[11px] leading-5 text-navy-400">{entry.answer_en}</p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-2">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-emerald-600">EN</span>
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-sky-600">RW</span>
                        {entry.keywords && (
                          <span className="max-w-[260px] truncate text-[10px] text-navy-300">{entry.keywords}</span>
                        )}
                      </div>
                    </td>
                    <td>
                      <p className="text-xs font-medium text-navy-600">{entry.office_name || '—'}</p>
                      <p className="mt-0.5 text-[11px] text-navy-400">{entry.office_contact || ''}</p>
                    </td>
                    <td>
                      <p className="text-[11px] text-navy-500">{formatDateTime(entry.updated_at)}</p>
                      <p className="mt-0.5 text-[10px] text-navy-400">{entry.updated_by_name || 'System'}</p>
                    </td>
                    <td>
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => openEdit(entry)}
                          title="Edit knowledge entry"
                          aria-label={`Edit ${entry.question}`}
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => setDeleteTarget(entry)}
                          title="Delete knowledge entry"
                          aria-label={`Delete ${entry.question}`}
                          className="text-red-500 hover:bg-red-50"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            icon={Bot}
            title="No knowledge entries found"
            description="Add approved answers so the assistant can respond in English and Kinyarwanda."
            action={
              <Button onClick={() => openCreate()}>
                <Plus className="h-4 w-4" /> Add knowledge
              </Button>
            }
          />
        )}
      </Card>

      <Card className="mt-5">
        <CardHeader
          title="Recent assistant questions"
          description="Questions asked by students. Unmatched questions need an approved answer."
          icon={CircleHelp}
          action={
            unmatchedCount ? (
              <Badge tone="warning">{unmatchedCount} need attention</Badge>
            ) : (
              <Badge tone="success">All matched</Badge>
            )
          }
        />
        <div className="px-5 pb-5 pt-4">
          {queries.length ? (
            <ul className="divide-y divide-navy-50">
              {queries.map((query) => (
                <li key={query.id} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-start">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={query.matched_knowledge_id ? 'success' : 'warning'}>
                        {query.matched_knowledge_id ? 'Matched' : 'No match'}
                      </Badge>
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-navy-300">
                        {query.language === 'rw' ? 'Kinyarwanda' : 'English'}
                      </span>
                      <span className="text-[10px] text-navy-300">{timeAgo(query.created_at)}</span>
                    </div>
                    <p className="mt-1.5 text-sm font-medium text-navy-800">{query.question}</p>
                    <p className="mt-0.5 text-[11px] text-navy-400">
                      {query.student_name || 'Student'} ·{' '}
                      {query.matched_question ? `Answered by "${query.matched_question}"` : 'No approved answer found'}
                    </p>
                  </div>
                  {!query.matched_knowledge_id && (
                    <Button variant="outline" size="sm" onClick={() => openCreate(query.question)}>
                      <Sparkles className="h-3.5 w-3.5" /> Create answer
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon={Bot} title="No assistant questions yet" className="py-8" />
          )}
        </div>
      </Card>

      <Modal
        open={Boolean(modal)}
        onClose={() => setModal(null)}
        title={modal?.mode === 'edit' ? 'Edit knowledge entry' : 'Add knowledge entry'}
        description="Write accurate answers in both languages. The assistant only uses approved knowledge."
        size="xl"
        footer={
          <>
            <Button variant="outline" onClick={() => setModal(null)} disabled={saving}>
              Cancel
            </Button>
            <Button onClick={save} loading={saving}>
              {modal?.mode === 'edit' ? 'Save changes' : 'Add entry'}
            </Button>
          </>
        }
      >
        <form onSubmit={save} className="space-y-4" noValidate>
          {formError && <Alert tone="error">{formError}</Alert>}
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Category" htmlFor="knowledgeCategory" error={formErrors.category} required>
              <Input
                id="knowledgeCategory"
                list="knowledgeCategories"
                value={form.category}
                onChange={(event) => update('category', event.target.value)}
                invalid={Boolean(formErrors.category)}
                placeholder="e.g. Meal plans"
                required
              />
              <datalist id="knowledgeCategories">
                {categories.map((item) => (
                  <option key={item} value={item} />
                ))}
              </datalist>
            </FormField>
            <FormField label="Question" htmlFor="knowledgeQuestion" error={formErrors.question} required>
              <Input
                id="knowledgeQuestion"
                value={form.question}
                onChange={(event) => update('question', event.target.value)}
                invalid={Boolean(formErrors.question)}
                placeholder="What does the student ask?"
                required
              />
            </FormField>
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <FormField label="English answer" htmlFor="knowledgeAnswerEn" error={formErrors.answerEn} required>
              <Textarea
                id="knowledgeAnswerEn"
                rows={8}
                value={form.answerEn}
                onChange={(event) => update('answerEn', event.target.value)}
                invalid={Boolean(formErrors.answerEn)}
                placeholder="Approved English answer."
                required
              />
            </FormField>
            <FormField label="Kinyarwanda answer" htmlFor="knowledgeAnswerRw" error={formErrors.answerRw} required>
              <Textarea
                id="knowledgeAnswerRw"
                rows={8}
                value={form.answerRw}
                onChange={(event) => update('answerRw', event.target.value)}
                invalid={Boolean(formErrors.answerRw)}
                placeholder="Igisubizo cyemewe mu Kinyarwanda."
                required
              />
            </FormField>
          </div>
          <FormField
            label="Keywords"
            htmlFor="knowledgeKeywords"
            error={formErrors.keywords}
            hint="Comma-separated words and phrases that help the assistant find this answer."
          >
            <Input
              id="knowledgeKeywords"
              value={form.keywords}
              onChange={(event) => update('keywords', event.target.value)}
              invalid={Boolean(formErrors.keywords)}
              placeholder="meal plan, subscription, price, amafaranga"
            />
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Office name" htmlFor="knowledgeOffice" error={formErrors.officeName}>
              <Input
                id="knowledgeOffice"
                value={form.officeName}
                onChange={(event) => update('officeName', event.target.value)}
                invalid={Boolean(formErrors.officeName)}
                placeholder="e.g. Finance Office"
              />
            </FormField>
            <FormField label="Office contact" htmlFor="knowledgeContact" error={formErrors.officeContact}>
              <Input
                id="knowledgeContact"
                value={form.officeContact}
                onChange={(event) => update('officeContact', event.target.value)}
                invalid={Boolean(formErrors.officeContact)}
                placeholder="Email, phone or room number"
              />
            </FormField>
          </div>
          <div className="flex items-start gap-2 rounded-xl bg-cream p-3 text-xs leading-5 text-navy-500">
            <Bot className="mt-0.5 h-4 w-4 shrink-0" />
            The assistant will not invent answers. If no entry matches confidently, it directs the student to the
            relevant office.
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={remove}
        loading={deleting}
        title="Delete knowledge entry?"
        description={`"${deleteTarget?.question}" will no longer be available to the assistant. This cannot be undone.`}
        confirmLabel="Delete"
      />
    </div>
  );
}

import { useEffect, useState } from 'react';
import { Megaphone, Pencil, Plus, Power, Trash2, Users } from 'lucide-react';
import api, { getErrorMessage, getFieldErrors } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import {
  Alert,
  Badge,
  Button,
  Card,
  Checkbox,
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
import { formatDateTime, titleCase } from '../../utils/format';

const emptyForm = {
  title: '',
  body: '',
  audience: 'all',
  active: true,
};

const AUDIENCE_TONES = {
  all: 'gold',
  students: 'info',
  staff: 'neutral',
};

export default function AdminAnnouncements() {
  const { toast } = useToast();
  const [items, setItems] = useState([]);
  const [search, setSearch] = useState('');
  const [querySearch, setQuerySearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [modal, setModal] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [formErrors, setFormErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [busyId, setBusyId] = useState(null);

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
      const response = await api.get('/admin/announcements', { params });
      setItems(response.data.data);
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Could not load announcements.'));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [querySearch]);

  function openCreate() {
    setForm(emptyForm);
    setFormErrors({});
    setFormError('');
    setModal({ mode: 'create' });
  }

  function openEdit(announcement) {
    setForm({
      title: announcement.title,
      body: announcement.body,
      audience: announcement.audience,
      active: Boolean(announcement.active),
    });
    setFormErrors({});
    setFormError('');
    setModal({ mode: 'edit', announcement });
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
        await api.post('/admin/announcements', form);
        toast('Announcement published.');
      } else {
        await api.patch(`/admin/announcements/${modal.announcement.id}`, form);
        toast('Announcement updated.');
      }
      setModal(null);
      load();
    } catch (requestError) {
      setFormError(getErrorMessage(requestError, 'Could not save the announcement.'));
      setFormErrors(getFieldErrors(requestError));
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(announcement) {
    setBusyId(announcement.id);
    try {
      await api.patch(`/admin/announcements/${announcement.id}`, { active: !announcement.active });
      toast(`Announcement ${announcement.active ? 'hidden' : 'published'}.`);
      load();
    } catch (requestError) {
      toast(getErrorMessage(requestError, 'Could not update the announcement.'), 'error');
    } finally {
      setBusyId(null);
    }
  }

  async function remove() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/admin/announcements/${deleteTarget.id}`);
      toast('Announcement deleted.');
      setDeleteTarget(null);
      load();
    } catch (requestError) {
      toast(getErrorMessage(requestError, 'Could not delete the announcement.'), 'error');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="Communication"
        title="Announcements"
        description="Publish updates for students and restaurant staff across the portal."
        actions={
          <>
            <Badge tone="neutral">{items.filter((item) => item.active).length} published</Badge>
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" /> New announcement
            </Button>
          </>
        }
      />

      <Card className="mb-5 p-4">
        <SearchInput value={search} onChange={setSearch} placeholder="Search announcement title or content" />
      </Card>

      {error && (
        <Alert tone="error" className="mb-5">
          {error}
        </Alert>
      )}

      {loading ? (
        <Card>
          <PageLoader />
        </Card>
      ) : items.length ? (
        <div className="grid gap-4 md:grid-cols-2">
          {items.map((announcement) => (
            <Card key={announcement.id} className={`flex flex-col p-5 ${announcement.active ? '' : 'opacity-70'}`}>
              <div className="flex items-start justify-between gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gold-50 text-gold-700">
                  <Megaphone className="h-5 w-5" />
                </span>
                <div className="flex items-center gap-2">
                  <Badge tone={AUDIENCE_TONES[announcement.audience] || 'neutral'}>
                    {titleCase(announcement.audience)}
                  </Badge>
                  <Badge tone={announcement.active ? 'success' : 'neutral'}>
                    {announcement.active ? 'Published' : 'Hidden'}
                  </Badge>
                </div>
              </div>
              <h2 className="mt-4 text-base font-bold text-navy-900">{announcement.title}</h2>
              <p className="mt-2 line-clamp-4 flex-1 whitespace-pre-line text-xs leading-6 text-navy-500">
                {announcement.body}
              </p>
              <div className="mt-4 flex items-center justify-between border-t border-navy-50 pt-3">
                <div>
                  <p className="text-[10px] font-medium text-navy-400">
                    {announcement.created_by_name || 'Administration'}
                  </p>
                  <p className="text-[10px] text-navy-300">{formatDateTime(announcement.created_at)}</p>
                </div>
                <div className="flex items-center gap-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => toggleActive(announcement)}
                    loading={busyId === announcement.id}
                    title={announcement.active ? 'Hide announcement' : 'Publish announcement'}
                    aria-label={announcement.active ? 'Hide announcement' : 'Publish announcement'}
                  >
                    <Power className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => openEdit(announcement)}
                    title="Edit announcement"
                    aria-label={`Edit ${announcement.title}`}
                  >
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setDeleteTarget(announcement)}
                    title="Delete announcement"
                    aria-label={`Delete ${announcement.title}`}
                    className="text-red-500 hover:bg-red-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <Card>
          <EmptyState
            icon={Megaphone}
            title="No announcements found"
            description="Publish an announcement to keep students and staff informed."
            action={
              <Button onClick={openCreate}>
                <Plus className="h-4 w-4" /> New announcement
              </Button>
            }
          />
        </Card>
      )}

      <Modal
        open={Boolean(modal)}
        onClose={() => setModal(null)}
        title={modal?.mode === 'edit' ? 'Edit announcement' : 'New announcement'}
        description="Announcements are shown in the dashboard notification panel for the selected audience."
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setModal(null)} disabled={saving}>
              Cancel
            </Button>
            <Button onClick={save} loading={saving}>
              {modal?.mode === 'edit' ? 'Save changes' : 'Publish announcement'}
            </Button>
          </>
        }
      >
        <form onSubmit={save} className="space-y-4" noValidate>
          {formError && <Alert tone="error">{formError}</Alert>}
          <FormField label="Title" htmlFor="announcementTitle" error={formErrors.title} required>
            <Input
              id="announcementTitle"
              value={form.title}
              onChange={(event) => update('title', event.target.value)}
              invalid={Boolean(formErrors.title)}
              placeholder="e.g. Dinner service moves to 18:30"
              required
            />
          </FormField>
          <FormField label="Message" htmlFor="announcementBody" error={formErrors.body} required>
            <Textarea
              id="announcementBody"
              rows={7}
              value={form.body}
              onChange={(event) => update('body', event.target.value)}
              invalid={Boolean(formErrors.body)}
              placeholder="Write the full announcement."
              required
            />
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Audience" htmlFor="announcementAudience" error={formErrors.audience} required>
              <Select
                id="announcementAudience"
                value={form.audience}
                onChange={(event) => update('audience', event.target.value)}
              >
                <option value="all">Everyone</option>
                <option value="students">Students</option>
                <option value="staff">Restaurant staff</option>
              </Select>
            </FormField>
            <div className="flex items-end pb-1">
              <Checkbox
                label="Publish immediately"
                description="Uncheck to save as a hidden draft."
                checked={form.active}
                onChange={(event) => update('active', event.target.checked)}
              />
            </div>
          </div>
          <div className="flex items-start gap-2 rounded-xl bg-cream p-3 text-xs leading-5 text-navy-500">
            <Users className="mt-0.5 h-4 w-4 shrink-0" />
            Only active announcements are delivered to the selected audience.
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={remove}
        loading={deleting}
        title="Delete announcement?"
        description={`"${deleteTarget?.title}" will be permanently removed from the portal. This cannot be undone.`}
        confirmLabel="Delete"
      />
    </div>
  );
}

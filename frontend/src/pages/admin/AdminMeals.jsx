import { useEffect, useState } from 'react';
import { CalendarDays, Download, Moon, RotateCcw, Sun, UtensilsCrossed } from 'lucide-react';
import api, { getErrorMessage } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  FormField,
  Input,
  PageHeader,
  PageLoader,
  Pagination,
  SearchInput,
  Select,
} from '../../components/ui';
import { formatDate, formatTime, titleCase } from '../../utils/format';

export default function AdminMeals() {
  const { toast } = useToast();
  const [date, setDate] = useState('');
  const [mealType, setMealType] = useState('');
  const [search, setSearch] = useState('');
  const [querySearch, setQuerySearch] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ items: [], pagination: { page: 1, totalPages: 1, total: 0 } });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [exporting, setExporting] = useState(false);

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
      const params = { page, limit: 15 };
      if (date) params.date = date;
      if (mealType) params.mealType = mealType;
      if (querySearch) params.search = querySearch;
      const response = await api.get('/admin/meal-records', { params });
      setData(response.data.data);
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Could not load meal records.'));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [page, date, mealType, querySearch]);

  function reset() {
    setDate('');
    setMealType('');
    setSearch('');
    setQuerySearch('');
    setPage(1);
  }

  async function exportCsv() {
    setExporting(true);
    try {
      const params = {};
      if (date) params.date = date;
      if (mealType) params.mealType = mealType;
      if (querySearch) params.search = querySearch;
      const response = await api.get('/admin/meal-records/export', { params, responseType: 'blob' });
      const url = URL.createObjectURL(new Blob([response.data], { type: 'text/csv;charset=utf-8;' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = `meal-records-${date || 'all'}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      toast('Meal records exported.');
    } catch (requestError) {
      toast(getErrorMessage(requestError, 'Could not export meal records.'), 'error');
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="Meal service"
        title="Meal records"
        description="Audit every verified meal collection across all restaurants."
        actions={
          <>
            <Badge tone="neutral">{data.pagination.total} records</Badge>
            <Button variant="outline" onClick={exportCsv} loading={exporting}>
              <Download className="h-4 w-4" /> Export CSV
            </Button>
          </>
        }
      />

      <Card className="mb-5 p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_auto]">
          <FormField label="Search student" htmlFor="mealSearch">
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Name, student number or email"
            />
          </FormField>
          <FormField label="Service date" htmlFor="mealDate">
            <Input
              id="mealDate"
              type="date"
              value={date}
              onChange={(event) => {
                setDate(event.target.value);
                setPage(1);
              }}
            />
          </FormField>
          <FormField label="Meal type" htmlFor="mealType">
            <Select
              id="mealType"
              value={mealType}
              onChange={(event) => {
                setMealType(event.target.value);
                setPage(1);
              }}
            >
              <option value="">All meals</option>
              <option value="lunch">Lunch</option>
              <option value="dinner">Dinner</option>
            </Select>
          </FormField>
          <div className="flex items-end">
            <Button variant="outline" onClick={reset} className="w-full lg:w-auto">
              <RotateCcw className="h-4 w-4" /> Reset
            </Button>
          </div>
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
                    <th scope="col">Student</th>
                    <th scope="col">Programme</th>
                    <th scope="col">Meal</th>
                    <th scope="col">Date</th>
                    <th scope="col">Served at</th>
                    <th scope="col">Verified by</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((record) => (
                    <tr key={record.id}>
                      <td>
                        <p className="font-semibold text-navy-800">{record.full_name}</p>
                        <p className="mt-0.5 text-[11px] text-navy-400">{record.student_number}</p>
                      </td>
                      <td className="text-navy-500">{record.program}</td>
                      <td>
                        <Badge tone={record.meal_type === 'lunch' ? 'gold' : 'info'}>
                          {record.meal_type === 'lunch' ? <Sun className="h-3 w-3" /> : <Moon className="h-3 w-3" />}
                          {titleCase(record.meal_type)}
                        </Badge>
                      </td>
                      <td className="text-navy-500">{formatDate(record.meal_date)}</td>
                      <td className="font-medium text-navy-600">{formatTime(record.served_at)}</td>
                      <td className="text-navy-500">{record.served_by_name || 'Restaurant staff'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={data.pagination.page} totalPages={data.pagination.totalPages} onChange={setPage} />
          </>
        ) : (
          <EmptyState
            icon={UtensilsCrossed}
            title="No meal records found"
            description="Adjust the filters or wait for students to verify their meals."
            action={
              <Button variant="outline" onClick={reset}>
                Reset filters
              </Button>
            }
          />
        )}
      </Card>

      <div className="mt-4 flex items-center gap-2 text-[11px] text-navy-400">
        <CalendarDays className="h-4 w-4" />
        Exports include up to 5,000 records matching the current filters.
      </div>
    </div>
  );
}

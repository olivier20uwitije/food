import { useEffect, useState } from 'react';
import { CalendarDays, Filter, History, Moon, RotateCcw, Sun, UtensilsCrossed } from 'lucide-react';
import api, { getErrorMessage } from '../../api/client';
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  FormField,
  PageHeader,
  PageLoader,
  Pagination,
  Select,
  Input,
} from '../../components/ui';
import { formatDate, formatTime, titleCase } from '../../utils/format';

const initialFilters = { mealType: '', from: '', to: '' };

export default function MealHistory() {
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState(initialFilters);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    setError('');
    try {
      const params = { page, limit: 10 };
      if (filters.mealType) params.mealType = filters.mealType;
      if (filters.from) params.from = filters.from;
      if (filters.to) params.to = filters.to;
      const response = await api.get('/students/history', { params });
      setItems(response.data.data.items);
      setPagination(response.data.data.pagination);
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Could not load your meal history.'));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [page, filters]);

  function updateFilter(field, value) {
    setPage(1);
    setFilters((current) => ({ ...current, [field]: value }));
  }

  function resetFilters() {
    setPage(1);
    setFilters(initialFilters);
  }

  const hasFilters = Boolean(filters.mealType || filters.from || filters.to);

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="Meal records"
        title="Meal history"
        description="Every lunch and dinner verified on your digital meal card, with the date and time it was served."
        actions={<Badge tone="neutral">{pagination.total} records</Badge>}
      />

      <Card className="mb-5 p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_auto]">
          <FormField label="Meal type" htmlFor="mealType">
            <Select
              id="mealType"
              value={filters.mealType}
              onChange={(event) => updateFilter('mealType', event.target.value)}
            >
              <option value="">All meals</option>
              <option value="lunch">Lunch</option>
              <option value="dinner">Dinner</option>
            </Select>
          </FormField>
          <FormField label="From" htmlFor="from">
            <Input
              id="from"
              type="date"
              value={filters.from}
              onChange={(event) => updateFilter('from', event.target.value)}
            />
          </FormField>
          <FormField label="To" htmlFor="to">
            <Input
              id="to"
              type="date"
              value={filters.to}
              onChange={(event) => updateFilter('to', event.target.value)}
            />
          </FormField>
          <div className="flex items-end">
            <Button variant="outline" onClick={resetFilters} disabled={!hasFilters} className="w-full lg:w-auto">
              <RotateCcw className="h-4 w-4" /> Reset
            </Button>
          </div>
        </div>
        {hasFilters && (
          <p className="mt-3 flex items-center gap-1.5 text-xs text-navy-400">
            <Filter className="h-3.5 w-3.5" /> Showing filtered results. Dates are in Kigali time.
          </p>
        )}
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
          <>
            <div className="overflow-x-auto scroll-thin">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">Meal</th>
                    <th scope="col">Date</th>
                    <th scope="col">Served at</th>
                    <th scope="col">Served by</th>
                    <th scope="col">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((meal) => (
                    <tr key={meal.id}>
                      <td>
                        <div className="flex items-center gap-2.5">
                          <span
                            className={`flex h-8 w-8 items-center justify-center rounded-lg ${
                              meal.meal_type === 'lunch'
                                ? 'bg-gold-50 text-gold-700'
                                : 'bg-sky-50 text-sky-700'
                            }`}
                          >
                            {meal.meal_type === 'lunch' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                          </span>
                          <span className="font-semibold text-navy-800">{titleCase(meal.meal_type)}</span>
                        </div>
                      </td>
                      <td>
                        <span className="flex items-center gap-1.5 text-navy-600">
                          <CalendarDays className="h-3.5 w-3.5 text-navy-300" /> {formatDate(meal.meal_date)}
                        </span>
                      </td>
                      <td className="font-medium text-navy-600">{formatTime(meal.served_at)}</td>
                      <td className="text-navy-500">{meal.served_by_name || 'Restaurant staff'}</td>
                      <td>
                        <Badge tone="success">Verified</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={pagination.page} totalPages={pagination.totalPages} onChange={setPage} />
          </>
        ) : (
          <EmptyState
            icon={History}
            title="No meal records found"
            description={
              hasFilters
                ? 'Try changing the meal type or date range.'
                : 'Your verified meals will appear here after your first restaurant scan.'
            }
            action={
              hasFilters ? (
                <Button variant="outline" onClick={resetFilters}>
                  Clear filters
                </Button>
              ) : (
                <Badge tone="neutral">
                  <UtensilsCrossed className="h-3 w-3" /> Lunch & dinner only
                </Badge>
              )
            }
          />
        )}
      </Card>
    </div>
  );
}

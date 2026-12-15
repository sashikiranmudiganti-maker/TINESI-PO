import { Trash2, X } from 'lucide-react';
import type { Language, RestaurantDetails, RestaurantSummary } from '../types';
import { buildComparisonRows } from '../utils/restaurantUtils';
import { t } from '../utils/translations';

interface CompareDrawerProps {
  open: boolean;
  onClose: () => void;
  restaurants: (RestaurantSummary | RestaurantDetails)[];
  lang: Language;
  onRemove: (placeId: string) => void;
  onClear: () => void;
}

export function CompareDrawer({
  open,
  onClose,
  restaurants,
  lang,
  onRemove,
  onClear,
}: CompareDrawerProps) {
  if (!open) return null;

  const rows = buildComparisonRows(restaurants);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Compare restaurants"
      className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-6"
      onClick={onClose}
    >
      <div
        className="bg-white w-full max-w-4xl max-h-[85vh] rounded-t-3xl sm:rounded-3xl border border-stone-200 flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-stone-200 flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-bold text-stone-900">
              {t('navCompare', lang)}
            </h2>
            <p className="text-xs text-stone-500">
              Missing data is shown as &ldquo;Not listed&rdquo; rather than assumed unavailable.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {restaurants.length > 0 && (
              <button
                type="button"
                onClick={onClear}
                className="text-xs font-semibold text-stone-500 hover:text-red-600 px-2.5 py-1.5 rounded-lg cursor-pointer"
              >
                Clear all
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close comparison"
              className="w-9 h-9 rounded-full hover:bg-stone-100 flex items-center justify-center text-stone-600 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-6 overflow-auto">
          {restaurants.length < 2 ? (
            <div className="py-12 text-center space-y-2">
              <p className="text-sm font-medium text-stone-700">
                Select at least two restaurants using the compare button on any card.
              </p>
              <p className="text-xs text-stone-500 tabular-nums">
                Currently selected: {restaurants.length}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left border-collapse">
                <thead>
                  <tr className="border-b border-stone-200">
                    <th className="py-3 pr-4 text-xs font-semibold text-stone-500 w-44">
                      Attribute
                    </th>
                    {restaurants.map((r) => (
                      <th key={r.id} className="py-3 px-4 min-w-[180px] align-top">
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-display font-bold text-stone-900 leading-snug">
                            {r.displayName}
                          </span>
                          <button
                            type="button"
                            onClick={() => onRemove(r.id)}
                            aria-label={`Remove ${r.displayName} from compare`}
                            className="text-stone-400 hover:text-red-600 cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 tabular-nums">
                  {rows.map((row) => (
                    <tr key={row.label}>
                      <td className="py-3 pr-4 text-xs font-semibold text-stone-600">
                        {row.label}
                      </td>
                      {row.values.map((val, idx) => (
                        <td
                          key={idx}
                          className={`py-3 px-4 text-sm ${
                            val === 'Not listed' || val === 'Unavailable'
                              ? 'text-stone-400 italic'
                              : 'text-stone-800 font-medium'
                          }`}
                        >
                          {val}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

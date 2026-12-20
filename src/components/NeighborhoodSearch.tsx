import { useCallback, useState } from 'react';
import { Loader2, MapPin, Search, X } from 'lucide-react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import { useAutocompleteSuggestions } from '../hooks/useAutocompleteSuggestions.ts';
import { notifyQuotaIfTriggered } from '../utils/quota.ts';

interface NeighborhoodSearchProps {
  biasCenter: { lat: number; lng: number };
  onSelectLocation: (
    coords: { lat: number; lng: number },
    label: string
  ) => void;
}

export function NeighborhoodSearch({
  biasCenter,
  onSelectLocation,
}: NeighborhoodSearchProps) {
  const placesLib = useMapsLibrary('places');
  const [inputValue, setInputValue] = useState('');
  const [focused, setFocused] = useState(false);

  const { suggestions, isLoading, error, retry, resetSession } =
    useAutocompleteSuggestions(inputValue, {
      locationBias: biasCenter,
    });

  const handleSelectSuggestion = useCallback(
    async (suggestion: google.maps.places.AutocompleteSuggestion) => {
      if (!placesLib || !suggestion.placePrediction) return;
      const place = suggestion.placePrediction.toPlace();
      const label = suggestion.placePrediction.text.text;

      try {
        await place.fetchFields({
          fields: ['location', 'displayName', 'formattedAddress'],
        });
        if (place.location) {
          const lat =
            typeof place.location.lat === 'function'
              ? place.location.lat()
              : Number(place.location.lat);
          const lng =
            typeof place.location.lng === 'function'
              ? place.location.lng()
              : Number(place.location.lng);

          if (Number.isFinite(lat) && Number.isFinite(lng)) {
            onSelectLocation({ lat, lng }, place.displayName || label);
          }
        }
        setInputValue('');
        setFocused(false);
        resetSession();
      } catch (err) {
        notifyQuotaIfTriggered(err);
        console.error('Failed to fetch selected place location:', err);
      }
    },
    [placesLib, onSelectLocation, resetSession]
  );

  return (
    <div className="relative">
      <div className="relative flex items-center">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
        <input
          type="text"
          value={inputValue}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            window.setTimeout(() => setFocused(false), 180);
          }}
          onChange={(e) => setInputValue(e.target.value)}
          placeholder="Jump to neighborhood, street, or city..."
          aria-label="Search neighborhood or address"
          className="w-full pl-9 pr-8 py-2 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-amber-700"
        />
        {isLoading ? (
          <Loader2 className="w-3.5 h-3.5 text-slate-400 animate-spin absolute right-3" />
        ) : (
          inputValue && (
            <button
              type="button"
              onClick={() => {
                setInputValue('');
                resetSession();
              }}
              aria-label="Clear search"
              className="absolute right-2.5 text-slate-400 hover:text-slate-700"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )
        )}
      </div>

      {focused && error && (
        <div
          role="alert"
          className="mt-1.5 p-2.5 rounded-lg border border-red-200 bg-red-50 text-xs text-red-800 flex items-center justify-between gap-2"
        >
          <span>Search unavailable right now.</span>
          <button
            type="button"
            onClick={retry}
            className="font-semibold underline whitespace-nowrap"
          >
            Retry
          </button>
        </div>
      )}

      {focused && suggestions.length > 0 && (
        <ul className="absolute left-0 right-0 mt-1.5 z-40 rounded-xl border border-slate-200 bg-white shadow-lg divide-y divide-slate-100 max-h-60 overflow-y-auto">
          {suggestions.map((suggestion) => {
            const pred = suggestion.placePrediction;
            if (!pred) return null;
            return (
              <li key={pred.placeId || pred.text.text}>
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    void handleSelectSuggestion(suggestion);
                  }}
                  className="w-full px-3 py-2.5 text-left text-xs hover:bg-slate-50 flex items-start gap-2 transition-colors"
                >
                  <MapPin className="w-3.5 h-3.5 text-amber-700 mt-0.5 shrink-0" />
                  <span className="text-slate-800 leading-snug">
                    {pred.text.text}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

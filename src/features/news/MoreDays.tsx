import { ExternalLink } from 'lucide-react';
import { useAuth } from '../auth';

// TradingView's free calendar, for the days Myfxbook's feed does not carry.
const SETTINGS = { width: '100%', height: '100%', isTransparent: false, locale: 'en', importanceFilter: '-1,0,1', countryFilter: 'us,eu,gb,jp,ch,ca,au,nz,cn' };

export default function MoreDays() {
  const colorTheme = useAuth().profile?.theme ?? 'dark';
  const url = `https://s.tradingview.com/embed-widget/events/?locale=en#${encodeURIComponent(JSON.stringify({ ...SETTINGS, colorTheme }))}`;
  return (
    <div className="grid gap-3">
      {/* The settings sit after the #, so a theme change needs a new frame. */}
      <iframe key={colorTheme} src={url} title="Economic calendar from TradingView"
        sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
        className="h-[70dvh] min-h-96 w-full rounded-xl border border-line bg-card shadow-card" />
      <a href="https://www.tradingview.com/widget/economic-calendar" target="_blank" rel="noopener noreferrer"
        className="tap inline-flex items-center gap-2 justify-self-start text-sm font-medium text-accent">
        Calendar by TradingView <ExternalLink className="size-4" aria-hidden />
      </a>
      <p className="text-xs text-muted">Coming and past releases. Figures can be delayed, so check before trading.</p>
    </div>
  );
}

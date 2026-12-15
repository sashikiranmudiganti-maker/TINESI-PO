import { Bookmark, Compass, MessageSquare, Scale, User as UserIcon, LogOut } from 'lucide-react';
import type { User } from 'firebase/auth';
import type { Language } from '../types';
import { t } from '../utils/translations';

export type ActiveTab = 'discover' | 'saved';

interface HeaderProps {
  lang: Language;
  activeTab: ActiveTab;
  onChangeTab: (tab: ActiveTab) => void;
  onOpenCompare: () => void;
  compareCount: number;
  onOpenAi: () => void;
  user: User | null;
  onSignIn: () => void;
  onSignOut: () => void;
  onLogoClick: () => void;
}

export function Header({
  lang,
  activeTab,
  onChangeTab,
  onOpenCompare,
  compareCount,
  onOpenAi,
  user,
  onSignIn,
  onSignOut,
  onLogoClick,
}: HeaderProps) {
  return (
    <>
      <header className="sticky top-0 z-40 bg-[#FAFAF7]/95 backdrop-blur border-b border-stone-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={onLogoClick}
            className="font-display text-xl font-extrabold tracking-tight text-stone-900 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 rounded-md"
          >
            TINESI <span className="text-orange-600">PO!</span>
          </button>

          {/* Zone 2: Clean single-line navigation links */}
          <nav
            aria-label="Primary"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-stone-600"
          >
            <button
              type="button"
              onClick={() => onChangeTab('discover')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                activeTab === 'discover'
                  ? 'border-orange-600 text-stone-900 font-semibold'
                  : 'border-transparent hover:text-stone-900'
              }`}
            >
              {t('navDiscover', lang)}
            </button>
            <button
              type="button"
              onClick={() => onChangeTab('saved')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                activeTab === 'saved'
                  ? 'border-orange-600 text-stone-900 font-semibold'
                  : 'border-transparent hover:text-stone-900'
              }`}
            >
              {t('navSaved', lang)}
            </button>
            <button
              type="button"
              onClick={onOpenCompare}
              className="whitespace-nowrap shrink-0 py-1 border-b-2 border-transparent hover:text-stone-900 transition-colors cursor-pointer tabular-nums"
            >
              {t('navCompare', lang)}
              {compareCount > 0 ? ` (${compareCount})` : ''}
            </button>
            <button
              type="button"
              onClick={onOpenAi}
              className="whitespace-nowrap shrink-0 py-1 border-b-2 border-transparent hover:text-orange-700 text-orange-600 font-semibold transition-colors cursor-pointer"
            >
              {t('navAi', lang)}
            </button>
          </nav>

          {/* Zone 3: Single primary action / user profile */}
          <div className="flex items-center shrink-0">
            {user ? (
              <div className="flex items-center gap-2">
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName || 'User profile'}
                    referrerPolicy="no-referrer"
                    className="w-8 h-8 rounded-full object-cover border border-stone-200"
                  />
                ) : (
                  <span className="w-8 h-8 rounded-full bg-amber-100 text-orange-700 flex items-center justify-center">
                    <UserIcon className="w-4 h-4" />
                  </span>
                )}
                <button
                  type="button"
                  onClick={onSignOut}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-stone-700 hover:bg-stone-200/70 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  {t('signOut', lang)}
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onSignIn}
                className="px-4 py-2 rounded-xl bg-orange-600 text-white text-sm font-semibold hover:bg-orange-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {t('signIn', lang)}
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Mobile bottom navigation bar */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur border-t border-stone-200 grid grid-cols-4 h-16"
      >
        <button
          type="button"
          onClick={() => onChangeTab('discover')}
          className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium cursor-pointer ${
            activeTab === 'discover' ? 'text-orange-600' : 'text-stone-500'
          }`}
        >
          <Compass className="w-5 h-5" />
          <span>{t('navDiscover', lang)}</span>
        </button>
        <button
          type="button"
          onClick={() => onChangeTab('saved')}
          className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium cursor-pointer ${
            activeTab === 'saved' ? 'text-orange-600' : 'text-stone-500'
          }`}
        >
          <Bookmark className="w-5 h-5" />
          <span>{t('navSaved', lang)}</span>
        </button>
        <button
          type="button"
          onClick={onOpenCompare}
          className="flex flex-col items-center justify-center gap-1 text-[11px] font-medium text-stone-500 cursor-pointer tabular-nums"
        >
          <Scale className="w-5 h-5" />
          <span>
            {t('navCompare', lang)}
            {compareCount > 0 ? ` (${compareCount})` : ''}
          </span>
        </button>
        <button
          type="button"
          onClick={onOpenAi}
          className="flex flex-col items-center justify-center gap-1 text-[11px] font-semibold text-orange-600 cursor-pointer"
        >
          <MessageSquare className="w-5 h-5" />
          <span>{t('navAi', lang)}</span>
        </button>
      </nav>
    </>
  );
}

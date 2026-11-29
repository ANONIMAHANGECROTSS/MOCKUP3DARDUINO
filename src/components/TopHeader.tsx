import React from 'react';
import { Play, RotateCcw } from 'lucide-react';

export type WorkspaceTab = 'simulator' | 'casings' | 'source' | 'blueprint';

interface TopHeaderProps {
  activeTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
  onFlashAndBuild: () => void;
  isRunning: boolean;
  casingCount: number;
}

export const TopHeader: React.FC<TopHeaderProps> = ({
  activeTab,
  onSelectTab,
  onFlashAndBuild,
  isRunning,
  casingCount,
}) => {
  const navItems: Array<{ id: WorkspaceTab; label: string }> = [
    { id: 'simulator', label: 'Studio' },
    { id: 'casings', label: `Casings (${casingCount}) & Custom` },
    { id: 'source', label: 'Code & Diagram' },
    { id: 'blueprint', label: 'Blueprint' },
  ];

  return (
    <header className="h-12 md:h-14 border-b border-slate-800/80 bg-[#0E1117] px-3.5 md:px-6 flex items-center justify-between gap-3 shrink-0 z-30">
      {/* Zone 1: Wordmark */}
      <a
        href="#simulator"
        onClick={(e) => {
          e.preventDefault();
          onSelectTab('simulator');
        }}
        className="font-display text-base md:text-lg font-bold tracking-tight text-slate-50 whitespace-nowrap shrink-0"
      >
        CaseForge
      </a>

      {/* Zone 2: Desktop Navigation (Mobile uses fixed bottom app bar) */}
      <nav aria-label="Workspace views" className="hidden md:flex items-center gap-5">
        {navItems.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelectTab(item.id)}
            className={`text-sm font-medium whitespace-nowrap shrink-0 py-1.5 border-b-2 transition-colors cursor-pointer ${
              activeTab === item.id
                ? 'text-orange-400 border-orange-500'
                : 'text-slate-400 border-transparent hover:text-slate-200'
            }`}
          >
            {item.label}
          </button>
        ))}
      </nav>

      {/* Zone 3: Single Primary Action */}
      <div className="flex items-center shrink-0">
        <button
          type="button"
          data-testid="header-build-run"
          onClick={onFlashAndBuild}
          className="inline-flex items-center gap-1.5 px-3 md:px-4 py-2 min-h-[36px] rounded-lg text-xs font-semibold bg-orange-500 hover:bg-orange-400 active:scale-[0.98] text-slate-950 transition-all whitespace-nowrap shrink-0 cursor-pointer"
        >
          {isRunning ? (
            <>
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Rebuild</span>
            </>
          ) : (
            <>
              <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
              <span>Run Casing</span>
            </>
          )}
        </button>
      </div>
    </header>
  );
};

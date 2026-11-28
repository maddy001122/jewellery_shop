export function Tabs({ tabs, active, onChange }) {
  return (
    <div className="inline-flex flex-wrap gap-1 rounded-2xl border border-border/80 bg-surface p-1 shadow-card">
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const isAct = active === tab.key;
        return (
          <button
            key={tab.key}
            type="button"
            onClick={() => onChange(tab.key)}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition-all ${
              isAct
                ? 'bg-gold text-white shadow-sm'
                : 'text-ink-soft hover:bg-surface-alt hover:text-ink'
            }`}
          >
            {Icon && <Icon size={15} />}
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}

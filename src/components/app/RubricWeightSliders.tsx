import { Button } from "@/components/ui/button";
import { DIMENSION_LABELS, DIMENSION_ORDER, WEIGHT_PRESETS, rebalanceWeights } from "@/lib/rubric";
import type { RubricWeightsMap } from "@/types/api";

interface RubricWeightSlidersProps {
  value: RubricWeightsMap;
  onChange: (next: RubricWeightsMap) => void;
}

export function RubricWeightSliders({ value, onChange }: RubricWeightSlidersProps) {
  const totalPct = Math.round(DIMENSION_ORDER.reduce((sum, key) => sum + value[key], 0) * 100);

  return (
    <div className="space-y-4 rounded-xl border border-border bg-secondary/35 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-foreground">Rubric Dimension Weights</h3>
          <p className="text-xs text-muted-foreground">
            Auto-normalized so all four dimensions always total 100%.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {Object.entries(WEIGHT_PRESETS).map(([id, preset]) => (
            <Button
              key={id}
              type="button"
              variant="outline"
              size="sm"
              className="h-7 px-2.5 text-xs bg-card"
              onClick={() => onChange({ ...preset.weights })}
            >
              {preset.label}
            </Button>
          ))}
        </div>
      </div>

      <div className="space-y-3.5">
        {DIMENSION_ORDER.map((dim) => {
          const pct = Math.round(value[dim] * 100);
          return (
            <div key={dim} className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor={`weight-${dim}`} className="font-medium text-foreground">
                  {DIMENSION_LABELS[dim]}
                </label>
                <span className="font-mono font-semibold text-primary tabular-nums">{pct}%</span>
              </div>
              <input
                id={`weight-${dim}`}
                type="range"
                min={5}
                max={85}
                step={5}
                value={pct}
                onChange={(e) => {
                  const nextRatio = Number(e.target.value) / 100;
                  onChange(rebalanceWeights(value, dim, nextRatio));
                }}
                className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-border accent-primary"
              />
            </div>
          );
        })}
      </div>

      <div className="flex items-center justify-between border-t border-border pt-3 text-xs">
        <span className="text-muted-foreground">Normalized sum</span>
        <span
          className={`font-mono font-semibold tabular-nums ${
            totalPct === 100 ? "text-primary" : "text-destructive"
          }`}
        >
          {totalPct}%
        </span>
      </div>
    </div>
  );
}

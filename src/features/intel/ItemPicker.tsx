// 품목 선택 (DESIGN §13.3): category (과일 · 채소) then item. A native select grouped by category, so it works with
// the keyboard and screen readers without extra code.
// Open range (main #82: recent reports + this week's signal cards) needs the reports and briefing APIs, which do not
// exist yet; until then every item from /v1/items can be chosen.
import type { ItemSummary } from '../../services/api/intelTypes';

const GROUPS = [
  { key: 'Fruit', label: '과일' },
  { key: 'Vegetable', label: '채소' },
] as const;

interface ItemPickerProps {
  items: ItemSummary[];
  value: string | null;
  onChange: (itemId: string) => void;
}

export function ItemPicker({ items, value, onChange }: ItemPickerProps) {
  return (
    <label className="item-picker">
      <span className="item-picker__label">품목 선택</span>
      <select className="item-picker__select" value={value ?? ''} onChange={(e) => e.target.value && onChange(e.target.value)}>
        <option value="" disabled>
          품목을 골라 주세요
        </option>
        {GROUPS.map((g) => (
          <optgroup key={g.key} label={g.label}>
            {items
              .filter((i) => i.item_group === g.key)
              .map((i) => (
                <option key={i.item_id} value={i.item_id}>
                  {i.item_name_ko}
                </option>
              ))}
          </optgroup>
        ))}
      </select>
    </label>
  );
}

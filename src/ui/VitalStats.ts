import {gxtText, gxtHudText} from '../assets/gxt';
import {vitalRows, type VitalContext} from './nativeVitalStats';

const FALLBACK: Record<number, string> = {
  64: 'Respect', 22: 'Stamina', 23: 'Muscle', 21: 'Fat', 25: 'Sex appeal',
  225: 'Lung capacity', 160: 'Driving skill', 223: 'Flying skill', 229: 'Bike skill', 230: 'Cycling skill',
};
const DAYS = ['', 'SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

export class VitalStats {
  private readonly panel = document.createElement('div');
  private readonly title = document.createElement('strong');
  private readonly day = document.createElement('span');
  private readonly rows = Array.from({length: 6}, () => {
    const label = document.createElement('span');
    const bar = document.createElement('div');
    const fill = document.createElement('i');
    bar.setAttribute('role', 'progressbar');
    bar.setAttribute('aria-valuemin', '0');
    bar.setAttribute('aria-valuemax', '1000');
    bar.append(fill);
    return {label, bar, fill, value: -1};
  });

  constructor(private readonly root: HTMLElement) {
    this.panel.className = 'vital-stats';
    this.panel.setAttribute('role', 'group');
    this.panel.setAttribute('aria-label', 'Vital stats');
    this.panel.hidden = true;
    this.panel.append(this.title, this.day);
    for (const row of this.rows) this.panel.append(row.label, row.bar);
    root.append(this.panel);
  }

  show(context?: VitalContext & {day: number}) {
    if (this.panel.hidden !== !context) {
      this.panel.hidden = !context;
      this.root.classList.toggle('show-vitals', !!context);
    }
    if (!context) return;
    const title = gxtHudText(gxtText('FEH_STA', 'Stats'));
    const day = gxtHudText(gxtText('DAY_' + context.day, DAYS[context.day] ?? ''));
    if (this.title.textContent !== title) this.title.textContent = title;
    if (this.day.textContent !== day) this.day.textContent = day;
    const values = vitalRows(context);
    for (const [i, row] of this.rows.entries()) {
      const visible = i < values.length;
      if (row.label.hidden === visible) row.label.hidden = row.bar.hidden = !visible;
      if (!visible) continue;
      const {stat, key, value} = values[i];
      const name = gxtHudText(gxtText(key, FALLBACK[stat] ?? 'Weapon skill'));
      if (row.label.textContent !== name) {
        row.label.textContent = name;
        row.bar.setAttribute('aria-label', name);
      }
      if (value === row.value) continue;
      row.value = value;
      row.bar.setAttribute('aria-valuenow', String(value));
      row.fill.style.width = value / 10 + '%';
    }
  }
}

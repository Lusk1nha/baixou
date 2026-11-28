import { FlaskConical } from 'lucide-react';

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { demoScenarios, type DemoScenario } from '@/domain';

import { useDemoControls } from '../../application/settings-queries';
import { settingsStrings as s } from '../../strings';
import { SettingRow, SettingsSection } from './SettingRow';

const scenarioItems = demoScenarios.map((value) => ({ value, label: s.demo.scenarios[value] }));

/** "Dados de exemplo": only on the fake backend (`pnpm dev:web`); the desktop app shows real data. */
export function DemoSettings() {
  const demo = useDemoControls();
  if (!demo) return null;
  return (
    <SettingsSection title={s.demo.title} description={s.demo.body} icon={FlaskConical}>
      <SettingRow title={s.demo.scenario}>
        <Select
          items={scenarioItems}
          value={demo.current}
          onValueChange={(value) => {
            if (value) demo.select(value as DemoScenario);
          }}
        >
          <SelectTrigger className="w-52" aria-label={s.demo.scenario}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {scenarioItems.map((item) => (
              <SelectItem key={item.value} value={item.value}>
                {item.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </SettingRow>
    </SettingsSection>
  );
}

import { demoScenarios, type DemoControls, type DemoScenario } from '@/domain';

const KEY = 'baixou-fake-scenario';

/** The scenario from `?scenario=` or the last one picked in Settings. */
export function readScenario(): DemoScenario {
  const fromUrl = new URLSearchParams(window.location.search).get('scenario');
  let stored: string | null = null;
  try {
    stored = localStorage.getItem(KEY);
  } catch {
    // storage may be unavailable; the demo scenario is a fine default
  }
  const value = fromUrl ?? stored;
  return demoScenarios.find((s) => s === value) ?? 'demo';
}

/** Demo controls for the fake gateway: picking a scenario saves it and reloads the app on it. */
export function demoControls(current: DemoScenario): DemoControls {
  return {
    current,
    select(scenario) {
      try {
        localStorage.setItem(KEY, scenario);
      } catch {
        // ignore: the reload below still applies it through the URL
      }
      window.location.assign(`/?scenario=${scenario}`);
    },
  };
}

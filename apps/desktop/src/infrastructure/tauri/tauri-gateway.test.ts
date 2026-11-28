import { invoke } from '@tauri-apps/api/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import fixture from './contract.fixture.json';
import { pickDay } from '@/domain';

import { createTauriGateway } from './tauri-gateway';

// The fixture is what the Rust shell returned in a real run (`cargo test -p baixou --test engine -- --ignored`).
// Regenerate it when a DTO changes; this test then proves the gateway still parses and maps it.
vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }));
const invokeMock = vi.mocked(invoke);

describe('tauri gateway', () => {
  beforeEach(() => invokeMock.mockReset());

  it('parses every screen DTO the shell sends and maps it to the domain', async () => {
    const replies: Record<string, unknown> = {
      list_items: fixture.watchlist,
      get_item: fixture.detail,
      list_alerts: fixture.alerts,
      list_stores: fixture.stores,
      get_diagnostics: fixture.diagnostics,
      list_flights: fixture.flights,
    };
    invokeMock.mockImplementation((command) => Promise.resolve(replies[command]));
    const gateway = createTauriGateway();

    const items = await gateway.listItems();
    expect(items.map((i) => i.store)).toEqual(['Kabum', '127.0.0.1']);
    expect(items[0]?.category).toBe('console');
    const detail = await gateway.getItem(fixture.detail.id);
    expect(detail.rules.map((r) => r.kind)).toEqual(['below_target', 'new_low']);
    expect(detail.offers.map((o) => o.best)).toEqual([false, true]);
    expect(detail.offerCount).toBe(2);

    // A real item after a search in other stores (Amazon by title): the review card's candidates.
    invokeMock.mockResolvedValueOnce(fixture.detailReal);
    const real = await gateway.findOffers(fixture.detailReal.id);
    expect(real.candidates.map((c) => c.match)).toContain('probable');
    // opinions come only from the AI judge, and only on probable ones (none when the run had it off)
    expect(real.candidates.filter((c) => c.opinion).every((c) => c.match === 'probable')).toBe(
      true,
    );
    expect(real.searchedAt).not.toBeNull();
    const alerts = await gateway.listAlerts();
    expect(alerts.filter((a) => a.subject === 'item').every((a) => a.store === '127.0.0.1')).toBe(
      true,
    );
    // the real flight search already said "low" on its first check: Google's verdict is an alert of its own
    expect(alerts.some((a) => a.subject === 'flight' && a.kind === 'verdict_low')).toBe(true);
    expect((await gateway.listStores()).map((s) => s.store)).toEqual(['127.0.0.1', 'Kabum']);
    // a real Google Flights search (GRU→Salvador, leaving after 18h)
    const [flight] = await gateway.listFlights();
    expect((flight?.days[0]?.fare?.departs ?? '') >= '18:00').toBe(true);
    expect(flight?.history).toHaveLength(1);
    // the flight page of that watch (`flight` in the fixture: the same run's single check, as `get_flight` returns it)
    invokeMock.mockResolvedValueOnce(fixture.flight);
    const flightPage = await gateway.getFlight(fixture.flight.id);
    // the older checks carry the chosen fare only; the last one (the card's days) also lists every flight kept
    const core = (days: typeof flightPage.days) =>
      days.map((d) => ({ departDate: d.departDate, returnDate: d.returnDate, fare: d.fare }));
    expect(core(flightPage.checks[0]?.days ?? [])).toEqual(core(flightPage.days));
    expect(flightPage.days[0]?.options.length).toBeGreaterThan(1);
    // the second store was cheaper: a new low on top of the goal alerts
    expect((await gateway.getDiagnostics()).pendingAlerts).toBe(4);
  });

  it("reads the owner's exact-date trip from a real run: the wanted date is the pick, a neighbour is cheaper", async () => {
    // GRU→CJC out 4 Feb, back 10 Feb 2027, one day of slack, picked by airport code (spike S8)
    invokeMock.mockResolvedValueOnce(fixture.flightExact);
    const flight = await createTauriGateway().getFlight(fixture.flightExact.id);
    expect(flight.targetDate).toBe('2027-02-04');
    expect(flight.days.map((d) => d.outcome)).toEqual(['read', 'read', 'read']);
    const chosen = pickDay(flight.days, flight.targetDate);
    expect(chosen?.pick.fare?.price).toBe(312_400);
    expect(chosen?.cheapest.departDate).toBe('2027-02-03');
  });

  it('rejects a reply that drifted from the contract', async () => {
    invokeMock.mockResolvedValue([{ ...fixture.watchlist[0], price: 'R$ 10' }]);
    await expect(createTauriGateway().listItems()).rejects.toThrow();
  });

  it('turns previews into the add flow shapes', async () => {
    invokeMock.mockResolvedValueOnce({
      ok: true,
      url: 'https://www.kabum.com.br/produto/1/x',
      host: 'kabum.com.br',
      store: 'Kabum',
      name: 'Console PlayStation 5',
      price: 428900,
      suggestedTarget: 386000,
    });
    expect(await createTauriGateway().previewLink('x')).toMatchObject({
      ok: true,
      store: 'Kabum',
      category: 'console',
    });
    invokeMock.mockResolvedValueOnce({ ok: false, url: 'x', reason: 'gone' });
    expect(await createTauriGateway().previewLink('x')).toEqual({
      ok: false,
      url: 'x',
      reason: 'gone',
    });
  });
});

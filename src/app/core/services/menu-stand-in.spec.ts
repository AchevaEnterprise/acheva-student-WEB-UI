import { MenuStandIn } from './menu-stand-in';

describe('MenuStandIn', () => {
  let standIn: MenuStandIn;

  beforeEach(() => {
    standIn = new MenuStandIn();
  });

  it('names nothing until a page stands in', () => {
    expect(standIn.routeFor('/dues/complete')).toBeUndefined();
  });

  it('lights nothing while the page does not know its payment yet', () => {
    standIn.set('/dues/complete', null);
    expect(standIn.routeFor('/dues/complete')).toBeNull();
  });

  it('lights the route it names, written as the menu writes it', () => {
    standIn.set('/dues/complete', '/service-charge');
    expect(standIn.routeFor('/dues/complete')).toBe('service-charge');
  });

  it('answers only for its own page', () => {
    standIn.set('/dues/complete', '/school-fees');
    expect(standIn.routeFor('/dues')).toBeUndefined();
    expect(standIn.routeFor('/service-charge')).toBeUndefined();
  });

  it('is cleared only by the page that set it', () => {
    standIn.set('/dues/complete', '/school-fees');
    standIn.clear('/service-charge');
    expect(standIn.routeFor('/dues/complete')).toBe('school-fees');
    standIn.clear('/dues/complete');
    expect(standIn.routeFor('/dues/complete')).toBeUndefined();
  });
});

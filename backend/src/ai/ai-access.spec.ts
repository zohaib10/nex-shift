import {
  aiAccessRole,
  atLeast,
  rolesVisibleTo,
  scopeCovers,
  scopeEntry,
} from './ai-access';

describe('aiAccessRole', () => {
  const base = {
    locationRole: null,
    hasLocation: false,
    managesAnyLocation: false,
  };

  it('is none without an organization', () => {
    expect(aiAccessRole({ ...base, orgRole: null })).toBe('none');
  });

  it('keeps owner and admin as they are', () => {
    expect(aiAccessRole({ ...base, orgRole: 'owner' })).toBe('owner');
    expect(aiAccessRole({ ...base, orgRole: 'admin', hasLocation: true })).toBe(
      'admin',
    );
  });

  it('uses the location role in a location conversation', () => {
    expect(
      aiAccessRole({
        ...base,
        orgRole: 'member',
        hasLocation: true,
        locationRole: 'manager',
      }),
    ).toBe('manager');
    expect(
      aiAccessRole({
        ...base,
        orgRole: 'member',
        hasLocation: true,
        locationRole: 'staff',
      }),
    ).toBe('staff');
  });

  it('ranks an organization-wide member by whether they manage anywhere', () => {
    expect(
      aiAccessRole({ ...base, orgRole: 'member', managesAnyLocation: true }),
    ).toBe('manager');
    expect(aiAccessRole({ ...base, orgRole: 'member' })).toBe('staff');
  });
});

describe('rolesVisibleTo', () => {
  it('hides history written with more access', () => {
    expect(rolesVisibleTo('staff')).toEqual(['none', 'staff']);
    expect(rolesVisibleTo('admin')).not.toContain('owner');
    expect(rolesVisibleTo('owner')).toContain('owner');
  });

  it('atLeast compares ranks', () => {
    expect(atLeast('admin', 'manager')).toBe(true);
    expect(atLeast('staff', 'manager')).toBe(false);
  });
});

describe('scopeCovers', () => {
  const m = (l: string) => scopeEntry(l, 'manager');
  const s = (l: string) => scopeEntry(l, 'staff');

  it('needs every location the message was written with', () => {
    expect(scopeCovers([m('a'), m('b')], [m('a'), m('b')])).toBe(true);
    expect(scopeCovers([m('a')], [m('a'), m('b')])).toBe(false);
    expect(scopeCovers([m('a'), m('b'), m('c')], [m('a')])).toBe(true);
  });

  it('needs manager still where it was written as manager; staff is covered by either', () => {
    expect(scopeCovers([s('a')], [m('a')])).toBe(false);
    expect(scopeCovers([m('a')], [s('a')])).toBe(true);
    expect(scopeCovers([], [])).toBe(true);
    expect(scopeCovers([], [s('a')])).toBe(false);
  });
});

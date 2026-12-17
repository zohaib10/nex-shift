import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { OrgAccessService } from '../../src/organizations/org-access.service';
import { OrganizationsService } from '../../src/organizations/organizations.service';
import { seedClinic, type Clinic } from './fixtures';
import { captureLogs, closePrisma, makeServices, testPrisma } from './harness';

/** Editing your own details and the organization's, on real Postgres. */
describe('Editing personal and organization information', () => {
  const db = testPrisma();
  let s: ReturnType<typeof makeServices>;
  let c: Clinic;
  let orgs: OrganizationsService;

  beforeEach(async () => {
    captureLogs();
    s = makeServices();
    c = await seedClinic(db);
    orgs = new OrganizationsService(db, new OrgAccessService(db), s.events);
  });
  afterEach(() => jest.restoreAllMocks());
  afterAll(async () => closePrisma());

  const eventsFor = (entityId: string, action: string) =>
    db.outboxEvent.findMany({
      where: {
        AND: [
          { payload: { path: ['entityId'], equals: entityId } },
          { payload: { path: ['action'], equals: action } },
        ],
      },
    });

  describe('personal information', () => {
    it('saves trimmed names and a normalized phone; the event lists fields, not values', async () => {
      const profile = await s.auth.updateProfile(c.staff, {
        firstName: '  Samira ',
        lastName: 'Okafor',
        phoneNumber: '(415) 867-5309',
      });
      expect(profile).toMatchObject({
        firstName: 'Samira',
        lastName: 'Okafor',
        phoneNumber: '+14158675309',
      });
      const [row] = await eventsFor(c.staff.id, 'PROFILE_UPDATED');
      expect(row.payload).toMatchObject({
        metadata: { changedFields: ['firstName', 'lastName', 'phoneNumber'] },
      });
      expect(JSON.stringify(row.payload)).not.toMatch(/Samira|Okafor|8675309/);
    });

    it('clears the phone with an empty value, and refuses a bad one or an empty name', async () => {
      await expect(
        s.auth.updateProfile(c.staff, { phoneNumber: '' }),
      ).resolves.toMatchObject({ phoneNumber: '' });
      await expect(
        s.auth.updateProfile(c.staff, { phoneNumber: '555-12' }),
      ).rejects.toBeInstanceOf(BadRequestException);
      await expect(
        s.auth.updateProfile(c.staff, { firstName: '   ' }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('records nothing when nothing changed', async () => {
      await s.auth.updateProfile(c.staff, { firstName: c.staff.firstName });
      expect(await eventsFor(c.staff.id, 'PROFILE_UPDATED')).toHaveLength(0);
    });
  });

  describe('organization information', () => {
    it('an admin edits it: phone normalized, website cleared, and the change recorded', async () => {
      const result = await orgs.updateOrg(c.org.id, c.admin.id, {
        name: ' North Clinic Group ',
        phone: '415.867.5309',
        website: '',
      });
      expect(result).toMatchObject({
        name: 'North Clinic Group',
        phone: '+14158675309',
        website: null,
      });
      const [row] = await eventsFor(c.org.id, 'ORGANIZATION_UPDATED');
      expect(row.payload).toMatchObject({
        userId: c.admin.id,
        organizationId: c.org.id,
        newState: { name: 'North Clinic Group', phone: '+14158675309' },
      });
      // And the apps see it in their organization list.
      const [mine] = (await orgs.getUserOrgs(c.admin.id)).filter(
        (o) => o.id === c.org.id,
      );
      expect(mine).toMatchObject({
        name: 'North Clinic Group',
        phone: '+14158675309',
      });
    });

    it('keeps "other" only while the industry is Other Healthcare', async () => {
      await orgs.updateOrg(c.org.id, c.owner.id, {
        type: 'Other Healthcare',
        typeOther: 'Sports medicine',
      });
      expect(
        await db.organization.findUniqueOrThrow({ where: { id: c.org.id } }),
      ).toMatchObject({ typeOther: 'Sports medicine' });
      await orgs.updateOrg(c.org.id, c.owner.id, { type: 'Urgent Care' });
      expect(
        await db.organization.findUniqueOrThrow({ where: { id: c.org.id } }),
      ).toMatchObject({ type: 'Urgent Care', typeOther: null });
    });

    it('managers and staff can’t edit it; outsiders can’t see it', async () => {
      await expect(
        orgs.updateOrg(c.org.id, c.manager.id, { name: 'X' }),
      ).rejects.toBeInstanceOf(ForbiddenException);
      await expect(
        orgs.updateOrg(c.org.id, c.staff.id, { name: 'X' }),
      ).rejects.toBeInstanceOf(ForbiddenException);
      await expect(
        orgs.updateOrg(c.org.id, c.outsider.id, { name: 'X' }),
      ).rejects.toThrow();
      expect(
        (await db.organization.findUniqueOrThrow({ where: { id: c.org.id } }))
          .name,
      ).toBe(c.org.name);
    });

    it('refuses an empty name or a bad phone', async () => {
      await expect(
        orgs.updateOrg(c.org.id, c.admin.id, { name: '  ' }),
      ).rejects.toBeInstanceOf(BadRequestException);
      await expect(
        orgs.updateOrg(c.org.id, c.admin.id, { phone: '12345' }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });
});

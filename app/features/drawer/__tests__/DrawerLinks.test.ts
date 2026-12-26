// @vitest-environment happy-dom
import { mount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import DrawerLinks from '@/features/drawer/DrawerLinks.vue';
vi.mock('vue-i18n', async (importOriginal) => ({
  ...(await importOriginal<typeof import('vue-i18n')>()),
  useI18n: () => ({ t: (key: string) => key }),
}));
const mountLinks = (isCollapsed = false) =>
  mount(DrawerLinks, {
    props: { isCollapsed },
    global: {
      stubs: {
        DrawerItem: {
          props: ['to', 'localeKey'],
          template: '<li data-testid="drawer-item" :data-to="to" :data-key="localeKey" />',
        },
      },
    },
  });
const targets = (wrapper: ReturnType<typeof mountLinks>) =>
  wrapper.findAll('[data-testid="drawer-item"]').map((item) => item.attributes('data-to'));
describe('DrawerLinks (fork)', () => {
  it('has no Resources entry, the page is not part of this instance navigation', () => {
    expect(targets(mountLinks())).not.toContain('/resources');
    expect(mountLinks().html()).not.toContain('navigation_drawer.resources');
  });
  it('lists Settings exactly once, so the sidebar has no second More block with it', () => {
    expect(targets(mountLinks()).filter((to) => to === '/settings')).toHaveLength(1);
  });
  it('keeps the core navigation, collapsed or not', () => {
    for (const collapsed of [false, true]) {
      expect(targets(mountLinks(collapsed))).toEqual(
        expect.arrayContaining(['/', '/storyline', '/tasks', '/needed-items', '/hideout', '/team'])
      );
    }
  });
  it('links the Kappa & Lightkeeper tracker in the main block, collapsed or not', () => {
    for (const collapsed of [false, true]) {
      const wrapper = mountLinks(collapsed);
      const kappa = wrapper.find('[data-to="/kappa"]');
      expect(kappa.exists()).toBe(true);
      expect(kappa.attributes('data-key')).toBe('common.kappa_lightkeeper');
      expect(targets(wrapper).filter((to) => to === '/kappa')).toHaveLength(1);
    }
  });
  it('has no admin navigation entry', () => {
    expect(targets(mountLinks())).not.toContain('/admin');
  });
  it('links the Season 2 planner directly, since the Resources entry is hidden', () => {
    for (const collapsed of [false, true]) {
      const wrapper = mountLinks(collapsed);
      const planner = wrapper.find('[data-to="/resources/seasonal-modifiers"]');
      expect(planner.exists()).toBe(true);
      expect(planner.attributes('data-key')).toBe('page.seasonal_modifiers.title');
    }
  });
  it('links the ammo chart and the armor plates, but no leaderboard', () => {
    for (const collapsed of [false, true]) {
      const links = targets(mountLinks(collapsed));
      expect(links).toEqual(expect.arrayContaining(['/resources/ammo', '/resources/armor-plates']));
      expect(links).not.toContain('/leaderboards');
    }
  });
  it('places Kappa after Team and before Settings', () => {
    const order = targets(mountLinks());
    expect(order.indexOf('/kappa')).toBeGreaterThan(order.indexOf('/team'));
    expect(order.indexOf('/kappa')).toBeLessThan(order.indexOf('/settings'));
  });
});

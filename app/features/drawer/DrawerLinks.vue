<template>
  <div>
    <ul class="flex flex-col gap-0.5 px-1">
      <DrawerItem
        v-for="item in primaryLinks"
        :key="item.to"
        :icon="item.icon"
        :icon-src="item.iconSrc"
        :locale-key="item.localeKey"
        :to="item.to"
        :badge="item.badge"
        :is-collapsed="props.isCollapsed"
      />
    </ul>
    <div class="bg-divider mx-3 my-2 h-px" aria-hidden="true"></div>
    <ul class="flex flex-col gap-0.5 px-1 pb-2">
      <!-- Fork: no Resources entry and no Admin entry (the pages stay in the repo, see FORK.md) -->
      <DrawerItem
        icon="i-mdi-cog"
        locale-key="common.settings"
        to="/settings"
        :is-collapsed="props.isCollapsed"
      />
    </ul>
  </div>
</template>
<script setup lang="ts">
  import DrawerItem from '@/features/drawer/DrawerItem.vue';
  import { TASK_ROUTE_PATHS } from '@/utils/taskRouteView';
  const props = defineProps({
    isCollapsed: {
      type: Boolean,
      required: true,
    },
  });
  const { t } = useI18n({ useScope: 'global' });
  type PrimaryLink = {
    icon?: string;
    iconSrc?: string;
    localeKey: string;
    to: string;
    badge?: string;
  };
  const primaryLinks = computed<PrimaryLink[]>(() => [
    { iconSrc: '/img/sidebar/dashboard.svg', localeKey: 'common.dashboard', to: '/' },
    {
      iconSrc: '/img/sidebar/storyline.svg',
      localeKey: 'common.storyline',
      to: '/storyline',
      badge: t('page.storyline.wip_badge'),
    },
    { iconSrc: '/img/sidebar/tasks.svg', localeKey: 'common.tasks', to: '/tasks' },
    { iconSrc: '/img/sidebar/stash.png', localeKey: 'common.needed_items', to: '/needed-items' },
    { iconSrc: '/img/sidebar/hideout.webp', localeKey: 'common.hideout', to: '/hideout' },
    { iconSrc: '/img/sidebar/team.svg', localeKey: 'common.team', to: '/team' },
    { icon: 'i-mdi-trophy', localeKey: 'common.kappa_lightkeeper', to: '/kappa' },
    // Fork: the Resources entry itself is hidden, so the resource pages that work on our own
    // data are linked directly: the season planner (FORK.md 3.18), ammo chart and armor list.
    {
      icon: 'i-mdi-calendar-star',
      localeKey: 'page.seasonal_modifiers.title',
      to: '/resources/seasonal-modifiers',
    },
    { icon: 'i-mdi-chart-scatter-plot', localeKey: 'page.ammo.title', to: '/resources/ammo' },
    {
      icon: 'i-mdi-shield-outline',
      localeKey: 'page.armor_plates.title',
      to: '/resources/armor-plates',
    },
  ]);
</script>

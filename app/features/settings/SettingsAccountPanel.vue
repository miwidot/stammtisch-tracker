<template>
  <!-- Fork: no Discord account linking; the Stammtisch login is the only sign-in. -->
  <ProfileSharingCard v-if="$supabase.user.loggedIn && $supabase.user.id" />
  <LoginRequiredAlert
    v-else
    :title="$t('settings.account_login')"
    redirect-path="/settings#account"
  />
  <!-- Keep cleanup listeners and post-deletion dialogs alive across sign-out. -->
  <DeviceDataCard />
  <!-- Fork: deletion happens on the Stammtisch main site, see FORK.md -->
  <StammtischAccountDeletionNotice />
</template>
<script setup lang="ts">
  import LoginRequiredAlert from '@/components/ui/LoginRequiredAlert.vue';
  import DeviceDataCard from '@/features/settings/DeviceDataCard.vue';
  import ProfileSharingCard from '@/features/settings/ProfileSharingCard.vue';
  import StammtischAccountDeletionNotice from '@/features/settings/StammtischAccountDeletionNotice.vue';
</script>
